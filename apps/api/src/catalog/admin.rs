//! `/admin/subjects`, `/admin/topics` and nested `/admin/topics/{id}/competencies`.
//! Create requires the core fields; PUT/PATCH accept any subset (missing fields keep their value).

use axum::{extract::State, http::StatusCode, routing::get, Json, Router};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgConnection};
use utoipa::{IntoParams, OpenApi, ToSchema};
use uuid::Uuid;

use crate::{
    audit::service::{record, AuditEntry},
    error::{AppError, AppResult, ErrorBody, FieldErrors},
    http::extract::{AdminUser, ClientMeta, JsonBody, Path, Query},
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(
        admin_list_subjects,
        admin_create_subject,
        admin_get_subject,
        admin_update_subject,
        admin_delete_subject,
        admin_list_topics,
        admin_create_topic,
        admin_get_topic,
        admin_update_topic,
        admin_delete_topic,
        admin_list_competencies,
        admin_create_competency,
        admin_update_competency,
        admin_delete_competency
    ),
    components(schemas(
        SubjectDto,
        SubjectBody,
        TopicDto,
        TopicBody,
        CompetencyDto,
        CompetencyBody,
        ErrorBody
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/subjects",
            get(admin_list_subjects).post(admin_create_subject),
        )
        .route(
            "/subjects/{id}",
            get(admin_get_subject)
                .put(admin_update_subject)
                .patch(admin_update_subject)
                .delete(admin_delete_subject),
        )
        .route("/topics", get(admin_list_topics).post(admin_create_topic))
        .route(
            "/topics/{id}",
            get(admin_get_topic)
                .put(admin_update_topic)
                .patch(admin_update_topic)
                .delete(admin_delete_topic),
        )
        .route(
            "/topics/{id}/competencies",
            get(admin_list_competencies).post(admin_create_competency),
        )
        .route(
            "/topics/{id}/competencies/{competency_id}",
            axum::routing::put(admin_update_competency)
                .patch(admin_update_competency)
                .delete(admin_delete_competency),
        )
}

fn valid_status(s: &str) -> bool {
    matches!(s, "draft" | "published" | "archived")
}

// ------------------------------------------------------------------ subjects

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct SubjectDto {
    pub id: Uuid,
    pub code: String,
    pub name: String,
    /// `gen_ed` | `prof_ed` | `specialization`
    pub kind: String,
    pub applies_elementary: bool,
    pub applies_secondary: bool,
    pub status: String,
    pub sort_order: i32,
    pub topic_count: i64,
    pub question_count: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct SubjectBody {
    /// Upper-case code, e.g. `GENED` (`^[A-Z0-9_]{2,32}$`).
    pub code: Option<String>,
    pub name: Option<String>,
    pub kind: Option<String>,
    pub applies_elementary: Option<bool>,
    pub applies_secondary: Option<bool>,
    pub status: Option<String>,
    pub sort_order: Option<i32>,
}

const SUBJECT_SELECT: &str = "
    SELECT s.id, s.code, s.name, s.kind, s.applies_elementary, s.applies_secondary, s.status, s.sort_order,
           (SELECT count(*) FROM topics t WHERE t.subject_id = s.id) AS topic_count,
           (SELECT count(*) FROM questions q WHERE q.subject_id = s.id) AS question_count,
           s.created_at, s.updated_at
    FROM subjects s";

async fn subject(conn: &mut PgConnection, id: Uuid) -> AppResult<SubjectDto> {
    sqlx::query_as::<_, SubjectDto>(&format!("{SUBJECT_SELECT} WHERE s.id = $1"))
        .bind(id)
        .fetch_optional(conn)
        .await?
        .ok_or(AppError::NotFound)
}

fn check_subject(b: &SubjectBody, creating: bool) -> AppResult<()> {
    let mut e = FieldErrors::new();
    match &b.code {
        Some(c) => e.check(
            (2..=32).contains(&c.len())
                && c.chars()
                    .all(|ch| ch.is_ascii_uppercase() || ch.is_ascii_digit() || ch == '_'),
            "code",
            "Use 2 to 32 upper-case letters, digits or underscores.",
        ),
        None if creating => e.add("code", "Code is required."),
        None => {}
    }
    match &b.name {
        Some(n) => e.check(
            (1..=120).contains(&n.trim().chars().count()),
            "name",
            "Enter a name of 1 to 120 characters.",
        ),
        None if creating => e.add("name", "Name is required."),
        None => {}
    }
    match &b.kind {
        Some(k) => e.check(
            matches!(k.as_str(), "gen_ed" | "prof_ed" | "specialization"),
            "kind",
            "Kind must be gen_ed, prof_ed or specialization.",
        ),
        None if creating => e.add("kind", "Kind is required."),
        None => {}
    }
    if let Some(s) = &b.status {
        e.check(
            valid_status(s),
            "status",
            "Status must be draft, published or archived.",
        );
    }
    e.finish()
}

#[utoipa::path(get, path = "/api/v1/admin/subjects", tag = "admin", responses((status = 200, body = [SubjectDto])))]
async fn admin_list_subjects(
    State(state): State<AppState>,
    _a: AdminUser,
) -> AppResult<Json<Vec<SubjectDto>>> {
    Ok(Json(
        sqlx::query_as(&format!("{SUBJECT_SELECT} ORDER BY s.sort_order, s.name"))
            .fetch_all(&state.db)
            .await?,
    ))
}

#[utoipa::path(post, path = "/api/v1/admin/subjects", tag = "admin", request_body = SubjectBody,
    responses((status = 201, body = SubjectDto), (status = 409, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_create_subject(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(b): JsonBody<SubjectBody>,
) -> AppResult<(StatusCode, Json<SubjectDto>)> {
    check_subject(&b, true)?;
    let id = Uuid::now_v7();
    let mut tx = state.db.begin().await?;
    sqlx::query(
        "INSERT INTO subjects (id, code, name, kind, applies_elementary, applies_secondary, status, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    )
    .bind(id)
    .bind(b.code.as_deref().unwrap_or_default())
    .bind(b.name.as_deref().unwrap_or_default().trim())
    .bind(b.kind.as_deref().unwrap_or_default())
    .bind(b.applies_elementary.unwrap_or(true))
    .bind(b.applies_secondary.unwrap_or(true))
    .bind(b.status.as_deref().unwrap_or("published"))
    .bind(b.sort_order.unwrap_or(0))
    .execute(&mut *tx)
    .await?;
    let row = subject(&mut tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "subject.create", "subject")
            .entity(id)
            .after(&row),
    )
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(row)))
}

#[utoipa::path(get, path = "/api/v1/admin/subjects/{id}", tag = "admin",
    responses((status = 200, body = SubjectDto), (status = 404, body = ErrorBody)))]
