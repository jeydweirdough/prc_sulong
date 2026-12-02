//! Admin attempt monitoring, plus time extensions for live timed attempts.
//! Future work: integrity flags (tab switches, focus loss, answer-rate anomalies) are out of scope.

use axum::{
    extract::State,
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, OpenApi, ToSchema};
use uuid::Uuid;

use super::{
    repo::{self, SUMMARY_SELECT},
    service::{review_item, AttemptSummary, ReviewItem},
};
use crate::{
    audit::service::{record, AuditEntry},
    error::{AppError, AppResult, FieldErrors},
    http::{
        extract::{AdminUser, ClientMeta, JsonBody, Path, Query},
        pagination::{Page, PageParams},
    },
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(list, detail, extend),
    components(schemas(
        AdminAttempt,
        AdminAttemptDetail,
        AttemptUser,
        ExtendBody,
        ExtendResult
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/attempts", get(list))
        .route("/attempts/{id}", get(detail))
        .route("/attempts/{id}/extend", post(extend))
}

#[derive(Deserialize, ToSchema)]
pub struct ExtendBody {
    /// 1..=120 minutes added to the current deadline.
    pub minutes: i32,
    /// Required, 1..=500 characters. Stored in the audit log.
    pub reason: String,
}

#[derive(Serialize, ToSchema)]
pub struct ExtendResult {
    pub id: Uuid,
    pub previous_deadline_at: DateTime<Utc>,
    pub deadline_at: DateTime<Utc>,
    pub server_now: DateTime<Utc>,
}

/// Validate an extension request (pure).
pub fn validate_extend(b: &ExtendBody) -> AppResult<()> {
    let mut e = FieldErrors::new();
    e.check(
        (1..=120).contains(&b.minutes),
        "minutes",
        "Add between 1 and 120 minutes.",
    );
    let n = b.reason.trim().chars().count();
    e.check(
        (1..=500).contains(&n),
        "reason",
        "Give a reason of 1 to 500 characters.",
    );
    e.finish()
}

/// Extend the deadline of a live timed attempt. The learner sees the new `deadline_at` on the
/// next read. Locks the attempt row, so it cannot race the expiry finaliser.
#[utoipa::path(post, path = "/api/v1/admin/attempts/{id}/extend", tag = "admin", request_body = ExtendBody,
    responses((status = 200, body = ExtendResult), (status = 404, body = crate::error::ErrorBody),
              (status = 409, body = crate::error::ErrorBody, description = "attempt_closed or not timed"),
              (status = 422, body = crate::error::ErrorBody)))]
async fn extend(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<ExtendBody>,
) -> AppResult<Json<ExtendResult>> {
    validate_extend(&b)?;
    let mut tx = state.db.begin().await?;
    let a = repo::get_for_update(&mut tx, id)
        .await?
        .ok_or(AppError::NotFound)?;
    let now = Utc::now();
    if !a.is_open() || a.is_overdue(now) {
        return Err(AppError::AttemptClosed);
    }
    let Some(prev) = a.deadline_at else {
        return Err(AppError::Conflict(
            "Only timed attempts can be extended.".into(),
        ));
    };
    let new_deadline = prev + chrono::Duration::minutes(b.minutes as i64);
    sqlx::query("UPDATE attempts SET deadline_at = $2 WHERE id = $1 AND status = 'in_progress'")
        .bind(id)
        .bind(new_deadline)
        .execute(&mut *tx)
        .await?;
    let reason = b.reason.trim();
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "attempt.extend", "attempt")
            .entity(id)
            .before(&serde_json::json!({ "deadline_at": prev }))
            .after(&serde_json::json!({ "deadline_at": new_deadline, "minutes": b.minutes, "reason": reason, "user_id": a.user_id })),
    )
    .await?;
    crate::notifications::repo::insert(
        &mut tx,
        a.user_id,
        "system",
        "Extra time added",
        &format!("{} more minutes were added to {}.", b.minutes, a.exam_title),
        Some(&format!("/attempts/{id}")),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(ExtendResult {
        id,
        previous_deadline_at: prev,
        deadline_at: new_deadline,
        server_now: Utc::now(),
    }))
}

