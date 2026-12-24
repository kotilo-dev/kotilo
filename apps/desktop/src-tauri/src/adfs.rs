//! `adfs://` asynchronous URI scheme protocol (Faz 3 spec §1, §5.13).
//!
//! Serves workspace files directly to the webview (`<img src>`, `<iframe src>`,
//! `<audio src>`, `<video src>`) without going through IPC/JSON. Addressed exactly like
//! every command — `(workspaceId, rel)` — but as a URL. On Windows a custom scheme is
//! exposed as `http://<scheme>.localhost/<path>`, on macOS and Linux as
//! `<scheme>://localhost/<path>` (see the doc comment on
//! `Builder::register_asynchronous_uri_scheme_protocol`); the frontend's `adfsUrl` helper
//! picks the form and appends `/<workspaceId>/<rel, percent-encoded per segment>`.
//!
//! A `Range: bytes=…` request gets a `206 Partial Content` answer with only that part of
//! the file read from disk. Media elements need this: WKWebView does not play a video
//! without it, and seeking needs it everywhere.
//!
//! Every request is handled on its own `std::thread` (spec §5.13: reading must not block
//! the calling/webview thread, especially for a large image/PDF/video), and any failure
//! — unknown workspace, `rel` escaping the root, missing file, a directory instead of a
//! file, an I/O error — collapses to a bare 404. The response never explains *why*, so a
//! script-enabled HTML preview probing the scheme learns nothing extra.

use std::path::Path;

use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Manager, Runtime, UriSchemeContext, UriSchemeResponder};

use crate::fsguard;
use crate::outside::OutsideGrants;
use crate::workspace::WorkspaceStore;

/// Spec §5.13, widened by review finding #9: every `adfs://` response gets this header,
/// not just `.html`/`.htm` ones — an image/PDF/etc. response never executes anything so
/// the CSP is harmless there, but sending it unconditionally means an `.html` file served
/// with a misdetected/absent extension (or reached some other way in the future) doesn't
/// silently lose the protection. Blocks a script-enabled HTML preview from using
/// `fetch`/`XHR`/form-post to reach anything outside this scheme's own files (it can
/// still load further `adfs` resources, e.g. its own images; both origin forms are listed).
const CSP: &str = "default-src http://adfs.localhost adfs://localhost data: 'unsafe-inline'; connect-src 'none'; form-action 'none'";

/// Largest body sent for one `Range` request. Media elements ask for `bytes=N-` (to the
/// end) and follow up as they play, so the cap keeps a long video out of memory. The
/// `Content-Range` header tells the client how much it actually got.
const MAX_RANGE_LEN: u64 = 4 * 1024 * 1024;

/// What a request's `Range` header asks for, against a file of a known length.
#[derive(Debug, PartialEq, Eq)]
enum ByteRange {
    /// No usable `Range` header: answer with the whole file (`200`).
    Full,
    /// Inclusive byte offsets, already clamped to the file and to [`MAX_RANGE_LEN`].
    Partial { start: u64, end: u64 },
    /// The range starts past the end of the file (`416`).
    Unsatisfiable,
}

/// Parses a single `bytes=a-b`, `bytes=a-` or `bytes=-n` range. A header in another unit,
/// with several ranges or with a malformed spec is ignored (RFC 9110 §14.2 lets a server
/// answer such a request with the full representation).
fn parse_range(value: Option<&str>, len: u64) -> ByteRange {
    let Some(spec) = value.and_then(|v| v.trim().strip_prefix("bytes=")) else {
        return ByteRange::Full;
    };
    if spec.contains(',') {
        return ByteRange::Full;
    }
    let Some((first, last)) = spec.trim().split_once('-') else {
        return ByteRange::Full;
    };
    let (start, end) = if first.is_empty() {
        // Suffix range: the last `n` bytes.
        let Ok(n) = last.parse::<u64>() else {
            return ByteRange::Full;
        };
        if n == 0 || len == 0 {
            return ByteRange::Unsatisfiable;
        }
        (len.saturating_sub(n), len - 1)
    } else {
        let Ok(start) = first.parse::<u64>() else {
            return ByteRange::Full;
        };
        let end = if last.is_empty() {
            u64::MAX
        } else {
            match last.parse::<u64>() {
                Ok(end) if end >= start => end,
                _ => return ByteRange::Full,
            }
        };
        if start >= len {
            return ByteRange::Unsatisfiable;
        }
        (start, end.min(len - 1))
    };
    ByteRange::Partial { start, end: end.min(start + MAX_RANGE_LEN - 1) }
}

