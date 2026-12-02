//! Offline Practice: download a practice set, and sync answers made offline. The server re-scores
//! every answer from the pinned question version; client claims are never trusted.

use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{types::Json, FromRow};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    attempts::{
        repo::{self as attempts_repo, Choice, PickedQuestion},
        service as attempts,
    },
    error::{AppError, AppResult},
    exams::{
        repo as exams_repo,
        service::{self as exams, ExamCard},
    },
    gamification::{repo as gami_repo, service::XpAward},
    state::AppState,
    users::repo as users_repo,
};

#[derive(Serialize, ToSchema)]
pub struct DownloadItem {
    pub question_version_id: Uuid,
    pub stem: String,
    pub choices: Vec<Choice>,
    pub correct_key: String,
    pub explanation: String,
}

#[derive(Serialize, ToSchema)]
pub struct PracticeSet {
    pub exam: ExamCard,
    pub items: Vec<DownloadItem>,
}

#[derive(Deserialize, ToSchema)]
pub struct SyncAnswer {
    pub question_version_id: Uuid,
    /// Original choice key as downloaded, or null.
    pub selected_key: Option<String>,
    pub answered_at: Option<DateTime<Utc>>,
}

#[derive(Deserialize, ToSchema)]
pub struct SyncBody {
    pub op_id: Uuid,
    pub exam_id: Uuid,
    pub started_at: DateTime<Utc>,
    pub answers: Vec<SyncAnswer>,
}

#[derive(Serialize, ToSchema)]
pub struct SyncResult {
    pub attempt_id: Uuid,
    pub xp_awarded: Vec<XpAward>,
}

#[derive(FromRow)]
struct VersionRow {
    version_id: Uuid,
    question_id: Uuid,
    subject_id: Uuid,
    topic_id: Uuid,
    stem: String,
    choices: Json<Vec<Choice>>,
    correct_key: String,
    explanation: String,
}

async fn versions(state: &AppState, ids: &[Uuid]) -> AppResult<Vec<VersionRow>> {
    Ok(sqlx::query_as(
        "SELECT v.id AS version_id, q.id AS question_id, q.subject_id, q.topic_id, v.stem, v.choices, v.correct_key, v.explanation
         FROM question_versions v JOIN questions q ON q.id = v.question_id
         WHERE v.id = ANY($1) AND q.status <> 'draft'",
    )
    .bind(ids)
    .fetch_all(&state.db)
    .await?)
}

async fn practice_exam(
    state: &AppState,
    user_id: Uuid,
    exam_id: Uuid,
) -> AppResult<exams_repo::ExamWithConfig> {
    let exam = exams_repo::exam_by_id(&state.db, exam_id)
        .await?
        .filter(|e| e.status == "published")
        .ok_or(AppError::NotFound)?;
    if exam.mode != "practice" {
        return Err(AppError::ExamUnavailable(
            "Only Practice sets can be used offline.".into(),
        ));
    }
    let p = users_repo::profile(&state.db, user_id).await?;
    if !attempts::in_track(&exam, p.level.as_deref(), p.specialization_id) {
        return Err(AppError::NotFound);
    }
    Ok(exam)
}

pub async fn download(state: &AppState, user_id: Uuid, exam_id: Uuid) -> AppResult<PracticeSet> {
    let exam = practice_exam(state, user_id, exam_id).await?;
    let card = exams::list(state, user_id, Some("practice"))
        .await?
        .into_iter()
        .find(|c| c.id == exam_id)
        .ok_or(AppError::NotFound)?;
    let picked: Vec<PickedQuestion> = attempts::pick_set(state, &exam).await?;
    let ids: Vec<Uuid> = picked.iter().map(|p| p.version_id).collect();
    let mut by_id: HashMap<Uuid, VersionRow> = versions(state, &ids)
        .await?
        .into_iter()
        .map(|v| (v.version_id, v))
        .collect();
    let items = ids
        .iter()
        .filter_map(|id| by_id.remove(id))
        .map(|v| DownloadItem {
            question_version_id: v.version_id,
            stem: v.stem,
            choices: v.choices.0,
            correct_key: v.correct_key,
            explanation: v.explanation,
        })
        .collect();
    Ok(PracticeSet { exam: card, items })
}

