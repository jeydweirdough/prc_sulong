use axum::{extract::State, routing::get, Json, Router};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use utoipa::{OpenApi, ToSchema};
use uuid::Uuid;

use super::repo;
use crate::{
    catalog::routes::{specialization_exists, IdName},
    error::{AppResult, ErrorBody, FieldErrors},
    http::extract::{CurrentUser, JsonBody},
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(get_profile, put_profile),
    components(schemas(ProfileDto, ProfileBody))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new().route("/me/profile", get(get_profile).put(put_profile))
}

#[derive(Serialize, ToSchema)]
pub struct ProfileDto {
    /// `elementary` | `secondary` | null
    pub level: Option<String>,
    pub specialization: Option<IdName>,
    pub target_exam_date: Option<NaiveDate>,
    /// `light` | `standard` | `intensive`
    pub daily_goal_size: String,
    pub leaderboard_opt_in: bool,
    pub setup_completed: bool,
}

#[derive(Deserialize, ToSchema)]
pub struct ProfileBody {
    pub level: Option<String>,
    pub specialization_id: Option<Uuid>,
    pub target_exam_date: Option<NaiveDate>,
    pub daily_goal_size: Option<String>,
    pub leaderboard_opt_in: Option<bool>,
}

fn to_dto(p: repo::ProfileRow) -> ProfileDto {
    ProfileDto {
        level: p.level,
        specialization: p
            .specialization_id
            .zip(p.specialization_name)
            .map(|(id, name)| IdName { id, name }),
        target_exam_date: p.target_exam_date,
        daily_goal_size: p.daily_goal_size,
        leaderboard_opt_in: p.leaderboard_opt_in,
        setup_completed: p.setup_completed,
    }
}

#[utoipa::path(get, path = "/api/v1/me/profile", tag = "learner", responses((status = 200, body = ProfileDto)))]
async fn get_profile(
    State(state): State<AppState>,
    user: CurrentUser,
) -> AppResult<Json<ProfileDto>> {
    Ok(Json(to_dto(repo::profile(&state.db, user.id).await?)))
}

/// Saves the learner setup. The first save marks setup as completed.
#[utoipa::path(put, path = "/api/v1/me/profile", tag = "learner", request_body = ProfileBody,
    responses((status = 200, body = ProfileDto), (status = 422, body = ErrorBody)))]
async fn put_profile(
    State(state): State<AppState>,
    user: CurrentUser,
    JsonBody(b): JsonBody<ProfileBody>,
) -> AppResult<Json<ProfileDto>> {
    let mut errs = FieldErrors::new();
    let level = b.level.as_deref().filter(|l| !l.is_empty());
    errs.check(
        matches!(level, None | Some("elementary") | Some("secondary")),
        "level",
        "Choose Elementary or Secondary.",
    );
    let size = b.daily_goal_size.as_deref().unwrap_or("standard");
    errs.check(
        matches!(size, "light" | "standard" | "intensive"),
        "daily_goal_size",
        "Choose light, standard or intensive.",
    );
    if let Some(id) = b.specialization_id {
        errs.check(
            specialization_exists(&state.db, id).await?,
            "specialization_id",
            "Choose one of the listed specializations.",
        );
    } else if level == Some("secondary") {
        errs.add("specialization_id", "Secondary learners choose a major.");
    }
    if let Some(d) = b.target_exam_date {
        errs.check(
            d >= state.clock.today() - chrono::Duration::days(1),
            "target_exam_date",
            "Choose a date that has not passed.",
        );
    }
    errs.finish()?;
    repo::upsert_profile(
        &state.db,
        user.id,
        level,
        b.specialization_id,
        b.target_exam_date,
        size,
        b.leaderboard_opt_in.unwrap_or(false),
    )
    .await?;
    Ok(Json(to_dto(repo::profile(&state.db, user.id).await?)))
}
