//! Request extractors: authenticated user, admin guard, client metadata, and JSON/query/path
//! wrappers whose rejections use the contract error shape.

use std::{
    net::SocketAddr,
    sync::{Arc, Mutex},
};

use axum::{
    extract::{
        rejection::{JsonRejection, PathRejection, QueryRejection},
        ConnectInfo, FromRequest, FromRequestParts, Request,
    },
    http::{header, request::Parts},
    middleware::Next,
    response::Response,
};
use chrono::{DateTime, Utc};
use serde::de::DeserializeOwned;
use sqlx::FromRow;
use uuid::Uuid;

use super::{
    cookies::{get_cookie, session_cookie, SESSION_COOKIE},
    csrf::{header_token, is_unsafe},
};
use crate::{
    error::AppError,
    state::AppState,
    util::{ct_eq, sha256_hex},
};

// ------------------------------------------------------------------ body/query/path wrappers

#[derive(FromRequest)]
#[from_request(via(axum::Json), rejection(AppError))]
pub struct JsonBody<T>(pub T);

impl From<JsonRejection> for AppError {
    fn from(r: JsonRejection) -> Self {
        AppError::validation(format!("Invalid request body: {}", r.body_text()))
    }
}

pub struct Query<T>(pub T);

impl<T, S> FromRequestParts<S> for Query<T>
where
    T: DeserializeOwned,
    S: Send + Sync,
{
    type Rejection = AppError;
    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        axum::extract::Query::<T>::from_request_parts(parts, state)
            .await
            .map(|q| Query(q.0))
            .map_err(|e: QueryRejection| {
                AppError::validation(format!("Invalid query: {}", e.body_text()))
            })
    }
}

pub struct Path<T>(pub T);

impl<T, S> FromRequestParts<S> for Path<T>
where
    T: DeserializeOwned + Send,
    S: Send + Sync,
{
    type Rejection = AppError;
    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        axum::extract::Path::<T>::from_request_parts(parts, state)
            .await
            .map(|p| Path(p.0))
            .map_err(|_: PathRejection| AppError::NotFound)
    }
}

// ------------------------------------------------------------------ client metadata

#[derive(Clone, Debug, Default)]
pub struct ClientMeta {
    pub ip: Option<String>,
    pub user_agent: Option<String>,
    pub request_id: Option<String>,
}

impl FromRequestParts<AppState> for ClientMeta {
    type Rejection = std::convert::Infallible;
    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let forwarded = if state.config.trust_proxy {
            parts
                .headers
                .get("x-forwarded-for")
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.split(',').next())
                .map(|v| v.trim().to_string())
                .filter(|v| !v.is_empty())
        } else {
            None
        };
        let ip = forwarded.or_else(|| {
            parts
                .extensions
                .get::<ConnectInfo<SocketAddr>>()
                .map(|c| c.0.ip().to_string())
        });
        Ok(ClientMeta {
            ip,
            user_agent: parts
                .headers
                .get(header::USER_AGENT)
                .and_then(|v| v.to_str().ok())
                .map(|s| s.chars().take(300).collect()),
            request_id: parts
                .headers
                .get("x-request-id")
                .and_then(|v| v.to_str().ok())
                .map(str::to_string),
        })
    }
}

// ------------------------------------------------------------------ authenticated user

#[derive(Clone, Debug)]
pub struct CurrentUser {
    pub id: Uuid,
    pub session_id: Uuid,
    pub email: String,
    pub display_name: String,
    pub role: String,
    pub email_verified: bool,
    pub setup_completed: bool,
    pub csrf_token: String,
}

impl CurrentUser {
    pub fn is_admin(&self) -> bool {
        self.role == "admin"
    }
}

#[derive(FromRow)]
struct SessionRow {
    session_id: Uuid,
    csrf_token: String,
    last_used_at: DateTime<Utc>,
    user_id: Uuid,
    email: String,
    display_name: String,
    role: String,
    status: String,
    email_verified: bool,
    setup_completed: bool,
}

/// Set by `session_refresh_middleware`; the extractor stores the token when it slides the expiry
/// so the middleware can re-issue the cookie with a fresh Max-Age.
#[derive(Clone, Default)]
pub struct SessionRefresh(pub Arc<Mutex<Option<String>>>);

pub async fn session_refresh_middleware(
    axum::extract::State(state): axum::extract::State<AppState>,
    mut req: Request,
    next: Next,
) -> Response {
    let slot = SessionRefresh::default();
    req.extensions_mut().insert(slot.clone());
    let mut res = next.run(req).await;
    let token = slot.0.lock().ok().and_then(|mut g| g.take());
    if let Some(token) = token {
        let already = res.headers().get_all(header::SET_COOKIE).iter().any(|v| {
            v.to_str()
                .map(|s| s.starts_with(SESSION_COOKIE))
                .unwrap_or(false)
        });
        if !already && res.status().is_success() {
            res.headers_mut().append(
                header::SET_COOKIE,
                session_cookie(
                    &token,
                    state.config.session_days,
                    state.config.cookie_secure,
                ),
            );
        }
    }
    res
}

