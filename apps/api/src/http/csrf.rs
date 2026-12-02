//! Double-submit CSRF: every unsafe request must carry `X-CSRF-Token` equal to the `sulong_csrf`
//! cookie. Authenticated requests are additionally checked against the token bound to the session
//! (see `extract::CurrentUser`).

use axum::{
    extract::Request,
    http::{HeaderMap, Method},
    middleware::Next,
    response::{IntoResponse, Response},
};

use super::cookies::{get_cookie, CSRF_COOKIE, CSRF_HEADER};
use crate::{error::AppError, util::ct_eq};

pub fn is_unsafe(method: &Method) -> bool {
    !matches!(
        *method,
        Method::GET | Method::HEAD | Method::OPTIONS | Method::TRACE
    )
}

pub fn header_token(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(CSRF_HEADER)
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|v| !v.is_empty())
}

/// Pure check used by the middleware (and unit tests).
pub fn double_submit_ok(method: &Method, headers: &HeaderMap) -> bool {
    if !is_unsafe(method) {
        return true;
    }
    match (header_token(headers), get_cookie(headers, CSRF_COOKIE)) {
        (Some(h), Some(c)) => h.len() >= 16 && ct_eq(h, &c),
        _ => false,
    }
}

pub async fn csrf_middleware(req: Request, next: Next) -> Response {
    if !double_submit_ok(req.method(), req.headers()) {
        return AppError::Forbidden(
            "Your session security token is missing or out of date. Refresh and try again.".into(),
        )
        .into_response();
    }
    next.run(req).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::{header, HeaderValue};

    fn headers(cookie: Option<&str>, hdr: Option<&str>) -> HeaderMap {
        let mut h = HeaderMap::new();
        if let Some(c) = cookie {
            h.insert(
                header::COOKIE,
                HeaderValue::from_str(&format!("sulong_csrf={c}")).unwrap(),
            );
        }
        if let Some(v) = hdr {
            h.insert(CSRF_HEADER, HeaderValue::from_str(v).unwrap());
        }
        h
    }

    const T: &str = "0123456789abcdef0123456789abcdef";

    #[test]
    fn safe_methods_pass_without_token() {
        assert!(double_submit_ok(&Method::GET, &HeaderMap::new()));
        assert!(double_submit_ok(&Method::HEAD, &HeaderMap::new()));
    }

    #[test]
    fn unsafe_methods_need_matching_pair() {
        for m in [Method::POST, Method::PUT, Method::PATCH, Method::DELETE] {
            assert!(double_submit_ok(&m, &headers(Some(T), Some(T))));
            assert!(
                !double_submit_ok(&m, &headers(Some(T), None)),
                "missing header"
            );
            assert!(
                !double_submit_ok(&m, &headers(None, Some(T))),
                "missing cookie"
            );
            assert!(
                !double_submit_ok(
                    &m,
                    &headers(Some(T), Some("0123456789abcdef0123456789abcdeX"))
                ),
                "mismatch"
            );
        }
    }

    #[test]
    fn short_tokens_rejected() {
        assert!(!double_submit_ok(
            &Method::POST,
            &headers(Some("abc"), Some("abc"))
        ));
    }
}
