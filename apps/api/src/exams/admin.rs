//! `/admin/exams`: exams plus versioned configs. Editing a config creates version n+1; attempts pin
//! `exam_config_id`, so past results keep the rules they were taken under.

use axum::{
    extract::State,
    http::StatusCode,
    routing::{get, post, put},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{types::Json as SqlJson, FromRow, PgConnection};
use utoipa::{IntoParams, OpenApi, ToSchema};
use uuid::Uuid;

use super::repo::PoolRule;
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
        list_exams,
        create_exam,
        get_exam,
        update_exam,
        delete_exam,
        put_config,
        publish_exam,
        archive_exam
    ),
    components(schemas(
        ExamAdminDto,
        ExamConfigDto,
        AdminExamDetail,
        CreateExamBody,
        UpdateExamBody,
        ConfigBody,
        PoolRule,
        ErrorBody
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/exams", get(list_exams).post(create_exam))
        .route(
            "/exams/{id}",
            get(get_exam)
                .put(update_exam)
                .patch(update_exam)
                .delete(delete_exam),
        )
        .route("/exams/{id}/config", put(put_config))
        .route("/exams/{id}/publish", post(publish_exam))
        .route("/exams/{id}/archive", post(archive_exam))
}

// ------------------------------------------------------------------ DTOs

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct ExamAdminDto {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    /// `practice` | `challenge` | `mock_board` | `review`
    pub mode: String,
    pub subject_id: Option<Uuid>,
    pub subject_name: Option<String>,
    /// `draft` | `published` | `archived`
    pub status: String,
    pub sort_order: i32,
    pub current_config_id: Option<Uuid>,
    pub config_version: Option<i32>,
    pub item_count: Option<i32>,
    pub duration_seconds: Option<i32>,
    pub feedback_policy: Option<String>,
    pub attempt_count: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub published_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct ExamConfigDto {
    pub id: Uuid,
    pub exam_id: Uuid,
    pub version: i32,
    pub duration_seconds: Option<i32>,
    pub item_count: i32,
    pub passing_score: Option<i32>,
    pub part_floor: i32,
    pub randomize_questions: bool,
    pub randomize_choices: bool,
    pub hints_enabled: bool,
    pub feedback_policy: String,
    pub attempt_limit: Option<i32>,
    pub attempt_period: Option<String>,
    #[schema(value_type = Vec<PoolRule>)]
    pub pool_rules: SqlJson<Vec<PoolRule>>,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct AdminExamDetail {
    pub exam: ExamAdminDto,
    /// Newest first; `configs[0]` is current.
    pub configs: Vec<ExamConfigDto>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct ConfigBody {
    /// Null = untimed. Required for `challenge` and `mock_board`. 60..=43200.
    pub duration_seconds: Option<i32>,
    pub item_count: i32,
    /// Defaults to 75 for `challenge` and `mock_board`, null otherwise.
    pub passing_score: Option<i32>,
    pub part_floor: Option<i32>,
    pub randomize_questions: Option<bool>,
    pub randomize_choices: Option<bool>,
    pub hints_enabled: Option<bool>,
    /// Defaults by mode: practice/review `immediate`, challenge `end`, mock_board `after_submit`.
    pub feedback_policy: Option<String>,
    pub attempt_limit: Option<i32>,
    /// `day` | `week` | `month`; set together with `attempt_limit`.
    pub attempt_period: Option<String>,
    #[serde(default)]
    pub pool_rules: Vec<PoolRule>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateExamBody {
    pub title: String,
    #[serde(default)]
    pub description: String,
    pub mode: String,
    pub subject_id: Option<Uuid>,
    pub sort_order: Option<i32>,
    pub config: ConfigBody,
}

/// Distinguishes an absent field (None) from an explicit null (Some(None)).
fn double_option<'de, D, T>(d: D) -> Result<Option<Option<T>>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::<T>::deserialize(d).map(Some)
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpdateExamBody {
    pub title: Option<String>,
    pub description: Option<String>,
    /// Omit to keep, `null` to clear (not allowed for `mock_board`), or a subject id.
    #[serde(default, deserialize_with = "double_option")]
    #[schema(value_type = Option<Uuid>)]
    pub subject_id: Option<Option<Uuid>>,
    pub sort_order: Option<i32>,
}

#[derive(Debug, Deserialize, IntoParams)]
struct ListQuery {
    mode: Option<String>,
    status: Option<String>,
    cursor: Option<String>,
    limit: Option<i64>,
}

// ------------------------------------------------------------------ SQL

const EXAM_SELECT: &str = "
    SELECT e.id, e.title, e.description, e.mode, e.subject_id, s.name AS subject_name, e.status, e.sort_order,
           e.current_config_id, c.version AS config_version, c.item_count, c.duration_seconds, c.feedback_policy,
           (SELECT count(*) FROM attempts a WHERE a.exam_id = e.id) AS attempt_count,
           e.created_at, e.updated_at, e.published_at
    FROM exams e
    LEFT JOIN subjects s ON s.id = e.subject_id
    LEFT JOIN exam_configs c ON c.id = e.current_config_id";

async fn exam(conn: &mut PgConnection, id: Uuid) -> AppResult<ExamAdminDto> {
    sqlx::query_as::<_, ExamAdminDto>(&format!("{EXAM_SELECT} WHERE e.id = $1"))
        .bind(id)
        .fetch_optional(conn)
        .await?
        .ok_or(AppError::NotFound)
}

async fn detail(conn: &mut PgConnection, id: Uuid) -> AppResult<AdminExamDetail> {
    let exam = exam(&mut *conn, id).await?;
    let configs = sqlx::query_as::<_, ExamConfigDto>(
        "SELECT id, exam_id, version, duration_seconds, item_count, passing_score, part_floor, randomize_questions,
                randomize_choices, hints_enabled, feedback_policy, attempt_limit, attempt_period, pool_rules,
                created_by, created_at
         FROM exam_configs WHERE exam_id = $1 ORDER BY version DESC",
    )
    .bind(id)
    .fetch_all(&mut *conn)
    .await?;
    Ok(AdminExamDetail { exam, configs })
}

// ------------------------------------------------------------------ validation

fn default_policy(mode: &str) -> &'static str {
    match mode {
        "challenge" => "end",
        "mock_board" => "after_submit",
        _ => "immediate",
    }
}

/// Validates a config for `mode`, filling defaults. Returns the normalised body.
async fn validate_config(
    conn: &mut PgConnection,
    mode: &str,
    c: &ConfigBody,
) -> AppResult<ConfigBody> {
    let mut e = FieldErrors::new();
    let timed = matches!(mode, "challenge" | "mock_board");
    match c.duration_seconds {
        Some(d) => e.check(
            (60..=43_200).contains(&d),
            "config.duration_seconds",
            "Use 60 to 43200 seconds.",
        ),
        None => e.check(
            !timed,
            "config.duration_seconds",
            "Timed modes need a duration.",
        ),
    }
    e.check(
        (1..=500).contains(&c.item_count),
        "config.item_count",
        "Use 1 to 500 items.",
    );
    let passing = c.passing_score.or(if timed { Some(75) } else { None });
    if let Some(p) = passing {
        e.check(
            (0..=100).contains(&p),
            "config.passing_score",
            "Use 0 to 100.",
        );
    }
    let floor = c.part_floor.unwrap_or(50);
    e.check(
        (0..=100).contains(&floor),
        "config.part_floor",
        "Use 0 to 100.",
    );
    let policy = c
        .feedback_policy
        .clone()
        .unwrap_or_else(|| default_policy(mode).to_string());
    e.check(
        matches!(policy.as_str(), "immediate" | "end" | "after_submit"),
        "config.feedback_policy",
        "Use immediate, end or after_submit.",
    );
    e.check(
        c.attempt_limit.is_some() == c.attempt_period.is_some(),
        "config.attempt_period",
        "Set attempt_limit and attempt_period together.",
    );
    if let Some(l) = c.attempt_limit {
        e.check(l >= 1, "config.attempt_limit", "Use at least 1.");
    }
    if let Some(p) = &c.attempt_period {
        e.check(
            matches!(p.as_str(), "day" | "week" | "month"),
            "config.attempt_period",
            "Use day, week or month.",
        );
    }
    e.check(
        c.pool_rules.len() <= 50,
        "config.pool_rules",
        "Use at most 50 pool rules.",
    );
    for (i, r) in c.pool_rules.iter().enumerate() {
        let f = format!("config.pool_rules.{i}");
        e.check(
            (1..=500).contains(&r.count),
            &f,
            "Each rule needs a count of 1 to 500.",
        );
        if let Some(d) = &r.difficulty {
            e.check(
                matches!(d.as_str(), "easy" | "medium" | "hard"),
                &f,
                "Difficulty must be easy, medium or hard.",
            );
        }
        e.check(
            r.subject_id.is_some() || r.topic_id.is_some(),
            &f,
            "Each rule needs a subject or a topic.",
        );
        let (subject_ok, topic_ok): (bool, bool) = sqlx::query_as(
            "SELECT ($1::uuid IS NULL OR EXISTS (SELECT 1 FROM subjects WHERE id = $1)),
                    ($2::uuid IS NULL OR EXISTS (SELECT 1 FROM topics WHERE id = $2 AND ($1::uuid IS NULL OR subject_id = $1)))",
        )
        .bind(r.subject_id)
        .bind(r.topic_id)
        .fetch_one(&mut *conn)
        .await?;
        e.check(subject_ok, &f, "Unknown subject.");
        e.check(
            topic_ok,
            &f,
            "Unknown topic, or the topic is not in the rule's subject.",
        );
    }
    e.finish()?;
    Ok(ConfigBody {
        passing_score: passing,
        part_floor: Some(floor),
        feedback_policy: Some(policy),
        randomize_questions: Some(c.randomize_questions.unwrap_or(true)),
        randomize_choices: Some(c.randomize_choices.unwrap_or(false)),
        hints_enabled: Some(c.hints_enabled.unwrap_or(false)),
        ..c.clone()
    })
}

async fn check_subject(
    conn: &mut PgConnection,
    mode: &str,
    subject_id: Option<Uuid>,
) -> AppResult<()> {
    match subject_id {
        Some(id) => {
            let (ok,): (bool,) =
                sqlx::query_as("SELECT EXISTS (SELECT 1 FROM subjects WHERE id = $1)")
                    .bind(id)
                    .fetch_one(conn)
                    .await?;
            if !ok {
                return Err(AppError::field("subject_id", "Unknown subject."));
            }
        }
        None if mode == "mock_board" => {
            return Err(AppError::field(
                "subject_id",
                "A Mock Board Exam needs a subject (its part).",
            ));
        }
        None => {}
    }
    Ok(())
}

async fn insert_config(
    conn: &mut PgConnection,
    exam_id: Uuid,
    by: Uuid,
    c: &ConfigBody,
) -> AppResult<Uuid> {
    let id = Uuid::now_v7();
    sqlx::query(
        "INSERT INTO exam_configs (id, exam_id, version, duration_seconds, item_count, passing_score, part_floor,
                                   randomize_questions, randomize_choices, hints_enabled, feedback_policy,
                                   attempt_limit, attempt_period, pool_rules, created_by)
         SELECT $1, $2, COALESCE(max(version), 0) + 1, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
         FROM exam_configs WHERE exam_id = $2",
    )
    .bind(id)
    .bind(exam_id)
    .bind(c.duration_seconds)
    .bind(c.item_count)
    .bind(c.passing_score)
    .bind(c.part_floor.unwrap_or(50))
    .bind(c.randomize_questions.unwrap_or(true))
    .bind(c.randomize_choices.unwrap_or(false))
    .bind(c.hints_enabled.unwrap_or(false))
    .bind(c.feedback_policy.as_deref().unwrap_or("immediate"))
    .bind(c.attempt_limit)
    .bind(c.attempt_period.as_deref())
    .bind(SqlJson(&c.pool_rules))
    .bind(by)
    .execute(&mut *conn)
    .await?;
    sqlx::query("UPDATE exams SET current_config_id = $2, updated_at = now() WHERE id = $1")
        .bind(exam_id)
        .bind(id)
        .execute(&mut *conn)
        .await?;
    Ok(id)
}

// ------------------------------------------------------------------ handlers

#[utoipa::path(get, path = "/api/v1/admin/exams", tag = "admin", params(ListQuery),
    responses((status = 200, body = Page<ExamAdminDto>)))]
async fn list_exams(
    State(state): State<AppState>,
    _a: AdminUser,
    Query(q): Query<ListQuery>,
) -> AppResult<Json<Page<ExamAdminDto>>> {
    let p = PageParams {
        cursor: q.cursor.clone(),
        limit: q.limit,
    };
    let (at, id) = p.cursor_parts()?;
    let mode = q.mode.as_deref().filter(|s| !s.is_empty());
    let status = q.status.as_deref().filter(|s| !s.is_empty());
    let rows: Vec<ExamAdminDto> = sqlx::query_as(&format!(
        "{EXAM_SELECT}
         WHERE ($1::text IS NULL OR e.mode = $1) AND ($2::text IS NULL OR e.status = $2)
           AND ($3::timestamptz IS NULL OR (e.created_at, e.id) < ($3, $4))
         ORDER BY e.created_at DESC, e.id DESC LIMIT $5"
    ))
    .bind(mode)
    .bind(status)
    .bind(at)
    .bind(id)
    .bind(p.limit() + 1)
    .fetch_all(&state.db)
    .await?;
    Ok(Json(p.page(rows, |r| (r.created_at, r.id))))
}

#[utoipa::path(post, path = "/api/v1/admin/exams", tag = "admin", request_body = CreateExamBody,
    responses((status = 201, body = AdminExamDetail), (status = 422, body = ErrorBody)))]
