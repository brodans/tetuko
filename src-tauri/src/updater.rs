//! Pembaruan aplikasi: mengunduh berkas rilis GitHub, memeriksa keasliannya, lalu memasangnya.
//!
//! Hanya berkas dari rilis resmi TETUKO yang diterima, dan SHA-256 yang dicatat GitHub wajib cocok.
//! Di Android, berkas yang lolos diserahkan ke pemasang sistem oleh `MainActivity`.

use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{ipc::Channel, AppHandle, Manager, State};

const RELEASE_PREFIX: &str = "https://github.com/brodans/tetuko/releases/download/";
/// Jauh di atas ukuran AppImage, hanya untuk menahan berkas yang tidak masuk akal.
const MAX_SIZE: u64 = 400 * 1024 * 1024;

#[derive(Default)]
pub struct UpdateState {
    /// Terkunci selama satu unduhan berjalan.
    busy: tokio::sync::Mutex<()>,
    ready: Mutex<Option<PathBuf>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    downloaded: u64,
    total: u64,
}

fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

/// Nama berkas dari alamat rilis resmi: `<prefix><tag>/<nama>`.
fn release_file(url: &str) -> Result<&str, String> {
    url.strip_prefix(RELEASE_PREFIX)
        .and_then(|rest| rest.split_once('/'))
        .filter(|(tag, name)| valid_name(tag) && valid_name(name))
        .map(|(_, name)| name)
        .ok_or_else(|| "Alamat pembaruan tidak dikenal.".to_string())
}

fn expected_hash(digest: &str) -> Result<String, String> {
    let hash = digest
        .strip_prefix("sha256:")
        .unwrap_or_default()
        .to_ascii_lowercase();
    if hash.len() == 64 && hash.chars().all(|c| c.is_ascii_hexdigit()) {
        Ok(hash)
    } else {
        Err("Rilis ini tidak punya kode pemeriksa, jadi tidak dipasang.".into())
    }
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn hash_file(path: &Path) -> std::io::Result<String> {
    let mut file = fs::File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 64 * 1024];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            return Ok(to_hex(&hasher.finalize()));
        }
        hasher.update(&buffer[..read]);
    }
}

fn updates_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_cache_dir()
        .map(|dir| dir.join("updates"))
        .map_err(|e| e.to_string())
}

fn disk_error(e: std::io::Error) -> String {
    format!("Pembaruan tidak bisa disimpan: {e}")
}

/// Jenis berkas yang cocok untuk pemasangan ini.
#[tauri::command]
pub fn update_target() -> &'static str {
    if cfg!(target_os = "android") {
        "apk"
    } else if !cfg!(target_os = "linux") {
        "none"
    } else if std::env::var_os("APPIMAGE").is_some() {
        "appimage"
    } else if std::env::current_exe().is_ok_and(|exe| exe.starts_with("/usr")) {
        "deb"
    } else {
        "none"
    }
}

async fn fetch(
    url: &str,
    part: &Path,
    size: u64,
    on_progress: &Channel<Progress>,
) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .user_agent("TETUKO")
        .connect_timeout(Duration::from_secs(20))
        .read_timeout(Duration::from_secs(45))
        .build()
        .map_err(|e| e.to_string())?;
    let mut response = client
        .get(url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|_| "Pembaruan gagal diunduh. Periksa koneksi internet.".to_string())?;
    let total = response.content_length().unwrap_or(size).max(1);
    if total > MAX_SIZE {
        return Err("Ukuran berkas pembaruan tidak wajar.".into());
    }

    let mut file = fs::File::create(part).map_err(disk_error)?;
    let mut hasher = Sha256::new();
    let mut downloaded = 0u64;
    let mut reported = Instant::now();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "Unduhan terputus. Coba lagi.".to_string())?
    {
        downloaded += chunk.len() as u64;
        if downloaded > MAX_SIZE {
            return Err("Ukuran berkas pembaruan tidak wajar.".into());
        }
        file.write_all(&chunk).map_err(disk_error)?;
        hasher.update(&chunk);
        if reported.elapsed() >= Duration::from_millis(120) {
            reported = Instant::now();
            let _ = on_progress.send(Progress { downloaded, total });
        }
    }
    file.sync_all().map_err(disk_error)?;
    let _ = on_progress.send(Progress {
        downloaded,
        total: downloaded.max(1),
    });
    Ok(to_hex(&hasher.finalize()))
}

