use chrono::{DateTime, Utc};
use sqlx::{FromRow, PgConnection, PgExecutor};
use uuid::Uuid;

use crate::error::AppResult;

#[derive(Debug, Clone, FromRow)]
pub struct UserRow {
    pub id: Uuid,
    pub email: String,
    pub display_name: String,
    pub password_hash: String,
    pub role: String,
    pub status: String,
    pub email_verified: bool,
    pub setup_completed: bool,
}

const USER_SELECT: &str = "
    SELECT u.id, u.email, u.display_name, u.password_hash, u.role, u.status,
           (u.email_verified_at IS NOT NULL) AS email_verified,
           COALESCE(p.setup_completed_at IS NOT NULL, false) AS setup_completed
    FROM users u LEFT JOIN learner_profiles p ON p.user_id = u.id";

pub async fn user_by_email<'e>(db: impl PgExecutor<'e>, email: &str) -> AppResult<Option<UserRow>> {
    let sql = format!("{USER_SELECT} WHERE u.email = $1");
    Ok(sqlx::query_as(&sql).bind(email).fetch_optional(db).await?)
}

pub async fn user_by_id<'e>(db: impl PgExecutor<'e>, id: Uuid) -> AppResult<Option<UserRow>> {
    let sql = format!("{USER_SELECT} WHERE u.id = $1");
    Ok(sqlx::query_as(&sql).bind(id).fetch_optional(db).await?)
}

pub async fn insert_user(
    conn: &mut PgConnection,
    email: &str,
    display_name: &str,
    password_hash: &str,
    role: &str,
    verified: bool,
) -> AppResult<Uuid> {
    let id = Uuid::now_v7();
    sqlx::query(
        "INSERT INTO users (id, email, display_name, password_hash, role, email_verified_at)
         VALUES ($1, $2, $3, $4, $5, CASE WHEN $6 THEN now() END)",
    )
    .bind(id)
    .bind(email)
    .bind(display_name)
    .bind(password_hash)
    .bind(role)
    .bind(verified)
    .execute(&mut *conn)
    .await?;
    sqlx::query("INSERT INTO learner_profiles (user_id) VALUES ($1)")
        .bind(id)
        .execute(&mut *conn)
        .await?;
    Ok(id)
}

pub async fn insert_session<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    token_hash: &str,
    csrf: &str,
    days: i64,
    ua: Option<&str>,
    ip: Option<&str>,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO sessions (id, user_id, token_hash, csrf_token, user_agent, ip, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(days => $7))",
    )
    .bind(Uuid::now_v7())
    .bind(user_id)
    .bind(token_hash)
    .bind(csrf)
    .bind(ua)
    .bind(ip)
    .bind(days as i32)
    .execute(db)
    .await?;
    Ok(())
}

pub async fn delete_session_by_hash<'e>(
    db: impl PgExecutor<'e>,
    token_hash: &str,
) -> AppResult<()> {
    sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
        .bind(token_hash)
        .execute(db)
        .await?;
    Ok(())
}

pub async fn delete_user_sessions<'e>(db: impl PgExecutor<'e>, user_id: Uuid) -> AppResult<()> {
    sqlx::query("DELETE FROM sessions WHERE user_id = $1")
        .bind(user_id)
        .execute(db)
        .await?;
    Ok(())
}

pub async fn insert_email_token<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    purpose: &str,
    token_hash: &str,
    ttl_minutes: i32,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO email_tokens (id, user_id, purpose, token_hash, expires_at)
         VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))",
    )
    .bind(Uuid::now_v7())
    .bind(user_id)
    .bind(purpose)
    .bind(token_hash)
    .bind(ttl_minutes)
    .execute(db)
    .await?;
    Ok(())
}

pub async fn last_email_token_at<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    purpose: &str,
) -> AppResult<Option<DateTime<Utc>>> {
    let row: Option<(DateTime<Utc>,)> = sqlx::query_as(
        "SELECT created_at FROM email_tokens WHERE user_id = $1 AND purpose = $2 ORDER BY created_at DESC LIMIT 1",
    )
    .bind(user_id)
    .bind(purpose)
    .fetch_optional(db)
    .await?;
    Ok(row.map(|r| r.0))
}

/// Atomically consume a valid token; returns its user.
pub async fn consume_email_token(
    conn: &mut PgConnection,
    purpose: &str,
    token_hash: &str,
) -> AppResult<Option<Uuid>> {
    let row: Option<(Uuid,)> = sqlx::query_as(
        "UPDATE email_tokens SET used_at = now()
         WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
         RETURNING user_id",
    )
    .bind(token_hash)
    .bind(purpose)
    .fetch_optional(conn)
    .await?;
    Ok(row.map(|r| r.0))
}

pub async fn any_admin<'e>(db: impl PgExecutor<'e>) -> AppResult<bool> {
    let row: (bool,) = sqlx::query_as("SELECT EXISTS (SELECT 1 FROM users WHERE role = 'admin')")
        .fetch_one(db)
        .await?;
    Ok(row.0)
}