/// Reads bytes `start..=end` of `path`.
fn read_range(path: &Path, start: u64, end: u64) -> std::io::Result<Vec<u8>> {
    use std::io::{Read, Seek, SeekFrom};
    let mut file = std::fs::File::open(path)?;
    file.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::new();
    file.take(end - start + 1).read_to_end(&mut bytes)?;
    Ok(bytes)
}

fn not_found() -> Response<Vec<u8>> {
    Response::builder()
        .status(StatusCode::NOT_FOUND)
        .body(Vec::new())
        .expect("a status-only response is always a valid http::Response")
}

/// Splits the request path (`/<workspaceId>/<rel segments...>`) into `(workspaceId,
/// rel)`, percent-decoding **each segment separately** (spec §5.13) so a `%2F` inside a
/// filename can never be mistaken for a `/` separator. `rel` is rejoined with `/`; an
/// empty/missing workspace id segment is rejected.
fn decode_request_path(path: &str) -> Option<(String, String)> {
    let mut segments = path.trim_start_matches('/').split('/');

    let workspace_id = percent_encoding::percent_decode_str(segments.next()?)
        .decode_utf8()
        .ok()?
        .into_owned();
    if workspace_id.is_empty() {
        return None;
    }

    let mut rel_parts = Vec::new();
    for segment in segments {
        let decoded = percent_encoding::percent_decode_str(segment)
            .decode_utf8()
            .ok()?;
        rel_parts.push(decoded.into_owned());
    }
    Some((workspace_id, rel_parts.join("/")))
}

/// Builds the `200 OK` response for a successfully-read file. Split out from [`handle`]
/// so the header set — in particular that [`CSP`] is unconditional, not just for
/// `.html`/`.htm` (review finding #9) — is directly unit testable without a full
/// `AppHandle`/`WorkspaceStore`.
fn success_response(bytes: Vec<u8>, mime: &str) -> Response<Vec<u8>> {
    let builder = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime)
        .header(header::CACHE_CONTROL, "no-cache")
        .header(header::ACCEPT_RANGES, "bytes")
        .header("Content-Security-Policy", CSP);
    builder.body(bytes).unwrap_or_else(|_| not_found())
}

/// `206 Partial Content` for bytes `start..=end` of a file of `len` bytes.
fn partial_response(bytes: Vec<u8>, mime: &str, start: u64, end: u64, len: u64) -> Response<Vec<u8>> {
    let builder = Response::builder()
        .status(StatusCode::PARTIAL_CONTENT)
        .header(header::CONTENT_TYPE, mime)
        .header(header::CACHE_CONTROL, "no-cache")
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{len}"))
        .header("Content-Security-Policy", CSP);
    builder.body(bytes).unwrap_or_else(|_| not_found())
}

/// `416 Range Not Satisfiable`, naming the real length so the client can retry.
fn unsatisfiable_response(len: u64) -> Response<Vec<u8>> {
    Response::builder()
        .status(StatusCode::RANGE_NOT_SATISFIABLE)
        .header(header::CONTENT_RANGE, format!("bytes */{len}"))
        .body(Vec::new())
        .unwrap_or_else(|_| not_found())
}

/// `Content-Type` for a served file: textual types get `; charset=utf-8` when the bytes are
/// valid UTF-8. Without it a page lacking `<meta charset>` is decoded with the system code page
/// (e.g. Windows-1254) and non-ASCII text (Turkish letters) turns into mojibake. Non-UTF-8 text
/// keeps the bare type so the page's own `<meta charset>` still decides.
fn content_type(mime: &str, bytes: &[u8]) -> String {
    let textual = mime.starts_with("text/")
        || matches!(mime, "application/javascript" | "application/json" | "application/xml" | "image/svg+xml");
    if textual && std::str::from_utf8(bytes).is_ok() {
        format!("{mime}; charset=utf-8")
    } else {
        mime.to_string()
    }
}

/// Stands in for the workspace id of a file outside every workspace (D-098); workspace ids are
/// UUIDs. Only files the user opened are served ([`OutsideGrants::resolve`]).
const OUTSIDE_ID: &str = "@outside";

