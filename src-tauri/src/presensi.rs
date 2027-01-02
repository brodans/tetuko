//! Klien JSON-RPC ke server presensi untuk mesin preset.
//!
//! Server selalu membalas HTTP 200. Hasilnya ada di `result`, penolakannya di `error` atau
//! `result.absen = false`, jadi status HTTP saja tidak pernah berarti presensi tercatat.

use serde_json::{json, Value};

const VERSI_APLIKASI: u64 = 89;
const GATEWAY_BAWAAN: &str = "https://presensi.bkd.jatimprov.go.id/service";

#[derive(Debug, Clone, PartialEq)]
pub struct Galat {
    pub kode: Option<i64>,
    pub pesan: String,
}

impl Galat {
    fn baru(pesan: impl Into<String>) -> Self {
        Self {
            kode: None,
            pesan: pesan.into(),
        }
    }

    /// Kunci sesi ditolak server, jadi perlu masuk ulang.
    pub fn sesi_habis(&self) -> bool {
        let pesan = self.pesan.to_ascii_lowercase();
        matches!(self.kode, Some(-32604 | 401 | 403))
            || [
                "api_key",
                "api key",
                "apikey",
                "token",
                "sesi",
                "session",
                "unauthorized",
            ]
            .iter()
            .any(|kata| pesan.contains(kata))
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum HasilAbsen {
    Tercatat(String),
    Ditolak(String),
    /// Balasan kosong atau tidak dikenal: harus dipastikan lewat riwayat.
    TidakPasti,
}

/// Identitas yang wajib ikut di setiap permintaan.
#[derive(Debug, Clone, Default)]
pub struct Identitas {
    pub api_key: String,
    pub imei: String,
    pub lokasi: String,
}

fn teks(nilai: &Value) -> Option<String> {
    match nilai {
        Value::String(s) if !s.trim().is_empty() => Some(s.trim().to_string()),
        Value::Object(isi) => ["message", "error", "pesan"]
            .iter()
            .find_map(|k| isi.get(*k).and_then(teks)),
        _ => None,
    }
}

fn angka(nilai: &Value) -> Option<i64> {
    nilai
        .as_i64()
        .or_else(|| nilai.as_str().and_then(|s| s.trim().parse().ok()))
}

/// Ubah balasan mentah menjadi `result` atau galat yang bisa dibaca.
pub fn baca_balasan(status: u16, isi: &str) -> Result<Value, Galat> {
    let Ok(badan) = serde_json::from_str::<Value>(isi) else {
        return Err(Galat::baru(if (200..300).contains(&status) {
            "Balasan server tidak bisa dibaca.".to_string()
        } else {
            format!("Server sedang bermasalah (HTTP {status}).")
        }));
    };
    if let Some(galat) = badan.get("error").filter(|g| !g.is_null()) {
        return Err(Galat {
            kode: galat
                .get("code")
                .or_else(|| badan.get("errorCode"))
                .and_then(angka),
            pesan: teks(galat).unwrap_or_else(|| "Server menolak permintaan.".into()),
        });
    }
    if !(200..300).contains(&status) {
        return Err(Galat {
            kode: Some(i64::from(status)),
            pesan: teks(&badan)
                .unwrap_or_else(|| format!("Server sedang bermasalah (HTTP {status}).")),
        });
    }
    match badan {
        Value::Object(mut isi) if isi.contains_key("result") => {
            Ok(isi.remove("result").unwrap_or(Value::Null))
        }
        lain => Ok(lain),
    }
}

pub fn baca_absen(hasil: &Value) -> HasilAbsen {
    let pesan = teks(hasil);
    match hasil.get("absen") {
        Some(Value::Bool(true)) => {
            HasilAbsen::Tercatat(pesan.unwrap_or_else(|| "Presensi tercatat di server.".into()))
        }
        Some(Value::Bool(false)) => {
            HasilAbsen::Ditolak(pesan.unwrap_or_else(|| "Server menolak presensi ini.".into()))
        }
        _ => HasilAbsen::TidakPasti,
    }
}

/// Nilai `checktype` yang dikirim ke server, sama dengan `ABSEN_CHECK_TYPE` di presensiContract.ts.
pub fn kode_jenis(tipe: &str) -> i32 {
    match tipe {
        "pulang" => 2,
        "custom" | "siang" => 3,
        _ => 1,
    }
}

/// Apakah riwayat hari itu sudah memuat presensi jenis ini.
pub fn sudah_ada(riwayat: &Value, tipe: &str) -> bool {
    let baris = riwayat
        .as_array()
        .or_else(|| riwayat.get("result").and_then(Value::as_array))
        .or_else(|| riwayat.get("data").and_then(Value::as_array));
    let nama: &[&str] = match tipe {
        "pulang" => &["pulang", "keluar"],
        "custom" | "siang" => &["siang"],
        _ => &["datang", "masuk"],
    };
    let kode = kode_jenis(tipe).to_string();
    baris.into_iter().flatten().any(|b| {
        let jenis = ["checktype", "check_type", "jenis", "tipe_absen", "type"]
            .iter()
            .find_map(|k| b.get(*k))
            .map(|v| match v {
                Value::String(s) => s.trim().to_ascii_lowercase(),
                lain => lain.to_string(),
            })
            .unwrap_or_default();
        jenis == kode || nama.iter().any(|n| jenis.contains(n))
    })
}

fn galat_jaringan(e: &reqwest::Error) -> Galat {
    Galat::baru(if e.is_timeout() {
        "Server presensi tidak menjawab. Akan dicoba lagi."
    } else {
        "Server presensi tidak terjangkau. Periksa koneksi internet."
    })
}

async fn panggil(
    klien: &reqwest::Client,
    gateway: &str,
    objek: &str,
    param: Value,
) -> Result<Value, Galat> {
    let alamat = if gateway.trim().is_empty() {
        GATEWAY_BAWAAN
    } else {
        gateway
    };
    let balasan = klien
        .post(alamat)
        .header("Content-Type", "application/json; charset=UTF-8")
        .header("Accept", "application/json")
        .header("User-Agent", "okhttp/4.12.0")
        .json(&json!({
            "jsonrpc": 2,
            "method": "POST",
            "version": VERSI_APLIKASI,
            "object": objek,
            "param": param,
        }))
        .send()
        .await
        .map_err(|e| galat_jaringan(&e))?;
    let status = balasan.status().as_u16();
    let isi = balasan.text().await.map_err(|e| galat_jaringan(&e))?;
    baca_balasan(status, &isi)
}

pub async fn masuk(
    klien: &reqwest::Client,
    gateway: &str,
    nip: &str,
    sandi: &str,
    imei: &str,
) -> Result<String, Galat> {
    let hasil = panggil(
        klien,
        gateway,
        "login",
        json!({
            "email": nip, "password": sandi, "latlong": "0,0", "imei": imei,
            "api_key": "", "last_latlong": "",
        }),
    )
    .await?;
    hasil
        .get("api_key")
        .and_then(teks)
        .ok_or_else(|| Galat::baru("Server tidak memberi sesi. Masuk ulang lewat aplikasi."))
}

pub async fn riwayat(
    klien: &reqwest::Client,
    gateway: &str,
    identitas: &Identitas,
    tanggal: &str,
) -> Result<Value, Galat> {
    panggil(
        klien,
        gateway,
        "history_absen",
        json!({
            "tgl": tanggal, "page": 1, "limit": 50,
            "api_key": identitas.api_key, "last_latlong": identitas.lokasi, "imei": identitas.imei,
        }),
    )
    .await
}

pub async fn absen(
    klien: &reqwest::Client,
    gateway: &str,
    identitas: &Identitas,
    tipe: &str,
    workcode: &str,
) -> Result<HasilAbsen, Galat> {
    panggil(
        klien,
        gateway,
        "absen",
        json!({
            "checktype": kode_jenis(tipe), "work_code": workcode, "iswfh": 0, "ijin": 0,
            "keterangan": "", "type_ijin": 0, "mock": 0,
            "api_key": identitas.api_key, "last_latlong": identitas.lokasi, "imei": identitas.imei,
        }),
    )
    .await
    .map(|hasil| baca_absen(&hasil))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn penolakan_di_dalam_result_bukan_keberhasilan() {
        let hasil = baca_balasan(
            200,
            r#"{"jsonrpc":2,"result":{"absen":false,"message":"Di luar jam absen"}}"#,
        )
        .unwrap();
        assert_eq!(
            baca_absen(&hasil),
            HasilAbsen::Ditolak("Di luar jam absen".into())
        );
    }

    #[test]
    fn galat_berbentuk_objek_terbaca() {
        let galat =
            baca_balasan(200, r#"{"error":{"code":401,"message":"Invalid api_key"}}"#).unwrap_err();
        assert_eq!(galat.pesan, "Invalid api_key");
        assert!(galat.sesi_habis());
    }

    #[test]
    fn kredensial_atau_jam_yang_ditolak_bukan_sesi_habis() {
        assert!(!Galat::baru("Di luar jam absen").sesi_habis());
    }

    #[test]
    fn halaman_html_dan_result_kosong_tidak_dianggap_berhasil() {
        assert!(baca_balasan(200, "<html></html>").is_err());
        assert!(baca_balasan(502, "").is_err());
        let kosong = baca_balasan(200, r#"{"result":null}"#).unwrap();
        assert_eq!(baca_absen(&kosong), HasilAbsen::TidakPasti);
    }

    #[test]
    fn presensi_tercatat() {
        let hasil = baca_balasan(200, r#"{"result":{"absen":true,"id":7}}"#).unwrap();
        assert!(matches!(baca_absen(&hasil), HasilAbsen::Tercatat(_)));
    }

    #[test]
    fn jenis_presensi_sama_dengan_kontrak_server() {
        assert_eq!(["datang", "pulang", "custom"].map(kode_jenis), [1, 2, 3]);
    }

    #[test]
    fn riwayat_dibedakan_per_jenis() {
        let riwayat = json!([{ "checktype": "Datang" }, { "checktype": 3 }]);
        assert!(sudah_ada(&riwayat, "datang"));
        assert!(sudah_ada(&riwayat, "custom"));
        assert!(!sudah_ada(&riwayat, "pulang"));
        assert!(!sudah_ada(&Value::Null, "datang"));
    }
}
