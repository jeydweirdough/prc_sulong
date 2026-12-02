use axum::{extract::State, routing::get, Json, Router};
use serde::Serialize;
use utoipa::{OpenApi, ToSchema};

use super::repo;
use crate::{error::AppResult, http::extract::AdminUser, state::AppState};

#[derive(OpenApi)]
#[openapi(paths(overview), components(schemas(AdminOverview, QuestionCounts)))]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new().route("/overview", get(overview))
}

#[derive(Serialize, ToSchema)]
pub struct QuestionCounts {
    pub draft: i64,
    pub published: i64,
    pub archived: i64,
}

#[derive(Serialize, ToSchema)]
pub struct AdminOverview {
    pub learners: i64,
    pub active_7d: i64,
    pub attempts_7d: i64,
    pub avg_score_7d: Option<i32>,
    pub questions: QuestionCounts,
    pub live_attempts: i64,
}

#[utoipa::path(
    operation_id = "admin_overview",get, path = "/api/v1/admin/overview", tag = "admin", responses((status = 200, body = AdminOverview)))]
async fn overview(State(state): State<AppState>, _a: AdminUser) -> AppResult<Json<AdminOverview>> {
    let r =
        repo::admin_overview(&state.db, state.clock.today() - chrono::Duration::days(6)).await?;
    Ok(Json(AdminOverview {
        learners: r.learners,
        active_7d: r.active_7d,
        attempts_7d: r.attempts_7d,
        avg_score_7d: r.avg_score_7d,
        questions: QuestionCounts {
            draft: r.draft,
            published: r.published,
            archived: r.archived,
        },
        live_attempts: r.live_attempts,
    }))
}
