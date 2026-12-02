use axum::{
    extract::State,
    routing::{get, post},
    Json, Router,
};
use utoipa::OpenApi;
use uuid::Uuid;

use super::service::{self, DownloadItem, PracticeSet, SyncAnswer, SyncBody, SyncResult};
use crate::{
    error::{AppResult, ErrorBody},
    http::extract::{CurrentUser, JsonBody, Path},
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(download, sync),
    components(schemas(PracticeSet, DownloadItem, SyncBody, SyncAnswer, SyncResult))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/practice/sets/{exam_id}/download", get(download))
        .route("/practice/sync", post(sync))
}

#[utoipa::path(get, path = "/api/v1/practice/sets/{exam_id}/download", tag = "offline",
    responses((status = 200, body = PracticeSet), (status = 409, body = ErrorBody)))]
async fn download(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(exam_id): Path<Uuid>,
) -> AppResult<Json<PracticeSet>> {
    Ok(Json(service::download(&state, user.id, exam_id).await?))
}

#[utoipa::path(post, path = "/api/v1/practice/sync", tag = "offline", request_body = SyncBody,
    responses((status = 200, body = SyncResult)))]
async fn sync(
    State(state): State<AppState>,
    user: CurrentUser,
    JsonBody(body): JsonBody<SyncBody>,
) -> AppResult<Json<SyncResult>> {
    Ok(Json(service::sync(&state, user.id, body).await?))
}
