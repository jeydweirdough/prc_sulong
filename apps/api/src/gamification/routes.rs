use axum::{extract::State, routing::get, Json, Router};
use chrono::{DateTime, Duration, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, OpenApi, ToSchema};
use uuid::Uuid;

use super::{
    repo,
    service::{self, GoalProgress, ProgressDto, RankRef, StreakDay, StreakDto},
};
use crate::{
    error::{AppError, AppResult},
    http::extract::{CurrentUser, Query},
    state::AppState,
    util::week_start,
};

#[derive(OpenApi)]
#[openapi(
    paths(goals, progress, achievements, rewards, leaderboard),
    components(schemas(
        GoalProgress,
        ProgressDto,
        RankRef,
        StreakDay,
        StreakDto,
        ProgressPage,
        RankInfo,
        XpDay,
        AchievementDto,
        RewardDto,
        Leaderboard,
        LeaderEntry
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/me/goals", get(goals))
        .route("/me/progress", get(progress))
        .route("/me/achievements", get(achievements))
        .route("/me/rewards", get(rewards))
        .route("/leaderboard", get(leaderboard))
}

#[derive(Deserialize, IntoParams)]
struct GoalsQuery {
    /// `daily` | `weekly`
    period: Option<String>,
}

#[utoipa::path(get, path = "/api/v1/me/goals", tag = "learner", params(GoalsQuery),
    responses((status = 200, body = [GoalProgress])))]
async fn goals(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(q): Query<GoalsQuery>,
) -> AppResult<Json<Vec<GoalProgress>>> {
    let period = match q.period.as_deref() {
        None | Some("") => None,
        Some(p @ ("daily" | "weekly")) => Some(p),
        Some(_) => return Err(AppError::field("period", "Use daily or weekly.")),
    };
    Ok(Json(
        service::goals(&state.db, &state.clock, user.id, period).await?,
    ))
}

#[derive(Serialize, ToSchema)]
pub struct RankInfo {
    pub name: String,
    pub min_xp: i32,
    pub reached: bool,
}

#[derive(Serialize, ToSchema)]
pub struct XpDay {
    pub date: NaiveDate,
    pub amount: i64,
}

#[derive(Serialize, ToSchema)]
pub struct ProgressPage {
    #[serde(flatten)]
    pub progress: ProgressDto,
    pub ranks: Vec<RankInfo>,
    pub xp_history: Vec<XpDay>,
}

#[utoipa::path(get, path = "/api/v1/me/progress", tag = "learner", responses((status = 200, body = ProgressPage)))]
async fn progress(
    State(state): State<AppState>,
    user: CurrentUser,
) -> AppResult<Json<ProgressPage>> {
    let p = service::progress(&state.db, &state.clock, user.id).await?;
    let ranks = repo::ranks(&state.db).await?;
    let since = state.clock.today() - Duration::days(29);
    let history = repo::xp_history(&state.db, user.id, since).await?;
    // Dense 30-day series so charts need no gap filling.
    let xp_history = (0..30)
        .map(|i| {
            let date = since + Duration::days(i);
            let amount = history
                .iter()
                .find(|h| h.0 == date)
                .map(|h| h.1)
                .unwrap_or(0);
            XpDay { date, amount }
        })
        .collect();
    Ok(Json(ProgressPage {
        ranks: ranks
            .into_iter()
            .map(|r| RankInfo {
                reached: p.total_xp >= r.min_xp as i64,
                name: r.name,
                min_xp: r.min_xp,
            })
            .collect(),
        xp_history,
        progress: p,
    }))
}

#[derive(Serialize, ToSchema)]
pub struct AchievementDto {
    pub id: Uuid,
    pub name: String,
    pub description: String,
    pub earned_at: Option<DateTime<Utc>>,
    pub requirement: String,
}

#[utoipa::path(get, path = "/api/v1/me/achievements", tag = "learner", responses((status = 200, body = [AchievementDto])))]
async fn achievements(
    State(state): State<AppState>,
    user: CurrentUser,
) -> AppResult<Json<Vec<AchievementDto>>> {
    let rows = repo::achievements_for(&state.db, user.id).await?;
    Ok(Json(
        rows.into_iter()
            .map(|a| AchievementDto {
                id: a.id,
                name: a.name,
                description: a.description,
                earned_at: a.earned_at,
                requirement: a.requirement,
            })
            .collect(),
    ))
}

#[derive(Serialize, ToSchema)]
pub struct RewardDto {
    pub id: Uuid,
    pub name: String,
    pub description: String,
    pub unlocked: bool,
    pub requirement: String,
}

#[utoipa::path(get, path = "/api/v1/me/rewards", tag = "learner", responses((status = 200, body = [RewardDto])))]
async fn rewards(
    State(state): State<AppState>,
    user: CurrentUser,
) -> AppResult<Json<Vec<RewardDto>>> {
    let stats = service::user_stats(&state.db, &state.clock, user.id).await?;
    let rows = repo::rewards(&state.db).await?;
    Ok(Json(
        rows.into_iter()
            .map(|r| RewardDto {
                unlocked: service::criteria_met(&r.criteria.0, &stats),
                id: r.id,
                name: r.name,
                description: r.description,
                requirement: r.requirement,
            })
            .collect(),
    ))
}

#[derive(Serialize, ToSchema)]
pub struct LeaderEntry {
    pub rank: i32,
    pub display_name: String,
    pub weekly_xp: i64,
    pub is_me: bool,
}

#[derive(Serialize, ToSchema)]
pub struct Leaderboard {
    pub opted_in: bool,
    pub entries: Vec<LeaderEntry>,
}

/// Weekly XP among opted-in learners only. Empty unless the caller has opted in.
#[utoipa::path(get, path = "/api/v1/leaderboard", tag = "learner", responses((status = 200, body = Leaderboard)))]
async fn leaderboard(
    State(state): State<AppState>,
    user: CurrentUser,
) -> AppResult<Json<Leaderboard>> {
    let opted_in = repo::leaderboard_opt_in(&state.db, user.id).await?;
    if !opted_in {
        return Ok(Json(Leaderboard {
            opted_in,
            entries: vec![],
        }));
    }
    let rows = repo::leaderboard(&state.db, week_start(state.clock.today()), 50).await?;
    Ok(Json(Leaderboard {
        opted_in,
        entries: rows
            .into_iter()
            .enumerate()
            .map(|(i, r)| LeaderEntry {
                rank: i as i32 + 1,
                is_me: r.user_id == user.id,
                display_name: r.display_name,
                weekly_xp: r.weekly_xp,
            })
            .collect(),
    }))
}
