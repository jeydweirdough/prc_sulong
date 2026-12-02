use chrono::{DateTime, NaiveDate, Utc};
use sqlx::{FromRow, PgExecutor};
use uuid::Uuid;

use crate::error::AppResult;

/// Finished Mock Board scores by part kind, newest first. Specialization mocks count only for the
/// learner's own specialization.
pub async fn mock_scores<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    spec: Option<Uuid>,
) -> AppResult<Vec<(String, i32)>> {
    Ok(sqlx::query_as(
        "SELECT s.kind, a.score_pct
         FROM attempts a JOIN exams e ON e.id = a.exam_id JOIN subjects s ON s.id = e.subject_id
         WHERE a.user_id = $1 AND a.mode = 'mock_board' AND a.status <> 'in_progress'
           AND (s.kind <> 'specialization' OR s.id = $2)
         ORDER BY a.submitted_at DESC LIMIT 50",
    )
    .bind(user_id)
    .bind(spec)
    .fetch_all(db)
    .await?)
}

/// Challenge + Practice accuracy per part kind: (kind, correct, answered).
pub async fn practice_accuracy<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    spec: Option<Uuid>,
) -> AppResult<Vec<(String, i64, i64)>> {
    Ok(sqlx::query_as(
        "SELECT s.kind, count(*) FILTER (WHERE ai.is_correct)::bigint, count(*)::bigint
         FROM attempt_items ai JOIN attempts a ON a.id = ai.attempt_id JOIN subjects s ON s.id = ai.subject_id
         WHERE a.user_id = $1 AND a.mode IN ('practice', 'challenge') AND a.status <> 'in_progress'
           AND ai.selected_key IS NOT NULL AND (s.kind <> 'specialization' OR s.id = $2)
         GROUP BY s.kind",
    )
    .bind(user_id)
    .bind(spec)
    .fetch_all(db)
    .await?)
}

#[derive(Debug, Default, FromRow)]
pub struct EvidenceRow {
    pub exams: i64,
    pub answers: i64,
    pub finished: i64,
    pub started: i64,
    pub seconds: i64,
}

pub async fn evidence<'e>(db: impl PgExecutor<'e>, user_id: Uuid) -> AppResult<EvidenceRow> {
    Ok(sqlx::query_as(
        "SELECT count(*) FILTER (WHERE a.status <> 'in_progress' AND a.mode IN ('mock_board', 'challenge'))::bigint AS exams,
                COALESCE(sum(c.answered) FILTER (WHERE a.status <> 'in_progress'), 0)::bigint AS answers,
                count(*) FILTER (WHERE a.status <> 'in_progress')::bigint AS finished,
                count(*)::bigint AS started,
                COALESCE(sum(a.duration_seconds_used) FILTER (WHERE a.status <> 'in_progress'), 0)::bigint AS seconds
         FROM attempts a
         LEFT JOIN LATERAL (SELECT count(*) AS answered FROM attempt_items ai
                            WHERE ai.attempt_id = a.id AND ai.selected_key IS NOT NULL) c ON true
         WHERE a.user_id = $1",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?)
}

#[derive(Debug, FromRow)]
pub struct AccuracyRow {
    pub name: String,
    pub subject: String,
    pub kind: String,
    pub correct: i64,
    pub answered: i64,
}

pub async fn subject_accuracy<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
) -> AppResult<Vec<AccuracyRow>> {
    Ok(sqlx::query_as(
        "SELECT s.name, s.name AS subject, s.kind, count(*) FILTER (WHERE ai.is_correct)::bigint AS correct, count(*)::bigint AS answered
         FROM attempt_items ai JOIN attempts a ON a.id = ai.attempt_id JOIN subjects s ON s.id = ai.subject_id
         WHERE a.user_id = $1 AND a.status <> 'in_progress' AND ai.selected_key IS NOT NULL
         GROUP BY s.id, s.name, s.kind, s.sort_order ORDER BY s.sort_order",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?)
}

pub async fn topic_accuracy<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
) -> AppResult<Vec<AccuracyRow>> {
    Ok(sqlx::query_as(
        "SELECT t.name, s.name AS subject, s.kind, count(*) FILTER (WHERE ai.is_correct)::bigint AS correct, count(*)::bigint AS answered
         FROM attempt_items ai JOIN attempts a ON a.id = ai.attempt_id
         JOIN topics t ON t.id = ai.topic_id JOIN subjects s ON s.id = ai.subject_id
         WHERE a.user_id = $1 AND a.status <> 'in_progress' AND ai.selected_key IS NOT NULL
         GROUP BY t.id, t.name, s.name, s.kind, s.sort_order, t.sort_order ORDER BY s.sort_order, t.sort_order",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?)
}

pub async fn personal_bests<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
) -> AppResult<Vec<(String, i32, DateTime<Utc>)>> {
    Ok(sqlx::query_as(
        "SELECT DISTINCT ON (a.exam_id) e.title, a.score_pct, a.submitted_at
         FROM attempts a JOIN exams e ON e.id = a.exam_id
         WHERE a.user_id = $1 AND a.status <> 'in_progress' AND a.mode IN ('challenge', 'mock_board')
         ORDER BY a.exam_id, a.score_pct DESC, a.submitted_at",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?)
}

pub async fn trend<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
) -> AppResult<Vec<(DateTime<Utc>, i32)>> {
    Ok(sqlx::query_as(
        "SELECT submitted_at, score_pct FROM (
            SELECT submitted_at, score_pct FROM attempts
            WHERE user_id = $1 AND status <> 'in_progress' AND mode IN ('challenge', 'mock_board')
            ORDER BY submitted_at DESC LIMIT 20) t
         ORDER BY submitted_at",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?)
}

#[derive(Debug, FromRow)]
pub struct AdminOverviewRow {
    pub learners: i64,
    pub active_7d: i64,
    pub attempts_7d: i64,
    pub avg_score_7d: Option<i32>,
    pub draft: i64,
    pub published: i64,
    pub archived: i64,
    pub live_attempts: i64,
}

pub async fn admin_overview<'e>(
    db: impl PgExecutor<'e>,
    since_day: NaiveDate,
) -> AppResult<AdminOverviewRow> {
    Ok(sqlx::query_as(
        "SELECT
            (SELECT count(*) FROM users WHERE role = 'learner')::bigint AS learners,
            (SELECT count(DISTINCT user_id) FROM study_days WHERE day >= $1)::bigint AS active_7d,
            (SELECT count(*) FROM attempts WHERE started_at > now() - interval '7 days')::bigint AS attempts_7d,
            (SELECT round(avg(score_pct))::int FROM attempts WHERE status <> 'in_progress' AND submitted_at > now() - interval '7 days') AS avg_score_7d,
            count(*) FILTER (WHERE q.status = 'draft')::bigint AS draft,
            count(*) FILTER (WHERE q.status = 'published')::bigint AS published,
            count(*) FILTER (WHERE q.status = 'archived')::bigint AS archived,
            (SELECT count(*) FROM attempts WHERE status = 'in_progress')::bigint AS live_attempts
         FROM questions q",
    )
    .bind(since_day)
    .fetch_one(db)
    .await?)
}