/// The absolute path behind the segments after [`OUTSIDE_ID`]: `C:/x` as is, else under `/`.
fn outside_path(rel: &str) -> String {
    let drive = rel.as_bytes().get(1) == Some(&b':');
    if drive { rel.to_string() } else { format!("/{rel}") }
}

fn handle<R: Runtime>(app: &AppHandle<R>, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let Some((workspace_id, rel)) = decode_request_path(request.uri().path()) else {
        return not_found();
    };

    let target = if workspace_id == OUTSIDE_ID {
        let path = outside_path(&rel);
        app.state::<OutsideGrants>().resolve(&path).map(|(target, _)| target)
    } else {
        app.state::<WorkspaceStore>()
            .find_path(&workspace_id)
            .and_then(|root| fsguard::resolve(Path::new(&root), &rel))
    };
    let Ok(target) = target else {
        return not_found();
    };
    let Ok(meta) = std::fs::metadata(&target) else {
        return not_found();
    };
    if !meta.is_file() {
        return not_found();
    }
    let guessed = mime_guess::from_path(&target).first_or_octet_stream();

    let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok());
    match parse_range(range, meta.len()) {
        ByteRange::Full => {
            let Ok(bytes) = std::fs::read(&target) else {
                return not_found();
            };
            let mime = content_type(guessed.essence_str(), &bytes);
            success_response(bytes, &mime)
        }
        // A part of a text file may cut a UTF-8 sequence, so it keeps the bare type.
        ByteRange::Partial { start, end } => match read_range(&target, start, end) {
            // The file may have shrunk since `metadata`: name only the bytes actually read.
            Ok(bytes) if !bytes.is_empty() => {
                let end = (start + bytes.len() as u64 - 1).min(end);
                partial_response(bytes, guessed.essence_str(), start, end, meta.len())
            }
            _ => not_found(),
        },
        ByteRange::Unsatisfiable => unsatisfiable_response(meta.len()),
    }
}

