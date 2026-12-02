use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{types::Json, FromRow, PgConnection, PgExecutor};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{error::AppResult, gamification::service::GoalProgress};

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, PartialEq)]
pub struct Choice {
    pub key: String,
    pub text: String,
}

#[derive(Debug, Clone, FromRow)]
pub struct AttemptRow {
    pub id: Uuid,
    pub user_id: Uuid,
    pub exam_id: Uuid,
    pub exam_title: String,
    pub subject_name: Option<String>,
    pub mode: String,
    pub status: String,
    pub feedback_policy: String,
    pub hints_enabled: bool,
    pub passing_score: Option<i32>,
    pub started_at: DateTime<Utc>,
    pub deadline_at: Option<DateTime<Utc>>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub current_position: i32,
    pub total: i32,
    pub correct_count: Option<i32>,
    pub score_pct: Option<i32>,
    pub passed: Option<bool>,
    pub duration_seconds_used: Option<i32>,
    pub goals_completed: Json<Vec<GoalProgress>>,
    pub source: String,
}

impl AttemptRow {
    pub fn is_open(&self) -> bool {
        self.status == "in_progress"
    }
    pub fn is_overdue(&self, now: DateTime<Utc>) -> bool {
        self.is_open() && self.deadline_at.map(|d| d <= now).unwrap_or(false)
    }
}

const ATTEMPT_SELECT: &str = "
    SELECT a.id, a.user_id, a.exam_id, e.title AS exam_title, s.name AS subject_name, a.mode, a.status,
           a.feedback_policy, a.hints_enabled, a.passing_score, a.started_at, a.deadline_at, a.submitted_at,
           a.current_position, a.total, a.correct_count, a.score_pct, a.passed, a.duration_seconds_used,
           a.goals_completed, a.source
    FROM attempts a
    JOIN exams e ON e.id = a.exam_id
    LEFT JOIN subjects s ON s.id = e.subject_id";

pub async fn get<'e>(db: impl PgExecutor<'e>, id: Uuid) -> AppResult<Option<AttemptRow>> {
    let sql = format!("{ATTEMPT_SELECT} WHERE a.id = $1");
    Ok(sqlx::query_as(&sql).bind(id).fetch_optional(db).await?)
}

pub async fn get_for_update(conn: &mut PgConnection, id: Uuid) -> AppResult<Option<AttemptRow>> {
    let sql = format!("{ATTEMPT_SELECT} WHERE a.id = $1 FOR UPDATE OF a");
    Ok(sqlx::query_as(&sql).bind(id).fetch_optional(conn).await?)
}

pub async fn open_attempt_for_exam<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    exam_id: Uuid,
) -> AppResult<Option<Uuid>> {
    let row: Option<(Uuid,)> = sqlx::query_as(
        "SELECT id FROM attempts WHERE user_id = $1 AND exam_id = $2 AND status = 'in_progress'
         ORDER BY started_at DESC LIMIT 1",
    )
    .bind(user_id)
    .bind(exam_id)
    .fetch_optional(db)
    .await?;
    Ok(row.map(|r| r.0))
}

pub async fn live_timed_attempt<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
) -> AppResult<Option<Uuid>> {
    let row: Option<(Uuid,)> = sqlx::query_as(
        "SELECT id FROM attempts WHERE user_id = $1 AND status = 'in_progress' AND mode IN ('challenge', 'mock_board') LIMIT 1",
    )
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    Ok(row.map(|r| r.0))
}

pub async fn overdue_ids<'e>(
    db: impl PgExecutor<'e>,
    user_id: Option<Uuid>,
    limit: i64,
) -> AppResult<Vec<Uuid>> {
    let rows: Vec<(Uuid,)> = sqlx::query_as(
        "SELECT id FROM attempts
         WHERE status = 'in_progress' AND deadline_at IS NOT NULL AND deadline_at <= now()
           AND ($1::uuid IS NULL OR user_id = $1)
         ORDER BY deadline_at LIMIT $2",
    )
    .bind(user_id)
    .bind(limit)
    .fetch_all(db)
    .await?;
    Ok(rows.into_iter().map(|r| r.0).collect())
}

#[derive(Debug, Clone, FromRow)]
pub struct ItemRow {
    pub position: i32,
    pub question_id: Uuid,
    pub question_version_id: Uuid,
    pub choice_order: Vec<String>,
    pub selected_key: Option<String>,
    pub marked: bool,
    pub is_correct: Option<bool>,
    pub stem: String,
    pub choices: Json<Vec<Choice>>,
    pub correct_key: String,
    pub explanation: String,
    pub hint: Option<String>,
    pub topic_name: String,
    pub subject_name: String,
}

