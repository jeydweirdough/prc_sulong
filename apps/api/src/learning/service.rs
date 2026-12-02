//! Review queue (spaced repetition) and Review set building.

use chrono::{Duration, Utc};
use sqlx::PgConnection;
use uuid::Uuid;

use super::{
    repo,
    spaced::{self, Schedule},
};
use crate::{
    attempts::{repo as attempts_repo, service as attempts},
    error::{AppError, AppResult},
    exams::repo as exams_repo,
    settings::service as settings,
    state::AppState,
    util::Clock,
};

/// Apply graded answers (question_id, correct) to the review queue. Runs in the finalise tx.
pub async fn apply_answers(
    conn: &mut PgConnection,
    clock: &Clock,
    user_id: Uuid,
    mode: &str,
    answers: &[(Uuid, bool)],
) -> AppResult<()> {
    let today = clock.today();
    let incorrect: Vec<Uuid> = answers.iter().filter(|a| !a.1).map(|a| a.0).collect();
    if !incorrect.is_empty() {
        repo::schedule_incorrect(conn, user_id, &incorrect, today + Duration::days(1)).await?;
    }
    if mode != "review" {
        return Ok(());
    }
    let correct: Vec<Uuid> = answers.iter().filter(|a| a.1).map(|a| a.0).collect();
    if correct.is_empty() {
        return Ok(());
    }
    let (mut resched_q, mut resched_i, mut removed) = (vec![], vec![], vec![]);
    for (qid, interval) in repo::intervals(conn, user_id, &correct).await? {
        match spaced::next(Some(interval), true, true) {
            Schedule::Due { interval_days } => {
                resched_q.push(qid);
                resched_i.push(interval_days);
            }
            Schedule::Remove => removed.push(qid),
            Schedule::Unchanged => {}
        }
    }
    if !resched_q.is_empty() {
        repo::reschedule(conn, user_id, &resched_q, &resched_i, today).await?;
    }
    if !removed.is_empty() {
        repo::remove(conn, user_id, &removed).await?;
    }
    Ok(())
}

/// POST /review/attempts: due queue first, otherwise recent incorrect answers.
pub async fn start_review(state: &AppState, user_id: Uuid) -> AppResult<attempts::AttemptState> {
    let exam = exams_repo::published_exams(&state.db, Some("review"))
        .await?
        .into_iter()
        .next()
        .ok_or_else(|| AppError::ExamUnavailable("Review is not available right now.".into()))?;
    let size = settings::engine(&state.db)
        .await?
        .review_set_size
        .min(exam.item_count as i64);
    let mut tx = state.db.begin().await?;
    attempts_repo::lock_user(&mut tx, user_id).await?;
    if let Some(open) = attempts_repo::open_attempt_for_exam(&mut *tx, user_id, exam.id).await? {
        tx.commit().await?;
        return attempts::attempt_state(state, user_id, open).await;
    }
    let mut ids = repo::due_questions(&mut tx, user_id, state.clock.today(), size).await?;
    if ids.is_empty() {
        ids = repo::recent_incorrect(&mut tx, user_id, size).await?;
    }
    let picked = attempts_repo::pick_by_ids(&mut tx, &ids).await?;
    if picked.is_empty() {
        return Err(AppError::ExamUnavailable(
            "Nothing to review yet. Answer some questions first.".into(),
        ));
    }
    let id = attempts::insert_attempt(&mut tx, user_id, &exam, &picked, Utc::now(), "online", None)
        .await?;
    tx.commit().await?;
    attempts::attempt_state(state, user_id, id).await
}
