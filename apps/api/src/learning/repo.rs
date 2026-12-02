use chrono::NaiveDate;
use sqlx::{FromRow, PgConnection, PgExecutor};
use uuid::Uuid;

use crate::error::AppResult;

pub async fn schedule_incorrect(
    conn: &mut PgConnection,
    user_id: Uuid,
    qids: &[Uuid],
    due: NaiveDate,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO review_queue (user_id, question_id, interval_days, due_on, lapses)
         SELECT $1, q, 1, $3, 1 FROM unnest($2::uuid[]) AS q
         ON CONFLICT (user_id, question_id) DO UPDATE
           SET interval_days = 1, due_on = EXCLUDED.due_on, lapses = review_queue.lapses + 1, updated_at = now()",
    )
    .bind(user_id)
    .bind(qids)
    .bind(due)
    .execute(conn)
    .await?;
    Ok(())
}

pub async fn intervals(
    conn: &mut PgConnection,
    user_id: Uuid,
    qids: &[Uuid],
) -> AppResult<Vec<(Uuid, i32)>> {
    Ok(sqlx::query_as("SELECT question_id, interval_days FROM review_queue WHERE user_id = $1 AND question_id = ANY($2)")
        .bind(user_id)
        .bind(qids)
        .fetch_all(conn)
        .await?)
}

pub async fn reschedule(
    conn: &mut PgConnection,
    user_id: Uuid,
    qids: &[Uuid],
    intervals: &[i32],
    today: NaiveDate,
) -> AppResult<()> {
    sqlx::query(
        "UPDATE review_queue r SET interval_days = x.i, due_on = $4 + x.i, updated_at = now()
         FROM unnest($2::uuid[], $3::int[]) AS x(q, i)
         WHERE r.user_id = $1 AND r.question_id = x.q",
    )
    .bind(user_id)
    .bind(qids)
    .bind(intervals)
    .bind(today)
    .execute(conn)
    .await?;
    Ok(())
}

pub async fn remove(conn: &mut PgConnection, user_id: Uuid, qids: &[Uuid]) -> AppResult<()> {
    sqlx::query("DELETE FROM review_queue WHERE user_id = $1 AND question_id = ANY($2)")
        .bind(user_id)
        .bind(qids)
        .execute(conn)
        .await?;
    Ok(())
}

pub async fn due_count<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    today: NaiveDate,
) -> AppResult<i64> {
    let row: (i64,) =
        sqlx::query_as("SELECT count(*) FROM review_queue WHERE user_id = $1 AND due_on <= $2")
            .bind(user_id)
            .bind(today)
            .fetch_one(db)
            .await?;
    Ok(row.0)
}

pub async fn due_questions(
    conn: &mut PgConnection,
    user_id: Uuid,
    today: NaiveDate,
    limit: i64,
) -> AppResult<Vec<Uuid>> {
    let rows: Vec<(Uuid,)> = sqlx::query_as(
        "SELECT question_id FROM review_queue WHERE user_id = $1 AND due_on <= $2
         ORDER BY due_on, interval_days, question_id LIMIT $3",
    )
    .bind(user_id)
    .bind(today)
    .bind(limit)
    .fetch_all(conn)
    .await?;
    Ok(rows.into_iter().map(|r| r.0).collect())
}

/// Questions most recently answered incorrectly (fallback when nothing is due).
pub async fn recent_incorrect(
    conn: &mut PgConnection,
    user_id: Uuid,
    limit: i64,
) -> AppResult<Vec<Uuid>> {
    let rows: Vec<(Uuid,)> = sqlx::query_as(
        "SELECT question_id FROM (
            SELECT DISTINCT ON (ai.question_id) ai.question_id, a.submitted_at
            FROM attempt_items ai JOIN attempts a ON a.id = ai.attempt_id
            WHERE a.user_id = $1 AND a.status <> 'in_progress' AND ai.selected_key IS NOT NULL AND ai.is_correct = false
            ORDER BY ai.question_id, a.submitted_at DESC) t
         ORDER BY submitted_at DESC LIMIT $2",
    )
    .bind(user_id)
    .bind(limit)
    .fetch_all(conn)
    .await?;
    Ok(rows.into_iter().map(|r| r.0).collect())
}

pub async fn has_incorrect<'e>(db: impl PgExecutor<'e>, user_id: Uuid) -> AppResult<bool> {
    let row: (bool,) = sqlx::query_as(
        "SELECT EXISTS (SELECT 1 FROM attempt_items ai JOIN attempts a ON a.id = ai.attempt_id
                        WHERE a.user_id = $1 AND a.status <> 'in_progress' AND ai.is_correct = false AND ai.selected_key IS NOT NULL)",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?;
    Ok(row.0)
}

#[derive(Debug, FromRow)]
pub struct WeakTopic {
    pub topic_id: Uuid,
    pub topic: String,
    pub subject: String,
    pub accuracy_pct: i32,
    pub question_count: i64,
}

/// Topics with the lowest accuracy (at least 3 answers, under 75%).
pub async fn weak_topics<'e>(
    db: impl PgExecutor<'e>,
    user_id: Uuid,
    limit: i64,
) -> AppResult<Vec<WeakTopic>> {
    Ok(sqlx::query_as(
        "SELECT t.id AS topic_id, t.name AS topic, s.name AS subject,
                round(100.0 * count(*) FILTER (WHERE ai.is_correct) / count(*))::int AS accuracy_pct,
                count(DISTINCT ai.question_id)::bigint AS question_count
         FROM attempt_items ai
         JOIN attempts a ON a.id = ai.attempt_id
         JOIN topics t ON t.id = ai.topic_id
         JOIN subjects s ON s.id = ai.subject_id
         WHERE a.user_id = $1 AND a.status <> 'in_progress' AND ai.selected_key IS NOT NULL
         GROUP BY t.id, t.name, s.name
         HAVING count(*) >= 3 AND 100.0 * count(*) FILTER (WHERE ai.is_correct) / count(*) < 75
         ORDER BY accuracy_pct, count(*) DESC
         LIMIT $2",
    )
    .bind(user_id)
    .bind(limit)
    .fetch_all(db)
    .await?)
}
