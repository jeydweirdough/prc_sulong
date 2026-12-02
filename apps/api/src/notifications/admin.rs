//! `/admin/announcements`: CRUD with publish and archive.

use axum::{
    extract::State,
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use utoipa::{IntoParams, OpenApi, ToSchema};
use uuid::Uuid;

use crate::{
    audit::service::{record, AuditEntry},
    error::{AppError, AppResult, ErrorBody, FieldErrors},
    http::{
        extract::{AdminUser, ClientMeta, JsonBody, Path, Query},
        pagination::{Page, PageParams},
    },
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(
        admin_list_announcements,
        admin_create_announcement,
        admin_get_announcement,
        admin_update_announcement,
        admin_delete_announcement,
        admin_publish_announcement,
        admin_archive_announcement
    ),
    components(schemas(AnnouncementDto, AnnouncementBody, ErrorBody))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/announcements",
            get(admin_list_announcements).post(admin_create_announcement),
        )
        .route(
            "/announcements/{id}",
            get(admin_get_announcement)
                .put(admin_update_announcement)
                .patch(admin_update_announcement)
                .delete(admin_delete_announcement),
        )
        .route(
            "/announcements/{id}/publish",
            post(admin_publish_announcement),
        )
        .route(
            "/announcements/{id}/archive",
            post(admin_archive_announcement),
        )
}

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct AnnouncementDto {
    pub id: Uuid,
    pub title: String,
    pub body: String,
    /// `draft` | `published` | `archived`
    pub status: String,
    pub published_at: Option<DateTime<Utc>>,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct AnnouncementBody {
    pub title: String,
    #[serde(default)]
    pub body: String,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct ListQuery {
    pub status: Option<String>,
    pub cursor: Option<String>,
    pub limit: Option<i64>,
}

const SELECT: &str =
    "SELECT id, title, body, status, published_at, created_by, created_at, updated_at FROM announcements";

fn validate(b: &AnnouncementBody) -> AppResult<()> {
    let mut e = FieldErrors::new();
    e.check(
        (1..=200).contains(&b.title.trim().chars().count()),
        "title",
        "Enter a title of 1 to 200 characters.",
    );
    e.check(
        b.body.chars().count() <= 10_000,
        "body",
        "Keep the body under 10,000 characters.",
    );
    e.finish()
}

async fn fetch(conn: &mut sqlx::PgConnection, id: Uuid) -> AppResult<AnnouncementDto> {
    sqlx::query_as::<_, AnnouncementDto>(&format!("{SELECT} WHERE id = $1 FOR UPDATE"))
        .bind(id)
        .fetch_optional(conn)
        .await?
        .ok_or(AppError::NotFound)
}

#[utoipa::path(get, path = "/api/v1/admin/announcements", tag = "admin", params(ListQuery),
    responses((status = 200, body = Page<AnnouncementDto>)))]
async fn admin_list_announcements(
    State(state): State<AppState>,
    _a: AdminUser,
    Query(q): Query<ListQuery>,
) -> AppResult<Json<Page<AnnouncementDto>>> {
    let p = PageParams {
        cursor: q.cursor,
        limit: q.limit,
    };
    let (c_at, c_id) = p.cursor_parts()?;
    let rows: Vec<AnnouncementDto> = sqlx::query_as(&format!(
        "{SELECT} WHERE ($1::text IS NULL OR status = $1)
           AND ($2::timestamptz IS NULL OR (created_at, id) < ($2, $3))
         ORDER BY created_at DESC, id DESC LIMIT $4"
    ))
    .bind(q.status.as_deref().filter(|s| !s.is_empty()))
    .bind(c_at)
    .bind(c_id)
    .bind(p.limit() + 1)
    .fetch_all(&state.db)
    .await?;
    Ok(Json(p.page(rows, |r| (r.created_at, r.id))))
}

#[utoipa::path(post, path = "/api/v1/admin/announcements", tag = "admin", request_body = AnnouncementBody,
    responses((status = 201, body = AnnouncementDto), (status = 422, body = ErrorBody)))]