async fn create_exam(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(b): JsonBody<CreateExamBody>,
) -> AppResult<(StatusCode, Json<AdminExamDetail>)> {
    let mut e = FieldErrors::new();
    e.check(
        (1..=200).contains(&b.title.trim().chars().count()),
        "title",
        "Enter a title of 1 to 200 characters.",
    );
    e.check(
        matches!(
            b.mode.as_str(),
            "practice" | "challenge" | "mock_board" | "review"
        ),
        "mode",
        "Mode must be practice, challenge, mock_board or review.",
    );
    e.check(
        b.description.chars().count() <= 4000,
        "description",
        "Keep the description under 4000 characters.",
    );
    e.finish()?;
    let mut tx = state.db.begin().await?;
    check_subject(&mut tx, &b.mode, b.subject_id).await?;
    let cfg = validate_config(&mut tx, &b.mode, &b.config).await?;
    let id = Uuid::now_v7();
    sqlx::query(
        "INSERT INTO exams (id, title, description, mode, subject_id, status, sort_order, created_by)
         VALUES ($1, $2, $3, $4, $5, 'draft', $6, $7)",
    )
    .bind(id)
    .bind(b.title.trim())
    .bind(b.description.trim())
    .bind(&b.mode)
    .bind(b.subject_id)
    .bind(b.sort_order.unwrap_or(0))
    .bind(admin.0.id)
    .execute(&mut *tx)
    .await?;
    insert_config(&mut tx, id, admin.0.id, &cfg).await?;
    let d = detail(&mut tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "exam.create", "exam")
            .entity(id)
            .after(&d),
    )
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(d)))
}

