//! `/admin/questions`: bank, versions, publish/archive, duplicate check and CSV import.

use axum::{
    extract::{DefaultBodyLimit, Multipart, State},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use utoipa::{IntoParams, OpenApi, ToSchema};
use uuid::Uuid;

use super::{
    import::{self, ImportCommitBody, ImportCommitResult, ImportPreview, ImportRow, ImportRowData},
    repo::{self, DuplicateMatch, ListFilter, QuestionDto, VersionDto},
    service::{self, DuplicateCheckBody, DuplicateCheckResult, QuestionBody, QuestionDetail},
};
use crate::{
    attempts::repo::Choice,
    error::{AppError, AppResult, ErrorBody},
    http::{
        extract::{AdminUser, ClientMeta, JsonBody, Path, Query},
        pagination::{Page, PageParams},
    },
    state::AppState,
};

const IMPORT_MAX_BYTES: usize = 5 * 1024 * 1024;

#[derive(OpenApi)]
#[openapi(
    paths(
        list_questions,
        create_question,
        get_question,
        update_question,
        publish_question,
        archive_question,
        check_duplicate,
        import_preview,
        import_commit
    ),
    components(schemas(
        QuestionDto,
        VersionDto,
        QuestionDetail,
        QuestionBody,
        Choice,
        DuplicateCheckBody,
        DuplicateCheckResult,
        DuplicateMatch,
        ImportPreview,
        ImportRow,
        ImportRowData,
        ImportCommitResult,
        ImportCommitBody,
        ImportUpload,
        ErrorBody
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/questions", get(list_questions).post(create_question))
        .route("/questions/check-duplicate", post(check_duplicate))
        .route(
            "/questions/import",
            post(import_preview).layer(DefaultBodyLimit::max(IMPORT_MAX_BYTES)),
        )
        .route("/questions/import/{import_id}/commit", post(import_commit))
        .route("/questions/{id}", get(get_question).put(update_question))
        .route("/questions/{id}/publish", post(publish_question))
        .route("/questions/{id}/archive", post(archive_question))
}

#[derive(Debug, Deserialize, IntoParams)]
struct ListQuery {
    q: Option<String>,
    subject_id: Option<Uuid>,
    topic_id: Option<Uuid>,
    difficulty: Option<String>,
    status: Option<String>,
    /// Exact tag match.
    tag: Option<String>,
    cursor: Option<String>,
    limit: Option<i64>,
}

fn blank(s: &Option<String>) -> Option<&str> {
    s.as_deref().map(str::trim).filter(|s| !s.is_empty())
}

#[utoipa::path(get, path = "/api/v1/admin/questions", tag = "admin", params(ListQuery),
    responses((status = 200, body = Page<QuestionDto>)))]
async fn list_questions(
    State(state): State<AppState>,
    _a: AdminUser,
    Query(q): Query<ListQuery>,
) -> AppResult<Json<Page<QuestionDto>>> {
    let p = PageParams {
        cursor: q.cursor.clone(),
        limit: q.limit,
    };
    let difficulty = blank(&q.difficulty);
    if let Some(d) = difficulty {
        if !matches!(d, "easy" | "medium" | "hard") {
            return Err(AppError::field("difficulty", "Use easy, medium or hard."));
        }
    }
    let status = blank(&q.status);
    if let Some(s) = status {
        if !matches!(s, "draft" | "published" | "archived") {
            return Err(AppError::field(
                "status",
                "Use draft, published or archived.",
            ));
        }
    }
    let tag = blank(&q.tag).map(|t| t.to_lowercase());
    let f = ListFilter {
        q: blank(&q.q),
        subject_id: q.subject_id,
        topic_id: q.topic_id,
        difficulty,
        status,
        tag: tag.as_deref(),
    };
    let rows = repo::list(&state.db, &f, p.cursor_parts()?, p.limit()).await?;
    Ok(Json(p.page(rows, |r| (r.created_at, r.id))))
}

#[utoipa::path(post, path = "/api/v1/admin/questions", tag = "admin", request_body = QuestionBody,
    responses((status = 201, body = QuestionDetail), (status = 422, body = ErrorBody)))]