/// The protocol handler passed to
/// [`tauri::Builder::register_asynchronous_uri_scheme_protocol`]. Hands the actual work
/// off to a fresh thread and responds from there, so the caller (the webview's IPC/net
/// thread) is never blocked on disk I/O.
pub fn handler<R: Runtime>(
    ctx: UriSchemeContext<'_, R>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let app = ctx.app_handle().clone();
    std::thread::spawn(move || {
        let response = handle(&app, &request);
        responder.respond(response);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_workspace_id_and_rel_segments() {
        let (ws, rel) = decode_request_path("/ws-1/src/a%20b.txt").unwrap();
        assert_eq!(ws, "ws-1");
        assert_eq!(rel, "src/a b.txt");
    }

    #[test]
    fn outside_paths_get_their_root_back() {
        let (id, rel) = decode_request_path("/%40outside/C%3A/Users/a/n.png").unwrap();
        assert_eq!((id.as_str(), outside_path(&rel).as_str()), (OUTSIDE_ID, "C:/Users/a/n.png"));
        assert_eq!(outside_path("home/a/n.png"), "/home/a/n.png");
    }

    #[test]
    fn decodes_percent_encoded_hash_and_turkish_chars() {
        let (ws, rel) = decode_request_path("/ws-1/%C4%9F%C3%BC%C5%9F%20%23.md").unwrap();
        assert_eq!(ws, "ws-1");
        assert_eq!(rel, "ğüş #.md");
    }

    #[test]
    fn root_file_has_empty_rel() {
        let (ws, rel) = decode_request_path("/ws-1/readme.md").unwrap();
        assert_eq!(ws, "ws-1");
        assert_eq!(rel, "readme.md");
    }

    #[test]
    fn missing_workspace_segment_is_none() {
        assert!(decode_request_path("/").is_none());
        assert!(decode_request_path("").is_none());
    }

    /// Review finding #9: the CSP header must be present on *every* response, not just
    /// `.html`/`.htm` ones — checked here for an image and a PDF mime type, neither of
    /// which the old code sent it for.
    #[test]
    fn csp_header_is_sent_for_non_html_mime_types() {
        for mime in ["image/png", "application/pdf", "text/plain"] {
            let response = success_response(b"bytes".to_vec(), mime);
            let csp = response
                .headers()
                .get("Content-Security-Policy")
                .and_then(|v| v.to_str().ok());
            assert_eq!(csp, Some(CSP), "missing/wrong CSP header for mime {mime}");
        }
    }

    #[test]
    fn utf8_text_gets_a_charset_others_stay_bare() {
        assert_eq!(content_type("text/html", "<p>Gelen fatura süreci ğış</p>".as_bytes()), "text/html; charset=utf-8");
        assert_eq!(content_type("image/svg+xml", b"<svg/>"), "image/svg+xml; charset=utf-8");
        // Windows-1254 "ş" (0xFE) is not valid UTF-8: the page's own <meta charset> decides.
        assert_eq!(content_type("text/html", b"<p>\xFE</p>"), "text/html");
        assert_eq!(content_type("image/png", b"\x89PNG"), "image/png");
    }

    #[test]
    fn range_header_forms() {
        use ByteRange::*;
        assert_eq!(parse_range(None, 100), Full);
        assert_eq!(parse_range(Some("bytes=0-9"), 100), Partial { start: 0, end: 9 });
        assert_eq!(parse_range(Some("bytes=90-"), 100), Partial { start: 90, end: 99 });
        assert_eq!(parse_range(Some("bytes=90-500"), 100), Partial { start: 90, end: 99 });
        assert_eq!(parse_range(Some("bytes=-10"), 100), Partial { start: 90, end: 99 });
        assert_eq!(parse_range(Some("bytes=-500"), 100), Partial { start: 0, end: 99 });
        assert_eq!(parse_range(Some("bytes=100-"), 100), Unsatisfiable);
        assert_eq!(parse_range(Some("bytes=0-"), 0), Unsatisfiable);
        assert_eq!(parse_range(Some("bytes=-0"), 100), Unsatisfiable);
        // Ignored: another unit, several ranges, malformed or reversed specs.
        for v in ["items=0-1", "bytes=0-1,5-6", "bytes=a-b", "bytes=9-1", "bytes=", "bytes=5"] {
            assert_eq!(parse_range(Some(v), 100), Full, "{v}");
        }
    }

    #[test]
    fn open_ended_range_is_capped() {
        let len = MAX_RANGE_LEN * 3;
        assert_eq!(
            parse_range(Some("bytes=10-"), len),
            ByteRange::Partial { start: 10, end: 10 + MAX_RANGE_LEN - 1 }
        );
    }

    #[test]
    fn reads_only_the_requested_bytes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("clip.mp4");
        std::fs::write(&path, b"0123456789").unwrap();
        assert_eq!(read_range(&path, 2, 5).unwrap(), b"2345");
        assert_eq!(read_range(&path, 8, 20).unwrap(), b"89");
    }

    #[test]
    fn partial_and_unsatisfiable_headers() {
        let response = partial_response(b"2345".to_vec(), "video/mp4", 2, 5, 10);
        assert_eq!(response.status(), StatusCode::PARTIAL_CONTENT);
        let get = |r: &Response<Vec<u8>>, h: &str| r.headers().get(h).and_then(|v| v.to_str().ok()).map(str::to_string);
        assert_eq!(get(&response, "content-range").as_deref(), Some("bytes 2-5/10"));
        assert_eq!(get(&response, "accept-ranges").as_deref(), Some("bytes"));
        assert_eq!(get(&response, "content-type").as_deref(), Some("video/mp4"));
        assert_eq!(get(&response, "Content-Security-Policy").as_deref(), Some(CSP));

        let response = unsatisfiable_response(10);
        assert_eq!(response.status(), StatusCode::RANGE_NOT_SATISFIABLE);
        assert_eq!(get(&response, "content-range").as_deref(), Some("bytes */10"));
    }

    #[test]
    fn full_response_advertises_ranges() {
        let response = success_response(b"x".to_vec(), "image/png");
        assert_eq!(response.headers().get(header::ACCEPT_RANGES).and_then(|v| v.to_str().ok()), Some("bytes"));
    }

    #[test]
    fn csp_header_is_still_sent_for_html() {
        let response = success_response(b"<html></html>".to_vec(), "text/html");
        assert_eq!(
            response
                .headers()
                .get("Content-Security-Policy")
                .and_then(|v| v.to_str().ok()),
            Some(CSP)
        );
    }
}
