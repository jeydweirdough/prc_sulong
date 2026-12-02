//! Exam and exam-config persistence shared by the learner exam catalog, the examination engine
//! and the admin exam editor.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{types::Json, FromRow, PgExecutor};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::AppResult;

/// One question-pool rule. Picks `count` published questions matching all given filters.
#[derive(Clone, Debug, Serialize, Deserialize, ToSchema, PartialEq)]
pub struct PoolRule {
    pub subject_id: Option<Uuid>,
    pub topic_id: Option<Uuid>,
    pub difficulty: Option<String>,
    pub count: i32,
}

/// An exam joined with its current config and subject.
#[derive(Clone, Debug, FromRow, Serialize)]
pub struct ExamWithConfig {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub mode: String,
    pub status: String,
    pub sort_order: i32,
    pub subject_id: Option<Uuid>,
    pub subject_name: Option<String>,
    pub subject_kind: Option<String>,
    pub subject_code: Option<String>,
    pub config_id: Uuid,
    pub config_version: i32,
    pub duration_seconds: Option<i32>,
    pub item_count: i32,
    pub passing_score: Option<i32>,
    pub part_floor: i32,
    pub randomize_questions: bool,
    pub randomize_choices: bool,
    pub hints_enabled: bool,
    pub feedback_policy: String,
    pub attempt_limit: Option<i32>,
    pub attempt_period: Option<String>,
    pub pool_rules: Json<Vec<PoolRule>>,
}

pub const EXAM_WITH_CONFIG_SELECT: &str = "
    SELECT e.id, e.title, e.description, e.mode, e.status, e.sort_order,
           e.subject_id, s.name AS subject_name, s.kind AS subject_kind, s.code AS subject_code,
           c.id AS config_id, c.version AS config_version, c.duration_seconds, c.item_count,
           c.passing_score, c.part_floor, c.randomize_questions, c.randomize_choices, c.hints_enabled,
           c.feedback_policy, c.attempt_limit, c.attempt_period, c.pool_rules
    FROM exams e
    JOIN exam_configs c ON c.id = e.current_config_id
    LEFT JOIN subjects s ON s.id = e.subject_id";

pub async fn published_exams<'e>(
    db: impl PgExecutor<'e>,
    mode: Option<&str>,
) -> AppResult<Vec<ExamWithConfig>> {
    let sql = format!(
        "{EXAM_WITH_CONFIG_SELECT}
         WHERE e.status = 'published' AND ($1::text IS NULL OR e.mode = $1)
         ORDER BY e.sort_order, e.created_at"
    );
    Ok(sqlx::query_as(&sql).bind(mode).fetch_all(db).await?)
}

pub async fn exam_by_id<'e>(
    db: impl PgExecutor<'e>,
    id: Uuid,
) -> AppResult<Option<ExamWithConfig>> {
    let sql = format!("{EXAM_WITH_CONFIG_SELECT} WHERE e.id = $1");
    Ok(sqlx::query_as(&sql).bind(id).fetch_optional(db).await?)
}

/// Attempt counts per exam for one learner since the given instants (one row per exam).
#[derive(Debug, FromRow)]
pub struct AttemptUsage {
    pub exam_id: Uuid,
    pub day: i64,
    pub week: i64,
    pub month: i64,
}

pub async fn attempt_usage<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    day_start: DateTime<Utc>,
    week_start: DateTime<Utc>,
    month_start: DateTime<Utc>,
) -> AppResult<Vec<AttemptUsage>> {
    Ok(sqlx::query_as(
        "SELECT exam_id,
                count(*) FILTER (WHERE started_at >= $2) AS day,
                count(*) FILTER (WHERE started_at >= $3) AS week,
                count(*) FILTER (WHERE started_at >= $4) AS month
         FROM attempts
         WHERE user_id = $1 AND started_at >= LEAST($2, $3, $4) AND source = 'online'
         GROUP BY exam_id",
    )
    .bind(user_id)
    .bind(day_start)
    .bind(week_start)
    .bind(month_start)
    .fetch_all(db)
    .await?)
}
