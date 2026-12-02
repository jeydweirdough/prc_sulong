use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::{FromRow, PgConnection, PgExecutor};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::AppResult;

pub async fn insert(
    conn: &mut PgConnection,
    user_id: Uuid,
    kind: &str,
    title: &str,
    body: &str,
    link: Option<&str>,
) -> AppResult<()> {
    sqlx::query("INSERT INTO notifications (id, user_id, kind, title, body, link) VALUES ($1, $2, $3, $4, $5, $6)")
        .bind(Uuid::now_v7())
        .bind(user_id)
        .bind(kind)
        .bind(title)
        .bind(body)
        .bind(link)
        .execute(conn)
        .await?;
    Ok(())
}

#[derive(Debug, Serialize, FromRow, ToSchema)]
pub struct NotificationDto {
    pub id: Uuid,
    pub kind: String,
    pub title: String,
    pub body: String,
    pub link: Option<String>,
    pub read: bool,
    pub created_at: DateTime<Utc>,
}

pub async fn list<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    cursor: (Option<DateTime<Utc>>, Option<Uuid>),
    limit: i64,
) -> AppResult<Vec<NotificationDto>> {
    Ok(sqlx::query_as(
        "SELECT id, kind, title, body, link, (read_at IS NOT NULL) AS read, created_at
         FROM notifications
         WHERE user_id = $1 AND ($2::timestamptz IS NULL OR (created_at, id) < ($2, $3))
         ORDER BY created_at DESC, id DESC
         LIMIT $4",
    )
    .bind(user_id)
    .bind(cursor.0)
    .bind(cursor.1)
    .bind(limit + 1)
    .fetch_all(db)
    .await?)
}

pub async fn mark_read<'e>(db: impl PgExecutor<'e>, user_id: Uuid, id: Uuid) -> AppResult<bool> {
    let r = sqlx::query("UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $1 AND user_id = $2")
        .bind(id)
        .bind(user_id)
        .execute(db)
        .await?;
    Ok(r.rows_affected() == 1)
}

#[derive(Debug, Serialize, FromRow, ToSchema)]
pub struct AnnouncementDto {
    pub id: Uuid,
    pub title: String,
    pub body: String,
    pub published_at: Option<DateTime<Utc>>,
}

pub async fn published_announcements<'e>(
    db: impl PgExecutor<'e>,
) -> AppResult<Vec<AnnouncementDto>> {
    Ok(sqlx::query_as(
        "SELECT id, title, body, published_at FROM announcements
         WHERE status = 'published' ORDER BY published_at DESC NULLS LAST, id DESC LIMIT 50",
    )
    .fetch_all(db)
    .await?)
}
