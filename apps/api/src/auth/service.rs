//! Authentication rules: sign-up/in/out, email verification, password reset, admin bootstrap.

use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;

use super::{password, repo};
use crate::{
    audit::service::{record, AuditEntry},
    error::{AppError, AppResult, FieldErrors},
    http::extract::{ClientMeta, CurrentUser},
    mailer::OutgoingEmail,
    state::AppState,
    util::{is_valid_email, random_token, sha256_hex},
};

const VERIFY_TTL_MIN: i32 = 60 * 24;
const RESET_TTL_MIN: i32 = 60;
const RESEND_COOLDOWN_SECS: i64 = 60;

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct UserDto {
    pub id: Uuid,
    pub email: String,
    pub display_name: String,
    /// `learner` | `admin`
    pub role: String,
    pub email_verified: bool,
    pub setup_completed: bool,
}

impl From<repo::UserRow> for UserDto {
    fn from(u: repo::UserRow) -> Self {
        Self {
            id: u.id,
            email: u.email,
            display_name: u.display_name,
            role: u.role,
            email_verified: u.email_verified,
            setup_completed: u.setup_completed,
        }
    }
}

impl From<&CurrentUser> for UserDto {
    fn from(u: &CurrentUser) -> Self {
        Self {
            id: u.id,
            email: u.email.clone(),
            display_name: u.display_name.clone(),
            role: u.role.clone(),
            email_verified: u.email_verified,
            setup_completed: u.setup_completed,
        }
    }
}

/// A freshly issued session; the route turns it into cookies.
pub struct IssuedSession {
    pub token: String,
}

pub fn normalize_email(email: &str) -> String {
    email.trim().to_lowercase()
}

fn rate_key(kind: &str, meta: &ClientMeta, email: &str) -> String {
    format!("{kind}:{}:{email}", meta.ip.as_deref().unwrap_or("-"))
}

fn check_rate(state: &AppState, kind: &str, meta: &ClientMeta, email: &str) -> AppResult<()> {
    if state.limiter.check(&rate_key(kind, meta, email)) {
        Ok(())
    } else {
        Err(AppError::RateLimited)
    }
}

async fn issue_session(
    state: &AppState,
    user_id: Uuid,
    csrf: &str,
    meta: &ClientMeta,
) -> AppResult<IssuedSession> {
    let token = random_token();
    repo::insert_session(
        &state.db,
        user_id,
        &sha256_hex(&token),
        csrf,
        state.config.session_days,
        meta.user_agent.as_deref(),
        meta.ip.as_deref(),
    )
    .await?;
    Ok(IssuedSession { token })
}

fn send_verification(state: &AppState, email: &str, token: &str) {
    let link = format!("{}/verify-email?token={token}", state.config.app_origin);
    state.mailer.send(OutgoingEmail {
        to: email.to_string(),
        subject: "Verify your Sulong email".into(),
        body: format!("Welcome to Sulong. Confirm your email with this link: {link}"),
        link: Some(link),
    });
}

pub async fn sign_up(
    state: &AppState,
    meta: &ClientMeta,
    csrf: &str,
    email: &str,
    password_plain: &str,
    display_name: &str,
) -> AppResult<(UserDto, IssuedSession)> {
    let email = normalize_email(email);
    let display_name = display_name.trim();
    let mut errs = FieldErrors::new();
    errs.check(
        is_valid_email(&email),
        "email",
        "Enter a valid email address.",
    );
    if let Some(m) = password::validate_new_password(password_plain) {
        errs.add("password", m);
    }
    errs.check(
        (1..=80).contains(&display_name.chars().count()),
        "display_name",
        "Enter a name of 1 to 80 characters.",
    );
    errs.finish()?;
    check_rate(state, "sign-up", meta, &email)?;

    if repo::user_by_email(&state.db, &email).await?.is_some() {
        return Err(AppError::Conflict(
            "This email cannot be used to sign up. Try signing in instead.".into(),
        ));
    }
    let hash = password::hash(password_plain.to_string()).await?;
    let verify_token = random_token();
    let mut tx = state.db.begin().await?;
    let user_id =
        match repo::insert_user(&mut tx, &email, display_name, &hash, "learner", false).await {
            Ok(id) => id,
            Err(AppError::Conflict(_)) => {
                return Err(AppError::Conflict(
                    "This email cannot be used to sign up. Try signing in instead.".into(),
                ))
            }
            Err(e) => return Err(e),
        };
    repo::insert_email_token(
        &mut *tx,
        user_id,
        "verify_email",
        &sha256_hex(&verify_token),
        VERIFY_TTL_MIN,
    )
    .await?;
    tx.commit().await?;
    send_verification(state, &email, &verify_token);

    let session = issue_session(state, user_id, csrf, meta).await?;
    let user = repo::user_by_id(&state.db, user_id)
        .await?
        .ok_or(AppError::NotFound)?;
    Ok((user.into(), session))
}

