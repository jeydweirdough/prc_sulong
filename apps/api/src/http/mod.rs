pub mod cookies;
pub mod csrf;
pub mod extract;
pub mod openapi;
pub mod pagination;
pub mod rate_limit;

use std::time::Duration;

use axum::{
    extract::DefaultBodyLimit,
    http::{header, HeaderName, HeaderValue, Request},
    middleware::{from_fn, from_fn_with_state},
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use tower_http::{
    request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer},
    set_header::SetResponseHeaderLayer,
    trace::TraceLayer,
};

use crate::{error::AppError, state::AppState};

const REQUEST_ID: HeaderName = HeaderName::from_static("x-request-id");

/// Learner + auth routes (relative to `/api/v1`).
fn api_router() -> Router<AppState> {
    Router::new()
        .merge(crate::auth::routes::router())
        .merge(crate::users::routes::router())
        .merge(crate::catalog::routes::router())
        .merge(crate::exams::routes::router())
        .merge(crate::attempts::routes::router())
        .merge(crate::gamification::routes::router())
        .merge(crate::learning::routes::router())
        .merge(crate::analytics::routes::router())
        .merge(crate::notifications::routes::router())
        .merge(crate::sync::routes::router())
}

/// Admin routes (relative to `/api/v1/admin`). Guarded as a whole by `require_admin`.
fn admin_router() -> Router<AppState> {
    Router::new()
        .merge(crate::analytics::admin::router())
        .merge(crate::analytics::reports::router())
        .merge(crate::users::admin::router())
        .merge(crate::catalog::admin::router())
        .merge(crate::questions::routes::router())
        .merge(crate::exams::admin::router())
        .merge(crate::attempts::admin::router())
        .merge(crate::gamification::admin::router())
        .merge(crate::notifications::admin::router())
        .merge(crate::audit::routes::router())
        .merge(crate::settings::routes::router())
}

async fn not_found() -> AppError {
    AppError::NotFound
}

async fn health() -> impl IntoResponse {
    Json(serde_json::json!({ "status": "ok" }))
}

pub fn build_router(state: AppState) -> Router {
    let admin =
        admin_router().route_layer(from_fn_with_state(state.clone(), extract::require_admin));
    let api = api_router().nest("/admin", admin).fallback(not_found);

    let security_headers = tower::ServiceBuilder::new()
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::REFERRER_POLICY,
            HeaderValue::from_static("no-referrer"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::CONTENT_SECURITY_POLICY,
            HeaderValue::from_static(
                "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
            ),
        ))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-store"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            HeaderName::from_static("cross-origin-resource-policy"),
            HeaderValue::from_static("same-origin"),
        ));
    let hsts = SetResponseHeaderLayer::if_not_present(
        header::STRICT_TRANSPORT_SECURITY,
        if state.config.cookie_secure {
            HeaderValue::from_static("max-age=31536000; includeSubDomains")
        } else {
            HeaderValue::from_static("max-age=0")
        },
    );

    let trace = TraceLayer::new_for_http().make_span_with(|req: &Request<_>| {
        let rid = req
            .headers()
            .get(&REQUEST_ID)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("-");
        tracing::info_span!("http", method = %req.method(), path = %req.uri().path(), request_id = %rid)
    });

    Router::new()
        .nest("/api/v1", api)
        .route("/api/openapi.json", get(openapi::serve))
        .route("/healthz", get(health))
        .fallback(not_found)
        .layer(from_fn(csrf::csrf_middleware))
        .layer(from_fn_with_state(
            state.clone(),
            extract::session_refresh_middleware,
        ))
        .layer(DefaultBodyLimit::max(state.config.max_body_bytes))
        .layer(tower_http::timeout::TimeoutLayer::with_status_code(
            axum::http::StatusCode::REQUEST_TIMEOUT,
            Duration::from_secs(30),
        ))
        .layer(security_headers)
        .layer(hsts)
        .layer(trace)
        .layer(PropagateRequestIdLayer::new(REQUEST_ID))
        .layer(SetRequestIdLayer::new(REQUEST_ID, MakeRequestUuid))
        .with_state(state)
}