const ITEM_SELECT: &str = "
    SELECT ai.position, ai.question_id, ai.question_version_id, ai.choice_order, ai.selected_key, ai.marked,
           ai.is_correct, v.stem, v.choices, v.correct_key, v.explanation, v.hint,
           t.name AS topic_name, s.name AS subject_name
    FROM attempt_items ai
    JOIN question_versions v ON v.id = ai.question_version_id
    JOIN topics t ON t.id = ai.topic_id
    JOIN subjects s ON s.id = ai.subject_id";

pub async fn items<'e>(db: impl PgExecutor<'e>, attempt_id: Uuid) -> AppResult<Vec<ItemRow>> {
    let sql = format!("{ITEM_SELECT} WHERE ai.attempt_id = $1 ORDER BY ai.position");
    Ok(sqlx::query_as(&sql).bind(attempt_id).fetch_all(db).await?)
}

pub async fn item<'e>(
    db: impl PgExecutor<'e>,
    attempt_id: Uuid,
    position: i32,
) -> AppResult<Option<ItemRow>> {
    let sql = format!("{ITEM_SELECT} WHERE ai.attempt_id = $1 AND ai.position = $2");
    Ok(sqlx::query_as(&sql)
        .bind(attempt_id)
        .bind(position)
        .fetch_optional(db)
        .await?)
}

pub async fn update_item(
    conn: &mut PgConnection,
    attempt_id: Uuid,
    position: i32,
    selected_key: Option<&str>,
    marked: bool,
) -> AppResult<()> {
    sqlx::query(
        "UPDATE attempt_items
         SET selected_key = $3, marked = $4,
             answered_at = CASE WHEN $3::text IS NULL THEN NULL
                                WHEN selected_key IS DISTINCT FROM $3 THEN now() ELSE answered_at END
         WHERE attempt_id = $1 AND position = $2",
    )
    .bind(attempt_id)
    .bind(position)
    .bind(selected_key)
    .bind(marked)
    .execute(conn)
    .await?;
    Ok(())
}

pub async fn set_position<'e>(
    db: impl PgExecutor<'e>,
    attempt_id: Uuid,
    position: i32,
) -> AppResult<()> {
    sqlx::query(
        "UPDATE attempts SET current_position = $2 WHERE id = $1 AND status = 'in_progress'",
    )
    .bind(attempt_id)
    .bind(position)
    .execute(db)
    .await?;
    Ok(())
}

/// A question picked for a new attempt.
#[derive(Debug, Clone, FromRow)]
pub struct PickedQuestion {
    pub question_id: Uuid,
    pub version_id: Uuid,
    pub subject_id: Uuid,
    pub topic_id: Uuid,
    pub choices: Json<Vec<Choice>>,
}

#[allow(clippy::too_many_arguments)]
pub async fn pick_questions(
    conn: &mut PgConnection,
    subject_id: Option<Uuid>,
    topic_id: Option<Uuid>,
    difficulty: Option<&str>,
    exclude: &[Uuid],
    randomize: bool,
    limit: i64,
) -> AppResult<Vec<PickedQuestion>> {
    Ok(sqlx::query_as(
        "SELECT q.id AS question_id, v.id AS version_id, q.subject_id, q.topic_id, v.choices
         FROM questions q
         JOIN question_versions v ON v.id = q.current_version_id
         WHERE q.status = 'published'
           AND ($1::uuid IS NULL OR q.subject_id = $1)
           AND ($2::uuid IS NULL OR q.topic_id = $2)
           AND ($3::text IS NULL OR q.difficulty = $3)
           AND NOT (q.id = ANY($4))
         ORDER BY CASE WHEN $5 THEN random() ELSE 0 END, q.created_at, q.id
         LIMIT $6",
    )
    .bind(subject_id)
    .bind(topic_id)
    .bind(difficulty)
    .bind(exclude)
    .bind(randomize)
    .bind(limit)
    .fetch_all(conn)
    .await?)
}

/// Current published versions for specific questions (review sets).
pub async fn pick_by_ids(conn: &mut PgConnection, ids: &[Uuid]) -> AppResult<Vec<PickedQuestion>> {
    Ok(sqlx::query_as(
        "SELECT q.id AS question_id, v.id AS version_id, q.subject_id, q.topic_id, v.choices
         FROM unnest($1::uuid[]) WITH ORDINALITY AS t(id, ord)
         JOIN questions q ON q.id = t.id
         JOIN question_versions v ON v.id = q.current_version_id
         WHERE q.status = 'published'
         ORDER BY t.ord",
    )
    .bind(ids)
    .fetch_all(conn)
    .await?)
}

