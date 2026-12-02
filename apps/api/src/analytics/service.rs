//! Readiness, overview aggregate and learner analytics. Every list is a single grouped query
//! (no per-item queries).

use std::collections::HashMap;

use chrono::{Duration, NaiveDate, Utc};
use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;

use super::{
    readiness::{self, MockScore, Readiness, ReadinessInput},
    repo,
};
use crate::{
    attempts::{repo as attempts_repo, service::AttemptSummary},
    error::AppResult,
    exams::service::{self as exams, ExamCard},
    gamification::{
        repo as gami_repo,
        service::{self as gami, GoalProgress, ProgressDto},
    },
    learning::repo as learning_repo,
    settings::service as settings,
    state::AppState,
    users::repo as users_repo,
    util::round_pct,
};

pub async fn readiness_for(state: &AppState, user_id: Uuid) -> AppResult<Readiness> {
    let profile = users_repo::profile(&state.db, user_id).await?;
    let eng = settings::engine(&state.db).await?;
    let spec = profile.specialization_id;
    let mocks = repo::mock_scores(&state.db, user_id, spec).await?;
    let acc = repo::practice_accuracy(&state.db, user_id, spec).await?;
    let ev = repo::evidence(&state.db, user_id).await?;
    Ok(readiness::compute(&ReadinessInput {
        level: profile.level,
        has_specialization: spec.is_some(),
        mocks: mocks
            .into_iter()
            .map(|(kind, score)| MockScore { kind, score })
            .collect(),
        accuracy: acc
            .into_iter()
            .map(|(k, c, a)| (k, (c, a)))
            .collect::<HashMap<_, _>>(),
        evidence_exams: ev.exams,
        evidence_answers: ev.answers,
        passing_mark: eng.passing_mark,
        part_floor: eng.part_floor,
        decay: eng.mock_recency_decay,
        practice_weight: eng.practice_weight,
    }))
}

#[derive(Serialize, ToSchema)]
pub struct NextStep {
    /// `resume` | `expired` | `recommended`
    pub kind: String,
    pub attempt: Option<AttemptSummary>,
    pub exam: Option<ExamCard>,
    pub reason: String,
}

#[derive(Serialize, ToSchema)]
pub struct ReviewTopic {
    pub topic_id: Uuid,
    pub topic: String,
    pub subject: String,
    pub accuracy_pct: i32,
    pub question_count: i64,
}

#[derive(Serialize, ToSchema)]
pub struct Overview {
    pub greeting_name: String,
    pub first_visit: bool,
    pub progress: ProgressDto,
    pub next_step: NextStep,
    pub daily_goals: Vec<GoalProgress>,
    pub readiness: Readiness,
    pub review_topics: Vec<ReviewTopic>,
    pub recent_attempts: Vec<AttemptSummary>,
}

pub async fn overview(state: &AppState, user_id: Uuid, display_name: &str) -> AppResult<Overview> {
    crate::attempts::service::finalize_overdue_for_user(state, user_id).await?;
    let recent_rows =
        attempts_repo::summaries_for_user(&state.db, user_id, (None, None), 5).await?;
    let recent: Vec<AttemptSummary> = recent_rows
        .into_iter()
        .take(5)
        .map(AttemptSummary::from)
        .collect();
    let progress = gami::progress(&state.db, &state.clock, user_id).await?;
    let daily_goals = gami::goals(&state.db, &state.clock, user_id, Some("daily")).await?;
    let readiness = readiness_for(state, user_id).await?;
    let review_topics = learning_repo::weak_topics(&state.db, user_id, 3)
        .await?
        .into_iter()
        .map(|t| ReviewTopic {
            topic_id: t.topic_id,
            topic: t.topic,
            subject: t.subject,
            accuracy_pct: t.accuracy_pct,
            question_count: t.question_count,
        })
        .collect();

    let open = recent.iter().find(|a| a.status == "in_progress").cloned();
    let just_expired = recent
        .first()
        .filter(|a| {
            a.status == "expired"
                && a.submitted_at
                    .map(|s| Utc::now() - s < Duration::hours(24))
                    .unwrap_or(false)
        })
        .cloned();
    let next_step = if let Some(a) = open {
        NextStep {
            kind: "resume".into(),
            reason: format!("Pick up where you left off in {}.", a.exam_title),
            attempt: Some(a),
            exam: None,
        }
    } else if let Some(a) = just_expired {
        NextStep {
            kind: "expired".into(),
            reason: "Time's Up. Your answers were submitted. See how you did.".into(),
            attempt: Some(a),
            exam: None,
        }
    } else {
        recommend(state, user_id).await?
    };

    Ok(Overview {
        greeting_name: display_name
            .split_whitespace()
            .next()
            .unwrap_or(display_name)
            .to_string(),
        first_visit: recent.is_empty(),
        progress,
        next_step,
        daily_goals,
        readiness,
        review_topics,
        recent_attempts: recent,
    })
}