async fn admin_get_subject(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<SubjectDto>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(subject(&mut conn, id).await?))
}

#[utoipa::path(put, path = "/api/v1/admin/subjects/{id}", tag = "admin", request_body = SubjectBody,
    responses((status = 200, body = SubjectDto), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_update_subject(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<SubjectBody>,
) -> AppResult<Json<SubjectDto>> {
    check_subject(&b, false)?;
    let mut tx = state.db.begin().await?;
    let before = subject(&mut tx, id).await?;
    sqlx::query(
        "UPDATE subjects SET code = COALESCE($2, code), name = COALESCE($3, name), kind = COALESCE($4, kind),
                applies_elementary = COALESCE($5, applies_elementary), applies_secondary = COALESCE($6, applies_secondary),
                status = COALESCE($7, status), sort_order = COALESCE($8, sort_order), updated_at = now()
         WHERE id = $1",
    )
    .bind(id)
    .bind(b.code.as_deref())
    .bind(b.name.as_deref().map(str::trim))
    .bind(b.kind.as_deref())
    .bind(b.applies_elementary)
    .bind(b.applies_secondary)
    .bind(b.status.as_deref())
    .bind(b.sort_order)
    .execute(&mut *tx)
    .await?;
    let after = subject(&mut tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "subject.update", "subject")
            .entity(id)
            .before(&before)
            .after(&after),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

#[utoipa::path(delete, path = "/api/v1/admin/subjects/{id}", tag = "admin",
    responses((status = 204), (status = 404, body = ErrorBody), (status = 409, body = ErrorBody)))]