async fn xp_of(state: &AppState, attempt_id: Uuid) -> AppResult<Vec<XpAward>> {
    Ok(attempts_repo::xp_for_attempt(&state.db, attempt_id)
        .await?
        .into_iter()
        .map(|(event, amount)| XpAward { event, amount })
        .collect())
}

pub async fn sync(state: &AppState, user_id: Uuid, body: SyncBody) -> AppResult<SyncResult> {
    const SCOPE: &str = "practice_sync";
    if let Some((scope, resp)) = attempts_repo::idem_get(&state.db, user_id, body.op_id).await? {
        if scope != SCOPE {
            return Err(AppError::Conflict(
                "This op_id was already used for another change.".into(),
            ));
        }
        let attempt_id: Uuid = serde_json::from_value(resp["attempt_id"].clone())?;
        attempts::finalize(state, attempt_id).await?; // no-op unless a previous run stopped midway
        return Ok(SyncResult {
            attempt_id,
            xp_awarded: xp_of(state, attempt_id).await?,
        });
    }
    let exam = practice_exam(state, user_id, body.exam_id).await?;
    if body.answers.is_empty() || body.answers.len() > 500 {
        return Err(AppError::field(
            "answers",
            "Send between 1 and 500 answers.",
        ));
    }
    let ids: Vec<Uuid> = body.answers.iter().map(|a| a.question_version_id).collect();
    let rows: HashMap<Uuid, VersionRow> = versions(state, &ids)
        .await?
        .into_iter()
        .map(|v| (v.version_id, v))
        .collect();

    let now = Utc::now();
    let started_at = body.started_at.clamp(now - Duration::days(30), now);
    let mut seen = HashSet::new();
    let mut picked = Vec::new();
    let mut answers = Vec::new();
    for a in &body.answers {
        let v = rows.get(&a.question_version_id).ok_or_else(|| {
            AppError::field("answers", "An answer refers to an unknown question.")
        })?;
        if exam.subject_id.map(|s| s != v.subject_id).unwrap_or(false) {
            return Err(AppError::field(
                "answers",
                "An answer does not belong to this practice set.",
            ));
        }
        if !seen.insert(v.question_id) {
            continue;
        }
        let sel = match a.selected_key.as_deref().map(str::trim) {
            None | Some("") => None,
            Some(k) if v.choices.0.iter().any(|c| c.key == k) => Some(k.to_string()),
            Some(_) => {
                return Err(AppError::field(
                    "answers",
                    "An answer uses an unknown choice key.",
                ))
            }
        };
        let at = sel
            .as_ref()
            .map(|_| a.answered_at.unwrap_or(now).clamp(started_at, now));
        picked.push(PickedQuestion {
            question_id: v.question_id,
            version_id: v.version_id,
            subject_id: v.subject_id,
            topic_id: v.topic_id,
            choices: v.choices.clone(),
        });
        answers.push((sel, at));
    }

    let mut tx = state.db.begin().await?;
    attempts_repo::lock_user(&mut tx, user_id).await?;
    let attempt_id = attempts::insert_attempt(
        &mut tx,
        user_id,
        &exam,
        &picked,
        started_at,
        "offline_sync",
        Some(&answers),
    )
    .await?;
    let mut per_day: HashMap<chrono::NaiveDate, i32> = HashMap::new();
    for at in answers.iter().filter_map(|a| a.1) {
        *per_day.entry(state.clock.local_date(at)).or_default() += 1;
    }
    for (day, n) in per_day {
        gami_repo::record_study(&mut *tx, user_id, day, n).await?;
    }
    attempts_repo::idem_put(
        &mut tx,
        user_id,
        body.op_id,
        SCOPE,
        &serde_json::json!({ "attempt_id": attempt_id }),
    )
    .await?;
    tx.commit().await?;

    attempts::finalize(state, attempt_id).await?;
    Ok(SyncResult {
        attempt_id,
        xp_awarded: xp_of(state, attempt_id).await?,
    })
}