async fn recommend(state: &AppState, user_id: Uuid) -> AppResult<NextStep> {
    let cards = exams::list(state, user_id, None).await?;
    let due = learning_repo::due_count(&state.db, user_id, state.clock.today()).await?;
    let stats = gami_repo::stats(&state.db, user_id).await?;
    let pick = |mode: &str| {
        cards
            .iter()
            .find(|c| c.mode == mode && c.available)
            .cloned()
    };
    let (exam, reason) = if due > 0 && pick("review").is_some() {
        (
            pick("review"),
            format!("{due} questions are due for review today."),
        )
    } else if stats.practice_done < 2 && pick("practice").is_some() {
        (
            pick("practice"),
            "Start with a short practice set to warm up.".to_string(),
        )
    } else if stats.mock_done == 0 && pick("mock_board").is_some() {
        (
            pick("mock_board"),
            "Take a Mock Board Exam to unlock your Exam Readiness.".to_string(),
        )
    } else if let Some(c) = pick("challenge") {
        (
            Some(c),
            "A timed Challenge keeps your pace sharp.".to_string(),
        )
    } else {
        (
            pick("practice"),
            "Keep building mastery with practice.".to_string(),
        )
    };
    Ok(NextStep {
        kind: "recommended".into(),
        attempt: None,
        exam,
        reason,
    })
}

#[derive(Serialize, ToSchema)]
pub struct SubjectStat {
    pub subject: String,
    pub kind: String,
    pub accuracy_pct: i32,
    pub answered: i64,
}

#[derive(Serialize, ToSchema)]
pub struct TopicStat {
    pub topic: String,
    pub subject: String,
    pub accuracy_pct: i32,
    pub answered: i64,
}

#[derive(Serialize, ToSchema)]
pub struct PersonalBest {
    pub exam_title: String,
    pub score_pct: i32,
    pub date: NaiveDate,
}

#[derive(Serialize, ToSchema)]
pub struct TrendPoint {
    pub date: NaiveDate,
    pub score_pct: i32,
}

#[derive(Serialize, ToSchema)]
pub struct Analytics {
    pub readiness: Readiness,
    pub subjects: Vec<SubjectStat>,
    pub topics: Vec<TopicStat>,
    /// Finished attempts / started attempts, percent.
    pub completion_rate: i32,
    pub avg_seconds_per_question: i32,
    pub personal_bests: Vec<PersonalBest>,
    pub trend: Vec<TrendPoint>,
}

pub async fn analytics(state: &AppState, user_id: Uuid) -> AppResult<Analytics> {
    let readiness = readiness_for(state, user_id).await?;
    let ev = repo::evidence(&state.db, user_id).await?;
    let subjects = repo::subject_accuracy(&state.db, user_id).await?;
    let topics = repo::topic_accuracy(&state.db, user_id).await?;
    let mut bests = repo::personal_bests(&state.db, user_id).await?;
    bests.sort_by_key(|b| std::cmp::Reverse(b.1));
    let clock = state.clock;
    Ok(Analytics {
        readiness,
        subjects: subjects
            .into_iter()
            .map(|s| SubjectStat {
                accuracy_pct: round_pct(s.correct, s.answered),
                subject: s.name,
                kind: s.kind,
                answered: s.answered,
            })
            .collect(),
        topics: topics
            .into_iter()
            .map(|t| TopicStat {
                accuracy_pct: round_pct(t.correct, t.answered),
                topic: t.name,
                subject: t.subject,
                answered: t.answered,
            })
            .collect(),
        completion_rate: round_pct(ev.finished, ev.started),
        avg_seconds_per_question: if ev.answers > 0 {
            (ev.seconds as f64 / ev.answers as f64).round() as i32
        } else {
            0
        },
        personal_bests: bests
            .into_iter()
            .take(5)
            .map(|(exam_title, score_pct, at)| PersonalBest {
                exam_title,
                score_pct,
                date: clock.local_date(at),
            })
            .collect(),
        trend: repo::trend(&state.db, user_id)
            .await?
            .into_iter()
            .map(|(at, score_pct)| TrendPoint {
                date: clock.local_date(at),
                score_pct,
            })
            .collect(),
    })
}
