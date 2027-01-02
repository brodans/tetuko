use axum::{
    extract::{Query, Request, State},
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode},
    response::IntoResponse,
    routing::{any, get, post},
    Json, Router,
};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{net::SocketAddr, sync::Arc};
#[cfg(desktop)]
use tauri::Emitter;
use tauri::Manager;
#[cfg(desktop)]
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    WindowEvent,
};
#[cfg(desktop)]
use tauri_plugin_autostart::ManagerExt;
mod automation;
mod langganan;
mod presensi;
mod updater;
use tower_http::cors::{AllowHeaders, AllowOrigin, CorsLayer};

const PRESENSI_VERSION: u64 = 89;
const LOCAL_PORT: u16 = 14200;

fn default_gateway_url() -> String {
    std::env::var("PRESENSI_DEFAULT_GATEWAY_URL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "https://presensi.bkd.jatimprov.go.id/service".to_string())
}
fn default_ep_base_url() -> String {
    std::env::var("PRESENSI_DEFAULT_EP_BASE_URL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "https://presensi.bkd.jatimprov.go.id".to_string())
}
fn allowed_hosts() -> Vec<String> {
    let raw = std::env::var("PRESENSI_ALLOWED_HOSTS").unwrap_or_default();
    let mut hosts: Vec<String> = raw
        .split(',')
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .collect();
    if hosts.is_empty() {
        hosts = vec![
            "presensi.bkd.jatimprov.go.id".into(),
            "absen.madiunkab.go.id".into(),
            "presensimadiun.appdev.web.id".into(),
        ];
    }
    hosts
}
fn host_of(url: &str) -> Option<String> {
    reqwest::Url::parse(url)
        .ok()
        .and_then(|u| u.host_str().map(|h| h.to_ascii_lowercase()))
}
fn allowed_target(url: &str, allow_ep: bool) -> bool {
    let Some(host) = host_of(url) else {
        return false;
    };
    let ok = allowed_hosts().iter().any(|h| h == &host);
    if !ok {
        return false;
    }
    if allow_ep {
        return true;
    }
    url.contains("/service") || url.contains("absensApi") || url.ends_with("/service")
}

fn resolve_gateway(headers: &HeaderMap, param: &Value) -> String {
    if let Some(v) = headers.get("x-presensi-gateway") {
        if let Ok(s) = v.to_str() {
            if allowed_target(s, false) {
                return s.to_string();
            }
        }
    }
    if let Some(s) = param.get("gateway_url").and_then(|v| v.as_str()) {
        if allowed_target(s, false) {
            return s.to_string();
        }
    }
    default_gateway_url()
}

fn resolve_ep_base(headers: &HeaderMap, uri: &axum::http::Uri) -> String {
    if let Some(v) = headers.get("x-presensi-ep-base") {
        if let Ok(s) = v.to_str() {
            if allowed_target(s, true) {
                return s.trim_end_matches('/').to_string();
            }
        }
    }
    if let Some(q) = uri.query() {
        for pair in q.split('&') {
            let mut it = pair.splitn(2, '=');
            let k = it.next().unwrap_or("");
            let v = it.next().unwrap_or("");
            if k == "ep_base" {
                let decoded = urlencoding::decode(v)
                    .map(|s| s.into_owned())
                    .unwrap_or_else(|_| v.to_string());
                if allowed_target(&decoded, true) {
                    return decoded.trim_end_matches('/').to_string();
                }
            }
        }
    }
    default_ep_base_url()
}

#[derive(Clone)]
struct AppState {
    client: reqwest::Client,
}

#[derive(Deserialize)]
struct RpcIn {
    object: String,
    #[serde(default)]
    param: Value,
}

#[derive(Serialize)]
struct RpcEnvelope {
    jsonrpc: u8,
    method: &'static str,
    version: u64,
    object: String,
    param: Value,
}

async fn rpc_handler(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(input): Json<RpcIn>,
) -> impl IntoResponse {
    let mut param = match input.param {
        Value::Object(m) => Value::Object(m),
        _ => json!({}),
    };
    let gateway = resolve_gateway(&headers, &param);
    if let Value::Object(ref mut m) = param {
        m.remove("gateway_url");
        m.entry("api_key").or_insert(Value::String(String::new()));
        m.entry("last_latlong")
            .or_insert(Value::String(String::new()));
        m.entry("imei").or_insert(Value::String(String::new()));
    }

    let envelope = RpcEnvelope {
        jsonrpc: 2,
        method: "POST",
        version: PRESENSI_VERSION,
        object: input.object,
        param,
    };

    let upstream = state
        .client
        .post(&gateway)
        .header("Content-Type", "application/json; charset=UTF-8")
        .header("Accept", "application/json")
        .header("User-Agent", "okhttp/4.12.0")
        .json(&envelope)
        .send()
        .await;

    let resp = match upstream {
        Ok(r) => r,
        Err(e) => {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({"error": format!("Gagal menghubungi gateway: {}", e), "errorCode": 502, "huluStatus": 502})),
            )
                .into_response();
        }
    };

    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        // Coba parse JSON error, jika tidak bungkus
        let body: Value = serde_json::from_str(&text).unwrap_or_else(|_| json!({"error": text}));
        let hulu = status.as_u16();
        let mut obj = body.as_object().cloned().unwrap_or_default();
        obj.entry("huluStatus").or_insert(json!(hulu));
        return (
            StatusCode::from_u16(hulu).unwrap_or(StatusCode::BAD_GATEWAY),
            Json(Value::Object(obj)),
        )
            .into_response();
    }

    match serde_json::from_str::<Value>(&text) {
        Ok(v) => (StatusCode::OK, Json(v)).into_response(),
        Err(_) => (
            StatusCode::BAD_GATEWAY,
            Json(json!({"error": "Respons gateway bukan JSON", "huluStatus": 502})),
        )
            .into_response(),
    }
}

