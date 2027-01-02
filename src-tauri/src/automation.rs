//! Mesin preset: menjalankan presensi terjadwal tanpa bergantung pada halaman.
//!
//! Di desktop mesin hidup selama aplikasi ada di tray. Di Android `TetukoForegroundService`
//! memanggil `detak_layanan` lewat JNI, jadi jadwal tetap berjalan walaupun layar aplikasi ditutup
//! atau ponsel baru dinyalakan ulang.

use chrono::{DateTime, Datelike, Duration, NaiveDate, NaiveTime, Timelike, Utc};
use rand::seq::SliceRandom;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::{AppHandle, Emitter};
use tokio::sync::RwLock;

use crate::langganan::{self, Bukti};
use crate::presensi::{self, Galat, HasilAbsen, Identitas};

/// Jeda antar pemeriksaan jadwal.
const JEDA_DETAK: std::time::Duration = std::time::Duration::from_secs(20);
/// Hasil pemeriksaan langganan dipakai ulang selama ini sebelum bertanya lagi.
const MASA_CEK_LANGGANAN_MS: i64 = 10 * 60_000;
/// Percobaan ulang: 30 detik, lalu dua kali lipat sampai dua menit.
const TUNDA_AWAL_MS: i64 = 30_000;
const TUNDA_MAKS_MS: i64 = 2 * 60_000;
/// Menit terakhir rentang yang disisakan untuk percobaan ulang.
const CADANGAN_MENIT: u32 = 10;
const SIMPAN_RIWAYAT_HARI: i64 = 31;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AutomationStateFile {
    #[serde(default)]
    pub profiles: HashMap<String, ProfileAutomation>,
    #[serde(default)]
    pub runtime: RuntimeState,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct RuntimeState {
    /// `profil::username::tanggal` lalu id preset.
    #[serde(default)]
    pub execution_log: HashMap<String, HashMap<String, ExecutionLogEntry>>,
    /// Bukti langganan terakhir per akun aplikasi.
    #[serde(default)]
    pub langganan: HashMap<String, Bukti>,
    /// Sesi hasil masuk ulang: `profil::username` ke kunci lama dan kunci baru.
    #[serde(default)]
    pub sesi: HashMap<String, SesiBaru>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SesiBaru {
    pub lama: String,
    pub baru: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutionLogEntry {
    pub preset_id: String,
    pub tanggal: String,
    pub berhasil: bool,
    pub pesan: Option<String>,
    pub eksekusi_pada: i64,
    pub lokasi_dipilih: Option<String>,
    /// Rentangnya habis tanpa presensi tercatat, dan pengguna sudah dikabari.
    #[serde(default)]
    pub ditutup: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProfileAutomation {
    #[serde(default)]
    pub profile_id: String,
    #[serde(default)]
    pub gateway_url: String,
    #[serde(default)]
    pub scheduler_enabled: bool,
    #[serde(default)]
    pub username: String,
    /// Akun aplikasi TETUKO pemilik jadwal ini, dipakai untuk memeriksa langganan.
    #[serde(default)]
    pub akun: String,
    #[serde(default)]
    pub peran: String,
    /// Kata sandi server presensi, untuk masuk ulang saat sesi habis.
    #[serde(default)]
    pub sandi: String,
    #[serde(default)]
    pub bkd: Option<BkdContext>,
    #[serde(default)]
    pub unified_presets: Vec<UnifiedPreset>,
    #[serde(default)]
    pub locations: Vec<LocationPoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BkdContext {
    #[serde(default)]
    pub api_key: String,
    #[serde(default)]
    pub imei: String,
    #[serde(default)]
    pub last_latlong: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct LocationPoint {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub latitude: f64,
    #[serde(default)]
    pub longitude: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UnifiedPreset {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub nama: String,
    /// datang, pulang, atau custom
    #[serde(default)]
    pub tipe: String,
    #[serde(default, rename = "lokasiIds")]
    pub lokasi_ids: Vec<String>,
    #[serde(default, rename = "workcodeId")]
    pub workcode_id: String,
    #[serde(default, rename = "jamMulai")]
    pub jam_mulai: String,
    #[serde(default, rename = "jamSelesai")]
    pub jam_selesai: String,
    #[serde(default, rename = "hariAktif")]
    pub hari_aktif: Vec<i32>,
    #[serde(default)]
    pub aktif: bool,
}

#[derive(Debug, Clone, Default)]
struct Percobaan {
    jumlah: u32,
    boleh_lagi_ms: i64,
}

pub struct AutomationManager {
    state: RwLock<AutomationStateFile>,
    path: PathBuf,
    client: reqwest::Client,
    /// Satu detak dalam satu waktu. Dua detak bersamaan bisa mengirim presensi dua kali.
    berjalan: tokio::sync::Mutex<()>,
    /// Penyimpanan bergantian, karena semuanya memakai berkas sementara yang sama.
    menyimpan: tokio::sync::Mutex<()>,
    percobaan: Mutex<HashMap<String, Percobaan>>,
    /// Peringatan langganan yang sudah dikirim hari ini.
    diperingatkan: Mutex<HashSet<String>>,
    /// Notifikasi yang ditampilkan oleh layanan Android.
    antrean: Mutex<Vec<(String, String)>>,
    /// Selisih jam server terhadap jam perangkat.
    selisih_ms: AtomicI64,
    layanan_terakhir_ms: AtomicI64,
}

static MESIN: OnceLock<Arc<AutomationManager>> = OnceLock::new();
static APLIKASI: OnceLock<AppHandle> = OnceLock::new();

/// Mesin yang sama untuk halaman dan layanan latar, karena keduanya satu proses dan satu berkas.
pub fn mesin(folder: &Path) -> Arc<AutomationManager> {
    MESIN
        .get_or_init(|| Arc::new(AutomationManager::new(folder)))
        .clone()
}

fn kunci<T>(isi: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    isi.lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// Berkas ini memuat sesi dan kata sandi, jadi hanya boleh dibaca pemiliknya.
fn tulis_tertutup(path: &Path, isi: &str) -> std::io::Result<()> {
    use std::io::Write;
    let mut opsi = std::fs::OpenOptions::new();
    opsi.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opsi.mode(0o600);
    }
    let mut berkas = opsi.open(path)?;
    berkas.write_all(isi.as_bytes())?;
    berkas.sync_all()
}

impl AutomationManager {
    fn new(folder: &Path) -> Self {
        let _ = std::fs::create_dir_all(folder);
        let path = folder.join("native_automation.json");
        let state = std::fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<AutomationStateFile>(&s).ok())
            .unwrap_or_default();
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(45))
            .connect_timeout(std::time::Duration::from_secs(15))
            .build()
            .unwrap_or_default();
        Self {
            state: RwLock::new(state),
            path,
            client,
            berjalan: tokio::sync::Mutex::new(()),
            menyimpan: tokio::sync::Mutex::new(()),
            percobaan: Mutex::default(),
            diperingatkan: Mutex::default(),
            antrean: Mutex::default(),
            selisih_ms: AtomicI64::new(0),
            layanan_terakhir_ms: AtomicI64::new(0),
        }
    }

    fn sekarang(&self) -> DateTime<Utc> {
        Utc::now() + Duration::milliseconds(self.selisih_ms.load(Ordering::Relaxed))
    }

    async fn save(&self) {
        let _giliran = self.menyimpan.lock().await;
        let data = self.state.read().await.clone();
        let Ok(isi) = serde_json::to_string(&data) else {
            return;
        };
        // Tulis ke berkas sementara dulu: baterai habis di tengah penulisan tidak merusak jadwal.
        let sementara = self.path.with_extension("json.tmp");
        let hasil =
            tulis_tertutup(&sementara, &isi).and_then(|()| std::fs::rename(&sementara, &self.path));
        if let Err(e) = hasil {
            eprintln!("[TETUKO] Jadwal preset gagal disimpan: {e}");
        }
    }

    /// Kiriman halaman selalu lengkap, jadi akun dan preset yang dihapus ikut hilang dari mesin.
    async fn merge_sync(&self, mut masuk: AutomationStateFile) {
        let batas = (self.sekarang() - Duration::days(SIMPAN_RIWAYAT_HARI))
            .format("%Y-%m-%d")
            .to_string();
        {
            let mut st = self.state.write().await;
            pakai_sesi_baru(&mut masuk.profiles, &mut st.runtime.sesi);
            st.profiles = masuk.profiles;
            st.runtime.execution_log.retain(|k, _| {
                k.rsplit("::")
                    .next()
                    .is_some_and(|tgl| tgl >= batas.as_str())
            });
        }
        self.save().await;
    }

    async fn catat(&self, kunci_hari: &str, entri: ExecutionLogEntry) -> bool {
        let gagal_sebelumnya = {
            let mut st = self.state.write().await;
            let hari = st
                .runtime
                .execution_log
                .entry(kunci_hari.to_string())
                .or_default();
            hari.insert(entri.preset_id.clone(), entri)
                .is_some_and(|e| !e.berhasil)
        };
        self.save().await;
        gagal_sebelumnya
    }

    async fn atur_jadwal(&self, aktif: bool) {
        for p in self.state.write().await.profiles.values_mut() {
            p.scheduler_enabled = aktif;
        }
        self.save().await;
    }

    fn layanan_hidup(&self) -> bool {
        Utc::now().timestamp_millis() - self.layanan_terakhir_ms.load(Ordering::Relaxed) < 90_000
    }
}

/// Halaman masih menyimpan kunci sesi lama sesudah mesin masuk ulang sendiri. Kunci lama itu diganti
/// dengan yang baru; kalau halaman mengirim kunci lain, pengguna baru saja masuk dan kuncinya dipakai.
fn pakai_sesi_baru(
    profil: &mut HashMap<String, ProfileAutomation>,
    sesi: &mut HashMap<String, SesiBaru>,
) {
    for p in profil.values_mut() {
        let id = identitas_profil(p);
        let Some(bkd) = p.bkd.as_mut() else { continue };
        match sesi.get(&id) {
            Some(s) if bkd.api_key.is_empty() || bkd.api_key == s.lama => {
                bkd.api_key = s.baru.clone();
            }
            Some(s) if bkd.api_key != s.baru => {
                sesi.remove(&id);
            }
            _ => {}
        }
    }
}

fn identitas_profil(p: &ProfileAutomation) -> String {
    format!("{}::{}", p.profile_id, p.username.trim().to_lowercase())
}

/// Tanggal, jam, dan hari (0 = Minggu) di WIB.
fn waktu_wib(waktu: DateTime<Utc>) -> (NaiveDate, NaiveTime, i32) {
    let wib = waktu + Duration::hours(7);
    (
        wib.date_naive(),
        wib.time(),
        wib.weekday().num_days_from_sunday() as i32,
    )
}

fn parse_hhmm(s: &str) -> Option<NaiveTime> {
    let (jam, menit) = s.trim().split_once(':')?;
    NaiveTime::from_hms_opt(jam.parse().ok()?, menit.parse().ok()?, 0)
}

/// Jam pemicu acak tetapi tetap sepanjang hari, sama dengan `waktuAcakPreset` di halaman (FNV-1a).
fn waktu_acak(preset_id: &str, tanggal: &str, mulai: &str, selesai: &str) -> Option<NaiveTime> {
    let s = parse_hhmm(mulai)?;
    let e = parse_hhmm(selesai)?;
    let awal = s.hour() * 60 + s.minute();
    let akhir = e.hour() * 60 + e.minute();
    let durasi = (akhir as i32 - awal as i32).rem_euclid(1440) as u32;
    let mut hash: u32 = 2_166_136_261;
    for b in format!("{preset_id}:{tanggal}").bytes() {
        hash ^= u32::from(b);
        hash = hash.wrapping_mul(16_777_619);
    }
    let cadangan = (durasi / 3).min(CADANGAN_MENIT);
    let menit = (awal + hash % (durasi - cadangan + 1)) % 1440;
    NaiveTime::from_hms_opt(menit / 60, menit % 60, 0)
}

/// Tanggal jadwal bila preset sudah waktunya, termasuk rentang yang melewati tengah malam.
fn jatuh_tempo(
    preset: &UnifiedPreset,
    tanggal: NaiveDate,
    jam: NaiveTime,
    hari: i32,
) -> Option<NaiveDate> {
    if !preset.aktif {
        return None;
    }
    let mulai = parse_hhmm(&preset.jam_mulai)?;
    let selesai = parse_hhmm(&preset.jam_selesai)?;
    let kini = NaiveTime::from_hms_opt(jam.hour(), jam.minute(), 0)?;
    let lewat_malam = mulai > selesai;
    // Sesudah tengah malam, jadwalnya milik hari sebelumnya.
    let (tgl, hari) = if lewat_malam && kini <= selesai {
        (tanggal.pred_opt()?, (hari + 6) % 7)
    } else {
        (tanggal, hari)
    };
    if !preset.hari_aktif.contains(&hari) {
        return None;
    }
    let pilihan = waktu_acak(
        &preset.id,
        &tgl.format("%Y-%m-%d").to_string(),
        &preset.jam_mulai,
        &preset.jam_selesai,
    )?;
    // Diukur dari jam mulai supaya perbandingannya benar juga sesudah tengah malam.
    let sejak = |t: NaiveTime| (t - mulai).num_minutes().rem_euclid(1440);
    (sejak(kini) <= sejak(selesai) && sejak(kini) >= sejak(pilihan)).then_some(tgl)
}

fn tunda_ms(jumlah: u32) -> i64 {
    TUNDA_AWAL_MS
        .saturating_mul(1 << jumlah.saturating_sub(1).min(10))
        .min(TUNDA_MAKS_MS)
}

fn nama_tipe(tipe: &str) -> &'static str {
    match tipe {
        "pulang" => "Pulang",
        "custom" | "siang" => "Siang",
        _ => "Masuk",
    }
}

fn isi_kabar(profil: &ProfileAutomation, preset: &UnifiedPreset, pesan: &str) -> String {
    let server = match profil.profile_id.to_lowercase() {
        id if id.contains("madiun") => "Madiun".to_string(),
        id if id.contains("jatim") => "Jatim".to_string(),
        _ => profil.profile_id.clone(),
    };
    format!(
        "{server} • {} • {} ({})\n{pesan}",
        profil.username.trim(),
        preset.nama,
        nama_tipe(&preset.tipe)
    )
}

fn kabari(mgr: &AutomationManager, judul: &str, isi: &str) {
    // Di Android layanan latar yang menampilkan, karena plugin butuh activity yang mungkin sudah ditutup.
    if cfg!(target_os = "android") && mgr.layanan_hidup() {
        kunci(&mgr.antrean).push((judul.to_string(), isi.to_string()));
        return;
    }
    let Some(app) = APLIKASI.get() else { return };
    use tauri_plugin_notification::NotificationExt;
    let kabar = app.notification().builder().title(judul).body(isi);
    #[cfg(target_os = "android")]
    let kabar = kabar
        .icon("ic_tetuko_notif")
        .large_icon("tetuko_logo_besar")
        .icon_color("#2354B8");
    if let Err(e) = kabar.show() {
        eprintln!("[TETUKO] Notifikasi gagal ditampilkan: {e}");
    }
}

/// `Ok` bila langganan akun ini aktif. Pemeriksaannya gagal tertutup.
async fn izin_langganan(mgr: &AutomationManager, profil: &ProfileAutomation) -> Result<(), String> {
    if profil.peran == "admin" {
        return Ok(());
    }
    let akun = profil.akun.trim().to_lowercase();
    if akun.is_empty() {
        return Err("Buka TETUKO dan masuk ke akun Anda untuk melanjutkan jadwal.".into());
    }
    let sekarang = mgr.sekarang().timestamp_millis();
    let tersimpan = mgr.state.read().await.runtime.langganan.get(&akun).cloned();
    if let Some(bukti) = &tersimpan {
        let umur = sekarang - bukti.diperiksa_ms;
        if bukti.aktif(sekarang) && (0..MASA_CEK_LANGGANAN_MS).contains(&umur) {
            return Ok(());
        }
    }
    match langganan::periksa(&mgr.client, &akun).await {
        Ok(bukti) => {
            mgr.selisih_ms.store(
                bukti.diperiksa_ms - Utc::now().timestamp_millis(),
                Ordering::Relaxed,
            );
            let aktif = bukti.aktif(bukti.diperiksa_ms);
            mgr.state
                .write()
                .await
                .runtime
                .langganan
                .insert(akun, bukti);
            mgr.save().await;
            if aktif {
                Ok(())
            } else {
                Err("Langganan belum aktif atau sudah habis, jadi jadwal tidak dijalankan.".into())
            }
        }
        Err(_)
            if tersimpan
                .as_ref()
                .is_some_and(|b| b.berlaku_luring(sekarang)) =>
        {
            Ok(())
        }
        Err(pesan) => Err(format!(
            "{pesan} Jadwal menunggu sampai langganan bisa diperiksa."
        )),
    }
}

/// Jalankan permintaan; bila sesinya habis, masuk ulang satu kali lalu coba lagi.
async fn dengan_sesi<T, F, Fut>(
    mgr: &AutomationManager,
    profil: &ProfileAutomation,
    identitas: &mut Identitas,
    jalankan: F,
) -> Result<T, Galat>
where
    F: Fn(Identitas) -> Fut,
    Fut: std::future::Future<Output = Result<T, Galat>>,
{
    if !identitas.api_key.is_empty() {
        match jalankan(identitas.clone()).await {
            Err(g) if g.sesi_habis() => {}
            lain => return lain,
        }
    }
    if profil.sandi.is_empty() || identitas.imei.is_empty() {
        return Err(Galat {
            kode: None,
            pesan: "Sesi server presensi habis. Masuk ulang lewat aplikasi.".into(),
        });
    }
    let baru = presensi::masuk(
        &mgr.client,
        &profil.gateway_url,
        &profil.username,
        &profil.sandi,
        &identitas.imei,
    )
    .await?;
    {
        let id = identitas_profil(profil);
        let mut st = mgr.state.write().await;
        for p in st
            .profiles
            .values_mut()
            .filter(|p| identitas_profil(p) == id)
        {
            if let Some(bkd) = p.bkd.as_mut() {
                bkd.api_key = baru.clone();
            }
        }
        st.runtime.sesi.insert(
            id,
            SesiBaru {
                lama: identitas.api_key.clone(),
                baru: baru.clone(),
            },
        );
    }
    mgr.save().await;
    identitas.api_key = baru;
    jalankan(identitas.clone()).await
}

/// Satu percobaan presensi. `Ok` berarti presensi pasti ada di server.
async fn kirim(
    mgr: &AutomationManager,
    profil: &ProfileAutomation,
    preset: &UnifiedPreset,
    tanggal: &str,
    lokasi: &mut Option<String>,
) -> Result<String, String> {
    if preset.workcode_id.trim().is_empty() {
        return Err("Kode kerja preset belum dipilih.".into());
    }
    let bkd = profil.bkd.clone().unwrap_or_default();
    let mut identitas = Identitas {
        api_key: bkd.api_key,
        imei: bkd.imei,
        lokasi: bkd.last_latlong,
    };
    let titik: Vec<&LocationPoint> = profil
        .locations
        .iter()
        .filter(|l| preset.lokasi_ids.contains(&l.id))
        .collect();
    if let Some(pilihan) = titik.choose(&mut rand::thread_rng()) {
        identitas.lokasi = format!("{},{}", pilihan.latitude, pilihan.longitude);
        *lokasi = Some(pilihan.id.clone());
    }
    if identitas.lokasi.trim().is_empty() {
        return Err("Titik lokasi preset belum dipilih.".into());
    }

    let klien = mgr.client.clone();
    let riwayat = |identitas: Identitas| {
        let klien = klien.clone();
        async move { presensi::riwayat(&klien, &profil.gateway_url, &identitas, tanggal).await }
    };
    // Riwayat dulu: presensi manual atau percobaan sebelumnya mungkin sudah masuk.
    let sebelum = dengan_sesi(mgr, profil, &mut identitas, riwayat)
        .await
        .map_err(|g| g.pesan)?;
    if presensi::sudah_ada(&sebelum, &preset.tipe) {
        return Ok(format!(
            "Presensi {} hari ini sudah tercatat.",
            nama_tipe(&preset.tipe).to_lowercase()
        ));
    }

    let hasil = dengan_sesi(mgr, profil, &mut identitas, |identitas| {
        let klien = klien.clone();
        async move {
            presensi::absen(
                &klien,
                &profil.gateway_url,
                &identitas,
                &preset.tipe,
                preset.workcode_id.trim(),
            )
            .await
        }
    })
    .await;
    match hasil {
        Ok(HasilAbsen::Tercatat(pesan)) => Ok(pesan),
        Ok(HasilAbsen::Ditolak(pesan)) => Err(pesan),
        Err(Galat {
            kode: Some(_),
            pesan,
        }) => Err(pesan),
        // Balasan hilang di jalan tidak berarti presensinya gagal: pastikan dari riwayat.
        belum_pasti => {
            for _ in 0..3 {
                tokio::time::sleep(std::time::Duration::from_secs(3)).await;
                if let Ok(r) = riwayat(identitas.clone()).await {
                    if presensi::sudah_ada(&r, &preset.tipe) {
                        return Ok("Presensi tercatat di server.".into());
                    }
                }
            }
            Err(belum_pasti.err().map_or_else(
                || "Server belum memastikan presensi ini. Akan diperiksa lagi.".into(),
                |g| g.pesan,
            ))
        }
    }
}

async fn jalankan_preset(
    mgr: &AutomationManager,
    kunci_profil: &str,
    profil: &ProfileAutomation,
    preset: &UnifiedPreset,
    jadwal: NaiveDate,
) {
    let tanggal = jadwal.format("%Y-%m-%d").to_string();
    let kunci_hari = format!("{}::{tanggal}", identitas_profil(profil));
    let selesai = mgr
        .state
        .read()
        .await
        .runtime
        .execution_log
        .get(&kunci_hari)
        .and_then(|h| h.get(&preset.id))
        .is_some_and(|e| e.berhasil);
    let kunci_coba = format!("{kunci_hari}::{}", preset.id);
    let kini = mgr.sekarang().timestamp_millis();
    let menunggu = kunci(&mgr.percobaan)
        .get(&kunci_coba)
        .is_some_and(|p| kini < p.boleh_lagi_ms);
    if selesai || menunggu {
        return;
    }

    if let Err(pesan) = izin_langganan(mgr, profil).await {
        tandai_gagal(mgr, &kunci_coba, kini);
        let tanda = format!("{}::{tanggal}", profil.akun);
        if kunci(&mgr.diperingatkan).insert(tanda) {
            kabari(mgr, "Presensi otomatis ditahan", &pesan);
        }
        return;
    }
    // Pemeriksaan tadi bisa membetulkan jam perangkat yang salah, jadi jadwalnya dipastikan lagi.
    let (hari_ini, jam, hari) = waktu_wib(mgr.sekarang());
    if jatuh_tempo(preset, hari_ini, jam, hari) != Some(jadwal) {
        return;
    }

    let mut lokasi = None;
    let (berhasil, pesan) = match kirim(mgr, profil, preset, &tanggal, &mut lokasi).await {
        Ok(pesan) => (true, pesan),
        Err(pesan) => (false, pesan),
    };
    if berhasil {
        kunci(&mgr.percobaan).remove(&kunci_coba);
    } else {
        tandai_gagal(mgr, &kunci_coba, kini);
    }
    let waktu = mgr.sekarang().timestamp_millis();
    let gagal_sebelumnya = mgr
        .catat(
            &kunci_hari,
            ExecutionLogEntry {
                preset_id: preset.id.clone(),
                tanggal: tanggal.clone(),
                berhasil,
                pesan: Some(pesan.clone()),
                eksekusi_pada: waktu,
                lokasi_dipilih: lokasi.clone(),
                ditutup: false,
            },
        )
        .await;
    // Kegagalan berulang cukup dikabarkan sekali; keberhasilan selalu dikabarkan.
    if berhasil || !gagal_sebelumnya {
        let judul = if berhasil {
            "Presensi otomatis berhasil"
        } else {
            "Presensi otomatis gagal, dicoba lagi"
        };
        kabari(mgr, judul, &isi_kabar(profil, preset, &pesan));
    }
    if let Some(app) = APLIKASI.get() {
        let _ = app.emit(
            "tetuko://automation-executed",
            json!({
                "profile_id": profil.profile_id,
                "profile_key": kunci_profil,
                "username": profil.username,
                "preset_id": preset.id,
                "tanggal": tanggal,
                "ok": berhasil,
                "message": pesan,
                "lokasi_dipilih": lokasi,
                "eksekusi_pada": waktu,
            }),
        );
    }
}

fn tandai_gagal(mgr: &AutomationManager, kunci_coba: &str, kini: i64) {
    let mut daftar = kunci(&mgr.percobaan);
    let p = daftar.entry(kunci_coba.to_string()).or_default();
    p.jumlah += 1;
    p.boleh_lagi_ms = kini + tunda_ms(p.jumlah);
}

/// Kabarkan preset yang sudah dicoba tetapi tidak tercatat sampai rentangnya habis.
async fn tutup_yang_gagal(
    mgr: &AutomationManager,
    profil: &ProfileAutomation,
    preset: &UnifiedPreset,
    kini: (NaiveDate, NaiveTime, i32),
) {
    if !preset.aktif {
        return;
    }
    let masih_jalan = jatuh_tempo(preset, kini.0, kini.1, kini.2);
    for tgl in [Some(kini.0), kini.0.pred_opt()].into_iter().flatten() {
        if masih_jalan == Some(tgl) {
            continue;
        }
        let kunci_hari = format!("{}::{}", identitas_profil(profil), tgl.format("%Y-%m-%d"));
        let pesan = {
            let mut st = mgr.state.write().await;
            st.runtime
                .execution_log
                .get_mut(&kunci_hari)
                .and_then(|h| h.get_mut(&preset.id))
                .filter(|e| !e.berhasil && !e.ditutup)
                .map(|e| {
                    e.ditutup = true;
                    e.pesan.clone().unwrap_or_default()
                })
        };
        if let Some(pesan) = pesan {
            mgr.save().await;
            let isi = format!("{pesan}\nJamnya sudah habis. Lakukan presensi manual.");
            kabari(
                mgr,
                "Presensi otomatis tidak tercatat",
                &isi_kabar(profil, preset, &isi),
            );
        }
    }
}

/// Periksa semua jadwal satu kali.
pub async fn tick(mgr: &AutomationManager) {
    let Ok(_kunci) = mgr.berjalan.try_lock() else {
        return;
    };
    let (tanggal, jam, hari) = waktu_wib(mgr.sekarang());
    let profil: Vec<(String, ProfileAutomation)> = {
        let st = mgr.state.read().await;
        st.profiles
            .iter()
            .filter(|(_, p)| p.scheduler_enabled)
            .map(|(k, v)| (k.clone(), v.clone()))
            .collect()
    };
    let mut sudah = HashSet::new();
    // Tiap akun berjalan sendiri, supaya server yang lambat tidak menahan akun lain.
    // Preset dalam satu akun tetap berurutan karena memakai sesi yang sama.
    let pekerjaan = profil
        .iter()
        .filter(|(_, p)| sudah.insert(identitas_profil(p)))
        .map(|(kunci_profil, p)| async move {
            for preset in &p.unified_presets {
                if let Some(tgl) = jatuh_tempo(preset, tanggal, jam, hari) {
                    jalankan_preset(mgr, kunci_profil, p, preset, tgl).await;
                }
                tutup_yang_gagal(mgr, p, preset, (tanggal, jam, hari)).await;
            }
        });
    futures_util::future::join_all(pekerjaan).await;
}

/// Satu detak dari layanan Android. Mengembalikan notifikasi yang harus ditampilkan, sebagai JSON.
#[cfg_attr(not(target_os = "android"), allow(dead_code))]
pub fn detak_layanan(folder: &Path) -> String {
    let mgr = mesin(folder);
    mgr.layanan_terakhir_ms
        .store(Utc::now().timestamp_millis(), Ordering::Relaxed);
    tauri::async_runtime::block_on(tick(&mgr));
    mgr.layanan_terakhir_ms
        .store(Utc::now().timestamp_millis(), Ordering::Relaxed);
    let kabar: Vec<Value> = kunci(&mgr.antrean)
        .drain(..)
        .map(|(judul, isi)| json!({ "judul": judul, "isi": isi }))
        .collect();
    Value::Array(kabar).to_string()
}

pub fn start_background(app: AppHandle, mgr: Arc<AutomationManager>) {
    let _ = APLIKASI.set(app);
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(JEDA_DETAK).await;
            if !mgr.layanan_hidup() {
                // Dijalankan terpisah: satu detak yang rusak tidak boleh menghentikan detak berikutnya.
                let mgr = mgr.clone();
                let _ = tauri::async_runtime::spawn(async move { tick(&mgr).await }).await;
            }
        }
    });
}

#[tauri::command]
pub async fn automation_sync(
    state: tauri::State<'_, Arc<AutomationManager>>,
    payload: AutomationStateFile,
) -> Result<(), String> {
    state.merge_sync(payload).await;
    Ok(())
}

#[tauri::command]
pub async fn automation_get_state(
    state: tauri::State<'_, Arc<AutomationManager>>,
) -> Result<AutomationStateFile, String> {
    let mut isi = state.state.read().await.clone();
    // Halaman hanya perlu jadwal dan riwayatnya.
    for p in isi.profiles.values_mut() {
        p.sandi.clear();
        p.bkd = None;
    }
    isi.runtime.sesi.clear();
    Ok(isi)
}

#[cfg_attr(not(target_os = "android"), allow(dead_code))]
pub fn matikan_jadwal(folder: &Path) {
    tauri::async_runtime::block_on(mesin(folder).atur_jadwal(false));
}

/// Nyalakan atau matikan semua jadwal, tanpa menunggu sinkronisasi berikutnya.
#[tauri::command]
pub async fn automation_set_scheduler(
    state: tauri::State<'_, Arc<AutomationManager>>,
    enabled: bool,
) -> Result<(), String> {
    state.atur_jadwal(enabled).await;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn preset(mulai: &str, selesai: &str, hari: Vec<i32>) -> UnifiedPreset {
        UnifiedPreset {
            id: "p1".into(),
            tipe: "datang".into(),
            jam_mulai: mulai.into(),
            jam_selesai: selesai.into(),
            hari_aktif: hari,
            aktif: true,
            ..Default::default()
        }
    }

    fn tgl(hari: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2027, 1, hari).unwrap()
    }

    fn jam(h: u32, m: u32) -> NaiveTime {
        NaiveTime::from_hms_opt(h, m, 30).unwrap()
    }

    #[test]
    fn preset_jalan_mulai_jam_pilihannya_sampai_rentang_habis() {
        // 4 Januari 2027 adalah Senin.
        let p = preset("07:00", "07:30", vec![1]);
        let pilihan = waktu_acak("p1", "2027-01-04", "07:00", "07:30").unwrap();
        assert!(pilihan >= parse_hhmm("07:00").unwrap() && pilihan <= parse_hhmm("07:30").unwrap());
        assert_eq!(jatuh_tempo(&p, tgl(4), pilihan, 1), Some(tgl(4)));
        assert_eq!(jatuh_tempo(&p, tgl(4), jam(7, 30), 1), Some(tgl(4)));
        assert_eq!(jatuh_tempo(&p, tgl(4), jam(7, 31), 1), None);
        assert_eq!(jatuh_tempo(&p, tgl(4), jam(6, 59), 1), None);
        assert_eq!(jatuh_tempo(&p, tgl(5), jam(7, 30), 2), None);
    }

    #[test]
    fn rentang_lewat_tengah_malam_memakai_tanggal_mulainya() {
        let p = preset("23:30", "00:30", vec![1]);
        // Selasa dini hari masih jadwal Senin.
        assert_eq!(jatuh_tempo(&p, tgl(5), jam(0, 30), 2), Some(tgl(4)));
        assert_eq!(jatuh_tempo(&p, tgl(5), jam(0, 31), 2), None);
        assert_eq!(jatuh_tempo(&p, tgl(4), jam(0, 30), 1), None);
    }

    #[test]
    fn preset_mati_atau_jam_rusak_tidak_jalan() {
        let mut p = preset("07:00", "07:00", vec![1]);
        assert_eq!(jatuh_tempo(&p, tgl(4), jam(7, 0), 1), Some(tgl(4)));
        p.aktif = false;
        assert_eq!(jatuh_tempo(&p, tgl(4), jam(7, 0), 1), None);
        assert_eq!(
            jatuh_tempo(&preset("7", "08:00", vec![1]), tgl(4), jam(7, 0), 1),
            None
        );
    }

    #[test]
    fn jeda_percobaan_bertambah_lalu_berhenti_di_dua_menit() {
        assert_eq!(tunda_ms(1), 30_000);
        assert_eq!(tunda_ms(2), 60_000);
        assert_eq!(tunda_ms(5), TUNDA_MAKS_MS);
        assert_eq!(tunda_ms(100), TUNDA_MAKS_MS);
    }

    fn profil(api_key: &str) -> HashMap<String, ProfileAutomation> {
        HashMap::from([(
            "jatim::123".to_string(),
            ProfileAutomation {
                profile_id: "jatim".into(),
                username: "123".into(),
                bkd: Some(BkdContext {
                    api_key: api_key.into(),
                    ..Default::default()
                }),
                ..Default::default()
            },
        )])
    }

    #[test]
    fn kunci_lama_dari_halaman_tidak_menimpa_sesi_baru() {
        let sesi_awal = HashMap::from([(
            "jatim::123".to_string(),
            SesiBaru {
                lama: "lama".into(),
                baru: "baru".into(),
            },
        )]);
        for (dikirim, dipakai, masih_disimpan) in [
            ("lama", "baru", true),
            ("", "baru", true),
            ("baru", "baru", true),
            ("masuk-lagi", "masuk-lagi", false),
        ] {
            let mut sesi = sesi_awal.clone();
            let mut p = profil(dikirim);
            pakai_sesi_baru(&mut p, &mut sesi);
            assert_eq!(p["jatim::123"].bkd.as_ref().unwrap().api_key, dipakai);
            assert_eq!(sesi.contains_key("jatim::123"), masih_disimpan);
        }
    }

    fn mesin_uji(nama: &str) -> (AutomationManager, PathBuf) {
        let folder = std::env::temp_dir().join(format!("tetuko-uji-{nama}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        (AutomationManager::new(&folder), folder)
    }

    #[tokio::test]
    async fn sinkronisasi_membuang_akun_yang_dihapus_dan_berkasnya_tertutup() {
        let (mgr, folder) = mesin_uji("sinkron");
        mgr.merge_sync(AutomationStateFile {
            profiles: profil("a"),
            ..Default::default()
        })
        .await;
        let berkas = folder.join("native_automation.json");
        assert_eq!(
            AutomationManager::new(&folder)
                .state
                .read()
                .await
                .profiles
                .len(),
            1
        );
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let izin = std::fs::metadata(&berkas).unwrap().permissions().mode();
            assert_eq!(izin & 0o777, 0o600);
        }
        mgr.merge_sync(AutomationStateFile::default()).await;
        assert!(mgr.state.read().await.profiles.is_empty());
        let _ = std::fs::remove_dir_all(folder);
    }

    #[tokio::test]
    async fn tanpa_akun_atau_langganan_habis_jadwal_ditolak() {
        let (mgr, folder) = mesin_uji("izin");
        let mut p = ProfileAutomation::default();
        assert!(izin_langganan(&mgr, &p).await.is_err());
        p.peran = "admin".into();
        assert!(izin_langganan(&mgr, &p).await.is_ok());

        p.peran = "user".into();
        p.akun = "Budi".into();
        let kini = Utc::now().timestamp_millis();
        mgr.state.write().await.runtime.langganan.insert(
            "budi".into(),
            Bukti {
                gratis: false,
                berakhir_ms: kini + 60_000,
                diperiksa_ms: kini,
            },
        );
        assert!(izin_langganan(&mgr, &p).await.is_ok());
        let _ = std::fs::remove_dir_all(folder);
    }

    /// Server presensi tiruan: mencatat semua permintaan dan menjawab seperti server asli.
    #[derive(Default)]
    struct ServerTiruan {
        permintaan: Mutex<Vec<Value>>,
        kunci_sah: String,
        /// Jumlah pengiriman presensi yang ditolak sebelum diterima.
        tolak: Mutex<u32>,
        /// Presensi tercatat, tetapi balasannya kosong.
        balasan_hilang: bool,
        tercatat: Mutex<Vec<Value>>,
    }

    impl ServerTiruan {
        fn jawab(&self, badan: Value) -> Value {
            kunci(&self.permintaan).push(badan.clone());
            let param = &badan["param"];
            if badan["object"] == "login" {
                return if param["password"] == "rahasia" {
                    json!({"result": {"api_key": self.kunci_sah}})
                } else {
                    json!({"error": {"code": 401, "message": "Kata sandi salah"}})
                };
            }
            if param["api_key"] != self.kunci_sah.as_str() {
                return json!({"error": {"code": -32604, "message": "Invalid token"}});
            }
            if badan["object"] == "history_absen" {
                return json!({"result": kunci(&self.tercatat).clone()});
            }
            let mut tolak = kunci(&self.tolak);
            if *tolak > 0 {
                *tolak -= 1;
                return json!({"result": {"absen": false, "message": "Server sibuk"}});
            }
            kunci(&self.tercatat).push(json!({"checktype": param["checktype"]}));
            if self.balasan_hilang {
                json!({"result": null})
            } else {
                json!({"result": {"absen": true, "message": "Tercatat"}})
            }
        }

        fn kiriman(&self, objek: &str) -> Vec<Value> {
            kunci(&self.permintaan)
                .iter()
                .filter(|p| p["object"] == objek)
                .map(|p| p["param"].clone())
                .collect()
        }
    }

    async fn nyalakan(server: ServerTiruan) -> (Arc<ServerTiruan>, String) {
        let server = Arc::new(server);
        let isi = server.clone();
        let rute = axum::Router::new().route(
            "/service",
            axum::routing::post(move |axum::Json(badan): axum::Json<Value>| {
                let isi = isi.clone();
                async move { axum::Json(isi.jawab(badan)) }
            }),
        );
        let soket = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let alamat = format!("http://{}/service", soket.local_addr().unwrap());
        tokio::spawn(async move { axum::serve(soket, rute).await });
        (server, alamat)
    }

    fn setel_jam(mgr: &AutomationManager, wib: &str) {
        let waktu = DateTime::parse_from_rfc3339(&format!("{wib}+07:00")).unwrap();
        mgr.selisih_ms.store(
            waktu.timestamp_millis() - Utc::now().timestamp_millis(),
            Ordering::Relaxed,
        );
    }

    /// Senin sampai Jumat: datang 07.00–07.30 di titik A, pulang 15.30–16.00 di titik B.
    async fn pasang_jadwal(mgr: &AutomationManager, gateway: &str, api_key: &str, peran: &str) {
        let buat = |id: &str, tipe: &str, mulai: &str, selesai: &str, titik: &str, kode: &str| {
            UnifiedPreset {
                id: id.into(),
                nama: id.into(),
                tipe: tipe.into(),
                lokasi_ids: vec![titik.into()],
                workcode_id: kode.into(),
                jam_mulai: mulai.into(),
                jam_selesai: selesai.into(),
                hari_aktif: vec![1, 2, 3, 4, 5],
                aktif: true,
            }
        };
        let titik = |id: &str, latitude: f64, longitude: f64| LocationPoint {
            id: id.into(),
            latitude,
            longitude,
        };
        let akun = ProfileAutomation {
            profile_id: "jatim".into(),
            gateway_url: gateway.into(),
            scheduler_enabled: true,
            username: "1987".into(),
            akun: "budi".into(),
            peran: peran.into(),
            sandi: "rahasia".into(),
            bkd: Some(BkdContext {
                api_key: api_key.into(),
                imei: "imei-1".into(),
                last_latlong: String::new(),
            }),
            unified_presets: vec![
                buat("masuk", "datang", "07:00", "07:30", "a", "11"),
                buat("pulang", "pulang", "15:30", "16:00", "b", "12"),
            ],
            locations: vec![titik("a", -7.5, 112.25), titik("b", -7.75, 111.5)],
        };
        mgr.merge_sync(AutomationStateFile {
            // Kunci ganda dari versi lama tidak boleh membuat presensi terkirim dua kali.
            profiles: HashMap::from([
                ("jatim::1987".to_string(), akun.clone()),
                ("jatim".to_string(), akun),
            ]),
            ..Default::default()
        })
        .await;
    }

    #[tokio::test]
    async fn jadwal_menembak_server_sesuai_isi_preset() {
        let (server, gateway) = nyalakan(ServerTiruan {
            kunci_sah: "sah".into(),
            ..Default::default()
        })
        .await;
        let (mgr, folder) = mesin_uji("jadwal");
        pasang_jadwal(&mgr, &gateway, "sah", "admin").await;

        // Sebelum jamnya dan di hari libur: tidak ada permintaan sama sekali.
        for waktu in ["2027-01-04T06:59:00", "2027-01-03T07:30:00"] {
            setel_jam(&mgr, waktu);
            tick(&mgr).await;
        }
        assert!(kunci(&server.permintaan).is_empty());

        // Senin pagi: satu presensi datang, walaupun mesinnya berdetak berkali-kali.
        setel_jam(&mgr, "2027-01-04T07:30:00");
        for _ in 0..3 {
            tick(&mgr).await;
        }
        let kiriman = server.kiriman("absen");
        assert_eq!(kiriman.len(), 1);
        assert_eq!(kiriman[0]["checktype"], 1);
        assert_eq!(kiriman[0]["work_code"], "11");
        assert_eq!(kiriman[0]["last_latlong"], "-7.5,112.25");
        assert_eq!(kiriman[0]["imei"], "imei-1");
        assert_eq!(kiriman[0]["api_key"], "sah");

        // Sore harinya: presensi pulang dengan titik dan kode kerjanya sendiri.
        setel_jam(&mgr, "2027-01-04T16:00:00");
        tick(&mgr).await;
        let kiriman = server.kiriman("absen");
        assert_eq!(kiriman.len(), 2);
        assert_eq!(kiriman[1]["checktype"], 2);
        assert_eq!(kiriman[1]["work_code"], "12");
        assert_eq!(kiriman[1]["last_latlong"], "-7.75,111.5");
        let _ = std::fs::remove_dir_all(folder);
    }

    #[tokio::test]
    async fn penolakan_server_dicoba_lagi_sampai_tercatat() {
        let (server, gateway) = nyalakan(ServerTiruan {
            kunci_sah: "sah".into(),
            tolak: Mutex::new(1),
            ..Default::default()
        })
        .await;
        let (mgr, folder) = mesin_uji("tolak");
        pasang_jadwal(&mgr, &gateway, "sah", "admin").await;
        setel_jam(&mgr, "2027-01-04T07:30:00");
        tick(&mgr).await;
        let catatan = |st: &AutomationStateFile| {
            st.runtime.execution_log["jatim::1987::2027-01-04"]["masuk"].clone()
        };
        let pertama = catatan(&*mgr.state.read().await);
        assert!(!pertama.berhasil);
        assert_eq!(pertama.pesan.as_deref(), Some("Server sibuk"));

        // Belum waktunya mencoba lagi, lalu sesudah jedanya lewat.
        tick(&mgr).await;
        assert_eq!(server.kiriman("absen").len(), 1);
        setel_jam(&mgr, "2027-01-04T07:30:45");
        tick(&mgr).await;
        assert_eq!(server.kiriman("absen").len(), 2);
        assert!(catatan(&*mgr.state.read().await).berhasil);
        let _ = std::fs::remove_dir_all(folder);
    }

    #[tokio::test]
    async fn sesi_habis_masuk_ulang_sendiri_lalu_presensi_terkirim() {
        let (server, gateway) = nyalakan(ServerTiruan {
            kunci_sah: "baru".into(),
            ..Default::default()
        })
        .await;
        let (mgr, folder) = mesin_uji("sesi");
        pasang_jadwal(&mgr, &gateway, "basi", "admin").await;
        setel_jam(&mgr, "2027-01-04T07:30:00");
        tick(&mgr).await;
        let masuk = server.kiriman("login");
        assert_eq!(masuk.len(), 1);
        assert_eq!(masuk[0]["email"], "1987");
        assert_eq!(masuk[0]["imei"], "imei-1");
        let kiriman = server.kiriman("absen");
        assert_eq!(kiriman.len(), 1);
        assert_eq!(kiriman[0]["api_key"], "baru");
        let _ = std::fs::remove_dir_all(folder);
    }

    #[tokio::test]
    async fn balasan_hilang_dipastikan_dari_riwayat_tanpa_kirim_ganda() {
        let (server, gateway) = nyalakan(ServerTiruan {
            kunci_sah: "sah".into(),
            balasan_hilang: true,
            ..Default::default()
        })
        .await;
        let (mgr, folder) = mesin_uji("hilang");
        pasang_jadwal(&mgr, &gateway, "sah", "admin").await;
        setel_jam(&mgr, "2027-01-04T07:30:00");
        tick(&mgr).await;
        tick(&mgr).await;
        assert_eq!(server.kiriman("absen").len(), 1);
        let st = mgr.state.read().await;
        assert!(st.runtime.execution_log["jatim::1987::2027-01-04"]["masuk"].berhasil);
        drop(st);
        let _ = std::fs::remove_dir_all(folder);
    }

    #[tokio::test]
    async fn gagal_sampai_jamnya_habis_dikabarkan_sekali() {
        let (server, gateway) = nyalakan(ServerTiruan {
            kunci_sah: "sah".into(),
            tolak: Mutex::new(99),
            ..Default::default()
        })
        .await;
        let (mgr, folder) = mesin_uji("habis");
        pasang_jadwal(&mgr, &gateway, "sah", "admin").await;
        setel_jam(&mgr, "2027-01-04T07:30:00");
        tick(&mgr).await;
        let ditutup = |st: &AutomationStateFile| {
            st.runtime.execution_log["jatim::1987::2027-01-04"]["masuk"].ditutup
        };
        assert!(!ditutup(&*mgr.state.read().await));
        setel_jam(&mgr, "2027-01-04T07:31:00");
        tick(&mgr).await;
        assert!(ditutup(&*mgr.state.read().await));
        // Sesudah jamnya habis tidak ada lagi yang dikirim.
        assert_eq!(server.kiriman("absen").len(), 1);
        let _ = std::fs::remove_dir_all(folder);
    }

    #[tokio::test]
    async fn server_lambat_tidak_menahan_akun_lain() {
        // Server ini menerima sambungan tetapi tidak pernah menjawab.
        let macet = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let alamat_macet = format!("http://{}/service", macet.local_addr().unwrap());
        let (server, gateway) = nyalakan(ServerTiruan {
            kunci_sah: "sah".into(),
            ..Default::default()
        })
        .await;
        let (mgr, folder) = mesin_uji("lambat");
        pasang_jadwal(&mgr, &gateway, "sah", "admin").await;
        {
            let mut st = mgr.state.write().await;
            let contoh = st.profiles["jatim"].clone();
            for n in 0..8 {
                let mut p = contoh.clone();
                p.username = format!("macet-{n}");
                p.gateway_url = alamat_macet.clone();
                st.profiles.insert(format!("jatim::macet-{n}"), p);
            }
        }
        setel_jam(&mgr, "2027-01-04T07:30:00");
        let _ = tokio::time::timeout(std::time::Duration::from_secs(5), tick(&mgr)).await;
        assert_eq!(server.kiriman("absen").len(), 1);
        drop(macet);
        let _ = std::fs::remove_dir_all(folder);
    }

    #[test]
    fn jam_acak_menyisakan_waktu_untuk_mencoba_lagi() {
        for n in 0..500 {
            let id = format!("p{n}");
            let t = waktu_acak(&id, "2027-01-04", "07:00", "07:30").unwrap();
            assert!(t <= parse_hhmm("07:20").unwrap());
        }
        // Nilai yang sama diuji di halaman, supaya jam yang ditampilkan sama dengan jam mesin.
        let contoh = [
            ("p1", "07:00", "07:30"),
            ("p2", "23:30", "00:30"),
            ("p3", "15:30", "15:33"),
        ];
        let hasil = contoh.map(|(id, a, b)| {
            waktu_acak(id, "2027-01-04", a, b)
                .unwrap()
                .format("%H:%M")
                .to_string()
        });
        assert_eq!(hasil, ["07:02", "23:55", "15:32"]);
    }

    #[tokio::test]
    async fn tanpa_langganan_tidak_ada_tembakan_ke_server() {
        let (server, gateway) = nyalakan(ServerTiruan {
            kunci_sah: "sah".into(),
            ..Default::default()
        })
        .await;
        let (mgr, folder) = mesin_uji("langganan");
        pasang_jadwal(&mgr, &gateway, "sah", "user").await;
        setel_jam(&mgr, "2027-01-04T07:30:00");
        tick(&mgr).await;
        assert!(kunci(&server.permintaan).is_empty());
        let _ = std::fs::remove_dir_all(folder);
    }
}
