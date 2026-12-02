//! `GET /admin/audit-logs`: paginated audit trail.

use axum::{extract::State, routing::get, Json, Router};
use chrono::{DateTime, Duration, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::FromRow;
use utoipa::{IntoParams, OpenApi, ToSchema};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult, ErrorBody},
    http::{
        extract::{AdminUser, Query},
        pagination::{Page, PageParams},
    },
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(paths(list_audit_logs), components(schemas(AuditLogDto, ErrorBody)))]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new().route("/audit-logs", get(list_audit_logs))
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct AuditQuery {
    pub actor_id: Option<Uuid>,
    pub entity_type: Option<String>,
    /// Exact action, e.g. `question.publish`.
    pub action: Option<String>,
    /// Inclusive learner-local date (Asia/Manila), `YYYY-MM-DD`.
    pub from: Option<NaiveDate>,
    /// Inclusive learner-local date, `YYYY-MM-DD`.
    pub to: Option<NaiveDate>,
    pub cursor: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize, FromRow, ToSchema)]
pub struct AuditLogDto {
    pub id: Uuid,
    pub actor_id: Option<Uuid>,
    pub actor_email: Option<String>,
    pub action: String,
    pub entity_type: String,
    pub entity_id: Option<String>,
    #[schema(value_type = Option<Object>)]
    pub before: Option<Value>,
    #[schema(value_type = Option<Object>)]
    pub after: Option<Value>,
    pub ip: Option<String>,
    pub request_id: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[utoipa::path(get, path = "/api/v1/admin/audit-logs", tag = "admin", params(AuditQuery),
    responses((status = 200, body = Page<AuditLogDto>), (status = 403, body = ErrorBody)))]
async fn list_audit_logs(
    State(state): State<AppState>,
    _admin: AdminUser,
    Query(q): Query<AuditQuery>,
) -> AppResult<Json<Page<AuditLogDto>>> {
    let params = PageParams {
        cursor: q.cursor,
        limit: q.limit,
    };
    let (c_at, c_id) = params.cursor_parts()?;
    let entity_type = q
        .entity_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let action = q.action.as_deref().map(str::trim).filter(|s| !s.is_empty());
    if let (Some(f), Some(t)) = (q.from, q.to) {
        if f > t {
            return Err(AppError::field(
                "from",
                "The start date must not be after the end date.",
            ));
        }
    }
    let from = q.from.map(|d| state.clock.start_of(d));
    let to = q.to.map(|d| state.clock.start_of(d + Duration::days(1)));
    let rows: Vec<AuditLogDto> = sqlx::query_as(
        "SELECT a.id, a.actor_id, u.email AS actor_email, a.action, a.entity_type, a.entity_id,
                a.before, a.after, a.ip, a.request_id, a.created_at
         FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
         WHERE ($1::uuid IS NULL OR a.actor_id = $1)
           AND ($2::text IS NULL OR a.entity_type = $2)
           AND ($3::timestamptz IS NULL OR (a.created_at, a.id) < ($3, $4))
           AND ($6::text IS NULL OR a.action = $6)
           AND ($7::timestamptz IS NULL OR a.created_at >= $7)
           AND ($8::timestamptz IS NULL OR a.created_at < $8)
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT $5",
    )
    .bind(q.actor_id)
    .bind(entity_type)
    .bind(c_at)
    .bind(c_id)
    .bind(params.limit() + 1)
    .bind(action)
    .bind(from)
    .bind(to)
    .fetch_all(&state.db)
    .await?;
    Ok(Json(params.page(rows, |r| (r.created_at, r.id))))
}