async fn create_question(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(b): JsonBody<QuestionBody>,
) -> AppResult<(StatusCode, Json<QuestionDetail>)> {
    Ok((
        StatusCode::CREATED,
        Json(service::create(&state, &meta, admin.0.id, &b).await?),
    ))
}

#[utoipa::path(get, path = "/api/v1/admin/questions/{id}", tag = "admin",
    responses((status = 200, body = QuestionDetail), (status = 404, body = ErrorBody)))]
async fn get_question(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<QuestionDetail>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(service::detail(&mut conn, id).await?))
}

/// Creates a new version (and may reclassify the question).
#[utoipa::path(put, path = "/api/v1/admin/questions/{id}", tag = "admin", request_body = QuestionBody,
    responses((status = 200, body = QuestionDetail), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn update_question(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<QuestionBody>,
) -> AppResult<Json<QuestionDetail>> {
    Ok(Json(
        service::update(&state, &meta, admin.0.id, id, &b).await?,
    ))
}

#[utoipa::path(post, path = "/api/v1/admin/questions/{id}/publish", tag = "admin",
    responses((status = 200, body = QuestionDetail), (status = 404, body = ErrorBody)))]
async fn publish_question(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<Json<QuestionDetail>> {
    Ok(Json(
        service::set_status(&state, &meta, admin.0.id, id, "published").await?,
    ))
}

#[utoipa::path(post, path = "/api/v1/admin/questions/{id}/archive", tag = "admin",
    responses((status = 200, body = QuestionDetail), (status = 404, body = ErrorBody)))]
async fn archive_question(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<Json<QuestionDetail>> {
    Ok(Json(
        service::set_status(&state, &meta, admin.0.id, id, "archived").await?,
    ))
}

#[utoipa::path(post, path = "/api/v1/admin/questions/check-duplicate", tag = "admin", request_body = DuplicateCheckBody,
    responses((status = 200, body = DuplicateCheckResult)))]
async fn check_duplicate(
    State(state): State<AppState>,
    _a: AdminUser,
    JsonBody(b): JsonBody<DuplicateCheckBody>,
) -> AppResult<Json<DuplicateCheckResult>> {
    Ok(Json(service::check_duplicate(&state, &b).await?))
}

/// Multipart form with a single CSV `file` field.
#[derive(ToSchema)]
#[allow(dead_code)]
struct ImportUpload {
    #[schema(value_type = String, format = Binary)]
    file: Vec<u8>,
}

#[utoipa::path(post, path = "/api/v1/admin/questions/import", tag = "admin",
    request_body(content = ImportUpload, content_type = "multipart/form-data"),
    responses((status = 200, body = ImportPreview), (status = 422, body = ErrorBody)))]
async fn import_preview(
    State(state): State<AppState>,
    admin: AdminUser,
    mut mp: Multipart,
) -> AppResult<Json<ImportPreview>> {
    let mut bytes = None;
    while let Some(field) = mp
        .next_field()
        .await
        .map_err(|_| AppError::field("file", "The upload could not be read."))?
    {
        if field.name() == Some("file") {
            bytes = Some(field.bytes().await.map_err(|_| {
                AppError::field("file", "The upload could not be read (max 5 MB).")
            })?);
        }
    }
    let bytes =
        bytes.ok_or_else(|| AppError::field("file", "Attach a CSV file in the `file` field."))?;
    Ok(Json(import::preview(&state, admin.0.id, &bytes).await?))
}

#[utoipa::path(post, path = "/api/v1/admin/questions/import/{import_id}/commit", tag = "admin",
    request_body = ImportCommitBody,
    responses((status = 200, body = ImportCommitResult), (status = 404, body = ErrorBody), (status = 409, body = ErrorBody)))]
async fn import_commit(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(import_id): Path<Uuid>,
    body: axum::body::Bytes,
) -> AppResult<Json<ImportCommitResult>> {
    let opts: ImportCommitBody = if body.iter().all(u8::is_ascii_whitespace) {
        ImportCommitBody::default()
    } else {
        serde_json::from_slice(&body)
            .map_err(|e| AppError::validation(format!("Invalid request body: {e}")))?
    };
    Ok(Json(
        import::commit(&state, &meta, admin.0.id, import_id, &opts).await?,
    ))
}