#[allow(clippy::too_many_arguments)]
pub async fn insert_attempt(
    conn: &mut PgConnection,
    id: Uuid,
    user_id: Uuid,
    exam_id: Uuid,
    config_id: Uuid,
    mode: &str,
    feedback_policy: &str,
    hints_enabled: bool,
    passing_score: Option<i32>,
    started_at: DateTime<Utc>,
    deadline_at: Option<DateTime<Utc>>,
    total: i32,
    source: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO attempts (id, user_id, exam_id, exam_config_id, mode, feedback_policy, hints_enabled,
                               passing_score, started_at, deadline_at, total, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
    )
    .bind(id)
    .bind(user_id)
    .bind(exam_id)
    .bind(config_id)
    .bind(mode)
    .bind(feedback_policy)
    .bind(hints_enabled)
    .bind(passing_score)
    .bind(started_at)
    .bind(deadline_at)
    .bind(total)
    .bind(source)
    .execute(conn)
    .await?;
    Ok(())
}

/// Bulk insert of attempt items. `orders` are comma-joined original keys in display order.
pub struct NewItems {
    pub positions: Vec<i32>,
    pub question_ids: Vec<Uuid>,
    pub version_ids: Vec<Uuid>,
    pub subject_ids: Vec<Uuid>,
    pub topic_ids: Vec<Uuid>,
    pub orders: Vec<String>,
    pub selected: Vec<Option<String>>,
    pub answered_at: Vec<Option<DateTime<Utc>>>,
}

pub async fn insert_items(
    conn: &mut PgConnection,
    attempt_id: Uuid,
    it: &NewItems,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO attempt_items (attempt_id, position, question_id, question_version_id, subject_id, topic_id,
                                    choice_order, selected_key, answered_at)
         SELECT $1, p, q, v, s, t, string_to_array(o, ','), sel, at
         FROM unnest($2::int[], $3::uuid[], $4::uuid[], $5::uuid[], $6::uuid[], $7::text[], $8::text[], $9::timestamptz[])
              AS x(p, q, v, s, t, o, sel, at)",
    )
    .bind(attempt_id)
    .bind(&it.positions)
    .bind(&it.question_ids)
    .bind(&it.version_ids)
    .bind(&it.subject_ids)
    .bind(&it.topic_ids)
    .bind(&it.orders)
    .bind(&it.selected)
    .bind(&it.answered_at)
    .execute(conn)
    .await?;
    Ok(())
}

/// Grades every item from the attempt's pinned question versions.
#[derive(Debug, FromRow)]
pub struct GradedItem {
    pub question_id: Uuid,
    pub subject_id: Uuid,
    pub answered: bool,
    pub is_correct: bool,
}

pub async fn grade_items(conn: &mut PgConnection, attempt_id: Uuid) -> AppResult<Vec<GradedItem>> {
    Ok(sqlx::query_as(
        "UPDATE attempt_items ai
         SET is_correct = (ai.selected_key IS NOT NULL AND ai.selected_key = v.correct_key)
         FROM question_versions v
         WHERE v.id = ai.question_version_id AND ai.attempt_id = $1
         RETURNING ai.question_id, ai.subject_id, (ai.selected_key IS NOT NULL) AS answered, ai.is_correct",
    )
    .bind(attempt_id)
    .fetch_all(conn)
    .await?)
}

#[allow(clippy::too_many_arguments)]
pub async fn finalize_row(
    conn: &mut PgConnection,
    attempt_id: Uuid,
    status: &str,
    submitted_at: DateTime<Utc>,
    correct: i32,
    score: i32,
    passed: Option<bool>,
    duration: i32,
    goals_completed: &[GoalProgress],
) -> AppResult<()> {
    sqlx::query(
        "UPDATE attempts SET status = $2, submitted_at = $3, correct_count = $4, score_pct = $5, passed = $6,
                duration_seconds_used = $7, goals_completed = $8
         WHERE id = $1 AND status = 'in_progress'",
    )
    .bind(attempt_id)
    .bind(status)
    .bind(submitted_at)
    .bind(correct)
    .bind(score)
    .bind(passed)
    .bind(duration)
    .bind(Json(goals_completed))
    .execute(conn)
    .await?;
    Ok(())
}

#[derive(Debug, Clone, FromRow, Serialize, ToSchema)]
pub struct TopicResult {
    pub topic: String,
    pub subject: String,
    pub correct: i64,
    pub total: i64,
    pub accuracy_pct: i32,
}