#[utoipa::path(get, path = "/api/v1/admin/exams/{id}", tag = "admin",
    responses((status = 200, body = AdminExamDetail), (status = 404, body = ErrorBody)))]
async fn get_exam(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AdminExamDetail>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(detail(&mut conn, id).await?))
}

/// Updates title, description, subject or sort order. The mode cannot change.
#[utoipa::path(put, path = "/api/v1/admin/exams/{id}", tag = "admin", request_body = UpdateExamBody,
    responses((status = 200, body = AdminExamDetail), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn update_exam(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<UpdateExamBody>,
) -> AppResult<Json<AdminExamDetail>> {
    let mut e = FieldErrors::new();
    if let Some(t) = &b.title {
        e.check(
            (1..=200).contains(&t.trim().chars().count()),
            "title",
            "Enter a title of 1 to 200 characters.",
        );
    }
    if let Some(d) = &b.description {
        e.check(
            d.chars().count() <= 4000,
            "description",
            "Keep the description under 4000 characters.",
        );
    }
    e.finish()?;
    let mut tx = state.db.begin().await?;
    let before = exam(&mut tx, id).await?;
    if let Some(new_subject) = b.subject_id {
        check_subject(&mut tx, &before.mode, new_subject).await?;
    }
    sqlx::query(
        "UPDATE exams SET title = COALESCE($2, title), description = COALESCE($3, description),
                subject_id = CASE WHEN $6 THEN $4 ELSE subject_id END,
                sort_order = COALESCE($5, sort_order), updated_at = now()
         WHERE id = $1",
    )
    .bind(id)
    .bind(b.title.as_deref().map(str::trim))
    .bind(b.description.as_deref().map(str::trim))
    .bind(b.subject_id.flatten())
    .bind(b.sort_order)
    .bind(b.subject_id.is_some())
    .execute(&mut *tx)
    .await?;
    let after = detail(&mut tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "exam.update", "exam")
            .entity(id)
            .before(&before)
            .after(&after.exam),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

/// Deletes an exam that has never been attempted (otherwise 409; archive it instead).
#[utoipa::path(delete, path = "/api/v1/admin/exams/{id}", tag = "admin",
    responses((status = 204), (status = 404, body = ErrorBody), (status = 409, body = ErrorBody)))]
