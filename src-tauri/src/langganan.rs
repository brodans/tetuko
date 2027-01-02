//! Pemeriksaan langganan di sisi native.
//!
//! Mesin preset berjalan tanpa halaman, jadi ia memeriksa sendiri ke Firestore dan tidak percaya
//! pada status yang dikirim halaman. Waktunya diambil dari server, bukan dari jam perangkat.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;

const PROYEK: Option<&str> = option_env!("VITE_FIREBASE_PROJECT_ID");
const KUNCI: Option<&str> = option_env!("VITE_FIREBASE_API_KEY");
/// Tanpa internet, bukti terakhir hanya berlaku selama ini.
pub const MASA_BUKTI_MS: i64 = 72 * 3_600_000;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Bukti {
    #[serde(default)]
    pub gratis: bool,
    #[serde(default)]
    pub berakhir_ms: i64,
    /// Waktu server saat bukti ini diambil.
    #[serde(default)]
    pub diperiksa_ms: i64,
}

impl Bukti {
    pub fn aktif(&self, sekarang_ms: i64) -> bool {
        self.gratis || self.berakhir_ms > sekarang_ms
    }

    /// Masih boleh dipakai saat server tidak bisa dihubungi.
    pub fn berlaku_luring(&self, sekarang_ms: i64) -> bool {
        let umur = sekarang_ms - self.diperiksa_ms;
        self.aktif(sekarang_ms) && (-300_000..=MASA_BUKTI_MS).contains(&umur)
    }
}

/// Dokumen Firestore REST menjadi bukti. Dokumen tanpa masa aktif berarti belum berlangganan.
pub fn baca_dokumen(dokumen: &Value, diperiksa_ms: i64) -> Bukti {
    let isi = |nama: &str| dokumen.get("fields").and_then(|f| f.get(nama));
    Bukti {
        gratis: isi("gratis")
            .and_then(|v| v.get("booleanValue"))
            .and_then(Value::as_bool)
            .unwrap_or(false),
        berakhir_ms: isi("masaAkhir")
            .and_then(|v| v.get("stringValue").or_else(|| v.get("timestampValue")))
            .and_then(Value::as_str)
            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
            .map_or(0, |t| t.timestamp_millis()),
        diperiksa_ms,
    }
}

/// Waktu server dari header `Date`.
fn waktu_balasan(balasan: &reqwest::Response) -> Option<i64> {
    let teks = balasan
        .headers()
        .get(reqwest::header::DATE)?
        .to_str()
        .ok()?;
    DateTime::parse_from_rfc2822(teks)
        .ok()
        .map(|t| t.timestamp_millis())
}

/// Ambil bukti terbaru. `Err` berarti tidak bisa dipastikan, bukan berarti tidak berlangganan.
pub async fn periksa(klien: &reqwest::Client, akun: &str) -> Result<Bukti, String> {
    let (Some(proyek), Some(kunci)) = (
        PROYEK.filter(|s| !s.is_empty()),
        KUNCI.filter(|s| !s.is_empty()),
    ) else {
        return Err("Aplikasi ini dibangun tanpa alamat server langganan.".into());
    };
    let alamat = format!(
        "https://firestore.googleapis.com/v1/projects/{proyek}/databases/(default)/documents/tetuko_langganan/{}?key={kunci}",
        urlencoding::encode(akun)
    );
    let balasan = klien
        .get(alamat)
        .timeout(std::time::Duration::from_secs(20))
        .send()
        .await
        .map_err(|_| "Server langganan tidak terjangkau.".to_string())?;
    let waktu = waktu_balasan(&balasan).unwrap_or_else(|| Utc::now().timestamp_millis());
    match balasan.status().as_u16() {
        200 => balasan
            .json::<Value>()
            .await
            .map(|d| baca_dokumen(&d, waktu))
            .map_err(|_| "Balasan server langganan tidak bisa dibaca.".into()),
        404 => Ok(Bukti {
            diperiksa_ms: waktu,
            ..Default::default()
        }),
        kode => Err(format!(
            "Server langganan menolak pemeriksaan (HTTP {kode})."
        )),
    }
}

/// Waktu server dalam milidetik, untuk halaman. Jam perangkat bisa dimundurkan pengguna.
#[tauri::command]
pub async fn waktu_server() -> Result<i64, String> {
    let klien = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;
    let balasan = klien
        .head("https://firestore.googleapis.com/")
        .send()
        .await
        .map_err(|_| "Server waktu tidak terjangkau.".to_string())?;
    waktu_balasan(&balasan).ok_or_else(|| "Server tidak mengirim waktu.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const HARI: i64 = 86_400_000;

    #[test]
    fn dokumen_kosong_berarti_belum_berlangganan() {
        let bukti = baca_dokumen(&json!({}), 1_000);
        assert!(!bukti.aktif(1_000));
    }

    #[test]
    fn masa_aktif_dan_gratis_terbaca() {
        let dokumen = json!({"fields": {"masaAkhir": {"stringValue": "2027-02-01T00:00:00.000Z"}}});
        let bukti = baca_dokumen(&dokumen, 0);
        let akhir = bukti.berakhir_ms;
        assert!(bukti.aktif(akhir - 1));
        assert!(!bukti.aktif(akhir));
        let gratis = json!({"fields": {"gratis": {"booleanValue": true}}});
        assert!(baca_dokumen(&gratis, 0).aktif(i64::MAX));
    }

    #[test]
    fn bukti_luring_punya_batas_dan_tahan_jam_mundur() {
        let bukti = Bukti {
            gratis: false,
            berakhir_ms: 30 * HARI,
            diperiksa_ms: 10 * HARI,
        };
        assert!(bukti.berlaku_luring(11 * HARI));
        assert!(!bukti.berlaku_luring(14 * HARI));
        // Jam perangkat dimundurkan satu hari.
        assert!(!bukti.berlaku_luring(9 * HARI));
    }
}
