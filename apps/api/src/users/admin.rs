//! `/admin/users`: search, detail, role/status changes.

use axum::{
    extract::State,
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use utoipa::{IntoParams, OpenApi, ToSchema};
use uuid::Uuid;

use crate::{
    audit::service::{record, AuditEntry},
    auth::{password, repo::delete_user_sessions, service as auth_service},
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
        admin_list_users,
        admin_get_user,
        admin_patch_user,
        admin_set_password,
        admin_send_password_reset,
        admin_verify_email,
        admin_sign_out_user
    ),
    components(schemas(
        AdminUserDto,
        AdminUserDetail,
        AdminProfileDto,
        AttemptStats,
        XpStats,
        PatchUserBody,
        SetPasswordBody,
        ErrorBody
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/users", get(admin_list_users))
        .route("/users/{id}", get(admin_get_user).patch(admin_patch_user))
        .route("/users/{id}/password", post(admin_set_password))
        .route(
            "/users/{id}/send-password-reset",
            post(admin_send_password_reset),
        )
        .route("/users/{id}/verify-email", post(admin_verify_email))
        .route("/users/{id}/sign-out", post(admin_sign_out_user))
}

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct AdminUserDto {
    pub id: Uuid,
    pub email: String,
    pub display_name: String,
    pub role: String,
    /// `active` | `suspended`
    pub status: String,
    pub email_verified: bool,
    pub setup_completed: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, FromRow, ToSchema)]
pub struct AdminProfileDto {
    pub level: Option<String>,
    pub specialization_id: Option<Uuid>,
    pub specialization_name: Option<String>,
    pub target_exam_date: Option<NaiveDate>,
    pub daily_goal_size: String,
    pub leaderboard_opt_in: bool,
    pub setup_completed_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize, FromRow, ToSchema)]
pub struct AttemptStats {
    pub total: i64,
    pub finished: i64,
    pub avg_score: Option<f64>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct XpStats {
    pub total: i64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct AdminUserDetail {
    pub user: AdminUserDto,
    pub profile: Option<AdminProfileDto>,
    pub attempt_stats: AttemptStats,
    pub xp: XpStats,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct PatchUserBody {
    /// `learner` | `admin`
    pub role: Option<String>,
    /// `active` | `suspended`
    pub status: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct SetPasswordBody {
    /// Minimum 10 characters.
    pub new_password: String,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct UserQuery {
    pub q: Option<String>,
    pub role: Option<String>,
    /// `active` | `suspended`
    pub status: Option<String>,
    pub cursor: Option<String>,
    pub limit: Option<i64>,
}

const USER_SELECT: &str = "
    SELECT u.id, u.email, u.display_name, u.role, u.status,
           (u.email_verified_at IS NOT NULL) AS email_verified,
           COALESCE(p.setup_completed_at IS NOT NULL, false) AS setup_completed,
           u.created_at
    FROM users u LEFT JOIN learner_profiles p ON p.user_id = u.id";

fn like_pattern(q: &str) -> String {
    let escaped = q
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    format!("%{escaped}%")
}

#[utoipa::path(get, path = "/api/v1/admin/users", tag = "admin", params(UserQuery),
    responses((status = 200, body = Page<AdminUserDto>), (status = 403, body = ErrorBody)))]
async fn admin_list_users(
    State(state): State<AppState>,
    _a: AdminUser,
    Query(q): Query<UserQuery>,
) -> AppResult<Json<Page<AdminUserDto>>> {
    let p = PageParams {
        cursor: q.cursor,
        limit: q.limit,
    };
    let (c_at, c_id) = p.cursor_parts()?;
    let pattern =
        q.q.as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(like_pattern);
    let role = q.role.as_deref().filter(|s| !s.is_empty());
    let status = q.status.as_deref().map(str::trim).filter(|s| !s.is_empty());
    if let Some(s) = status {
        if !matches!(s, "active" | "suspended") {
            return Err(AppError::field("status", "Use active or suspended."));
        }
    }
    let rows: Vec<AdminUserDto> = sqlx::query_as(&format!(
        "{USER_SELECT}
         WHERE ($1::text IS NULL OR u.email ILIKE $1 OR u.display_name ILIKE $1)
           AND ($2::text IS NULL OR u.role = $2)
           AND ($3::timestamptz IS NULL OR (u.created_at, u.id) < ($3, $4))
           AND ($6::text IS NULL OR u.status = $6)
         ORDER BY u.created_at DESC, u.id DESC LIMIT $5"
    ))
    .bind(pattern)
    .bind(role)
    .bind(c_at)
    .bind(c_id)
    .bind(p.limit() + 1)
    .bind(status)
    .fetch_all(&state.db)
    .await?;
    Ok(Json(p.page(rows, |r| (r.created_at, r.id))))
}

async fn load_user<'e>(db: impl sqlx::PgExecutor<'e>, id: Uuid) -> AppResult<AdminUserDto> {
    sqlx::query_as::<_, AdminUserDto>(&format!("{USER_SELECT} WHERE u.id = $1"))
        .bind(id)
        .fetch_optional(db)
        .await?
        .ok_or(AppError::NotFound)
}

#[utoipa::path(get, path = "/api/v1/admin/users/{id}", tag = "admin",
    responses((status = 200, body = AdminUserDetail), (status = 404, body = ErrorBody)))]
