use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use utoipa::{OpenApi, ToSchema};

use super::service::{self, UserDto};
use crate::{
    error::{AppError, AppResult, ErrorBody},
    http::{
        cookies::{
            clear_session_cookie, csrf_cookie, get_cookie, session_cookie, CSRF_COOKIE,
            SESSION_COOKIE,
        },
        csrf::header_token,
        extract::{ClientMeta, CurrentUser, JsonBody, MaybeUser},
    },
    state::AppState,
    util::random_token,
};

#[derive(OpenApi)]
#[openapi(
    paths(
        csrf,
        sign_up,
        sign_in,
        sign_out,
        me,
        verify_email,
        resend_verification,
        forgot_password,
        reset_password
    ),
    components(schemas(
        UserDto,
        UserEnvelope,
        CsrfResponse,
        SignUpBody,
        SignInBody,
        TokenBody,
        EmailBody,
        ResetBody
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/auth/csrf", get(csrf))
        .route("/auth/sign-up", post(sign_up))
        .route("/auth/sign-in", post(sign_in))
        .route("/auth/sign-out", post(sign_out))
        .route("/auth/me", get(me))
        .route("/auth/verify-email", post(verify_email))
        .route("/auth/resend-verification", post(resend_verification))
        .route("/auth/forgot-password", post(forgot_password))
        .route("/auth/reset-password", post(reset_password))
}

#[derive(Serialize, ToSchema)]
pub struct UserEnvelope {
    pub user: UserDto,
}

#[derive(Serialize, ToSchema)]
pub struct CsrfResponse {
    pub csrf_token: String,
}

#[derive(Deserialize, ToSchema)]
pub struct SignUpBody {
    pub email: String,
    /// Minimum 10 characters.
    pub password: String,
    pub display_name: String,
}

#[derive(Deserialize, ToSchema)]
pub struct SignInBody {
    pub email: String,
    pub password: String,
}

#[derive(Deserialize, ToSchema)]
pub struct TokenBody {
    pub token: String,
}

#[derive(Deserialize, ToSchema)]
pub struct EmailBody {
    pub email: String,
}

#[derive(Deserialize, ToSchema)]
pub struct ResetBody {
    pub token: String,
    pub password: String,
}

fn csrf_from(headers: &HeaderMap) -> AppResult<String> {
    // The CSRF middleware has already checked header == cookie for this unsafe request.
    header_token(headers)
        .map(str::to_string)
        .ok_or_else(AppError::forbidden)
}

fn with_session(
    state: &AppState,
    status: StatusCode,
    user: UserDto,
    token: &str,
    csrf: &str,
) -> Response {
    let mut res = (status, Json(UserEnvelope { user })).into_response();
    let h = res.headers_mut();
    h.append(
        header::SET_COOKIE,
        session_cookie(token, state.config.session_days, state.config.cookie_secure),
    );
    h.append(
        header::SET_COOKIE,
        csrf_cookie(csrf, state.config.session_days, state.config.cookie_secure),
    );
    res
}

/// Issue (or re-issue) the CSRF token. Signed-in users get the token bound to their session.
#[utoipa::path(get, path = "/api/v1/auth/csrf", tag = "auth", responses((status = 200, body = CsrfResponse)))]
async fn csrf(
    State(state): State<AppState>,
    headers: HeaderMap,
    MaybeUser(user): MaybeUser,
) -> Response {
    let token = match user {
        Some(u) => u.csrf_token,
        None => get_cookie(&headers, CSRF_COOKIE)
            .filter(|c| {
                c.len() >= 32
                    && c.len() <= 128
                    && c.chars()
                        .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
            })
            .unwrap_or_else(random_token),
    };
    let mut res = Json(CsrfResponse {
        csrf_token: token.clone(),
    })
    .into_response();
    res.headers_mut().append(
        header::SET_COOKIE,
        csrf_cookie(
            &token,
            state.config.session_days,
            state.config.cookie_secure,
        ),
    );
    res
}

#[utoipa::path(post, path = "/api/v1/auth/sign-up", tag = "auth", request_body = SignUpBody,
    responses((status = 201, body = UserEnvelope), (status = 409, body = ErrorBody), (status = 422, body = ErrorBody), (status = 429, body = ErrorBody)))]
