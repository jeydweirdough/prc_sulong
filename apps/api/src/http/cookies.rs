use axum::http::{header, HeaderMap, HeaderValue};

pub const SESSION_COOKIE: &str = "sulong_session";
pub const CSRF_COOKIE: &str = "sulong_csrf";
pub const CSRF_HEADER: &str = "x-csrf-token";

/// Read one cookie value from the request headers.
pub fn get_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(k, _)| *k == name)
        .map(|(_, v)| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

fn build(name: &str, value: &str, max_age: i64, http_only: bool, secure: bool) -> HeaderValue {
    let mut s = format!("{name}={value}; Path=/; Max-Age={max_age}; SameSite=Lax");
    if http_only {
        s.push_str("; HttpOnly");
    }
    if secure {
        s.push_str("; Secure");
    }
    HeaderValue::from_str(&s).expect("cookie header is ascii")
}

pub fn session_cookie(token: &str, days: i64, secure: bool) -> HeaderValue {
    build(SESSION_COOKIE, token, days * 86_400, true, secure)
}

pub fn clear_session_cookie(secure: bool) -> HeaderValue {
    build(SESSION_COOKIE, "", 0, true, secure)
}

/// CSRF cookie is readable by JS (double-submit pattern).
pub fn csrf_cookie(token: &str, days: i64, secure: bool) -> HeaderValue {
    build(CSRF_COOKIE, token, days * 86_400, false, secure)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_cookie_header() {
        let mut h = HeaderMap::new();
        h.insert(
            header::COOKIE,
            HeaderValue::from_static("a=1; sulong_csrf=abc; sulong_session=xyz"),
        );
        assert_eq!(get_cookie(&h, CSRF_COOKIE).as_deref(), Some("abc"));
        assert_eq!(get_cookie(&h, SESSION_COOKIE).as_deref(), Some("xyz"));
        assert_eq!(get_cookie(&h, "missing"), None);
    }

    #[test]
    fn session_cookie_flags() {
        let v = session_cookie("t", 30, true);
        let s = v.to_str().unwrap();
        assert!(s.contains("HttpOnly") && s.contains("Secure") && s.contains("SameSite=Lax"));
        let c = csrf_cookie("t", 30, false);
        assert!(!c.to_str().unwrap().contains("HttpOnly"));
    }
}