#[derive(Deserialize)]
struct UploadQuery {
    path: Option<String>,
}

async fn upload_handler(
    State(state): State<Arc<AppState>>,
    Query(q): Query<UploadQuery>,
    headers: HeaderMap,
    req: Request,
) -> impl IntoResponse {
    let uri = req.uri().clone();
    let method = req.method().clone();
    let path = q.path.unwrap_or_else(|| "/importfile".to_string());
    let upstream_url = if path.starts_with("http") {
        if allowed_target(&path, true) {
            path
        } else {
            return (
                StatusCode::FORBIDDEN,
                Json(json!({"error":"Target upload tidak diizinkan"})),
            )
                .into_response();
        }
    } else if path.starts_with('/') {
        let base = resolve_ep_base(&headers, &uri);
        format!("{}{}", base, path)
    } else {
        let base = resolve_ep_base(&headers, &uri);
        format!("{}/{}", base, path)
    };

    let body_bytes = match axum::body::to_bytes(req.into_body(), usize::MAX).await {
        Ok(b) => b,
        Err(e) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({"error": e.to_string()})),
            )
                .into_response()
        }
    };

    let mut rb = state.client.request(
        reqwest::Method::from_bytes(method.as_str().as_bytes()).unwrap_or(reqwest::Method::POST),
        upstream_url,
    );
    if let Some(ct) = headers.get("content-type") {
        rb = rb.header("content-type", ct.as_bytes());
    }
    rb = rb.header("Accept", "application/json");

    let resp = match rb.body(body_bytes).send().await {
        Ok(r) => r,
        Err(e) => {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({"error": e.to_string()})),
            )
                .into_response()
        }
    };
    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    let v: Value = serde_json::from_str(&text).unwrap_or_else(|_| json!({"error": text}));
    (
        StatusCode::from_u16(status.as_u16()).unwrap_or(StatusCode::BAD_GATEWAY),
        Json(v),
    )
        .into_response()
}

fn is_hop_by_hop(name: &str) -> bool {
    matches!(
        name,
        "connection"
            | "keep-alive"
            | "proxy-authenticate"
            | "proxy-authorization"
            | "te"
            | "trailers"
            | "transfer-encoding"
            | "upgrade"
            | "host"
            | "content-length"
    )
}

fn rewrite_location(loc: &str, ep_base: &str) -> String {
    let base = ep_base.trim_end_matches('/');
    let mut out = if let Some(stripped) = loc.strip_prefix(base) {
        let path = if stripped.is_empty() { "/" } else { stripped };
        format!("/ep{}", path)
    } else if loc.starts_with("http://") || loc.starts_with("https://") {
        if let Ok(parsed) = reqwest::Url::parse(loc) {
            if let Some(host) = parsed.host_str() {
                if allowed_hosts()
                    .iter()
                    .any(|h| h == &host.to_ascii_lowercase())
                {
                    let path = parsed.path();
                    let q = parsed
                        .query()
                        .map(|x| format!("?{}", x))
                        .unwrap_or_default();
                    let p = if path.is_empty() { "/" } else { path };
                    format!("/ep{}{}", p, q)
                } else {
                    loc.to_string()
                }
            } else {
                loc.to_string()
            }
        } else {
            loc.to_string()
        }
    } else if loc.starts_with('/') {
        format!("/ep{}", loc)
    } else {
        loc.to_string()
    };
    if out.starts_with("/ep") {
        out = out
            .replace("/index.php/", "/p/")
            .replace("/index.php", "/p");
    }
    out
}