async fn sign_up(
    State(state): State<AppState>,
    meta: ClientMeta,
    headers: HeaderMap,
    JsonBody(body): JsonBody<SignUpBody>,
) -> AppResult<Response> {
    let csrf = csrf_from(&headers)?;
    let (user, session) = service::sign_up(
        &state,
        &meta,
        &csrf,
        &body.email,
        &body.password,
        &body.display_name,
    )
    .await?;
    Ok(with_session(
        &state,
        StatusCode::CREATED,
        user,
        &session.token,
        &csrf,
    ))
}

#[utoipa::path(post, path = "/api/v1/auth/sign-in", tag = "auth", request_body = SignInBody,
    responses((status = 200, body = UserEnvelope), (status = 401, body = ErrorBody), (status = 429, body = ErrorBody)))]
async fn sign_in(
    State(state): State<AppState>,
    meta: ClientMeta,
    headers: HeaderMap,
    JsonBody(body): JsonBody<SignInBody>,
) -> AppResult<Response> {
    let csrf = csrf_from(&headers)?;
    let (user, session) =
        service::sign_in(&state, &meta, &csrf, &body.email, &body.password).await?;
    Ok(with_session(
        &state,
        StatusCode::OK,
        user,
        &session.token,
        &csrf,
    ))
}

#[utoipa::path(post, path = "/api/v1/auth/sign-out", tag = "auth", responses((status = 204)))]
async fn sign_out(State(state): State<AppState>, headers: HeaderMap) -> AppResult<Response> {
    service::sign_out(&state, get_cookie(&headers, SESSION_COOKIE).as_deref()).await?;
    let mut res = StatusCode::NO_CONTENT.into_response();
    res.headers_mut().append(
        header::SET_COOKIE,
        clear_session_cookie(state.config.cookie_secure),
    );
    Ok(res)
}

#[utoipa::path(get, path = "/api/v1/auth/me", tag = "auth",
    responses((status = 200, body = UserEnvelope), (status = 401, body = ErrorBody)))]
async fn me(user: CurrentUser) -> Json<UserEnvelope> {
    Json(UserEnvelope {
        user: (&user).into(),
    })
}

#[utoipa::path(post, path = "/api/v1/auth/verify-email", tag = "auth", request_body = TokenBody,
    responses((status = 200, body = UserEnvelope), (status = 422, body = ErrorBody)))]
async fn verify_email(
    State(state): State<AppState>,
    JsonBody(body): JsonBody<TokenBody>,
) -> AppResult<Json<UserEnvelope>> {
    let user = service::verify_email(&state, &body.token).await?;
    Ok(Json(UserEnvelope { user }))
}

#[utoipa::path(post, path = "/api/v1/auth/resend-verification", tag = "auth",
    responses((status = 204), (status = 429, body = ErrorBody)))]
async fn resend_verification(
    State(state): State<AppState>,
    meta: ClientMeta,
    user: CurrentUser,
) -> AppResult<StatusCode> {
    service::resend_verification(&state, &meta, &user).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/api/v1/auth/forgot-password", tag = "auth", request_body = EmailBody,
    responses((status = 204), (status = 429, body = ErrorBody)))]
async fn forgot_password(
    State(state): State<AppState>,
    meta: ClientMeta,
    JsonBody(body): JsonBody<EmailBody>,
) -> AppResult<StatusCode> {
    service::forgot_password(&state, &meta, &body.email).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/api/v1/auth/reset-password", tag = "auth", request_body = ResetBody,
    responses((status = 204), (status = 422, body = ErrorBody)))]
async fn reset_password(
    State(state): State<AppState>,
    JsonBody(body): JsonBody<ResetBody>,
) -> AppResult<StatusCode> {
    service::reset_password(&state, &body.token, &body.password).await?;
    Ok(StatusCode::NO_CONTENT)
}
