use std::collections::{BTreeSet, HashMap};

use chrono::NaiveDate;
use serde_json::Value;
use sqlx::{types::Json, FromRow, PgConnection, PgExecutor};
use uuid::Uuid;

use super::levels::{LevelConfig, Rank};
use crate::error::AppResult;

#[derive(Debug, Clone, FromRow)]
pub struct XpCfg {
    pub event: String,
    pub amount: i32,
    pub daily_cap: Option<i32>,
    pub enabled: bool,
}

pub async fn xp_config<'e>(db: impl PgExecutor<'e>) -> AppResult<HashMap<String, XpCfg>> {
    let rows: Vec<XpCfg> =
        sqlx::query_as("SELECT event, amount, daily_cap, enabled FROM xp_config")
            .fetch_all(db)
            .await?;
    Ok(rows.into_iter().map(|r| (r.event.clone(), r)).collect())
}

pub async fn level_config<'e>(db: impl PgExecutor<'e>) -> AppResult<LevelConfig> {
    let row: Option<(i32, f64)> =
        sqlx::query_as("SELECT base_xp, growth_pct FROM level_config WHERE id = 1")
            .fetch_optional(db)
            .await?;
    Ok(row
        .map(|(b, g)| LevelConfig {
            base_xp: b as i64,
            growth_pct: g,
        })
        .unwrap_or_default())
}

pub async fn ranks<'e>(db: impl PgExecutor<'e>) -> AppResult<Vec<Rank>> {
    Ok(
        sqlx::query_as("SELECT name, min_xp FROM ranks ORDER BY min_xp")
            .fetch_all(db)
            .await?,
    )
}

pub async fn total_xp<'e>(db: impl PgExecutor<'e>, user_id: Uuid) -> AppResult<i64> {
    let row: (i64,) =
        sqlx::query_as("SELECT COALESCE(sum(amount), 0)::bigint FROM xp_ledger WHERE user_id = $1")
            .bind(user_id)
            .fetch_one(db)
            .await?;
    Ok(row.0)
}

pub async fn xp_used_today(
    conn: &mut PgConnection,
    user_id: Uuid,
    event: &str,
    day: NaiveDate,
) -> AppResult<i64> {
    let row: (i64,) = sqlx::query_as(
        "SELECT COALESCE(sum(amount), 0)::bigint FROM xp_ledger WHERE user_id = $1 AND event = $2 AND local_date = $3",
    )
    .bind(user_id)
    .bind(event)
    .bind(day)
    .fetch_one(conn)
    .await?;
    Ok(row.0)
}

/// Insert one ledger row; returns the amount inserted (0 when the idempotency key already exists).
#[allow(clippy::too_many_arguments)]
pub async fn insert_ledger(
    conn: &mut PgConnection,
    user_id: Uuid,
    event: &str,
    amount: i32,
    key: &str,
    attempt_id: Option<Uuid>,
    ref_id: Option<Uuid>,
    day: NaiveDate,
) -> AppResult<i32> {
    let row: Option<(i32,)> = sqlx::query_as(
        "INSERT INTO xp_ledger (id, user_id, event, amount, idempotency_key, attempt_id, ref_id, local_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING amount",
    )
    .bind(Uuid::now_v7())
    .bind(user_id)
    .bind(event)
    .bind(amount)
    .bind(key)
    .bind(attempt_id)
    .bind(ref_id)
    .bind(day)
    .fetch_optional(conn)
    .await?;
    Ok(row.map(|r| r.0).unwrap_or(0))
}

pub async fn existing_keys(
    conn: &mut PgConnection,
    keys: &[String],
) -> AppResult<BTreeSet<String>> {
    let rows: Vec<(String,)> =
        sqlx::query_as("SELECT idempotency_key FROM xp_ledger WHERE idempotency_key = ANY($1)")
            .bind(keys)
            .fetch_all(conn)
            .await?;
    Ok(rows.into_iter().map(|r| r.0).collect())
}