async fn admin_delete_subject(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let mut tx = state.db.begin().await?;
    let before = subject(&mut tx, id).await?;
    sqlx::query("DELETE FROM subjects WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "subject.delete", "subject")
            .entity(id)
            .before(&before),
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

// ------------------------------------------------------------------ topics

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct TopicDto {
    pub id: Uuid,
    pub subject_id: Uuid,
    pub subject_name: String,
    pub code: String,
    pub name: String,
    pub status: String,
    pub sort_order: i32,
    pub question_count: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct TopicBody {
    pub subject_id: Option<Uuid>,
    /// Lower-case slug (`^[a-z0-9-]{2,64}$`).
    pub code: Option<String>,
    pub name: Option<String>,
    pub status: Option<String>,
    pub sort_order: Option<i32>,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct TopicQuery {
    pub subject_id: Option<Uuid>,
}

const TOPIC_SELECT: &str = "
    SELECT t.id, t.subject_id, s.name AS subject_name, t.code, t.name, t.status, t.sort_order,
           (SELECT count(*) FROM questions q WHERE q.topic_id = t.id) AS question_count,
           t.created_at, t.updated_at
    FROM topics t JOIN subjects s ON s.id = t.subject_id";

async fn topic(conn: &mut PgConnection, id: Uuid) -> AppResult<TopicDto> {
    sqlx::query_as::<_, TopicDto>(&format!("{TOPIC_SELECT} WHERE t.id = $1"))
        .bind(id)
        .fetch_optional(conn)
        .await?
        .ok_or(AppError::NotFound)
}

async fn check_topic(conn: &mut PgConnection, b: &TopicBody, creating: bool) -> AppResult<()> {
    let mut e = FieldErrors::new();
    match &b.code {
        Some(c) => e.check(
            (2..=64).contains(&c.len())
                && c.chars()
                    .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '-'),
            "code",
            "Use 2 to 64 lower-case letters, digits or hyphens.",
        ),
        None if creating => e.add("code", "Code is required."),
        None => {}
    }
    match &b.name {
        Some(n) => e.check(
            (1..=160).contains(&n.trim().chars().count()),
            "name",
            "Enter a name of 1 to 160 characters.",
        ),
        None if creating => e.add("name", "Name is required."),
        None => {}
    }
    if let Some(s) = &b.status {
        e.check(
            valid_status(s),
            "status",
            "Status must be draft, published or archived.",
        );
    }
    match b.subject_id {
        Some(sid) => {
            let (exists,): (bool,) =
                sqlx::query_as("SELECT EXISTS (SELECT 1 FROM subjects WHERE id = $1)")
                    .bind(sid)
                    .fetch_one(conn)
                    .await?;
            e.check(exists, "subject_id", "Choose an existing subject.");
        }
        None if creating => e.add("subject_id", "Subject is required."),
        None => {}
    }
    e.finish()
}

#[utoipa::path(get, path = "/api/v1/admin/topics", tag = "admin", params(TopicQuery), responses((status = 200, body = [TopicDto])))]
async fn admin_list_topics(
    State(state): State<AppState>,
    _a: AdminUser,
    Query(q): Query<TopicQuery>,
) -> AppResult<Json<Vec<TopicDto>>> {
    Ok(Json(
        sqlx::query_as(&format!(
            "{TOPIC_SELECT} WHERE ($1::uuid IS NULL OR t.subject_id = $1) ORDER BY s.sort_order, t.sort_order, t.name"
        ))
        .bind(q.subject_id)
        .fetch_all(&state.db)
        .await?,
    ))
}

#[utoipa::path(post, path = "/api/v1/admin/topics", tag = "admin", request_body = TopicBody,
    responses((status = 201, body = TopicDto), (status = 409, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_create_topic(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(b): JsonBody<TopicBody>,
) -> AppResult<(StatusCode, Json<TopicDto>)> {
    let mut tx = state.db.begin().await?;
    check_topic(&mut tx, &b, true).await?;
    let id = Uuid::now_v7();
    sqlx::query("INSERT INTO topics (id, subject_id, code, name, status, sort_order) VALUES ($1, $2, $3, $4, $5, $6)")
        .bind(id)
        .bind(b.subject_id)
        .bind(b.code.as_deref().unwrap_or_default())
        .bind(b.name.as_deref().unwrap_or_default().trim())
        .bind(b.status.as_deref().unwrap_or("published"))
        .bind(b.sort_order.unwrap_or(0))
        .execute(&mut *tx)
        .await?;
    let row = topic(&mut tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "topic.create", "topic")
            .entity(id)
            .after(&row),
    )
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(row)))
}

#[utoipa::path(get, path = "/api/v1/admin/topics/{id}", tag = "admin",
    responses((status = 200, body = TopicDto), (status = 404, body = ErrorBody)))]
