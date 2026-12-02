use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::{get, post, put},
    Json, Router,
};
use serde::{Deserialize, Deserializer};
use utoipa::{OpenApi, ToSchema};
use uuid::Uuid;

use super::{
    repo::{self, Choice, TopicResult},
    service::{
        self, AttemptItem, AttemptResult, AttemptState, AttemptSummary, ItemFeedback, ReviewItem,
        ReviewPayload, SaveItemResponse,
    },
};
use crate::{
    error::{AppError, AppResult, ErrorBody},
    gamification::service::XpAward,
    http::{
        extract::{CurrentUser, JsonBody, Path, Query},
        pagination::{Page, PageParams},
    },
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(
        start,
        get_attempt,
        save_item,
        set_position,
        submit,
        results,
        review,
        my_attempts
    ),
    components(schemas(
        AttemptState,
        AttemptItem,
        ItemFeedback,
        Choice,
        AttemptResult,
        TopicResult,
        XpAward,
        ReviewPayload,
        ReviewItem,
        SaveItemResponse,
        SaveItemBody,
        PositionBody,
        SubmitBody,
        AttemptSummary
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/exams/{id}/attempts", post(start))
        .route("/attempts/{id}", get(get_attempt))
        .route("/attempts/{id}/items/{position}", put(save_item))
        .route("/attempts/{id}/position", put(set_position))
        .route("/attempts/{id}/submit", post(submit))
        .route("/attempts/{id}/results", get(results))
        .route("/attempts/{id}/review", get(review))
        .route("/me/attempts", get(my_attempts))
}

/// Distinguishes an absent field (None) from an explicit null (Some(None)).
fn double_option<'de, D, T>(d: D) -> Result<Option<Option<T>>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::<T>::deserialize(d).map(Some)
}

#[derive(Deserialize, ToSchema)]
pub struct SaveItemBody {
    /// Display key ("A".."F") or null to clear. Omit to leave the answer unchanged.
    #[serde(default, deserialize_with = "double_option")]
    #[schema(value_type = Option<String>)]
    pub selected_key: Option<Option<String>>,
    pub marked: Option<bool>,
    pub op_id: Option<Uuid>,
}

#[derive(Deserialize, ToSchema)]
pub struct PositionBody {
    pub position: i32,
}

#[derive(Deserialize, ToSchema, Default)]
pub struct SubmitBody {
    pub op_id: Option<Uuid>,
}

/// `Idempotency-Key` header, used when the body carries no `op_id`.
fn header_op(headers: &HeaderMap) -> AppResult<Option<Uuid>> {
    match headers.get("idempotency-key").and_then(|v| v.to_str().ok()) {
        None => Ok(None),
        Some(v) => Uuid::parse_str(v.trim())
            .map(Some)
            .map_err(|_| AppError::field("Idempotency-Key", "Use a UUID.")),
    }
}

#[utoipa::path(post, path = "/api/v1/exams/{id}/attempts", tag = "attempts",
    responses((status = 201, body = AttemptState), (status = 409, body = ErrorBody, description = "exam_unavailable")))]
async fn start(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<(StatusCode, Json<AttemptState>)> {
    Ok((
        StatusCode::CREATED,
        Json(service::start(&state, user.id, id).await?),
    ))
}

#[utoipa::path(get, path = "/api/v1/attempts/{id}", tag = "attempts", responses((status = 200, body = AttemptState), (status = 404, body = ErrorBody)))]
async fn get_attempt(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AttemptState>> {
    Ok(Json(service::attempt_state(&state, user.id, id).await?))
}

#[utoipa::path(put, path = "/api/v1/attempts/{id}/items/{position}", tag = "attempts", request_body = SaveItemBody,
    responses((status = 200, body = SaveItemResponse), (status = 409, body = ErrorBody, description = "attempt_closed")))]
async fn save_item(
    State(state): State<AppState>,
    user: CurrentUser,
    headers: HeaderMap,
    Path((id, position)): Path<(Uuid, i32)>,
    JsonBody(b): JsonBody<SaveItemBody>,
) -> AppResult<Json<SaveItemResponse>> {
    let op = match b.op_id {
        Some(o) => Some(o),
        None => header_op(&headers)?,
    };
    Ok(Json(
        service::save_item(&state, user.id, id, position, b.selected_key, b.marked, op).await?,
    ))
}

#[utoipa::path(put, path = "/api/v1/attempts/{id}/position", tag = "attempts", request_body = PositionBody, responses((status = 204)))]
async fn set_position(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<PositionBody>,
) -> AppResult<StatusCode> {
    service::set_position(&state, user.id, id, b.position).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/api/v1/attempts/{id}/submit", tag = "attempts", request_body = SubmitBody,
    responses((status = 200, body = AttemptResult)))]
async fn submit(
    State(state): State<AppState>,
    user: CurrentUser,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    body: axum::body::Bytes,
) -> AppResult<Json<AttemptResult>> {
    let parsed: SubmitBody = if body.iter().all(u8::is_ascii_whitespace) {
        SubmitBody::default()
    } else {
        serde_json::from_slice(&body)
            .map_err(|e| AppError::validation(format!("Invalid request body: {e}")))?
    };
    let op = match parsed.op_id {
        Some(o) => Some(o),
        None => header_op(&headers)?,
    };
    Ok(Json(service::submit(&state, user.id, id, op).await?))
}

#[utoipa::path(get, path = "/api/v1/attempts/{id}/results", tag = "attempts", responses((status = 200, body = AttemptResult)))]
async fn results(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<AttemptResult>> {
    Ok(Json(service::results(&state, user.id, id).await?))
}

#[utoipa::path(get, path = "/api/v1/attempts/{id}/review", tag = "attempts", responses((status = 200, body = ReviewPayload)))]
async fn review(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ReviewPayload>> {
    Ok(Json(service::review(&state, user.id, id).await?))
}

#[utoipa::path(get, path = "/api/v1/me/attempts", tag = "attempts", params(PageParams),
    responses((status = 200, body = Page<AttemptSummary>)))]
async fn my_attempts(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(p): Query<PageParams>,
) -> AppResult<Json<Page<AttemptSummary>>> {
    service::finalize_overdue_for_user(&state, user.id).await?;
    let rows = repo::summaries_for_user(&state.db, user.id, p.cursor_parts()?, p.limit()).await?;
    let page = p.page(rows, |r| (r.started_at, r.id));
    Ok(Json(Page {
        items: page.items.into_iter().map(AttemptSummary::from).collect(),
        next_cursor: page.next_cursor,
    }))
}