pub async fn sign_in(
    state: &AppState,
    meta: &ClientMeta,
    csrf: &str,
    email: &str,
    password_plain: &str,
) -> AppResult<(UserDto, IssuedSession)> {
    let email = normalize_email(email);
    check_rate(state, "sign-in", meta, &email)?;
    let user = repo::user_by_email(&state.db, &email).await?;
    let ok = password::verify(
        password_plain.to_string(),
        user.as_ref().map(|u| u.password_hash.clone()),
    )
    .await?;
    let user = match user {
        Some(u) if ok && u.status == "active" => u,
        _ => return Err(AppError::InvalidCredentials),
    };
    let session = issue_session(state, user.id, csrf, meta).await?;
    Ok((user.into(), session))
}

pub async fn sign_out(state: &AppState, token: Option<&str>) -> AppResult<()> {
    if let Some(t) = token {
        repo::delete_session_by_hash(&state.db, &sha256_hex(t)).await?;
    }
    Ok(())
}

pub async fn verify_email(state: &AppState, token: &str) -> AppResult<UserDto> {
    let mut tx = state.db.begin().await?;
    let user_id = repo::consume_email_token(&mut tx, "verify_email", &sha256_hex(token.trim()))
        .await?
        .ok_or_else(|| AppError::field("token", "This link is invalid or has expired."))?;
    sqlx::query("UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now() WHERE id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    let user = repo::user_by_id(&state.db, user_id)
        .await?
        .ok_or(AppError::NotFound)?;
    Ok(user.into())
}

pub async fn resend_verification(
    state: &AppState,
    meta: &ClientMeta,
    user: &CurrentUser,
) -> AppResult<()> {
    if user.email_verified {
        return Ok(());
    }
    check_rate(state, "resend", meta, &user.email)?;
    if let Some(last) = repo::last_email_token_at(&state.db, user.id, "verify_email").await? {
        if chrono::Utc::now() - last < chrono::Duration::seconds(RESEND_COOLDOWN_SECS) {
            return Err(AppError::RateLimited);
        }
    }
    let token = random_token();
    repo::insert_email_token(
        &state.db,
        user.id,
        "verify_email",
        &sha256_hex(&token),
        VERIFY_TTL_MIN,
    )
    .await?;
    send_verification(state, &user.email, &token);
    Ok(())
}

/// Always succeeds from the caller's point of view, so it never reveals whether an account exists.
pub async fn forgot_password(state: &AppState, meta: &ClientMeta, email: &str) -> AppResult<()> {
    let email = normalize_email(email);
    check_rate(state, "forgot", meta, &email)?;
    let Some(user) = repo::user_by_email(&state.db, &email).await? else {
        return Ok(());
    };
    if user.status != "active" {
        return Ok(());
    }
    if let Some(last) = repo::last_email_token_at(&state.db, user.id, "reset_password").await? {
        if chrono::Utc::now() - last < chrono::Duration::seconds(RESEND_COOLDOWN_SECS) {
            return Ok(());
        }
    }
    let token = create_reset_token(&state.db, user.id).await?;
    send_reset_email(state, &email, &token);
    Ok(())
}

/// Store a fresh single-use password-reset token for the user and return the plain token.
/// Shared by the public forgot-password flow and the admin "send password reset" action.
pub async fn create_reset_token<'e>(
    db: impl sqlx::PgExecutor<'e>,
    user_id: Uuid,
) -> AppResult<String> {
    let token = random_token();
    repo::insert_email_token(
        db,
        user_id,
        "reset_password",
        &sha256_hex(&token),
        RESET_TTL_MIN,
    )
    .await?;
    Ok(token)
}

/// Email the password-reset link for a token from `create_reset_token`.
pub fn send_reset_email(state: &AppState, email: &str, token: &str) {
    let link = format!("{}/reset-password?token={token}", state.config.app_origin);
    state.mailer.send(OutgoingEmail {
        to: email.to_string(),
        subject: "Reset your Sulong password".into(),
        body: format!("Use this link within 1 hour to choose a new password: {link}"),
        link: Some(link),
    });
}