/// Resolve the session cookie to a user. Returns Ok(None) when there is no valid session.
pub async fn load_session(
    state: &AppState,
    token: &str,
) -> Result<Option<(CurrentUser, bool)>, AppError> {
    let row: Option<SessionRow> = sqlx::query_as(
        "SELECT s.id AS session_id, s.csrf_token, s.last_used_at,
                u.id AS user_id, u.email, u.display_name, u.role, u.status,
                (u.email_verified_at IS NOT NULL) AS email_verified,
                COALESCE(p.setup_completed_at IS NOT NULL, false) AS setup_completed
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN learner_profiles p ON p.user_id = u.id
         WHERE s.token_hash = $1 AND s.expires_at > now()",
    )
    .bind(sha256_hex(token))
    .fetch_optional(&state.db)
    .await?;
    let Some(row) = row else { return Ok(None) };
    if row.status != "active" {
        return Ok(None);
    }
    // Sliding expiry, written at most once an hour per session.
    let mut slid = false;
    if Utc::now() - row.last_used_at > chrono::Duration::hours(1) {
        sqlx::query(
            "UPDATE sessions SET last_used_at = now(), expires_at = now() + make_interval(days => $2) WHERE id = $1",
        )
        .bind(row.session_id)
        .bind(state.config.session_days as i32)
        .execute(&state.db)
        .await?;
        sqlx::query("UPDATE users SET last_seen_at = now() WHERE id = $1")
            .bind(row.user_id)
            .execute(&state.db)
            .await?;
        slid = true;
    }
    Ok(Some((
        CurrentUser {
            id: row.user_id,
            session_id: row.session_id,
            email: row.email,
            display_name: row.display_name,
            role: row.role,
            email_verified: row.email_verified,
            setup_completed: row.setup_completed,
            csrf_token: row.csrf_token,
        },
        slid,
    )))
}

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        if let Some(u) = parts.extensions.get::<CurrentUser>() {
            return Ok(u.clone());
        }
        let token = get_cookie(&parts.headers, SESSION_COOKIE).ok_or(AppError::Unauthenticated)?;
        let (user, slid) = load_session(state, &token)
            .await?
            .ok_or(AppError::Unauthenticated)?;
        // Session-bound CSRF: the double-submit token must also be the one issued to this session.
        if is_unsafe(&parts.method) {
            let ok = header_token(&parts.headers)
                .map(|h| ct_eq(h, &user.csrf_token))
                .unwrap_or(false);
            if !ok {
                return Err(AppError::Forbidden(
                    "Your session security token is out of date. Refresh and try again.".into(),
                ));
            }
        }
        if slid {
            if let Some(slot) = parts.extensions.get::<SessionRefresh>() {
                if let Ok(mut g) = slot.0.lock() {
                    *g = Some(token);
                }
            }
        }
        parts.extensions.insert(user.clone());
        Ok(user)
    }
}

/// Optional user: never rejects.
pub struct MaybeUser(pub Option<CurrentUser>);

impl FromRequestParts<AppState> for MaybeUser {
    type Rejection = AppError;
    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        match CurrentUser::from_request_parts(parts, state).await {
            Ok(u) => Ok(MaybeUser(Some(u))),
            Err(AppError::Unauthenticated) => Ok(MaybeUser(None)),
            Err(AppError::Forbidden(_)) => Ok(MaybeUser(None)),
            Err(e) => Err(e),
        }
    }
}

/// Admin guard. Deny by default: anything other than role `admin` is 403.
#[derive(Clone, Debug)]
pub struct AdminUser(pub CurrentUser);

impl FromRequestParts<AppState> for AdminUser {
    type Rejection = AppError;
    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let user = CurrentUser::from_request_parts(parts, state).await?;
        if user.is_admin() {
            Ok(AdminUser(user))
        } else {
            Err(AppError::forbidden())
        }
    }
}

/// Middleware variant of the admin guard, applied to the whole `/admin` router so that a handler
/// that forgets the `AdminUser` extractor is still protected.
pub async fn require_admin(
    axum::extract::State(state): axum::extract::State<AppState>,
    req: Request,
    next: Next,
) -> Result<Response, AppError> {
    let (mut parts, body) = req.into_parts();
    let AdminUser(_) = AdminUser::from_request_parts(&mut parts, &state).await?;
    Ok(next.run(Request::from_parts(parts, body)).await)
}