#[allow(clippy::too_many_arguments)]
pub async fn insert_ledger_batch(
    conn: &mut PgConnection,
    user_id: Uuid,
    event: &str,
    amount: i32,
    keys: &[String],
    ref_ids: &[Uuid],
    attempt_id: Option<Uuid>,
    day: NaiveDate,
) -> AppResult<i64> {
    let ids: Vec<Uuid> = keys.iter().map(|_| Uuid::now_v7()).collect();
    let row: (i64,) = sqlx::query_as(
        "WITH ins AS (
            INSERT INTO xp_ledger (id, user_id, event, amount, idempotency_key, attempt_id, ref_id, local_date)
            SELECT i, $2, $3, $4, k, $7, r, $8 FROM unnest($1::uuid[], $5::text[], $6::uuid[]) AS t(i, k, r)
            ON CONFLICT (idempotency_key) DO NOTHING
            RETURNING amount)
         SELECT COALESCE(sum(amount), 0)::bigint FROM ins",
    )
    .bind(&ids)
    .bind(user_id)
    .bind(event)
    .bind(amount)
    .bind(keys)
    .bind(ref_ids)
    .bind(attempt_id)
    .bind(day)
    .fetch_one(conn)
    .await?;
    Ok(row.0)
}

pub async fn passed_mock_recently(
    conn: &mut PgConnection,
    user_id: Uuid,
    exam_id: Uuid,
    attempt_id: Uuid,
) -> AppResult<bool> {
    let row: (bool,) = sqlx::query_as(
        "SELECT EXISTS (
            SELECT 1 FROM attempts
            WHERE user_id = $1 AND exam_id = $2 AND id <> $3 AND mode = 'mock_board'
              AND passed IS TRUE AND submitted_at > now() - interval '7 days')",
    )
    .bind(user_id)
    .bind(exam_id)
    .bind(attempt_id)
    .fetch_one(conn)
    .await?;
    Ok(row.0)
}

/// (subject_id, correct, answered) across the learner's finalised attempts for the given subjects.
pub async fn subject_accuracy(
    conn: &mut PgConnection,
    user_id: Uuid,
    subjects: &[Uuid],
) -> AppResult<Vec<(Uuid, i64, i64)>> {
    Ok(sqlx::query_as(
        "SELECT ai.subject_id,
                count(*) FILTER (WHERE ai.is_correct)::bigint,
                count(*) FILTER (WHERE ai.selected_key IS NOT NULL)::bigint
         FROM attempt_items ai JOIN attempts a ON a.id = ai.attempt_id
         WHERE a.user_id = $1 AND a.status <> 'in_progress' AND ai.subject_id = ANY($2)
         GROUP BY ai.subject_id",
    )
    .bind(user_id)
    .bind(subjects)
    .fetch_all(conn)
    .await?)
}

// ------------------------------------------------------------------ goals

#[derive(Debug, Clone, FromRow)]
pub struct GoalRow {
    pub id: Uuid,
    pub title: String,
    pub period: String,
    pub kind: String,
    pub target: i32,
    pub xp: i32,
    pub progress: i32,
    pub completed: bool,
}

pub async fn goals_with_progress<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    period: Option<&str>,
    day_start: NaiveDate,
    week_start: NaiveDate,
) -> AppResult<Vec<GoalRow>> {
    Ok(sqlx::query_as(
        "SELECT g.id, g.title, g.period, g.kind, g.target, g.xp,
                COALESCE(gp.progress, 0) AS progress, (gp.completed_at IS NOT NULL) AS completed
         FROM goal_definitions g
         LEFT JOIN goal_progress gp ON gp.goal_id = g.id AND gp.user_id = $1
              AND gp.period_start = CASE g.period WHEN 'daily' THEN $3::date ELSE $4::date END
         WHERE g.active AND ($2::text IS NULL OR g.period = $2)
         ORDER BY CASE g.period WHEN 'daily' THEN 0 ELSE 1 END, g.sort_order, g.created_at",
    )
    .bind(user_id)
    .bind(period)
    .bind(day_start)
    .bind(week_start)
    .fetch_all(db)
    .await?)
}

