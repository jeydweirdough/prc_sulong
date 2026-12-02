//! Examination engine. The server is authoritative for time (`deadline_at`, `server_now`),
//! grading, XP and feedback visibility.

use chrono::{DateTime, Utc};
use rand::seq::SliceRandom;
use serde::{Deserialize, Serialize};
use sqlx::PgConnection;
use utoipa::ToSchema;
use uuid::Uuid;

use super::{
    repo::{self, AttemptRow, Choice, ItemRow, NewItems, PickedQuestion, SummaryRow, TopicResult},
    scoring,
};
use crate::{
    error::{is_unique_violation, AppError, AppResult},
    exams::repo::ExamWithConfig,
    gamification::service::{self as gami, GoalProgress, MasterySettings, XpAward},
    learning::service as learning,
    settings::service as settings,
    state::AppState,
};

// ------------------------------------------------------------------ DTOs

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ItemFeedback {
    pub is_correct: bool,
    pub correct_key: String,
    pub explanation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AttemptItem {
    pub position: i32,
    pub question_id: Uuid,
    pub stem: String,
    pub choices: Vec<Choice>,
    pub selected_key: Option<String>,
    pub marked: bool,
    /// Only when hints are enabled for the attempt.
    pub hint: Option<String>,
    /// Only for `immediate` feedback attempts, once the item is answered.
    pub feedback: Option<ItemFeedback>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AttemptState {
    pub id: Uuid,
    pub exam_title: String,
    pub mode: String,
    pub status: String,
    pub feedback: String,
    pub hints_enabled: bool,
    pub started_at: DateTime<Utc>,
    pub deadline_at: Option<DateTime<Utc>>,
    pub server_now: DateTime<Utc>,
    pub current_position: i32,
    pub items: Vec<AttemptItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AttemptSummary {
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
    pub server_now: DateTime<Utc>,
}

impl From<SummaryRow> for AttemptSummary {
    fn from(r: SummaryRow) -> Self {
        Self {
            id: r.id,
            exam_id: r.exam_id,
            exam_title: r.exam_title,
            mode: r.mode,
            subject: r.subject,
            status: r.status,
            score_pct: r.score_pct,
            passed: r.passed,
            answered: r.answered,
            total: r.total,
            started_at: r.started_at,
            submitted_at: r.submitted_at,
            deadline_at: r.deadline_at,
            server_now: Utc::now(),
        }
    }
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct AttemptResult {
    pub id: Uuid,
    pub exam_title: String,
    pub mode: String,
    pub status: String,
    pub score_pct: i32,
    pub correct: i32,
    pub total: i32,
    pub passed: Option<bool>,
    pub passing_score: Option<i32>,
    pub duration_seconds_used: i32,
    pub xp_awarded: Vec<XpAward>,
    pub goals_completed: Vec<GoalProgress>,
    pub topics: Vec<TopicResult>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ReviewItem {
    pub position: i32,
    pub stem: String,
    pub choices: Vec<Choice>,
    pub selected_key: Option<String>,
    pub correct_key: String,
    pub is_correct: bool,
    pub explanation: String,
    pub topic: String,
    pub marked: bool,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ReviewPayload {
    pub items: Vec<ReviewItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SaveItemResponse {
    pub item: AttemptItem,
    pub server_now: DateTime<Utc>,
}

// ------------------------------------------------------------------ mapping

fn display_choices(row: &ItemRow) -> Vec<Choice> {
    row.choice_order
        .iter()
        .enumerate()
        .filter_map(|(i, k)| {
            let c = row.choices.0.iter().find(|c| &c.key == k)?;
            Some(Choice {
                key: scoring::DISPLAY_KEYS.get(i)?.to_string(),
                text: c.text.clone(),
            })
        })
        .collect()
}

/// The single place that decides what a learner may see of an item.
/// `correct_key`/`explanation` leave the server only for `immediate` attempts on answered items.
pub fn item_dto(row: &ItemRow, feedback_policy: &str, hints_enabled: bool) -> AttemptItem {
    let feedback = match (&row.selected_key, feedback_policy) {
        (Some(sel), "immediate") => Some(ItemFeedback {
            is_correct: *sel == row.correct_key,
            correct_key: scoring::to_display(&row.choice_order, &row.correct_key)
                .unwrap_or_default(),
            explanation: row.explanation.clone(),
        }),
        _ => None,
    };
    AttemptItem {
        position: row.position,
        question_id: row.question_id,
        stem: row.stem.clone(),
        choices: display_choices(row),
        selected_key: row
            .selected_key
            .as_deref()
            .and_then(|k| scoring::to_display(&row.choice_order, k)),
        marked: row.marked,
        hint: if hints_enabled {
            row.hint.clone()
        } else {
            None
        },
        feedback,
    }
}

fn state_dto(a: &AttemptRow, items: &[ItemRow]) -> AttemptState {
    AttemptState {
        id: a.id,
        exam_title: a.exam_title.clone(),
        mode: a.mode.clone(),
        status: a.status.clone(),
        feedback: a.feedback_policy.clone(),
        hints_enabled: a.hints_enabled,
        started_at: a.started_at,
        deadline_at: a.deadline_at,
        server_now: Utc::now(),
        current_position: a.current_position,
        items: items
            .iter()
            .map(|i| item_dto(i, &a.feedback_policy, a.hints_enabled))
            .collect(),
    }
}

// ------------------------------------------------------------------ loading with ownership + lazy finalize

/// Load an attempt owned by `user_id`, finalising it first if its deadline has passed.
/// Someone else's attempt is reported as not found.
pub async fn load_owned(state: &AppState, user_id: Uuid, id: Uuid) -> AppResult<AttemptRow> {
    let a = repo::get(&state.db, id).await?.ok_or(AppError::NotFound)?;
    if a.user_id != user_id {
        return Err(AppError::NotFound);
    }
    if a.is_overdue(Utc::now()) {
        finalize(state, id).await?;
        return repo::get(&state.db, id).await?.ok_or(AppError::NotFound);
    }
    Ok(a)
}

pub async fn attempt_state(state: &AppState, user_id: Uuid, id: Uuid) -> AppResult<AttemptState> {
    let a = load_owned(state, user_id, id).await?;
    let items = repo::items(&state.db, id).await?;
    Ok(state_dto(&a, &items))
}

pub async fn finalize_overdue_for_user(state: &AppState, user_id: Uuid) -> AppResult<()> {
    for id in repo::overdue_ids(&state.db, Some(user_id), 20).await? {
        finalize(state, id).await?;
    }
    Ok(())
}

// ------------------------------------------------------------------ creation

/// (original selected key, answered_at) for offline-synced items.
pub type OfflineAnswer = (Option<String>, Option<DateTime<Utc>>);

pub fn in_track(
    exam: &ExamWithConfig,
    level: Option<&str>,
    specialization_id: Option<Uuid>,
) -> bool {
    let _ = level; // GenEd and ProfEd apply to both levels.
    match exam.subject_kind.as_deref() {
        Some("specialization") => {
            specialization_id.is_some() && specialization_id == exam.subject_id
        }
        _ => true,
    }
}

async fn pick_for_exam(
    conn: &mut PgConnection,
    exam: &ExamWithConfig,
) -> AppResult<Vec<PickedQuestion>> {
    let mut rules = exam.pool_rules.0.clone();
    if rules.is_empty() {
        if let Some(s) = exam.subject_id {
            rules.push(crate::exams::repo::PoolRule {
                subject_id: Some(s),
                topic_id: None,
                difficulty: None,
                count: exam.item_count,
            });
        }
    }
    let mut picked: Vec<PickedQuestion> = Vec::new();
    for r in rules {
        let room = exam.item_count as i64 - picked.len() as i64;
        if room <= 0 {
            break;
        }
        let exclude: Vec<Uuid> = picked.iter().map(|p| p.question_id).collect();
        let rows = repo::pick_questions(
            conn,
            r.subject_id,
            r.topic_id,
            r.difficulty.as_deref(),
            &exclude,
            exam.randomize_questions,
            (r.count.max(0) as i64).min(room),
        )
        .await?;
        picked.extend(rows);
    }
    if exam.randomize_questions {
        picked.shuffle(&mut rand::thread_rng());
    }
    Ok(picked)
}

/// Pick the question set for an exam (also used for offline practice downloads).
pub async fn pick_set(state: &AppState, exam: &ExamWithConfig) -> AppResult<Vec<PickedQuestion>> {
    let mut conn = state.db.acquire().await?;
    pick_for_exam(&mut conn, exam).await
}

/// Insert an attempt with its items inside `conn`'s transaction.
pub async fn insert_attempt(
    conn: &mut PgConnection,
    user_id: Uuid,
    exam: &ExamWithConfig,
    picked: &[PickedQuestion],
    started_at: DateTime<Utc>,
    source: &str,
    answers: Option<&[OfflineAnswer]>,
) -> AppResult<Uuid> {
    let id = Uuid::now_v7();
    let deadline = match (source, exam.duration_seconds) {
        ("online", Some(d)) => Some(started_at + chrono::Duration::seconds(d as i64)),
        _ => None,
    };
    repo::insert_attempt(
        conn,
        id,
        user_id,
        exam.id,
        exam.config_id,
        &exam.mode,
        &exam.feedback_policy,
        exam.hints_enabled,
        exam.passing_score,
        started_at,
        deadline,
        picked.len() as i32,
        source,
    )
    .await
    .map_err(|e| {
        if is_unique_violation(&e, "attempts_one_live_timed") {
            AppError::ExamUnavailable("Finish or submit your current timed exam first.".into())
        } else {
            e.into()
        }
    })?;
    let mut items = NewItems {
        positions: vec![],
        question_ids: vec![],
        version_ids: vec![],
        subject_ids: vec![],
        topic_ids: vec![],
        orders: vec![],
        selected: vec![],
        answered_at: vec![],
    };
    for (i, p) in picked.iter().enumerate() {
        let mut keys: Vec<String> = p.choices.0.iter().map(|c| c.key.clone()).collect();
        if exam.randomize_choices && source == "online" {
            keys.shuffle(&mut rand::thread_rng());
        }
        items.positions.push(i as i32 + 1);
        items.question_ids.push(p.question_id);
        items.version_ids.push(p.version_id);
        items.subject_ids.push(p.subject_id);
        items.topic_ids.push(p.topic_id);
        items.orders.push(keys.join(","));
        let (sel, at) = answers
            .and_then(|a| a.get(i).cloned())
            .unwrap_or((None, None));
        items.selected.push(sel);
        items.answered_at.push(at);
    }
    repo::insert_items(conn, id, &items).await?;
    Ok(id)
}

fn period_bounds(state: &AppState, period: &str) -> (DateTime<Utc>, DateTime<Utc>) {
    let today = state.clock.today();
    let (start, end) = match period {
        "day" => (today, today + chrono::Duration::days(1)),
        "week" => {
            let s = crate::util::week_start(today);
            (s, s + chrono::Duration::days(7))
        }
        _ => (
            crate::util::month_start(today),
            crate::util::next_month_start(today),
        ),
    };
    (state.clock.start_of(start), state.clock.start_of(end))
}

/// Attempts used in the current limit period and when the period resets.
pub async fn usage(
    state: &AppState,
    conn: &mut PgConnection,
    user_id: Uuid,
    exam: &ExamWithConfig,
) -> AppResult<(i64, Option<DateTime<Utc>>)> {
    let Some(period) = exam.attempt_period.as_deref() else {
        return Ok((0, None));
    };
    let (start, end) = period_bounds(state, period);
    let row: (i64,) = sqlx::query_as(
        "SELECT count(*) FROM attempts WHERE user_id = $1 AND exam_id = $2 AND started_at >= $3 AND source = 'online'",
    )
    .bind(user_id)
    .bind(exam.id)
    .bind(start)
    .fetch_one(conn)
    .await?;
    Ok((row.0, Some(end)))
}

pub fn resets_at(state: &AppState, period: Option<&str>) -> Option<DateTime<Utc>> {
    period.map(|p| period_bounds(state, p).1)
}

pub async fn start(state: &AppState, user_id: Uuid, exam_id: Uuid) -> AppResult<AttemptState> {
    let exam = crate::exams::repo::exam_by_id(&state.db, exam_id)
        .await?
        .filter(|e| e.status == "published")
        .ok_or(AppError::NotFound)?;
    if exam.mode == "review" {
        return learning::start_review(state, user_id).await;
    }
    let profile = crate::users::repo::profile(&state.db, user_id).await?;
    if !in_track(&exam, profile.level.as_deref(), profile.specialization_id) {
        return Err(AppError::ExamUnavailable(
            "This exam is not part of your track.".into(),
        ));
    }
    finalize_overdue_for_user(state, user_id).await?;

    let mut tx = state.db.begin().await?;
    repo::lock_user(&mut tx, user_id).await?;
    let timed = matches!(exam.mode.as_str(), "challenge" | "mock_board");
    if !timed {
        if let Some(open) = repo::open_attempt_for_exam(&mut *tx, user_id, exam.id).await? {
            tx.commit().await?;
            return attempt_state(state, user_id, open).await;
        }
    } else if repo::live_timed_attempt(&mut *tx, user_id).await?.is_some() {
        return Err(AppError::ExamUnavailable(
            "Finish or submit your current timed exam first.".into(),
        ));
    }
    if let Some(limit) = exam.attempt_limit {
        let (used, reset) = usage(state, &mut tx, user_id, &exam).await?;
        if used >= limit as i64 {
            let when = reset
                .map(|r| state.clock.local_date(r).format("%B %-d").to_string())
                .unwrap_or_default();
            return Err(AppError::ExamUnavailable(format!(
                "No attempts left for this period. More open on {when}."
            )));
        }
    }
    let picked = pick_for_exam(&mut tx, &exam).await?;
    if picked.is_empty() {
        return Err(AppError::ExamUnavailable(
            "No questions are available for this exam yet.".into(),
        ));
    }
    let id = insert_attempt(&mut tx, user_id, &exam, &picked, Utc::now(), "online", None).await?;
    tx.commit().await?;
    attempt_state(state, user_id, id).await
}

// ------------------------------------------------------------------ answering

/// `selected_key`: None = field absent (keep), Some(None) = clear, Some(Some(k)) = answer.
pub async fn save_item(
    state: &AppState,
    user_id: Uuid,
    attempt_id: Uuid,
    position: i32,
    selected_key: Option<Option<String>>,
    marked: Option<bool>,
    op_id: Option<Uuid>,
) -> AppResult<SaveItemResponse> {
    let scope = format!("answer:{attempt_id}:{position}");
    if let Some(op) = op_id {
        if let Some((s, resp)) = repo::idem_get(&state.db, user_id, op).await? {
            if s != scope {
                return Err(AppError::Conflict(
                    "This op_id was already used for another change.".into(),
                ));
            }
            return Ok(serde_json::from_value(resp)?);
        }
    }
    let mut tx = state.db.begin().await?;
    let a = repo::get_for_update(&mut tx, attempt_id)
        .await?
        .ok_or(AppError::NotFound)?;
    if a.user_id != user_id {
        return Err(AppError::NotFound);
    }
    if !a.is_open() {
        return Err(AppError::AttemptClosed);
    }
    if a.is_overdue(Utc::now()) {
        tx.rollback().await?;
        finalize(state, attempt_id).await?;
        return Err(AppError::AttemptClosed);
    }
    let item = repo::item(&mut *tx, attempt_id, position)
        .await?
        .ok_or(AppError::NotFound)?;
    let new_original = match &selected_key {
        None => item.selected_key.clone(),
        Some(None) => None,
        Some(Some(k)) => Some(
            scoring::to_original(&item.choice_order, k.trim()).ok_or_else(|| {
                AppError::field("selected_key", "Choose one of the listed options.")
            })?,
        ),
    };
    if a.feedback_policy == "immediate"
        && item.selected_key.is_some()
        && new_original != item.selected_key
    {
        return Err(AppError::Conflict(
            "This question is already answered.".into(),
        ));
    }
    let new_marked = marked.unwrap_or(item.marked);
    repo::update_item(
        &mut tx,
        attempt_id,
        position,
        new_original.as_deref(),
        new_marked,
    )
    .await?;
    if item.selected_key.is_none() && new_original.is_some() {
        crate::gamification::repo::record_study(&mut *tx, user_id, state.clock.today(), 1).await?;
    }
    let updated = repo::item(&mut *tx, attempt_id, position)
        .await?
        .ok_or(AppError::NotFound)?;
    let resp = SaveItemResponse {
        item: item_dto(&updated, &a.feedback_policy, a.hints_enabled),
        server_now: Utc::now(),
    };
    if let Some(op) = op_id {
        repo::idem_put(&mut tx, user_id, op, &scope, &serde_json::to_value(&resp)?).await?;
    }
    tx.commit().await?;
    Ok(resp)
}

pub async fn set_position(
    state: &AppState,
    user_id: Uuid,
    attempt_id: Uuid,
    position: i32,
) -> AppResult<()> {
    let a = load_owned(state, user_id, attempt_id).await?;
    if !a.is_open() {
        return Err(AppError::AttemptClosed);
    }
    if position < 1 || position > a.total {
        return Err(AppError::field("position", "Position is out of range."));
    }
    repo::set_position(&state.db, attempt_id, position).await
}

// ------------------------------------------------------------------ finalisation

/// Finalise an in-progress attempt (submit, lazy expiry or sweeper). Idempotent: a finalised
/// attempt is left untouched. Status is `expired` when the deadline has passed.
pub async fn finalize(state: &AppState, attempt_id: Uuid) -> AppResult<()> {
    let Some(peek) = repo::get(&state.db, attempt_id).await? else {
        return Ok(());
    };
    if !peek.is_open() {
        return Ok(());
    }
    let eng = settings::engine(&state.db).await?;
    let mut tx = state.db.begin().await?;
    repo::lock_user(&mut tx, peek.user_id).await?;
    let Some(a) = repo::get_for_update(&mut tx, attempt_id).await? else {
        return Ok(());
    };
    if !a.is_open() {
        return Ok(());
    }
    let now = Utc::now();
    let (status, submitted_at) = match a.deadline_at {
        Some(d) if d <= now => ("expired", d),
        _ => ("submitted", now),
    };
    let graded = repo::grade_items(&mut tx, attempt_id).await?;
    let correct = graded.iter().filter(|g| g.is_correct).count() as i32;
    let answered = graded.iter().filter(|g| g.answered).count() as i64;
    let total = a.total.max(graded.len() as i32);
    let score = scoring::score_pct(correct as i64, total as i64);
    let passed = scoring::passed(&a.mode, score, a.passing_score);
    let duration = (submitted_at - a.started_at).num_seconds().max(0) as i32;

    let review_updates: Vec<(Uuid, bool)> = graded
        .iter()
        .filter(|g| g.answered)
        .map(|g| (g.question_id, g.is_correct))
        .collect();
    learning::apply_answers(&mut tx, &state.clock, a.user_id, &a.mode, &review_updates).await?;

    let mut subjects: Vec<Uuid> = graded.iter().map(|g| g.subject_id).collect();
    subjects.sort();
    subjects.dedup();
    let fin = gami::FinalizedAttempt {
        user_id: a.user_id,
        attempt_id,
        exam_id: a.exam_id,
        mode: a.mode.clone(),
        status: status.into(),
        score_pct: score,
        passed,
        answered,
        correct_question_ids: graded
            .iter()
            .filter(|g| g.is_correct)
            .map(|g| g.question_id)
            .collect(),
        subject_ids: subjects,
        duration_seconds: duration as i64,
    };
    let mastery = MasterySettings {
        min_answers: eng.mastery_min_answers,
        accuracy_pct: eng.mastery_accuracy_pct,
    };
    let goals = gami::on_attempt_finalized(&mut tx, &state.clock, &mastery, &fin).await?;
    repo::finalize_row(
        &mut tx,
        attempt_id,
        status,
        submitted_at,
        correct,
        score,
        passed,
        duration,
        &goals,
    )
    .await?;
    if status == "expired" {
        crate::notifications::repo::insert(
            &mut tx,
            a.user_id,
            "exam_expired",
            "Time's Up",
            &format!("{} was submitted when time ran out.", a.exam_title),
            Some(&format!("/attempts/{attempt_id}/results")),
        )
        .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn submit(
    state: &AppState,
    user_id: Uuid,
    attempt_id: Uuid,
    op_id: Option<Uuid>,
) -> AppResult<AttemptResult> {
    let scope = format!("submit:{attempt_id}");
    if let Some(op) = op_id {
        if let Some((s, _)) = repo::idem_get(&state.db, user_id, op).await? {
            if s != scope {
                return Err(AppError::Conflict(
                    "This op_id was already used for another change.".into(),
                ));
            }
            // Replay: the attempt is finalised; rebuild the stored result from durable data.
            return results(state, user_id, attempt_id).await;
        }
    }
    let a = load_owned(state, user_id, attempt_id).await?;
    if a.is_open() {
        finalize(state, attempt_id).await?;
    }
    let res = results(state, user_id, attempt_id).await?;
    if let Some(op) = op_id {
        let mut conn = state.db.acquire().await?;
        repo::idem_put(
            &mut conn,
            user_id,
            op,
            &scope,
            &serde_json::json!({ "attempt_id": attempt_id }),
        )
        .await?;
    }
    Ok(res)
}

pub async fn results(
    state: &AppState,
    user_id: Uuid,
    attempt_id: Uuid,
) -> AppResult<AttemptResult> {
    let a = load_owned(state, user_id, attempt_id).await?;
    build_result(state, &a).await
}

pub async fn build_result(state: &AppState, a: &AttemptRow) -> AppResult<AttemptResult> {
    if a.is_open() {
        return Err(AppError::Conflict(
            "Submit the exam to see your results.".into(),
        ));
    }
    let topics = repo::topic_breakdown(&state.db, a.id).await?;
    let xp = repo::xp_for_attempt(&state.db, a.id).await?;
    Ok(AttemptResult {
        id: a.id,
        exam_title: a.exam_title.clone(),
        mode: a.mode.clone(),
        status: a.status.clone(),
        score_pct: a.score_pct.unwrap_or(0),
        correct: a.correct_count.unwrap_or(0),
        total: a.total,
        passed: a.passed,
        passing_score: if matches!(a.mode.as_str(), "challenge" | "mock_board") {
            Some(a.passing_score.unwrap_or(75))
        } else {
            None
        },
        duration_seconds_used: a.duration_seconds_used.unwrap_or(0),
        xp_awarded: xp
            .into_iter()
            .map(|(event, amount)| XpAward { event, amount })
            .collect(),
        goals_completed: a.goals_completed.0.clone(),
        topics,
        message: scoring::result_message(a.passed).into(),
    })
}

pub async fn review(state: &AppState, user_id: Uuid, attempt_id: Uuid) -> AppResult<ReviewPayload> {
    let a = load_owned(state, user_id, attempt_id).await?;
    if a.is_open() {
        return Err(AppError::Conflict(
            "Answer review opens after you submit.".into(),
        ));
    }
    let items = repo::items(&state.db, attempt_id).await?;
    Ok(ReviewPayload {
        items: items.iter().map(review_item).collect(),
    })
}

pub fn review_item(i: &ItemRow) -> ReviewItem {
    ReviewItem {
        position: i.position,
        stem: i.stem.clone(),
        choices: display_choices(i),
        selected_key: i
            .selected_key
            .as_deref()
            .and_then(|k| scoring::to_display(&i.choice_order, k)),
        correct_key: scoring::to_display(&i.choice_order, &i.correct_key).unwrap_or_default(),
        is_correct: i.selected_key.as_deref() == Some(i.correct_key.as_str()),
        explanation: i.explanation.clone(),
        topic: i.topic_name.clone(),
        marked: i.marked,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::types::Json;

    fn row(selected: Option<&str>) -> ItemRow {
        ItemRow {
            position: 1,
            question_id: Uuid::now_v7(),
            question_version_id: Uuid::now_v7(),
            choice_order: vec!["C".into(), "A".into(), "B".into(), "D".into()],
            selected_key: selected.map(String::from),
            marked: false,
            is_correct: None,
            stem: "s".into(),
            choices: Json(
                ["A", "B", "C", "D"]
                    .iter()
                    .map(|k| Choice {
                        key: k.to_string(),
                        text: format!("t{k}"),
                    })
                    .collect(),
            ),
            correct_key: "A".into(),
            explanation: "because".into(),
            hint: Some("h".into()),
            topic_name: "t".into(),
            subject_name: "s".into(),
        }
    }

    #[test]
    fn end_and_after_submit_never_expose_answers() {
        for policy in ["end", "after_submit"] {
            let dto = item_dto(&row(Some("A")), policy, false);
            assert!(dto.feedback.is_none());
            assert!(dto.hint.is_none());
            let json = serde_json::to_string(&dto).unwrap();
            assert!(!json.contains("because") && !json.contains("correct_key"));
        }
    }

    #[test]
    fn immediate_feedback_uses_display_keys() {
        let dto = item_dto(&row(Some("A")), "immediate", true);
        let fb = dto.feedback.unwrap();
        assert!(fb.is_correct);
        assert_eq!(fb.correct_key, "B"); // original A is shown at position 2
        assert_eq!(dto.selected_key.as_deref(), Some("B"));
        assert_eq!(dto.choices[0].text, "tC");
        assert_eq!(dto.hint.as_deref(), Some("h"));
        assert!(item_dto(&row(None), "immediate", false).feedback.is_none());
    }
}