async fn delete_exam(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let mut tx = state.db.begin().await?;
    let before = detail(&mut tx, id).await?;
    if before.exam.attempt_count > 0 {
        return Err(AppError::Conflict(
            "This exam has attempts. Archive it instead.".into(),
        ));
    }
    sqlx::query("DELETE FROM exams WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "exam.delete", "exam")
            .entity(id)
            .before(&before),
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Creates config version n+1 and makes it current.
#[utoipa::path(put, path = "/api/v1/admin/exams/{id}/config", tag = "admin", request_body = ConfigBody,
    responses((status = 200, body = AdminExamDetail), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn put_config(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<ConfigBody>,
) -> AppResult<Json<AdminExamDetail>> {
    let mut tx = state.db.begin().await?;
    let before = detail(&mut tx, id).await?;
    let cfg = validate_config(&mut tx, &before.exam.mode, &b).await?;
    insert_config(&mut tx, id, admin.0.id, &cfg).await?;
    let after = detail(&mut tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "exam.config", "exam")
            .entity(id)
            .before(&before.configs.first())
            .after(&after.configs.first()),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

async fn set_status(
    state: &AppState,
    admin: &AdminUser,
    meta: &ClientMeta,
    id: Uuid,
    status: &str,
) -> AppResult<AdminExamDetail> {
    let mut tx = state.db.begin().await?;
    let before = exam(&mut tx, id).await?;
    if status == "published" && before.current_config_id.is_none() {
        return Err(AppError::Conflict(
            "Add a configuration before publishing.".into(),
        ));
    }
    sqlx::query(
        "UPDATE exams SET status = $2, updated_at = now(),
                published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END
         WHERE id = $1",
    )
    .bind(id)
    .bind(status)
    .execute(&mut *tx)
    .await?;
    let after = detail(&mut tx, id).await?;
    let action = if status == "published" {
        "exam.publish"
    } else {
        "exam.archive"
    };
    record(
        &mut tx,
        meta,
        AuditEntry::new(admin.0.id, action, "exam")
            .entity(id)
            .before(&before)
            .after(&after.exam),
    )
    .await?;
    tx.commit().await?;
    Ok(after)
}

#[utoipa::path(post, path = "/api/v1/admin/exams/{id}/publish", tag = "admin",
    responses((status = 200, body = AdminExamDetail), (status = 404, body = ErrorBody), (status = 409, body = ErrorBody)))]
async fn publish_exam(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AdminExamDetail>> {
    Ok(Json(
        set_status(&state, &admin, &meta, id, "published").await?,
    ))
}

#[utoipa::path(post, path = "/api/v1/admin/exams/{id}/archive", tag = "admin",
    responses((status = 200, body = AdminExamDetail), (status = 404, body = ErrorBody)))]
async fn archive_exam(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AdminExamDetail>> {
    Ok(Json(
        set_status(&state, &admin, &meta, id, "archived").await?,
    ))
}
