//! Learner exam catalog: ExamCard building, track filtering, availability and limits.

use std::collections::HashMap;

use chrono::{DateTime, Utc};
use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;

use super::repo::{self, ExamWithConfig};
use crate::{
    attempts::{repo as attempts_repo, service as attempts},
    error::AppResult,
    gamification::repo::{self as gami_repo, XpCfg},
    learning::repo as learning_repo,
    state::AppState,
    users::repo as users_repo,
};

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct SubjectRef {
    pub id: Uuid,
    pub name: String,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct AttemptAllowance {
    pub limit: Option<i32>,
    pub used: i64,
    /// `day` | `week` | `month`
    pub period: Option<String>,
    pub resets_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ExamCard {
    pub id: Uuid,
    pub title: String,
    pub mode: String,
    pub subject: Option<SubjectRef>,
    pub item_count: i32,
    pub duration_seconds: Option<i32>,
    pub feedback: String,
    pub hints_enabled: bool,
    pub xp_hint: String,
    pub attempts: AttemptAllowance,
    pub available: bool,
    pub unavailable_reason: Option<String>,
    pub downloadable: bool,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ExamDetail {
    #[serde(flatten)]
    pub card: ExamCard,
    pub description: String,
    pub rules: Vec<String>,
    pub weighting_note: Option<String>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ModeInfo {
    pub mode: String,
    pub available: bool,
    pub unavailable_reason: Option<String>,
    pub recommended: bool,
    pub status_line: String,
    /// e.g. "Untimed", "Timed · 30 minutes", "Strict · 2 to 3.5 hours"
    pub timing_label: Option<String>,
    /// e.g. "Feedback after each question"
    pub feedback_label: Option<String>,
    /// "Hints available" | "No hints"
    pub hints_label: Option<String>,
    /// e.g. "+10 XP per correct answer"
    pub xp_label: Option<String>,
    /// e.g. "2 of 3 left this month", "Unlimited attempts"
    pub attempts_label: Option<String>,
}

fn fmt_duration(secs: i32) -> String {
    if secs >= 3600 {
        let tenths = (secs as f64 / 360.0).round() as i64;
        let s = if tenths % 10 == 0 {
            format!("{}", tenths / 10)
        } else {
            format!("{}.{}", tenths / 10, tenths % 10)
        };
        if s == "1" {
            "1 hour".into()
        } else {
            format!("{s} hours")
        }
    } else {
        let m = (secs as f64 / 60.0).round() as i64;
        if m == 1 {
            "1 minute".into()
        } else {
            format!("{m} minutes")
        }
    }
}

fn fmt_span(min: i32, max: i32) -> String {
    let (a, b) = (fmt_duration(min), fmt_duration(max));
    if a == b {
        return a;
    }
    match (a.split_once(' '), b.split_once(' ')) {
        (Some((na, ua)), Some((nb, ub)))
            if ua.trim_end_matches('s') == ub.trim_end_matches('s') =>
        {
            format!("{na} to {nb} {ub}")
        }
        _ => format!("{a} to {b}"),
    }
}

pub fn timing_label(mode: &str, cards: &[&ExamCard]) -> Option<String> {
    if cards.is_empty() {
        return None;
    }
    let durs: Vec<i32> = cards.iter().filter_map(|c| c.duration_seconds).collect();
    let (Some(min), Some(max)) = (durs.iter().min(), durs.iter().max()) else {
        return Some("Untimed".into());
    };
    let prefix = if mode == "mock_board" {
        "Strict"
    } else {
        "Timed"
    };
    if durs.len() < cards.len() {
        return Some(format!("{prefix} · up to {}", fmt_duration(*max)));
    }
    Some(format!("{prefix} · {}", fmt_span(*min, *max)))
}

pub fn feedback_label(cards: &[&ExamCard]) -> Option<String> {
    let first = cards.first()?.feedback.as_str();
    if cards.iter().any(|c| c.feedback != first) {
        return Some("Feedback varies by exam".into());
    }
    Some(
        match first {
            "immediate" => "Feedback after each question",
            "end" => "Answers shown at the end",
            _ => "No feedback until you submit",
        }
        .into(),
    )
}

pub fn hints_label(cards: &[&ExamCard]) -> Option<String> {
    if cards.is_empty() {
        return None;
    }
    Some(
        if cards.iter().any(|c| c.hints_enabled) {
            "Hints available"
        } else {
            "No hints"
        }
        .into(),
    )
}

pub fn xp_label(mode: &str, cfg: &HashMap<String, XpCfg>) -> Option<String> {
    let amt = |e: &str| {
        cfg.get(e)
            .filter(|c| c.enabled && c.amount > 0)
            .map(|c| c.amount)
    };
    match mode {
        "mock_board" => amt("mock_pass").map(|a| format!("+{a} XP when you pass")),
        _ => amt("correct_answer").map(|a| format!("+{a} XP per correct answer")),
    }
}

fn period_phrase(p: &str) -> &'static str {
    match p {
        "day" => "today",
        "week" => "this week",
        _ => "this month",
    }
}

pub fn attempts_label(cards: &[&ExamCard]) -> Option<String> {
    if cards.is_empty() {
        return None;
    }
    let limited: Vec<&ExamCard> = cards
        .iter()
        .copied()
        .filter(|c| c.attempts.limit.is_some())
        .collect();
    if limited.is_empty() {
        return Some("Unlimited attempts".into());
    }
    if cards.len() == 1 {
        let c = limited[0];
        let limit = c.attempts.limit.unwrap_or(0) as i64;
        let left = (limit - c.attempts.used).max(0);
        let period = period_phrase(c.attempts.period.as_deref().unwrap_or("month"));
        return Some(format!("{left} of {limit} left {period}"));
    }
    let first = &limited[0].attempts;
    let uniform = limited.len() == cards.len()
        && limited
            .iter()
            .all(|c| c.attempts.limit == first.limit && c.attempts.period == first.period);
    if !uniform {
        return Some("Attempt limits vary by exam".into());
    }
    let p = match first.period.as_deref() {
        Some("day") => "day",
        Some("week") => "week",
        _ => "month",
    };
    Some(format!(
        "{} attempts per exam each {p}",
        first.limit.unwrap_or(0)
    ))
}

pub fn xp_hint(mode: &str, cfg: &HashMap<String, XpCfg>) -> String {
    let amt = |e: &str| {
        cfg.get(e)
            .filter(|c| c.enabled)
            .map(|c| c.amount)
            .unwrap_or(0)
    };
    match mode {
        "practice" => format!(
            "+{} XP per correct answer, +{} XP when you finish",
            amt("correct_answer"),
            amt("practice_complete")
        ),
        "challenge" => format!(
            "+{} XP per correct answer, +{} XP for 90% or higher",
            amt("correct_answer"),
            amt("score_90_bonus")
        ),
        "mock_board" => format!(
            "+{} XP when you pass, +{} XP for 90% or higher",
            amt("mock_pass"),
            amt("score_90_bonus")
        ),
        _ => format!("+{} XP per correct answer", amt("correct_answer")),
    }
}

struct Ctx {
    cfg: HashMap<String, XpCfg>,
    usage: HashMap<Uuid, (i64, i64, i64)>,
    live_timed: bool,
    review_ready: bool,
    level: Option<String>,
    specialization_id: Option<Uuid>,
}

async fn context(state: &AppState, user_id: Uuid) -> AppResult<Ctx> {
    attempts::finalize_overdue_for_user(state, user_id).await?;
    let today = state.clock.today();
    let profile = users_repo::profile(&state.db, user_id).await?;
    let usage = repo::attempt_usage(
        &state.db,
        user_id,
        state.clock.start_of(today),
        state.clock.start_of(crate::util::week_start(today)),
        state.clock.start_of(crate::util::month_start(today)),
    )
    .await?
    .into_iter()
    .map(|u| (u.exam_id, (u.day, u.week, u.month)))
    .collect();
    let review_ready = learning_repo::due_count(&state.db, user_id, today).await? > 0
        || learning_repo::has_incorrect(&state.db, user_id).await?;
    Ok(Ctx {
        cfg: gami_repo::xp_config(&state.db).await?,
        usage,
        live_timed: attempts_repo::live_timed_attempt(&state.db, user_id)
            .await?
            .is_some(),
        review_ready,
        level: profile.level,
        specialization_id: profile.specialization_id,
    })
}

fn card(state: &AppState, e: &ExamWithConfig, ctx: &Ctx) -> ExamCard {
    let (d, w, m) = ctx.usage.get(&e.id).copied().unwrap_or((0, 0, 0));
    let used = match e.attempt_period.as_deref() {
        Some("day") => d,
        Some("week") => w,
        Some("month") => m,
        _ => m,
    };
    let timed = matches!(e.mode.as_str(), "challenge" | "mock_board");
    let reason = if e.mode == "review" && !ctx.review_ready {
        Some("Nothing to review yet. Answer some questions first.".to_string())
    } else if timed && ctx.live_timed {
        Some("Finish or submit your current timed exam first.".to_string())
    } else if e.attempt_limit.map(|l| used >= l as i64).unwrap_or(false) {
        Some("No attempts left for this period.".to_string())
    } else {
        None
    };
    ExamCard {
        id: e.id,
        title: e.title.clone(),
        mode: e.mode.clone(),
        subject: match (e.subject_id, &e.subject_name, &e.subject_kind) {
            (Some(id), Some(name), Some(kind)) => Some(SubjectRef {
                id,
                name: name.clone(),
                kind: kind.clone(),
            }),
            _ => None,
        },
        item_count: e.item_count,
        duration_seconds: e.duration_seconds,
        feedback: e.feedback_policy.clone(),
        hints_enabled: e.hints_enabled,
        xp_hint: xp_hint(&e.mode, &ctx.cfg),
        attempts: AttemptAllowance {
            limit: e.attempt_limit,
            used: if e.attempt_limit.is_some() { used } else { m },
            period: e.attempt_period.clone(),
            resets_at: attempts::resets_at(state, e.attempt_period.as_deref()),
        },
        available: reason.is_none(),
        unavailable_reason: reason,
        downloadable: e.mode == "practice",
    }
}

pub async fn list(state: &AppState, user_id: Uuid, mode: Option<&str>) -> AppResult<Vec<ExamCard>> {
    let ctx = context(state, user_id).await?;
    let exams = repo::published_exams(&state.db, mode).await?;
    Ok(exams
        .iter()
        .filter(|e| attempts::in_track(e, ctx.level.as_deref(), ctx.specialization_id))
        .map(|e| card(state, e, &ctx))
        .collect())
}

pub async fn detail(state: &AppState, user_id: Uuid, id: Uuid) -> AppResult<Option<ExamDetail>> {
    let Some(e) = repo::exam_by_id(&state.db, id)
        .await?
        .filter(|e| e.status == "published")
    else {
        return Ok(None);
    };
    let ctx = context(state, user_id).await?;
    if !attempts::in_track(&e, ctx.level.as_deref(), ctx.specialization_id) {
        return Ok(None);
    }
    let c = card(state, &e, &ctx);
    let mut rules = vec![format!("{} questions.", c.item_count)];
    match e.duration_seconds {
        Some(s) => rules.push(format!(
            "{} minutes. The timer keeps running if you leave or close the app.",
            s / 60
        )),
        None => rules.push("Untimed. Take breaks whenever you need.".into()),
    }
    rules.push(match e.feedback_policy.as_str() {
        "immediate" => "You see the answer and explanation after each question.".into(),
        "end" => "Answers and explanations appear after you submit.".into(),
        _ => "No hints or feedback until you submit, like the real exam.".into(),
    });
    if e.hints_enabled {
        rules.push("Hints are available.".into());
    }
    if matches!(e.mode.as_str(), "challenge" | "mock_board") {
        rules.push(format!("Passing mark: {}%.", e.passing_score.unwrap_or(75)));
        rules.push("Unanswered questions count as incorrect.".into());
    }
    if let (Some(l), Some(p)) = (e.attempt_limit, e.attempt_period.as_deref()) {
        rules.push(format!("{l} attempts per {p}."));
    }
    let weighting_note = if e.mode == "mock_board" {
        e.subject_kind.as_deref().map(|k| match k {
            "gen_ed" => "In the LET, General Education is 40% of the rating for Elementary and 20% for Secondary or with a specialization.".to_string(),
            "prof_ed" => "In the LET, Professional Education is 60% of the rating for Elementary and 40% for Secondary or with a specialization.".to_string(),
            _ => "In the LET, the specialization is 40% of the rating. Passing needs a 75% weighted average and no part below 50%.".to_string(),
        })
    } else {
        None
    };
    Ok(Some(ExamDetail {
        card: c,
        description: e.description.clone(),
        rules,
        weighting_note,
    }))
}

pub async fn modes(state: &AppState, user_id: Uuid) -> AppResult<Vec<ModeInfo>> {
    let cards = list(state, user_id, None).await?;
    let due = learning_repo::due_count(&state.db, user_id, state.clock.today()).await?;
    let stats = gami_repo::stats(&state.db, user_id).await?;
    let cfg = gami_repo::xp_config(&state.db).await?;
    let recommended = if due > 0 {
        "review"
    } else if stats.practice_done < 2 {
        "practice"
    } else if stats.mock_done == 0 {
        "mock_board"
    } else {
        "challenge"
    };
    Ok(["practice", "challenge", "mock_board", "review"]
        .iter()
        .map(|m| {
            let of_mode: Vec<&ExamCard> = cards.iter().filter(|c| c.mode == *m).collect();
            let any_available = of_mode.iter().any(|c| c.available);
            let reason = if of_mode.is_empty() {
                Some("No exams in this mode for your track yet.".to_string())
            } else if !any_available {
                of_mode.first().and_then(|c| c.unavailable_reason.clone())
            } else {
                None
            };
            let n = of_mode.len();
            let status_line = match *m {
                "review" => format!("{due} questions due today"),
                "practice" => format!("{n} practice sets"),
                "challenge" => format!("{n} challenges"),
                _ => format!("{n} mock board exams"),
            };
            ModeInfo {
                mode: m.to_string(),
                available: reason.is_none(),
                unavailable_reason: reason,
                recommended: *m == recommended,
                status_line,
                timing_label: timing_label(m, &of_mode),
                feedback_label: feedback_label(&of_mode),
                hints_label: hints_label(&of_mode),
                xp_label: if of_mode.is_empty() {
                    None
                } else {
                    xp_label(m, &cfg)
                },
                attempts_label: attempts_label(&of_mode),
            }
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn card(
        dur: Option<i32>,
        feedback: &str,
        hints: bool,
        limit: Option<i32>,
        used: i64,
        period: Option<&str>,
    ) -> ExamCard {
        ExamCard {
            id: Uuid::now_v7(),
            title: "t".into(),
            mode: "x".into(),
            subject: None,
            item_count: 10,
            duration_seconds: dur,
            feedback: feedback.into(),
            hints_enabled: hints,
            xp_hint: String::new(),
            attempts: AttemptAllowance {
                limit,
                used,
                period: period.map(String::from),
                resets_at: None,
            },
            available: true,
            unavailable_reason: None,
            downloadable: false,
        }
    }

    #[test]
    fn timing_labels() {
        let u = card(None, "immediate", true, None, 0, None);
        assert_eq!(timing_label("practice", &[&u]).as_deref(), Some("Untimed"));
        let m1 = card(Some(7200), "after_submit", false, Some(3), 1, Some("week"));
        let m2 = card(Some(12600), "after_submit", false, Some(3), 0, Some("week"));
        let m3 = card(Some(10800), "after_submit", false, Some(3), 0, Some("week"));
        assert_eq!(
            timing_label("mock_board", &[&m1, &m2, &m3]).as_deref(),
            Some("Strict · 2 to 3.5 hours")
        );
        let c = card(Some(1800), "end", false, Some(3), 1, Some("month"));
        assert_eq!(
            timing_label("challenge", &[&c]).as_deref(),
            Some("Timed · 30 minutes")
        );
        assert_eq!(timing_label("challenge", &[]), None);
    }

    #[test]
    fn other_labels() {
        let c = card(Some(1800), "end", false, Some(3), 1, Some("month"));
        assert_eq!(
            attempts_label(&[&c]).as_deref(),
            Some("2 of 3 left this month")
        );
        let u = card(None, "immediate", true, None, 0, None);
        assert_eq!(attempts_label(&[&u]).as_deref(), Some("Unlimited attempts"));
        let m1 = card(Some(7200), "after_submit", false, Some(3), 1, Some("week"));
        let m2 = card(Some(7200), "after_submit", false, Some(3), 0, Some("week"));
        assert_eq!(
            attempts_label(&[&m1, &m2]).as_deref(),
            Some("3 attempts per exam each week")
        );
        assert_eq!(
            feedback_label(&[&u]).as_deref(),
            Some("Feedback after each question")
        );
        assert_eq!(hints_label(&[&u, &c]).as_deref(), Some("Hints available"));
        let mut cfg = HashMap::new();
        cfg.insert(
            "correct_answer".to_string(),
            XpCfg {
                event: "correct_answer".into(),
                amount: 10,
                daily_cap: None,
                enabled: true,
            },
        );
        assert_eq!(
            xp_label("practice", &cfg).as_deref(),
            Some("+10 XP per correct answer")
        );
        assert_eq!(xp_label("mock_board", &cfg), None);
    }
}