async fn admin_get_user(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AdminUserDetail>> {
    Ok(Json(load_detail(&state.db, id).await?))
}

async fn load_detail(db: &sqlx::PgPool, id: Uuid) -> AppResult<AdminUserDetail> {
    let user = load_user(db, id).await?;
    let profile: Option<AdminProfileDto> = sqlx::query_as(
        "SELECT p.level, p.specialization_id, s.name AS specialization_name, p.target_exam_date,
                p.daily_goal_size, p.leaderboard_opt_in, p.setup_completed_at
         FROM learner_profiles p LEFT JOIN subjects s ON s.id = p.specialization_id
         WHERE p.user_id = $1",
    )
    .bind(id)
    .fetch_optional(db)
    .await?;
    let attempt_stats: AttemptStats = sqlx::query_as(
        "SELECT count(*) AS total,
                count(*) FILTER (WHERE status <> 'in_progress') AS finished,
                (avg(score_pct) FILTER (WHERE status <> 'in_progress'))::float8 AS avg_score
         FROM attempts WHERE user_id = $1",
    )
    .bind(id)
    .fetch_one(db)
    .await?;
    let (xp_total,): (i64,) =
        sqlx::query_as("SELECT COALESCE(sum(amount), 0)::int8 FROM xp_ledger WHERE user_id = $1")
            .bind(id)
            .fetch_one(db)
            .await?;
    Ok(AdminUserDetail {
        user,
        profile,
        attempt_stats,
        xp: XpStats { total: xp_total },
    })
}

#[utoipa::path(patch, path = "/api/v1/admin/users/{id}", tag = "admin", request_body = PatchUserBody,
    responses((status = 200, body = AdminUserDto), (status = 409, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_patch_user(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<PatchUserBody>,
) -> AppResult<Json<AdminUserDto>> {
    let mut e = FieldErrors::new();
    if let Some(r) = &b.role {
        e.check(
            matches!(r.as_str(), "learner" | "admin"),
            "role",
            "Role must be learner or admin.",
        );
    }
    if let Some(s) = &b.status {
        e.check(
            matches!(s.as_str(), "active" | "suspended"),
            "status",
            "Status must be active or suspended.",
        );
    }
    e.finish()?;
    if id == admin.0.id && (b.role.is_some() || b.status.is_some()) {
        return Err(AppError::Conflict(
            "You cannot change your own role or status.".into(),
        ));
    }

    let mut tx = state.db.begin().await?;
    // Serialise admin-count checks.
    sqlx::query("SELECT id FROM users WHERE role = 'admin' FOR UPDATE")
        .execute(&mut *tx)
        .await?;
    let before = load_user(&mut *tx, id).await?;
    let new_role = b.role.clone().unwrap_or_else(|| before.role.clone());
    let new_status = b.status.clone().unwrap_or_else(|| before.status.clone());
    let loses_admin = before.role == "admin"
        && before.status == "active"
        && (new_role != "admin" || new_status != "active");
    if loses_admin {
        let (others,): (i64,) = sqlx::query_as(
            "SELECT count(*) FROM users WHERE role = 'admin' AND status = 'active' AND id <> $1",
        )
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;
        if others == 0 {
            return Err(AppError::Conflict(
                "At least one active administrator is required.".into(),
            ));
        }
    }
    sqlx::query("UPDATE users SET role = $2, status = $3, updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(&new_role)
        .bind(&new_status)
        .execute(&mut *tx)
        .await?;
    if new_status == "suspended" || new_role != before.role {
        // Suspension (and role change) ends existing sessions so the change applies immediately.
        sqlx::query("DELETE FROM sessions WHERE user_id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
    }
    let after = load_user(&mut *tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "user.update", "user")
            .entity(id)
            .before(&before)
            .after(&after),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

/// Set a new password for a user. All of that user's sessions are signed out.
#[utoipa::path(post, path = "/api/v1/admin/users/{id}/password", tag = "admin", request_body = SetPasswordBody,
    responses((status = 204), (status = 403, body = ErrorBody), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_set_password(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<SetPasswordBody>,
) -> AppResult<StatusCode> {
    load_user(&state.db, id).await?;
    if let Some(m) = password::validate_new_password(&b.new_password) {
        return Err(AppError::field("new_password", m));
    }
    let hash = password::hash(b.new_password).await?;
    let mut tx = state.db.begin().await?;
    let res = sqlx::query("UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(&hash)
        .execute(&mut *tx)
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    delete_user_sessions(&mut *tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "user.password_set", "user").entity(id),
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Email the user the standard password-reset link.
#[utoipa::path(post, path = "/api/v1/admin/users/{id}/send-password-reset", tag = "admin",
    responses((status = 204), (status = 403, body = ErrorBody), (status = 404, body = ErrorBody)))]
async fn admin_send_password_reset(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let mut tx = state.db.begin().await?;
    let user = load_user(&mut *tx, id).await?;
    let token = auth_service::create_reset_token(&mut *tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "user.password_reset_sent", "user").entity(id),
    )
    .await?;
    tx.commit().await?;
    auth_service::send_reset_email(&state, &user.email, &token);
    Ok(StatusCode::NO_CONTENT)
}

/// Mark the user's email as verified (no change if it already is). Returns the user detail.
#[utoipa::path(post, path = "/api/v1/admin/users/{id}/verify-email", tag = "admin",
    responses((status = 200, body = AdminUserDetail), (status = 403, body = ErrorBody), (status = 404, body = ErrorBody)))]
async fn admin_verify_email(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AdminUserDetail>> {
    let mut tx = state.db.begin().await?;
    let before = load_user(&mut *tx, id).await?;
    if !before.email_verified {
        sqlx::query(
            "UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now()
             WHERE id = $1",
        )
        .bind(id)
        .execute(&mut *tx)
        .await?;
        let after = load_user(&mut *tx, id).await?;
        record(
            &mut tx,
            &meta,
            AuditEntry::new(admin.0.id, "user.email_verify", "user")
                .entity(id)
                .before(&before)
                .after(&after),
        )
        .await?;
    }
    tx.commit().await?;
    Ok(Json(load_detail(&state.db, id).await?))
}

/// Sign the user out everywhere. Allowed on yourself (you will be signed out).
#[utoipa::path(post, path = "/api/v1/admin/users/{id}/sign-out", tag = "admin",
    responses((status = 204), (status = 403, body = ErrorBody), (status = 404, body = ErrorBody)))]
async fn admin_sign_out_user(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let mut tx = state.db.begin().await?;
    load_user(&mut *tx, id).await?;
    delete_user_sessions(&mut *tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "user.sign_out", "user").entity(id),
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    #[test]
    fn like_pattern_escapes_wildcards() {
        assert_eq!(super::like_pattern("a%b_c"), "%a\\%b\\_c%");
    }
}