async fn admin_get_topic(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<TopicDto>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(topic(&mut conn, id).await?))
}

#[utoipa::path(put, path = "/api/v1/admin/topics/{id}", tag = "admin", request_body = TopicBody,
    responses((status = 200, body = TopicDto), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_update_topic(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<TopicBody>,
) -> AppResult<Json<TopicDto>> {
    let mut tx = state.db.begin().await?;
    check_topic(&mut tx, &b, false).await?;
    let before = topic(&mut tx, id).await?;
    sqlx::query(
        "UPDATE topics SET subject_id = COALESCE($2, subject_id), code = COALESCE($3, code), name = COALESCE($4, name),
                status = COALESCE($5, status), sort_order = COALESCE($6, sort_order), updated_at = now()
         WHERE id = $1",
    )
    .bind(id)
    .bind(b.subject_id)
    .bind(b.code.as_deref())
    .bind(b.name.as_deref().map(str::trim))
    .bind(b.status.as_deref())
    .bind(b.sort_order)
    .execute(&mut *tx)
    .await?;
    let after = topic(&mut tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "topic.update", "topic")
            .entity(id)
            .before(&before)
            .after(&after),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

#[utoipa::path(delete, path = "/api/v1/admin/topics/{id}", tag = "admin",
    responses((status = 204), (status = 404, body = ErrorBody), (status = 409, body = ErrorBody)))]
