use axum::{extract::State, routing::get, Json, Router};
use serde::Deserialize;
use utoipa::{IntoParams, OpenApi};
use uuid::Uuid;

use super::service::{self, AttemptAllowance, ExamCard, ExamDetail, ModeInfo, SubjectRef};
use crate::{
    error::{AppError, AppResult},
    http::extract::{CurrentUser, Path, Query},
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(modes, list, detail),
    components(schemas(ExamCard, ExamDetail, ModeInfo, SubjectRef, AttemptAllowance))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/exams/modes", get(modes))
        .route("/exams", get(list))
        .route("/exams/{id}", get(detail))
}

#[derive(Deserialize, IntoParams)]
struct ListQuery {
    /// exam_mode
    mode: Option<String>,
}

#[utoipa::path(get, path = "/api/v1/exams/modes", tag = "exams", responses((status = 200, body = [ModeInfo])))]
async fn modes(State(state): State<AppState>, user: CurrentUser) -> AppResult<Json<Vec<ModeInfo>>> {
    Ok(Json(service::modes(&state, user.id).await?))
}

#[utoipa::path(get, path = "/api/v1/exams", tag = "exams", params(ListQuery), responses((status = 200, body = [ExamCard])))]
async fn list(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(q): Query<ListQuery>,
) -> AppResult<Json<Vec<ExamCard>>> {
    let mode = match q.mode.as_deref() {
        None | Some("") => None,
        Some(m @ ("practice" | "challenge" | "mock_board" | "review")) => Some(m),
        Some(_) => return Err(AppError::field("mode", "Unknown exam mode.")),
    };
    Ok(Json(service::list(&state, user.id, mode).await?))
}

#[utoipa::path(get, path = "/api/v1/exams/{id}", tag = "exams", responses((status = 200, body = ExamDetail)))]
async fn detail(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ExamDetail>> {
    service::detail(&state, user.id, id)
        .await?
        .map(Json)
        .ok_or(AppError::NotFound)
}