/// Signed-in user changes their own password. Other sessions are signed out; the current one
/// stays valid.
pub async fn change_password(
    state: &AppState,
    meta: &ClientMeta,
    user: &CurrentUser,
    current_password: &str,
    new_password: &str,
) -> AppResult<()> {
    check_rate(state, "change-password", meta, &user.id.to_string())?;
    let row = repo::user_by_id(&state.db, user.id)
        .await?
        .ok_or(AppError::Unauthenticated)?;
    let current_ok =
        password::verify(current_password.to_string(), Some(row.password_hash)).await?;
    let mut errs = FieldErrors::new();
    errs.check(
        current_ok,
        "current_password",
        "That password is not correct.",
    );
    if let Some(m) = password::validate_new_password(new_password) {
        errs.add("new_password", m);
    } else if current_ok && new_password == current_password {
        errs.add(
            "new_password",
            "Choose a password different from your current one.",
        );
    }
    errs.finish()?;

    let hash = password::hash(new_password.to_string()).await?;
    let mut tx = state.db.begin().await?;
    sqlx::query("UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1")
        .bind(user.id)
        .bind(&hash)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM sessions WHERE user_id = $1 AND id <> $2")
        .bind(user.id)
        .bind(user.session_id)
        .execute(&mut *tx)
        .await?;
    record(
        &mut tx,
        meta,
        AuditEntry::new(user.id, "user.password_change", "user").entity(user.id),
    )
    .await?;
    tx.commit().await?;
    Ok(())
}

pub async fn reset_password(state: &AppState, token: &str, new_password: &str) -> AppResult<()> {
    if let Some(m) = password::validate_new_password(new_password) {
        return Err(AppError::field("password", m));
    }
    let hash = password::hash(new_password.to_string()).await?;
    let mut tx = state.db.begin().await?;
    let user_id = repo::consume_email_token(&mut tx, "reset_password", &sha256_hex(token.trim()))
        .await?
        .ok_or_else(|| AppError::field("token", "This link is invalid or has expired."))?;
    sqlx::query("UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1")
        .bind(user_id)
        .bind(&hash)
        .execute(&mut *tx)
        .await?;
    repo::delete_user_sessions(&mut *tx, user_id).await?;
    tx.commit().await?;
    Ok(())
}

/// Create the first administrator from BOOTSTRAP_ADMIN_* when no admin exists.
/// Create an administrator, or turn an existing account into one with a new password.
/// Used by `sulong-api create-admin` (run in the server terminal). Existing sessions of that
/// account are signed out. Returns true when a new account was created.
pub async fn upsert_admin(
    db: &sqlx::PgPool,
    email: &str,
    display_name: &str,
    password_plain: String,
) -> AppResult<bool> {
    let email = normalize_email(email);
    if !is_valid_email(&email) {
        return Err(AppError::validation("That email address is not valid."));
    }
    if let Some(msg) = password::validate_new_password(&password_plain) {
        return Err(AppError::validation(msg));
    }
    let hash = password::hash(password_plain).await?;
    let mut tx = db.begin().await?;
    let created = if let Some(existing) = repo::user_by_email(&mut *tx, &email).await? {
        sqlx::query(
            "UPDATE users SET role = 'admin', password_hash = $2,
                 email_verified_at = COALESCE(email_verified_at, now()), updated_at = now()
             WHERE id = $1",
        )
        .bind(existing.id)
        .bind(&hash)
        .execute(&mut *tx)
        .await?;
        repo::delete_user_sessions(&mut *tx, existing.id).await?;
        false
    } else {
        repo::insert_user(&mut tx, &email, display_name, &hash, "admin", true).await?;
        true
    };
    tx.commit().await?;
    tracing::info!(email = %email, created, "administrator account set by create-admin");
    Ok(created)
}

pub async fn bootstrap_admin(state: &AppState) -> AppResult<()> {
    let (Some(email), Some(pw)) = (
        state.config.bootstrap_admin_email.clone(),
        state.config.bootstrap_admin_password.clone(),
    ) else {
        return Ok(());
    };
    if repo::any_admin(&state.db).await? {
        return Ok(());
    }
    let email = normalize_email(&email);
    if !is_valid_email(&email) || password::validate_new_password(&pw).is_some() {
        return Err(AppError::validation(
            "BOOTSTRAP_ADMIN_EMAIL must be valid and BOOTSTRAP_ADMIN_PASSWORD at least 10 characters",
        ));
    }
    let hash = password::hash(pw).await?;
    let mut tx = state.db.begin().await?;
    if let Some(existing) = repo::user_by_email(&mut *tx, &email).await? {
        sqlx::query("UPDATE users SET role = 'admin', updated_at = now() WHERE id = $1")
            .bind(existing.id)
            .execute(&mut *tx)
            .await?;
    } else {
        repo::insert_user(&mut tx, &email, "Administrator", &hash, "admin", true).await?;
    }
    tx.commit().await?;
    tracing::info!(email = %email, "bootstrapped administrator account");
    Ok(())
}
