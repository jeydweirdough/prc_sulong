//! `GET /admin/reports`: aggregate reports, each computed in a single SQL query.
//! Dates are learner-local (APP_TZ_OFFSET_MINUTES) and inclusive. Finished attempts only,
//! bucketed by their `submitted_at`.

use axum::{extract::State, routing::get, Json, Router};
use chrono::{Duration, NaiveDate};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use utoipa::{IntoParams, OpenApi, ToSchema};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult, ErrorBody},
    http::extract::{AdminUser, Query},
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(reports),
    components(schemas(Reports, DayStat, ModePassRate, SubjectAccuracy, ScoreBucket))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new().route("/reports", get(reports))
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct ReportQuery {
    /// Inclusive start date `YYYY-MM-DD`. Default: 29 days before `to`.
    pub from: Option<NaiveDate>,
    /// Inclusive end date `YYYY-MM-DD`. Default: today.
    pub to: Option<NaiveDate>,
    /// Limit to attempts on exams of this subject (and items of this subject).
    pub subject_id: Option<Uuid>,
}

#[derive(Debug, Serialize, FromRow, ToSchema)]
pub struct DayStat {
    pub date: NaiveDate,
    pub count: i64,
    /// Null on days without finished attempts.
    pub avg_score: Option<i32>,
}

#[derive(Debug, Serialize, FromRow, ToSchema)]
pub struct ModePassRate {
    /// `challenge` | `mock_board` (the modes with pass/fail)
    pub mode: String,
    pub attempts: i64,
    pub passed: i64,
}

#[derive(Debug, Serialize, FromRow, ToSchema)]
pub struct SubjectAccuracy {
    pub subject: String,
    pub kind: String,
    pub accuracy_pct: i32,
    pub answers: i64,
}

#[derive(Debug, Serialize, FromRow, ToSchema)]
pub struct ScoreBucket {
    /// "0-9", "10-19", ... "90-100"
    pub bucket: String,
    pub count: i64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct Reports {
    pub from: NaiveDate,
    pub to: NaiveDate,
    pub attempts_by_day: Vec<DayStat>,
    pub pass_rate_by_mode: Vec<ModePassRate>,
    pub subject_accuracy: Vec<SubjectAccuracy>,
    pub score_distribution: Vec<ScoreBucket>,
}

/// Shared filter: finished attempts in the window, optionally by exam subject.
/// $1 = from (timestamptz), $2 = to-exclusive (timestamptz), $3 = subject_id.
const FINISHED: &str = "
    SELECT a.* FROM attempts a JOIN exams e ON e.id = a.exam_id
    WHERE a.status <> 'in_progress' AND a.submitted_at >= $1 AND a.submitted_at < $2
      AND ($3::uuid IS NULL OR e.subject_id = $3)";

#[utoipa::path(get, path = "/api/v1/admin/reports", tag = "admin", params(ReportQuery),
    responses((status = 200, body = Reports), (status = 422, body = ErrorBody)))]
async fn reports(
    State(state): State<AppState>,
    _a: AdminUser,
    Query(q): Query<ReportQuery>,
) -> AppResult<Json<Reports>> {
    let to = q.to.unwrap_or_else(|| state.clock.today());
    let from = q.from.unwrap_or(to - Duration::days(29));
    if from > to {
        return Err(AppError::field(
            "from",
            "The start date must not be after the end date.",
        ));
    }
    if (to - from).num_days() > 366 {
        return Err(AppError::field(
            "from",
            "Choose a range of at most 366 days.",
        ));
    }
    let start = state.clock.start_of(from);
    let end = state.clock.start_of(to + Duration::days(1));
    let offset = state.config.tz_offset_minutes;
    let db = &state.db;

    let attempts_by_day: Vec<DayStat> = sqlx::query_as(&format!(
        "WITH f AS ({FINISHED})
         SELECT d::date AS date, count(f.id)::bigint AS count, round(avg(f.score_pct))::int AS avg_score
         FROM generate_series($4::date, $5::date, interval '1 day') AS d
         LEFT JOIN f ON ((f.submitted_at AT TIME ZONE 'UTC') + make_interval(mins => $6))::date = d::date
         GROUP BY d ORDER BY d"
    ))
    .bind(start)
    .bind(end)
    .bind(q.subject_id)
    .bind(from)
    .bind(to)
    .bind(offset)
    .fetch_all(db)
    .await?;

    let pass_rate_by_mode: Vec<ModePassRate> = sqlx::query_as(&format!(
        "WITH f AS ({FINISHED})
         SELECT m.mode, count(f.id)::bigint AS attempts, count(f.id) FILTER (WHERE f.passed)::bigint AS passed
         FROM (VALUES ('challenge', 1), ('mock_board', 2)) AS m(mode, ord)
         LEFT JOIN f ON f.mode = m.mode
         GROUP BY m.mode, m.ord ORDER BY m.ord"
    ))
    .bind(start)
    .bind(end)
    .bind(q.subject_id)
    .fetch_all(db)
    .await?;

    let subject_accuracy: Vec<SubjectAccuracy> = sqlx::query_as(&format!(
        "WITH f AS ({FINISHED})
         SELECT s.name AS subject, s.kind,
                round(100.0 * count(*) FILTER (WHERE ai.is_correct) / count(*))::int AS accuracy_pct,
                count(*)::bigint AS answers
         FROM f JOIN attempt_items ai ON ai.attempt_id = f.id
         JOIN subjects s ON s.id = ai.subject_id
         WHERE ai.selected_key IS NOT NULL AND ($3::uuid IS NULL OR ai.subject_id = $3)
         GROUP BY s.id, s.name, s.kind, s.sort_order ORDER BY s.sort_order"
    ))
    .bind(start)
    .bind(end)
    .bind(q.subject_id)
    .fetch_all(db)
    .await?;

    let score_distribution: Vec<ScoreBucket> = sqlx::query_as(&format!(
        "WITH f AS ({FINISHED})
         SELECT CASE WHEN b = 9 THEN '90-100' ELSE (b * 10)::text || '-' || (b * 10 + 9)::text END AS bucket,
                count(f.id)::bigint AS count
         FROM generate_series(0, 9) AS b
         LEFT JOIN f ON LEAST(f.score_pct / 10, 9) = b
         GROUP BY b ORDER BY b"
    ))
    .bind(start)
    .bind(end)
    .bind(q.subject_id)
    .fetch_all(db)
    .await?;

    Ok(Json(Reports {
        from,
        to,
        attempts_by_day,
        pass_rate_by_mode,
        subject_accuracy,
        score_distribution,
    }))
}