async fn admin_delete_topic(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let mut tx = state.db.begin().await?;
    let before = topic(&mut tx, id).await?;
    sqlx::query("DELETE FROM topics WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "topic.delete", "topic")
            .entity(id)
            .before(&before),
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

// ------------------------------------------------------------------ competencies

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct CompetencyDto {
    pub id: Uuid,
    pub topic_id: Uuid,
    pub code: String,
    pub description: String,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CompetencyBody {
    pub code: Option<String>,
    pub description: Option<String>,
    pub status: Option<String>,
}

const COMP_SELECT: &str =
    "SELECT id, topic_id, code, description, status, created_at, updated_at FROM competencies";

fn check_competency(b: &CompetencyBody, creating: bool) -> AppResult<()> {
    let mut e = FieldErrors::new();
    match &b.code {
        Some(c) => e.check(
            (1..=64).contains(&c.trim().chars().count()),
            "code",
            "Enter a code of 1 to 64 characters.",
        ),
        None if creating => e.add("code", "Code is required."),
        None => {}
    }
    match &b.description {
        Some(d) => e.check(
            (1..=500).contains(&d.trim().chars().count()),
            "description",
            "Enter 1 to 500 characters.",
        ),
        None if creating => e.add("description", "Description is required."),
        None => {}
    }
    if let Some(s) = &b.status {
        e.check(
            valid_status(s),
            "status",
            "Status must be draft, published or archived.",
        );
    }
    e.finish()
}

async fn competency(conn: &mut PgConnection, topic_id: Uuid, id: Uuid) -> AppResult<CompetencyDto> {
    sqlx::query_as::<_, CompetencyDto>(&format!("{COMP_SELECT} WHERE id = $1 AND topic_id = $2"))
        .bind(id)
        .bind(topic_id)
        .fetch_optional(conn)
        .await?
        .ok_or(AppError::NotFound)
}

#[utoipa::path(get, path = "/api/v1/admin/topics/{id}/competencies", tag = "admin",
    responses((status = 200, body = [CompetencyDto]), (status = 404, body = ErrorBody)))]
async fn admin_list_competencies(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Vec<CompetencyDto>>> {
    let mut conn = state.db.acquire().await?;
    topic(&mut conn, id).await?;
    Ok(Json(
        sqlx::query_as(&format!("{COMP_SELECT} WHERE topic_id = $1 ORDER BY code"))
            .bind(id)
            .fetch_all(&mut *conn)
            .await?,
    ))
}

#[utoipa::path(post, path = "/api/v1/admin/topics/{id}/competencies", tag = "admin", request_body = CompetencyBody,
    responses((status = 201, body = CompetencyDto), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_create_competency(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(topic_id): Path<Uuid>,
    JsonBody(b): JsonBody<CompetencyBody>,
) -> AppResult<(StatusCode, Json<CompetencyDto>)> {
    check_competency(&b, true)?;
    let mut tx = state.db.begin().await?;
    topic(&mut tx, topic_id).await?;
    let id = Uuid::now_v7();
    sqlx::query("INSERT INTO competencies (id, topic_id, code, description, status) VALUES ($1, $2, $3, $4, $5)")
        .bind(id)
        .bind(topic_id)
        .bind(b.code.as_deref().unwrap_or_default().trim())
        .bind(b.description.as_deref().unwrap_or_default().trim())
        .bind(b.status.as_deref().unwrap_or("published"))
        .execute(&mut *tx)
        .await?;
    let row = competency(&mut tx, topic_id, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "competency.create", "competency")
            .entity(id)
            .after(&row),
    )
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(row)))
}

#[utoipa::path(put, path = "/api/v1/admin/topics/{id}/competencies/{competency_id}", tag = "admin", request_body = CompetencyBody,
    responses((status = 200, body = CompetencyDto), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_update_competency(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path((topic_id, id)): Path<(Uuid, Uuid)>,
    JsonBody(b): JsonBody<CompetencyBody>,
) -> AppResult<Json<CompetencyDto>> {
    check_competency(&b, false)?;
    let mut tx = state.db.begin().await?;
    let before = competency(&mut tx, topic_id, id).await?;
    sqlx::query(
        "UPDATE competencies SET code = COALESCE($2, code), description = COALESCE($3, description),
                status = COALESCE($4, status), updated_at = now() WHERE id = $1",
    )
    .bind(id)
    .bind(b.code.as_deref().map(str::trim))
    .bind(b.description.as_deref().map(str::trim))
    .bind(b.status.as_deref())
    .execute(&mut *tx)
    .await?;
    let after = competency(&mut tx, topic_id, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "competency.update", "competency")
            .entity(id)
            .before(&before)
            .after(&after),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

#[utoipa::path(delete, path = "/api/v1/admin/topics/{id}/competencies/{competency_id}", tag = "admin",
    responses((status = 204), (status = 404, body = ErrorBody), (status = 409, body = ErrorBody)))]
async fn admin_delete_competency(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path((topic_id, id)): Path<(Uuid, Uuid)>,
) -> AppResult<StatusCode> {
    let mut tx = state.db.begin().await?;
    let before = competency(&mut tx, topic_id, id).await?;
    sqlx::query("DELETE FROM competencies WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "competency.delete", "competency")
            .entity(id)
            .before(&before),
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