pub async fn topic_breakdown<'e>(
    db: impl PgExecutor<'e>,
    attempt_id: Uuid,
) -> AppResult<Vec<TopicResult>> {
    Ok(sqlx::query_as(
        "SELECT t.name AS topic, s.name AS subject,
                count(*) FILTER (WHERE ai.is_correct)::bigint AS correct,
                count(*)::bigint AS total,
                round(100.0 * count(*) FILTER (WHERE ai.is_correct) / count(*))::int AS accuracy_pct
         FROM attempt_items ai
         JOIN topics t ON t.id = ai.topic_id
         JOIN subjects s ON s.id = ai.subject_id
         WHERE ai.attempt_id = $1
         GROUP BY t.id, t.name, s.name, t.sort_order
         ORDER BY s.name, t.sort_order",
    )
    .bind(attempt_id)
    .fetch_all(db)
    .await?)
}

pub async fn xp_for_attempt<'e>(
    db: impl PgExecutor<'e>,
    attempt_id: Uuid,
) -> AppResult<Vec<(String, i64)>> {
    Ok(sqlx::query_as(
        "SELECT event, sum(amount)::bigint FROM xp_ledger WHERE attempt_id = $1
         GROUP BY event ORDER BY min(created_at), event",
    )
    .bind(attempt_id)
    .fetch_all(db)
    .await?)
}

#[derive(Debug, Clone, FromRow)]
pub struct SummaryRow {
    pub id: Uuid,
    pub exam_id: Uuid,
    pub exam_title: String,
    pub mode: String,
    pub subject: Option<String>,
    pub status: String,
    pub score_pct: Option<i32>,
    pub passed: Option<bool>,
    pub answered: i64,
    pub total: i32,
    pub started_at: DateTime<Utc>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub deadline_at: Option<DateTime<Utc>>,
    pub user_id: Uuid,
    pub user_display_name: String,
    pub user_email: String,
}

pub const SUMMARY_SELECT: &str = "
    SELECT a.id, a.exam_id, e.title AS exam_title, a.mode, s.name AS subject, a.status, a.score_pct, a.passed,
           (SELECT count(*) FROM attempt_items ai WHERE ai.attempt_id = a.id AND ai.selected_key IS NOT NULL)::bigint AS answered,
           a.total, a.started_at, a.submitted_at, a.deadline_at,
           a.user_id, u.display_name AS user_display_name, u.email AS user_email
    FROM attempts a
    JOIN exams e ON e.id = a.exam_id
    JOIN users u ON u.id = a.user_id
    LEFT JOIN subjects s ON s.id = e.subject_id";

pub async fn summaries_for_user<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    cursor: (Option<DateTime<Utc>>, Option<Uuid>),
    limit: i64,
) -> AppResult<Vec<SummaryRow>> {
    let sql = format!(
        "{SUMMARY_SELECT}
         WHERE a.user_id = $1 AND ($2::timestamptz IS NULL OR (a.started_at, a.id) < ($2, $3))
         ORDER BY a.started_at DESC, a.id DESC LIMIT $4"
    );
    Ok(sqlx::query_as(&sql)
        .bind(user_id)
        .bind(cursor.0)
        .bind(cursor.1)
        .bind(limit + 1)
        .fetch_all(db)
        .await?)
}

pub async fn summary<'e>(db: impl PgExecutor<'e>, id: Uuid) -> AppResult<Option<SummaryRow>> {
    let sql = format!("{SUMMARY_SELECT} WHERE a.id = $1");
    Ok(sqlx::query_as(&sql).bind(id).fetch_optional(db).await?)
}

/// Serialise all finalisation and attempt creation for one learner.
pub async fn lock_user(conn: &mut PgConnection, user_id: Uuid) -> AppResult<()> {
    sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 7))")
        .bind(user_id)
        .execute(conn)
        .await?;
    Ok(())
}

// ------------------------------------------------------------------ idempotency

pub async fn idem_get<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    op_id: Uuid,
) -> AppResult<Option<(String, serde_json::Value)>> {
    Ok(sqlx::query_as(
        "SELECT scope, response FROM idempotency_keys WHERE user_id = $1 AND op_id = $2",
    )
    .bind(user_id)
    .bind(op_id)
    .fetch_optional(db)
    .await?)
}

pub async fn idem_put(
    conn: &mut PgConnection,
    user_id: Uuid,
    op_id: Uuid,
    scope: &str,
    response: &serde_json::Value,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO idempotency_keys (user_id, op_id, scope, status_code, response) VALUES ($1, $2, $3, 200, $4)
         ON CONFLICT (user_id, op_id) DO NOTHING",
    )
    .bind(user_id)
    .bind(op_id)
    .bind(scope)
    .bind(response)
    .execute(conn)
    .await?;
    Ok(())
}