/// Add `delta` and return (new progress, already_completed_before).
pub async fn bump_goal(
    conn: &mut PgConnection,
    user_id: Uuid,
    goal_id: Uuid,
    period_start: NaiveDate,
    delta: i32,
) -> AppResult<(i32, bool)> {
    let row: (i32, bool) = sqlx::query_as(
        "INSERT INTO goal_progress (user_id, goal_id, period_start, progress)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, goal_id, period_start)
         DO UPDATE SET progress = goal_progress.progress + EXCLUDED.progress, updated_at = now()
         RETURNING progress, (completed_at IS NOT NULL)",
    )
    .bind(user_id)
    .bind(goal_id)
    .bind(period_start)
    .bind(delta)
    .fetch_one(conn)
    .await?;
    Ok(row)
}

pub async fn complete_goal(
    conn: &mut PgConnection,
    user_id: Uuid,
    goal_id: Uuid,
    period_start: NaiveDate,
) -> AppResult<bool> {
    let r = sqlx::query(
        "UPDATE goal_progress SET completed_at = now()
         WHERE user_id = $1 AND goal_id = $2 AND period_start = $3 AND completed_at IS NULL",
    )
    .bind(user_id)
    .bind(goal_id)
    .bind(period_start)
    .execute(conn)
    .await?;
    Ok(r.rows_affected() == 1)
}

pub async fn daily_goal_size<'e>(db: impl PgExecutor<'e>, user_id: Uuid) -> AppResult<String> {
    let row: Option<(String,)> =
        sqlx::query_as("SELECT daily_goal_size FROM learner_profiles WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(db)
            .await?;
    Ok(row.map(|r| r.0).unwrap_or_else(|| "standard".into()))
}

// ------------------------------------------------------------------ achievements / rewards / stats

#[derive(Debug, Clone, FromRow)]
pub struct AchievementRow {
    pub id: Uuid,
    pub name: String,
    pub description: String,
    pub requirement: String,
    pub criteria: Json<Value>,
    pub earned_at: Option<chrono::DateTime<chrono::Utc>>,
}

pub async fn achievements_for<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
) -> AppResult<Vec<AchievementRow>> {
    Ok(sqlx::query_as(
        "SELECT a.id, a.name, a.description, a.requirement, a.criteria, ua.earned_at
         FROM achievements a
         LEFT JOIN user_achievements ua ON ua.achievement_id = a.id AND ua.user_id = $1
         WHERE a.active OR ua.earned_at IS NOT NULL
         ORDER BY a.sort_order, a.created_at",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?)
}

pub async fn grant_achievement(
    conn: &mut PgConnection,
    user_id: Uuid,
    achievement_id: Uuid,
) -> AppResult<bool> {
    let r = sqlx::query(
        "INSERT INTO user_achievements (user_id, achievement_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    )
    .bind(user_id)
    .bind(achievement_id)
    .execute(conn)
    .await?;
    Ok(r.rows_affected() == 1)
}

#[derive(Debug, Clone, FromRow)]
pub struct RewardRow {
    pub id: Uuid,
    pub name: String,
    pub description: String,
    pub requirement: String,
    pub criteria: Json<Value>,
}

pub async fn rewards<'e>(db: impl PgExecutor<'e>) -> AppResult<Vec<RewardRow>> {
    Ok(sqlx::query_as(
        "SELECT id, name, description, requirement, criteria FROM rewards WHERE active ORDER BY sort_order, created_at",
    )
    .fetch_all(db)
    .await?)
}

#[derive(Debug, Clone, Default, FromRow)]
pub struct StatsRow {
    pub answers_total: i64,
    pub practice_done: i64,
    pub challenge_done: i64,
    pub mock_done: i64,
    pub review_done: i64,
    pub mock_passed: i64,
    pub best_timed_score: i32,
    pub total_xp: i64,
}

pub async fn stats<'e>(db: impl PgExecutor<'e>, user_id: Uuid) -> AppResult<StatsRow> {
    Ok(sqlx::query_as(
        "SELECT
            (SELECT count(*) FROM attempt_items ai JOIN attempts a ON a.id = ai.attempt_id
              WHERE a.user_id = $1 AND a.status <> 'in_progress' AND ai.selected_key IS NOT NULL)::bigint AS answers_total,
            count(*) FILTER (WHERE mode = 'practice')::bigint AS practice_done,
            count(*) FILTER (WHERE mode = 'challenge')::bigint AS challenge_done,
            count(*) FILTER (WHERE mode = 'mock_board')::bigint AS mock_done,
            count(*) FILTER (WHERE mode = 'review')::bigint AS review_done,
            count(*) FILTER (WHERE mode = 'mock_board' AND passed)::bigint AS mock_passed,
            COALESCE(max(score_pct) FILTER (WHERE mode IN ('challenge', 'mock_board')), 0) AS best_timed_score,
            (SELECT COALESCE(sum(amount), 0) FROM xp_ledger WHERE user_id = $1)::bigint AS total_xp
         FROM attempts WHERE user_id = $1 AND status <> 'in_progress'",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?)
}

pub async fn study_days<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    since: NaiveDate,
) -> AppResult<BTreeSet<NaiveDate>> {
    let rows: Vec<(NaiveDate,)> = sqlx::query_as(
        "SELECT day FROM study_days WHERE user_id = $1 AND day >= $2 AND answers > 0",
    )
    .bind(user_id)
    .bind(since)
    .fetch_all(db)
    .await?;
    Ok(rows.into_iter().map(|r| r.0).collect())
}

pub async fn record_study<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    day: NaiveDate,
    answers: i32,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO study_days (user_id, day, answers) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, day) DO UPDATE SET answers = study_days.answers + EXCLUDED.answers",
    )
    .bind(user_id)
    .bind(day)
    .bind(answers)
    .execute(db)
    .await?;
    Ok(())
}