async fn admin_create_announcement(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(b): JsonBody<AnnouncementBody>,
) -> AppResult<(StatusCode, Json<AnnouncementDto>)> {
    validate(&b)?;
    let mut tx = state.db.begin().await?;
    let row: AnnouncementDto = sqlx::query_as(
        "INSERT INTO announcements (id, title, body, created_by) VALUES ($1, $2, $3, $4)
         RETURNING id, title, body, status, published_at, created_by, created_at, updated_at",
    )
    .bind(Uuid::now_v7())
    .bind(b.title.trim())
    .bind(&b.body)
    .bind(admin.0.id)
    .fetch_one(&mut *tx)
    .await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "announcement.create", "announcement")
            .entity(row.id)
            .after(&row),
    )
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(row)))
}

#[utoipa::path(get, path = "/api/v1/admin/announcements/{id}", tag = "admin",
    responses((status = 200, body = AnnouncementDto), (status = 404, body = ErrorBody)))]
async fn admin_get_announcement(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AnnouncementDto>> {
    sqlx::query_as::<_, AnnouncementDto>(&format!("{SELECT} WHERE id = $1"))
        .bind(id)
        .fetch_optional(&state.db)
        .await?
        .map(Json)
        .ok_or(AppError::NotFound)
}

#[utoipa::path(put, path = "/api/v1/admin/announcements/{id}", tag = "admin", request_body = AnnouncementBody,
    responses((status = 200, body = AnnouncementDto), (status = 404, body = ErrorBody)))]
async fn admin_update_announcement(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<AnnouncementBody>,
) -> AppResult<Json<AnnouncementDto>> {
    validate(&b)?;
    let mut tx = state.db.begin().await?;
    let before = fetch(&mut tx, id).await?;
    let row: AnnouncementDto = sqlx::query_as(
        "UPDATE announcements SET title = $2, body = $3, updated_at = now() WHERE id = $1
         RETURNING id, title, body, status, published_at, created_by, created_at, updated_at",
    )
    .bind(id)
    .bind(b.title.trim())
    .bind(&b.body)
    .fetch_one(&mut *tx)
    .await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "announcement.update", "announcement")
            .entity(id)
            .before(&before)
            .after(&row),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(row))
}

#[utoipa::path(delete, path = "/api/v1/admin/announcements/{id}", tag = "admin",
    responses((status = 204), (status = 404, body = ErrorBody)))]
async fn admin_delete_announcement(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let mut tx = state.db.begin().await?;
    let before = fetch(&mut tx, id).await?;
    sqlx::query("DELETE FROM announcements WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "announcement.delete", "announcement")
            .entity(id)
            .before(&before),
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn set_status(
    state: &AppState,
    admin: &AdminUser,
    meta: &ClientMeta,
    id: Uuid,
    status: &str,
) -> AppResult<AnnouncementDto> {
    let mut tx = state.db.begin().await?;
    let before = fetch(&mut tx, id).await?;
    let row: AnnouncementDto = sqlx::query_as(
        "UPDATE announcements SET status = $2,
                published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END,
                updated_at = now()
         WHERE id = $1
         RETURNING id, title, body, status, published_at, created_by, created_at, updated_at",
    )
    .bind(id)
    .bind(status)
    .fetch_one(&mut *tx)
    .await?;
    let action = format!(
        "announcement.{}",
        if status == "published" {
            "publish"
        } else {
            "archive"
        }
    );
    record(
        &mut tx,
        meta,
        AuditEntry::new(admin.0.id, &action, "announcement")
            .entity(id)
            .before(&before)
            .after(&row),
    )
    .await?;
    tx.commit().await?;
    Ok(row)
}

#[utoipa::path(post, path = "/api/v1/admin/announcements/{id}/publish", tag = "admin",
    responses((status = 200, body = AnnouncementDto), (status = 404, body = ErrorBody)))]
async fn admin_publish_announcement(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AnnouncementDto>> {
    Ok(Json(
        set_status(&state, &admin, &meta, id, "published").await?,
    ))
}

#[utoipa::path(post, path = "/api/v1/admin/announcements/{id}/archive", tag = "admin",
    responses((status = 200, body = AnnouncementDto), (status = 404, body = ErrorBody)))]
async fn admin_archive_announcement(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AnnouncementDto>> {
    Ok(Json(
        set_status(&state, &admin, &meta, id, "archived").await?,
    ))
}
