use axum::{extract::State, routing::get, Json, Router};
use utoipa::OpenApi;

use super::{
    readiness::{Evidence, Readiness, ReadinessPart},
    service::{
        self, Analytics, NextStep, Overview, PersonalBest, ReviewTopic, SubjectStat, TopicStat,
        TrendPoint,
    },
};
use crate::{error::AppResult, http::extract::CurrentUser, state::AppState};

#[derive(OpenApi)]
#[openapi(
    paths(overview, analytics),
    components(schemas(
        Overview,
        NextStep,
        ReviewTopic,
        Readiness,
        ReadinessPart,
        Evidence,
        Analytics,
        SubjectStat,
        TopicStat,
        PersonalBest,
        TrendPoint
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/me/overview", get(overview))
        .route("/me/analytics", get(analytics))
}

#[utoipa::path(get, path = "/api/v1/me/overview", tag = "learner", responses((status = 200, body = Overview)))]
async fn overview(State(state): State<AppState>, user: CurrentUser) -> AppResult<Json<Overview>> {
    Ok(Json(
        service::overview(&state, user.id, &user.display_name).await?,
    ))
}

#[utoipa::path(get, path = "/api/v1/me/analytics", tag = "learner", responses((status = 200, body = Analytics)))]
async fn analytics(State(state): State<AppState>, user: CurrentUser) -> AppResult<Json<Analytics>> {
    Ok(Json(service::analytics(&state, user.id).await?))
}