pub async fn xp_history<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    since: NaiveDate,
) -> AppResult<Vec<(NaiveDate, i64)>> {
    Ok(sqlx::query_as(
        "SELECT local_date, sum(amount)::bigint FROM xp_ledger
         WHERE user_id = $1 AND local_date >= $2 GROUP BY local_date ORDER BY local_date",
    )
    .bind(user_id)
    .bind(since)
    .fetch_all(db)
    .await?)
}

#[derive(Debug, FromRow)]
pub struct LeaderRow {
    pub user_id: Uuid,
    pub display_name: String,
    pub weekly_xp: i64,
}

pub async fn leaderboard<'e>(
    db: impl PgExecutor<'e>,
    week_start: NaiveDate,
    limit: i64,
) -> AppResult<Vec<LeaderRow>> {
    Ok(sqlx::query_as(
        "SELECT u.id AS user_id, u.display_name, COALESCE(sum(x.amount), 0)::bigint AS weekly_xp
         FROM learner_profiles p
         JOIN users u ON u.id = p.user_id AND u.status = 'active' AND u.role = 'learner'
         LEFT JOIN xp_ledger x ON x.user_id = u.id AND x.local_date >= $1
         WHERE p.leaderboard_opt_in
         GROUP BY u.id, u.display_name
         ORDER BY weekly_xp DESC, u.display_name, u.id
         LIMIT $2",
    )
    .bind(week_start)
    .bind(limit)
    .fetch_all(db)
    .await?)
}

pub async fn leaderboard_opt_in<'e>(db: impl PgExecutor<'e>, user_id: Uuid) -> AppResult<bool> {
    let row: Option<(bool,)> =
        sqlx::query_as("SELECT leaderboard_opt_in FROM learner_profiles WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(db)
            .await?;
    Ok(row.map(|r| r.0).unwrap_or(false))
}
