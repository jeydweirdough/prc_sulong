use axum::{extract::State, http::StatusCode, routing::post, Json, Router};
use utoipa::OpenApi;

use super::service;
use crate::{
    attempts::service::AttemptState,
    error::{AppResult, ErrorBody},
    http::extract::CurrentUser,
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(paths(start_review))]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new().route("/review/attempts", post(start_review))
}

/// Build a Review set from the due review queue, or from recent incorrect answers if nothing is due.
#[utoipa::path(post, path = "/api/v1/review/attempts", tag = "attempts",
    responses((status = 201, body = AttemptState), (status = 409, body = ErrorBody, description = "exam_unavailable")))]
async fn start_review(
    State(state): State<AppState>,
    user: CurrentUser,
) -> AppResult<(StatusCode, Json<AttemptState>)> {
    Ok((
        StatusCode::CREATED,
        Json(service::start_review(&state, user.id).await?),
    ))
}