async fn process_ep_proxy_resp(
    resp: reqwest::Response,
    ep_base: &str,
) -> (StatusCode, HeaderMap, axum::body::Bytes) {
    let status = StatusCode::from_u16(resp.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    let mut out_headers = HeaderMap::new();

    for (k, v) in resp.headers().iter() {
        let name_lc = k.as_str().to_ascii_lowercase();
        if is_hop_by_hop(&name_lc) {
            continue;
        }
        if name_lc == "set-cookie" {
            if let Ok(val_str) = v.to_str() {
                let mut filtered = val_str
                    .split(';')
                    .filter_map(|part| {
                        let t = part.trim();
                        let tl = t.to_ascii_lowercase();
                        if tl.starts_with("domain=")
                            || tl.starts_with("path=")
                            || tl == "secure"
                            || tl.starts_with("samesite=")
                        {
                            None
                        } else {
                            Some(t.to_string())
                        }
                    })
                    .collect::<Vec<_>>()
                    .join("; ");
                if !filtered.is_empty() {
                    filtered.push_str("; Path=/ep; SameSite=Lax");
                } else {
                    filtered = "Path=/ep; SameSite=Lax".to_string();
                }
                if let Ok(hv) = HeaderValue::from_str(&filtered) {
                    out_headers.append(HeaderName::from_static("set-cookie"), hv);
                } else if let Ok(hv) = HeaderValue::from_bytes(v.as_bytes()) {
                    out_headers.append(HeaderName::from_static("set-cookie"), hv);
                }
            }
            continue;
        }
        if name_lc == "location" {
            if let Ok(val_str) = v.to_str() {
                let rewritten = rewrite_location(val_str, ep_base);
                if let Ok(hv) = HeaderValue::from_str(&rewritten) {
                    out_headers.insert(HeaderName::from_static("location"), hv);
                }
            }
            continue;
        }
        if let (Ok(hn), Ok(hv)) = (
            HeaderName::from_bytes(k.as_ref()),
            HeaderValue::from_bytes(v.as_bytes()),
        ) {
            out_headers.insert(hn, hv);
        }
    }

    let bytes = resp.bytes().await.unwrap_or_default();
    (status, out_headers, bytes)
}

async fn ep_proxy(State(state): State<Arc<AppState>>, req: Request) -> impl IntoResponse {
    let headers_in = req.headers().clone();
    let uri = req.uri().clone();
    let method = req.method().clone();
    let ep_base = resolve_ep_base(&headers_in, &uri);

    let path_and_query = uri
        .path_and_query()
        .map(|x| x.as_str().to_string())
        .unwrap_or_else(|| "/ep/".to_string());

    let upstream_path = path_and_query
        .strip_prefix("/ep")
        .unwrap_or(&path_and_query)
        .to_string();
    let mut upstream_path = if upstream_path.is_empty() {
        "/".to_string()
    } else {
        upstream_path
    };
    // Normalisasi path: klien memakai /p/... sebagai path aman, upstream memakai /index.php/...
    if upstream_path.starts_with("/p/") || upstream_path == "/p" {
        upstream_path = upstream_path.replacen("/p", "/index.php", 1);
    }
    let upstream_url = format!("{}{}", ep_base, upstream_path);

    let body_bytes = axum::body::to_bytes(req.into_body(), usize::MAX)
        .await
        .unwrap_or_default();

    let method_req =
        reqwest::Method::from_bytes(method.as_str().as_bytes()).unwrap_or(reqwest::Method::GET);
    let mut rb = state.client.request(method_req.clone(), &upstream_url);

    for (name, value) in headers_in.iter() {
        let n = name.as_str().to_ascii_lowercase();
        if is_hop_by_hop(&n)
            || matches!(
                n.as_str(),
                "origin"
                    | "referer"
                    | "host"
                    | "cookie"
                    | "x-presensi-ep-base"
                    | "x-presensi-gateway"
            )
        {
            continue;
        }
        if let (Ok(hn), Ok(hv)) = (
            reqwest::header::HeaderName::from_bytes(name.as_ref()),
            reqwest::header::HeaderValue::from_bytes(value.as_bytes()),
        ) {
            rb = rb.header(hn, hv);
        }
    }

    rb = rb.header("Origin", &ep_base);
    rb = rb.header("Referer", format!("{}/", ep_base));

    if !body_bytes.is_empty() {
        rb = rb.body(body_bytes.clone());
    }

    let resp = match rb.send().await {
        Ok(r) => r,
        Err(e) => return (StatusCode::BAD_GATEWAY, format!("Proxy error: {}", e)).into_response(),
    };

    let (mut status, mut out_headers, mut bytes) = process_ep_proxy_resp(resp, &ep_base).await;

    // Deteksi Cloudflare challenge / WAF interstitial dari upstream presensi.
    // Proxy lokal (reqwest) tidak bisa mengeksekusi JS challenge.
    let is_cloudflare_challenge_resp =
        |status: StatusCode, out_headers: &HeaderMap, bytes: &[u8]| {
            let content_type_lc = out_headers
                .get(axum::http::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .unwrap_or("")
                .to_ascii_lowercase();
            let cf_mitigated = out_headers
                .get("cf-mitigated")
                .and_then(|v| v.to_str().ok())
                .unwrap_or("")
                .to_ascii_lowercase();
            let body_prefix =
                String::from_utf8_lossy(&bytes[..bytes.len().min(4096)]).to_ascii_lowercase();
            let challenged = status == StatusCode::FORBIDDEN
                || status == StatusCode::SERVICE_UNAVAILABLE
                || cf_mitigated.contains("challenge")
                || body_prefix.contains("just a moment")
                || body_prefix.contains("__cf_chl")
                || body_prefix.contains("cf-chl")
                || body_prefix.contains("challenges.cloudflare.com")
                || body_prefix.contains("enable javascript and cookies to continue");
            challenged
                && (content_type_lc.contains("text/html")
                    || body_prefix.contains("<!doctype html")
                    || body_prefix.contains("<html"))
        };

    if is_cloudflare_challenge_resp(status, &out_headers, &bytes) {
        let payload = serde_json::json!({
            "error": "Upstream presensi diblokir Cloudflare challenge (Just a moment). Proxy lokal tidak dapat melewati verifikasi JavaScript otomatis.",
            "code": "EP_CLOUDFLARE_CHALLENGE",
            "upstream_status": status.as_u16(),
            "hint": "Coba lagi beberapa saat, pastikan server presensi dapat diakses langsung, atau gunakan jaringan/IP yang diizinkan."
        });
        let body = serde_json::to_vec(&payload)
            .unwrap_or_else(|_| b"{\"error\":\"Cloudflare challenge\"}".to_vec());
        let mut h = HeaderMap::new();
        h.insert(
            axum::http::header::CONTENT_TYPE,
            HeaderValue::from_static("application/json; charset=utf-8"),
        );
        h.insert(
            HeaderName::from_static("x-tetuko-ep-challenge"),
            HeaderValue::from_static("1"),
        );
        return (StatusCode::BAD_GATEWAY, h, body).into_response();
    }

    (status, out_headers, bytes).into_response()
}

// (dihapus: proxy ke Node local API — aplikasi kini murni offline/proxy langsung ke server presensi)

#[derive(Deserialize)]
struct ProxyImageQuery {
    path: Option<String>,
    url: Option<String>,
    #[serde(rename = "use_base_url", alias = "useBaseUrl")]
    use_base_url: Option<String>,
}

async fn proxy_image_handler(
    State(state): State<Arc<AppState>>,
    Query(q): Query<ProxyImageQuery>,
    headers: HeaderMap,
) -> impl IntoResponse {
    let mut raw = q.url.or(q.path).unwrap_or_default().trim().to_string();
    let use_base_url = q
        .use_base_url
        .as_deref()
        .map(|v| v == "true" || v == "1")
        .unwrap_or(false);
    if raw.is_empty() {
        return (StatusCode::BAD_REQUEST, "path/url diperlukan").into_response();
    }
    if raw.starts_with("data:") {
        return (StatusCode::BAD_REQUEST, "data URL tidak didukung").into_response();
    }
    // Normalisasi: beberapa pemanggil mengirim "/http(s)://..." sebagai path
    if raw.starts_with("/http://") || raw.starts_with("/https://") {
        raw = raw.trim_start_matches('/').to_string();
    }

    let ep_base = resolve_ep_base(&headers, &axum::http::Uri::from_static("/ep/"));
    let jatim_ep = default_ep_base_url();
    let madiun_ep = std::env::var("PRESENSI_MADIUN_EP_BASE_URL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "https://presensimadiun.appdev.web.id".to_string());

    let mut candidates: Vec<String> = Vec::new();

    if raw.starts_with("http://") || raw.starts_with("https://") {
        if !allowed_target(&raw, true) {
            return (StatusCode::FORBIDDEN, "Target gambar tidak diizinkan").into_response();
        }
        candidates.push(raw.clone());
    } else {
        let clean_path = if raw.starts_with('/') {
            raw.clone()
        } else {
            format!("/{}", raw)
        };
        for base in [
            ep_base.trim_end_matches('/').to_string(),
            jatim_ep.trim_end_matches('/').to_string(),
            madiun_ep.trim_end_matches('/').to_string(),
        ] {
            if base.is_empty() {
                continue;
            }
            let u = format!("{}{}", base, clean_path);
            if !candidates.iter().any(|c| c == &u) {
                candidates.push(u);
            }
        }
    }

    let mut last_err: Option<String> = None;
    for url in candidates {
        match state
            .client
            .get(&url)
            .header("Accept", "image/avif,image/webp,image/apng,image/*,*/*;q=0.8")
            .header("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
            .send()
            .await
        {
            Ok(resp) => {
                let status = StatusCode::from_u16(resp.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
                let mut out_headers = HeaderMap::new();
                let ct_str = resp
                    .headers()
                    .get(reqwest::header::CONTENT_TYPE)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("application/octet-stream")
                    .to_string();
                if let Ok(hv) = HeaderValue::from_str(&ct_str) {
                    out_headers.insert(axum::http::header::CONTENT_TYPE, hv);
                } else {
                    out_headers.insert(axum::http::header::CONTENT_TYPE, HeaderValue::from_static("application/octet-stream"));
                }
                out_headers.insert(axum::http::header::CACHE_CONTROL, HeaderValue::from_static("public, max-age=3600"));
                match resp.bytes().await {
                    Ok(b) => {
                        if !status.is_success() || (ct_str.contains("text/html") && b.len() < 2048) {
                            last_err = Some(format!("bad response {} {}", status.as_u16(), ct_str));
                            continue;
                        }
                        return (status, out_headers, b).into_response();
                    }
                    Err(e) => { last_err = Some(format!("Gagal membaca gambar: {}", e)); }
                }
            }
            Err(e) => { last_err = Some(format!("Gagal memuat gambar: {}", e)); }
        }
    }
    (
        StatusCode::BAD_GATEWAY,
        last_err.unwrap_or_else(|| "Gagal memuat gambar".to_string()),
    )
        .into_response()
}

#[tauri::command]
async fn absensi_image_proxy(path: String, use_base_url: Option<bool>) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .danger_accept_invalid_certs(false)
        .build()
        .map_err(|e| format!("client: {}", e))?;

    let raw = path.trim().to_string();
    if raw.is_empty() {
        return Err("path kosong".to_string());
    }
    if raw.starts_with("data:") {
        return Err("data URL tidak didukung".to_string());
    }

    let ua = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
    let jatim_ep = default_ep_base_url();
    let madiun_ep = std::env::var("PRESENSI_MADIUN_EP_BASE_URL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "https://presensimadiun.appdev.web.id".to_string());

    let mut candidates: Vec<String> = Vec::new();
    if raw.starts_with("http://") || raw.starts_with("https://") {
        if !allowed_target(&raw, true) {
            return Err("Target gambar tidak diizinkan".to_string());
        }
        candidates.push(raw.clone());
    } else {
        let clean = if raw.starts_with('/') {
            raw.clone()
        } else {
            format!("/{}", raw)
        };
        for base in [jatim_ep, madiun_ep] {
            let u = format!("{}{}", base.trim_end_matches('/'), clean);
            if !candidates.contains(&u) {
                candidates.push(u);
            }
        }
    }

    let mut last_err: Option<String> = None;
    for url in candidates {
        let res = client
            .get(&url)
            .header(reqwest::header::USER_AGENT, ua)
            .header(
                reqwest::header::ACCEPT,
                "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            )
            .header(reqwest::header::REFERER, &url)
            .send()
            .await;
        let response = match res {
            Ok(r) => r,
            Err(e) => {
                last_err = Some(format!("Gagal memuat gambar: {}", e));
                continue;
            }
        };
        if !response.status().is_success() {
            last_err = Some(format!("Status HTTP: {}", response.status()));
            continue;
        }
        let mime = response
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("image/jpeg")
            .to_string();
        let bytes = match response.bytes().await {
            Ok(b) => b,
            Err(e) => {
                last_err = Some(e.to_string());
                continue;
            }
        };
        if mime.contains("text/html") && bytes.len() < 4096 {
            last_err = Some("Respon bukan gambar".to_string());
            continue;
        }
        let b64 = BASE64.encode(bytes);
        return Ok(format!("data:{};base64,{}", mime, b64));
    }

    Err(last_err.unwrap_or_else(|| "Gagal memuat gambar".to_string()))
}

#[derive(Deserialize)]
struct AbsensiLogQuery {
    unor: Option<String>,
    #[serde(rename = "dateStart", alias = "start")]
    date_start: Option<String>,
    #[serde(rename = "dateEnd", alias = "end")]
    date_end: Option<String>,
    nama: Option<String>,
    nip: Option<String>,
    page: Option<String>,
    size: Option<String>,
}

fn build_router(state: Arc<AppState>) -> Router {
    // Proxy lokal dipakai dari webview Tauri/dev dengan credentials (cookie sesi /ep).
    // Jangan gunakan wildcard origin/headers bersamaan dengan credentials (panic di tower-http 0.6.x).
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::mirror_request())
        .allow_methods(tower_http::cors::AllowMethods::mirror_request())
        .allow_headers(AllowHeaders::mirror_request())
        .allow_credentials(true);

    Router::new()
        .route(
            "/api/health",
            get(|| async { Json(json!({"ok": true, "app": "tetuko"})) }),
        )
        .route("/api/rpc", post(rpc_handler))
        .route("/api/upload", any(upload_handler))
        .route("/api/proxy-image", get(proxy_image_handler))
        .route("/ep", any(ep_proxy))
        .route("/ep/", any(ep_proxy))
        .route("/ep/{*rest}", any(ep_proxy))
        .layer(cors)
        .with_state(state)
}

async fn start_local_server() {
    let client = match reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .cookie_store(true)
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            eprintln!("[TETUKO] Gagal membuat HTTP client lokal: {}", e);
            return;
        }
    };

    let state = Arc::new(AppState { client });
    let addr = SocketAddr::from(([127, 0, 0, 1], LOCAL_PORT));
    match tokio::net::TcpListener::bind(addr).await {
        Ok(listener) => {
            eprintln!("Server lokal TETUKO aktif di http://{}", addr);
            if let Err(e) = axum::serve(listener, build_router(state)).await {
                eprintln!("Server lokal TETUKO berhenti: {}", e);
            }
        }
        Err(e) => {
            eprintln!("Gagal menjalankan server lokal TETUKO di {}: {}", addr, e);
            // Coba port alternatif (14201-14205) agar aplikasi tetap berfungsi jika 14200 terpakai
            for p in 14201u16..=14205u16 {
                let alt = SocketAddr::from(([127, 0, 0, 1], p));
                if let Ok(listener) = tokio::net::TcpListener::bind(alt).await {
                    eprintln!(
                        "Server lokal TETUKO berjalan di port alternatif http://{}",
                        alt
                    );
                    if let Err(err) = axum::serve(listener, build_router(state.clone())).await {
                        eprintln!("Server lokal TETUKO (alt) berhenti: {}", err);
                    }
                    return;
                }
            }
            eprintln!(
                "Tidak ada port lokal (14200-14205) yang dapat digunakan untuk proxy TETUKO."
            );
        }
    }
}

#[cfg(desktop)]
fn show_main_window(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        #[cfg(desktop)]
        let _ = w.unminimize();
        let _ = w.set_focus();
        #[cfg(desktop)]
        let _ = w.set_skip_taskbar(false);
    }
}

#[cfg(desktop)]
fn hide_main_window(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        // Sembunyikan ke tray agar proses automasi/notifikasi tetap berjalan di background (service Rust tetap aktif)
        let _ = w.hide();
        let _ = w.set_skip_taskbar(true);
    }
}

/// Sekali per sesi, beri tahu bahwa aplikasi masih berjalan setelah jendelanya ditutup.
#[cfg(desktop)]
fn notify_background_once(app: &tauri::AppHandle) {
    use std::sync::atomic::{AtomicBool, Ordering};
    use tauri_plugin_notification::NotificationExt;
    static SHOWN: AtomicBool = AtomicBool::new(false);
    if !SHOWN.swap(true, Ordering::Relaxed) {
        let _ = app
            .notification()
            .builder()
            .title("TETUKO tetap berjalan")
            .body("Jadwal otomatis tetap aktif. Buka lagi atau keluar lewat ikon tray.")
            .show();
    }
}

#[cfg(desktop)]
fn emit_tray_navigate(app: &tauri::AppHandle, target: &str) {
    show_main_window(app);
    let _ = app.emit(
        "tetuko://tray-navigate",
        serde_json::json!({ "target": target }),
    );
}

#[cfg(desktop)]
fn build_tray_menu(app: &tauri::AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let show_i = MenuItem::with_id(app, "show", "Buka TETUKO", true, None::<&str>)?;
    let hide_i = MenuItem::with_id(app, "hide", "Sembunyikan ke Tray", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;

    let absen_jatim = MenuItem::with_id(app, "nav:absen:jatim", "Absen Jatim", true, None::<&str>)?;
    let absen_madiun =
        MenuItem::with_id(app, "nav:absen:madiun", "Absen Madiun", true, None::<&str>)?;

    let submenu_quick =
        Submenu::with_items(app, "Aksi Cepat", true, &[&absen_jatim, &absen_madiun])?;

    let preset_otomasi =
        MenuItem::with_id(app, "nav:preset", "Preset Otomasi", true, None::<&str>)?;

    let sep2 = PredefinedMenuItem::separator(app)?;
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);
    let autostart_i = CheckMenuItem::with_id(
        app,
        "toggle-autostart",
        "Mulai Saat Komputer Menyala",
        true,
        autostart_enabled,
        None::<&str>,
    )?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let quit_i = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;

    Menu::with_items(
        app,
        &[
            &show_i,
            &hide_i,
            &sep1,
            &submenu_quick,
            &preset_otomasi,
            &sep2,
            &autostart_i,
            &sep3,
            &quit_i,
        ],
    )
}

#[cfg(desktop)]
fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let menu = build_tray_menu(app.handle())?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("TETUKO")
        .on_menu_event(|app, event| {
            let id = event.id.as_ref().to_string();
            match id.as_str() {
                "show" => show_main_window(app),
                "hide" => hide_main_window(app),
                "quit" => app.exit(0),
                "toggle-autostart" => {
                    let autostart = app.autolaunch();
                    let enabled = autostart.is_enabled().unwrap_or(false);
                    if enabled {
                        let _ = autostart.disable();
                    } else {
                        let _ = autostart.enable();
                    }
                    if let Ok(new_menu) = build_tray_menu(app) {
                        if let Some(tray) = app.tray_by_id("main-tray") {
                            let _ = tray.set_menu(Some(new_menu));
                        }
                    }
                    let _ = app.emit(
                        "tetuko://autostart-changed",
                        serde_json::json!({ "enabled": !enabled }),
                    );
                }
                "nav:absen:jatim" => emit_tray_navigate(app, "absen:jatim"),
                "nav:absen:madiun" => emit_tray_navigate(app, "absen:madiun"),

                "nav:preset" => emit_tray_navigate(app, "preset"),
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(w) = app.get_webview_window("main") {
                    let visible = w.is_visible().unwrap_or(false);
                    if visible {
                        hide_main_window(app);
                    } else {
                        show_main_window(app);
                    }
                }
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    let tray = builder.build(app)?;
    // Jaga tray tetap hidup selama aplikasi berjalan (keluar hanya via menu tray "Keluar")
    app.manage(tray);
    Ok(())
}

#[cfg(desktop)]
#[tauri::command]
fn get_autostart_enabled(app: tauri::AppHandle) -> Result<bool, String> {
    Ok(app.autolaunch().is_enabled().unwrap_or(false))
}

#[cfg(not(desktop))]
#[tauri::command]
fn get_autostart_enabled() -> Result<bool, String> {
    Ok(false)
}

#[cfg(desktop)]
#[tauri::command]
fn set_autostart_enabled(app: tauri::AppHandle, enabled: bool) -> Result<bool, String> {
    let autostart = app.autolaunch();
    if enabled {
        autostart.enable().map_err(|e| e.to_string())?;
    } else {
        autostart.disable().map_err(|e| e.to_string())?;
    }
    if let Ok(new_menu) = build_tray_menu(&app) {
        if let Some(tray) = app.tray_by_id("main-tray") {
            let _ = tray.set_menu(Some(new_menu));
        }
    }
    let _ = app.emit(
        "tetuko://autostart-changed",
        serde_json::json!({ "enabled": enabled }),
    );
    Ok(enabled)
}

#[cfg(not(desktop))]
#[tauri::command]
fn set_autostart_enabled(_enabled: bool) -> Result<bool, String> {
    Ok(false)
}

/// Dipanggil Android saat pustaka dimuat, sebelum kode lain. Tanpa ini pesan panic di awal hilang,
/// karena stderr baru diteruskan ke logcat setelah activity pertama dibuat.
#[cfg(target_os = "android")]
#[no_mangle]
pub extern "system" fn JNI_OnLoad(_vm: *mut std::ffi::c_void, _: *mut std::ffi::c_void) -> i32 {
    use std::ffi::{c_char, c_int, CString};
    #[link(name = "log")]
    extern "C" {
        fn __android_log_write(priority: c_int, tag: *const c_char, text: *const c_char) -> c_int;
    }
    const ERROR: c_int = 6;
    const JNI_VERSION_1_6: i32 = 0x0001_0006;
    std::panic::set_hook(Box::new(|info| {
        if let Ok(text) = CString::new(info.to_string()) {
            unsafe { __android_log_write(ERROR, c"TETUKO".as_ptr(), text.as_ptr()) };
        }
    }));
    JNI_VERSION_1_6
}

/// Dipanggil `TetukoForegroundService` tiap beberapa detik, juga saat layar aplikasi tidak pernah dibuka.
#[cfg(target_os = "android")]
#[no_mangle]
pub extern "system" fn Java_id_tetuko_app_TetukoForegroundService_detak<'a>(
    mut env: jni::JNIEnv<'a>,
    _layanan: jni::objects::JObject<'a>,
    folder: jni::objects::JString<'a>,
) -> jni::sys::jstring {
    let Ok(folder) = env.get_string(&folder).map(String::from) else {
        return std::ptr::null_mut();
    };
    // Panik tidak boleh menembus ke Java karena akan mematikan seluruh aplikasi.
    let kabar =
        std::panic::catch_unwind(|| automation::detak_layanan(std::path::Path::new(&folder)))
            .unwrap_or_else(|_| "[]".into());
    env.new_string(kabar)
        .map_or(std::ptr::null_mut(), |teks| teks.into_raw())
}

/// Tombol "Hentikan" di notifikasi.
#[cfg(target_os = "android")]
#[no_mangle]
pub extern "system" fn Java_id_tetuko_app_TetukoForegroundService_matikan<'a>(
    mut env: jni::JNIEnv<'a>,
    _layanan: jni::objects::JObject<'a>,
    folder: jni::objects::JString<'a>,
) {
    if let Ok(folder) = env.get_string(&folder).map(String::from) {
        automation::matikan_jadwal(std::path::Path::new(&folder));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default();

    // Harus paling awal: membuka TETUKO dua kali cukup menampilkan jendela yang sudah ada.
    // Dua proses berarti jadwal presensi otomatis berjalan dua kali.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if !args.iter().any(|a| a == "--minimized") {
                show_main_window(app);
            }
        }));
    }

    builder = builder
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init());

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ));
        // Ukuran dan letak jendela diingat. Tampil atau tersembunyi diatur sendiri oleh tray.
        use tauri_plugin_window_state::StateFlags;
        builder = builder.plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::all() & !StateFlags::VISIBLE)
                .build(),
        );
    }

    let builder = builder
        .invoke_handler(tauri::generate_handler![
            absensi_image_proxy,
            automation::automation_sync,
            automation::automation_get_state,
            automation::automation_set_scheduler,
            langganan::waktu_server,
            get_autostart_enabled,
            set_autostart_enabled,
            updater::update_target,
            updater::update_download,
            updater::update_install
        ])
        .manage(updater::UpdateState::default())
        .setup(|app| {
            let folder = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("tetuko"));
            let mgr = automation::mesin(&folder);
            app.manage(mgr.clone());
            automation::start_background(app.handle().clone(), mgr);
            tauri::async_runtime::spawn(async {
                start_local_server().await;
            });

            #[cfg(desktop)]
            {
                // System tray + background mode (tutup jendela => sembunyi ke tray, proses automasi tetap aktif di Rust)
                if let Err(e) = setup_tray(app) {
                    eprintln!("[TETUKO] Gagal membuat system tray: {}", e);
                }

                // Jika dijalankan dengan argumen --minimized (autostart), sembunyikan jendela utama ke tray
                let minimized = std::env::args().any(|a| a == "--minimized");
                if minimized {
                    hide_main_window(app.handle());
                }
            }

            Ok(())
        });

    #[cfg(desktop)]
    let builder = builder.on_window_event(|window, event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            // Tutup jendela = sembunyi ke tray (tidak mematikan proses/tray/automasi).
            // Keluar aplikasi hanya melalui menu tray "Keluar".
            let app = window.app_handle();
            hide_main_window(app);
            api.prevent_close();
            notify_background_once(app);
        }
    });

    builder
        .run(tauri::generate_context!())
        .expect("error while running TETUKO");
}