/// Mengunduh dan memeriksa berkas rilis. Mengembalikan letak berkas yang siap dipasang.
#[tauri::command]
pub async fn update_download(
    app: AppHandle,
    state: State<'_, UpdateState>,
    url: String,
    size: u64,
    digest: String,
    on_progress: Channel<Progress>,
) -> Result<String, String> {
    let _running = state
        .busy
        .try_lock()
        .map_err(|_| "Pembaruan sedang diunduh.".to_string())?;
    let name = release_file(&url)?;
    let expected = expected_hash(&digest)?;
    let dir = updates_dir(&app)?;
    let file = dir.join(name);

    let downloaded = hash_file(&file).is_ok_and(|hash| hash == expected);
    if !downloaded {
        // Sisa unduhan lama tidak pernah dipakai lagi.
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).map_err(disk_error)?;
        let part = dir.join(format!("{name}.part"));
        let result = fetch(&url, &part, size, &on_progress).await;
        match result {
            Ok(hash) if hash == expected => fs::rename(&part, &file).map_err(disk_error)?,
            Ok(_) => {
                let _ = fs::remove_file(&part);
                return Err("Berkas pembaruan rusak. Coba unduh lagi.".into());
            }
            Err(e) => {
                let _ = fs::remove_file(&part);
                return Err(e);
            }
        }
    }
    *state.ready.lock().unwrap_or_else(|e| e.into_inner()) = Some(file.clone());
    Ok(file.to_string_lossy().into_owned())
}

/// Mengganti AppImage yang sedang dipakai. Berkas lama tetap utuh bila penyalinan gagal di tengah jalan.
#[cfg(target_os = "linux")]
fn replace_appimage(source: &Path, target: &Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let next = target.with_extension("AppImage.baru");
    let replaced = fs::copy(source, &next)
        .and_then(|_| fs::set_permissions(&next, fs::Permissions::from_mode(0o755)))
        .and_then(|_| fs::rename(&next, target));
    replaced.map_err(|e| {
        let _ = fs::remove_file(&next);
        format!("AppImage tidak bisa diganti: {e}")
    })
}

/// Memasang berkas yang sudah lolos pemeriksaan. AppImage diganti lalu aplikasi dimulai ulang; deb dibuka di pemasang.
#[tauri::command]
pub async fn update_install(app: AppHandle, state: State<'_, UpdateState>) -> Result<(), String> {
    let file = state
        .ready
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
        .filter(|path| path.exists())
        .ok_or("Pembaruan belum diunduh.")?;

    #[cfg(target_os = "linux")]
    if let Some(target) = std::env::var_os("APPIMAGE") {
        replace_appimage(&file, Path::new(&target))?;
        let _ = fs::remove_file(&file);
        app.request_restart();
        return Ok(());
    }

    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_path(file.to_string_lossy(), None::<&str>)
        .map_err(|e| format!("Pemasang tidak bisa dibuka: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_official_releases() {
        let ok = "https://github.com/brodans/tetuko/releases/download/v1.1.0/TETUKO_1.1.0_amd64.AppImage";
        assert_eq!(release_file(ok), Ok("TETUKO_1.1.0_amd64.AppImage"));
        for bad in [
            "http://github.com/brodans/tetuko/releases/download/v1/a.apk",
            "https://github.com/orang/lain/releases/download/v1/a.apk",
            "https://github.com/brodans/tetuko/releases/download/v1/../../a.apk",
            "https://github.com/brodans/tetuko/releases/download/v1/a.apk?x=1",
            "https://github.com/brodans/tetuko/releases/download/v1/.apk",
            "https://github.com/brodans/tetuko/releases/download/v1/",
        ] {
            assert!(release_file(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn requires_a_sha256() {
        let hash = "a".repeat(64);
        assert_eq!(expected_hash(&format!("sha256:{hash}")), Ok(hash.clone()));
        for bad in ["", "sha256:", "sha256:zz", &hash, "md5:abc"] {
            assert!(expected_hash(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn hashes_files() {
        let path = std::env::temp_dir().join(format!("tetuko-hash-{}", std::process::id()));
        fs::write(&path, b"abc").unwrap();
        let hash = hash_file(&path).unwrap();
        fs::remove_file(&path).unwrap();
        assert_eq!(
            hash,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn swaps_the_appimage() {
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("tetuko-swap-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let (source, target) = (dir.join("unduhan"), dir.join("TETUKO.AppImage"));
        fs::write(&source, b"baru").unwrap();
        fs::write(&target, b"lama").unwrap();
        replace_appimage(&source, &target).unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"baru");
        assert_eq!(
            fs::metadata(&target).unwrap().permissions().mode() & 0o777,
            0o755
        );
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 2);
        // Folder yang tidak ada: gagal dengan pesan, bukan merusak berkas.
        assert!(replace_appimage(&source, &dir.join("tidak/ada.AppImage")).is_err());
        fs::remove_dir_all(&dir).unwrap();
    }
}