#[derive(Serialize, ToSchema)]
pub struct AttemptUser {
    pub id: Uuid,
    pub display_name: String,
    pub email: String,
}

#[derive(Serialize, ToSchema)]
pub struct AdminAttempt {
    #[serde(flatten)]
    pub attempt: AttemptSummary,
    pub user: AttemptUser,
}

#[derive(Serialize, ToSchema)]
pub struct AdminAttemptDetail {
    #[serde(flatten)]
    pub attempt: AttemptSummary,
    pub user: AttemptUser,
    pub items: Vec<ReviewItem>,
}

#[derive(Deserialize, IntoParams)]
struct ListQuery {
    status: Option<String>,
    exam_id: Option<Uuid>,
    user_id: Option<Uuid>,
    cursor: Option<String>,
    limit: Option<i64>,
}

fn to_admin(r: repo::SummaryRow) -> AdminAttempt {
    let user = AttemptUser {
        id: r.user_id,
        display_name: r.user_display_name.clone(),
        email: r.user_email.clone(),
    };
    AdminAttempt {
        attempt: r.into(),
        user,
    }
}

#[utoipa::path(
    operation_id = "admin_list_attempts",get, path = "/api/v1/admin/attempts", tag = "admin", params(ListQuery),
    responses((status = 200, body = Page<AdminAttempt>)))]
async fn list(
    State(state): State<AppState>,
    _a: AdminUser,
    Query(q): Query<ListQuery>,
) -> AppResult<Json<Page<AdminAttempt>>> {
    if let Some(s) = q.status.as_deref() {
        if !matches!(s, "in_progress" | "submitted" | "expired") {
            return Err(AppError::field("status", "Unknown status."));
        }
    }
    let p = PageParams {
        cursor: q.cursor,
        limit: q.limit,
    };
    let (at, id) = p.cursor_parts()?;
    let sql = format!(
        "{SUMMARY_SELECT}
         WHERE ($1::text IS NULL OR a.status = $1) AND ($2::uuid IS NULL OR a.exam_id = $2)
           AND ($3::uuid IS NULL OR a.user_id = $3)
           AND ($4::timestamptz IS NULL OR (a.started_at, a.id) < ($4, $5))
         ORDER BY a.started_at DESC, a.id DESC LIMIT $6"
    );
    let rows: Vec<repo::SummaryRow> = sqlx::query_as(&sql)
        .bind(q.status)
        .bind(q.exam_id)
        .bind(q.user_id)
        .bind(at)
        .bind(id)
        .bind(p.limit() + 1)
        .fetch_all(&state.db)
        .await?;
    let page = p.page(rows, |r| (r.started_at, r.id));
    Ok(Json(Page {
        items: page.items.into_iter().map(to_admin).collect(),
        next_cursor: page.next_cursor,
    }))
}

#[utoipa::path(
    operation_id = "admin_attempt_detail",get, path = "/api/v1/admin/attempts/{id}", tag = "admin", responses((status = 200, body = AdminAttemptDetail)))]
async fn detail(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AdminAttemptDetail>> {
    let row = repo::summary(&state.db, id)
        .await?
        .ok_or(AppError::NotFound)?;
    let items = repo::items(&state.db, id).await?;
    let a = to_admin(row);
    Ok(Json(AdminAttemptDetail {
        attempt: a.attempt,
        user: a.user,
        items: items.iter().map(review_item).collect(),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extend_validation() {
        let ok = ExtendBody {
            minutes: 15,
            reason: "Power outage".into(),
        };
        assert!(validate_extend(&ok).is_ok());
        for (m, r) in [(0, "x"), (121, "x"), (10, "  "), (10, "")] {
            assert!(validate_extend(&ExtendBody {
                minutes: m,
                reason: r.into()
            })
            .is_err());
        }
    }
}
