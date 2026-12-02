//! XP, goals, achievements, levels/ranks, streaks, rewards and leaderboard rules.
//! XP is only ever appended to `xp_ledger` with an idempotency key, so replays never double-award.

use std::collections::HashMap;

use chrono::{Duration, NaiveDate};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::{PgConnection, PgPool};
use utoipa::ToSchema;
use uuid::Uuid;

use super::{
    levels::{self, LevelConfig},
    repo::{self, StatsRow, XpCfg},
    streak,
};
use crate::{
    error::AppResult,
    notifications::repo as notify,
    util::{week_start, Clock},
};

// ------------------------------------------------------------------ DTOs

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, PartialEq)]
pub struct GoalProgress {
    pub id: Uuid,
    pub title: String,
    /// goal_kind
    pub kind: String,
    /// `daily` | `weekly`
    pub period: String,
    pub progress: i32,
    pub target: i32,
    pub xp: i32,
    pub completed: bool,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct RankRef {
    pub name: String,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct StreakDay {
    pub date: NaiveDate,
    /// `studied` | `rest` | `missed` | `today` | `future`
    pub state: String,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct StreakDto {
    pub current_days: i32,
    pub week: Vec<StreakDay>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ProgressDto {
    pub level: i32,
    pub rank: RankRef,
    pub total_xp: i64,
    pub xp_into_level: i64,
    pub xp_for_next_level: i64,
    pub xp_to_next_level: i64,
    pub next_level: i32,
    pub streak: StreakDto,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct XpAward {
    pub event: String,
    pub amount: i64,
}

// ------------------------------------------------------------------ helpers

fn goal_multiplier(size: &str) -> f64 {
    match size {
        "light" => 0.5,
        "intensive" => 2.0,
        _ => 1.0,
    }
}

/// Effective target: daily goals scale with the learner's daily goal size; weekly goals do not.
pub fn effective_target(period: &str, target: i32, size: &str) -> i32 {
    if period == "daily" {
        ((target as f64) * goal_multiplier(size)).ceil().max(1.0) as i32
    } else {
        target
    }
}

fn period_start(period: &str, today: NaiveDate) -> NaiveDate {
    if period == "daily" {
        today
    } else {
        week_start(today)
    }
}

fn to_goal_dto(r: repo::GoalRow, size: &str) -> GoalProgress {
    let target = effective_target(&r.period, r.target, size);
    GoalProgress {
        id: r.id,
        title: r.title,
        kind: r.kind,
        period: r.period,
        progress: r.progress.min(target),
        target,
        xp: r.xp,
        completed: r.completed,
    }
}

pub async fn goals(
    db: &PgPool,
    clock: &Clock,
    user_id: Uuid,
    period: Option<&str>,
) -> AppResult<Vec<GoalProgress>> {
    let today = clock.today();
    let size = repo::daily_goal_size(db, user_id).await?;
    let rows = repo::goals_with_progress(db, user_id, period, today, week_start(today)).await?;
    Ok(rows.into_iter().map(|r| to_goal_dto(r, &size)).collect())
}

// ------------------------------------------------------------------ XP awarding

/// Award one XP event honouring `enabled`, `daily_cap` and the idempotency key.
#[allow(clippy::too_many_arguments)]
pub async fn award(
    conn: &mut PgConnection,
    cfg: &HashMap<String, XpCfg>,
    user_id: Uuid,
    event: &str,
    amount_override: Option<i32>,
    key: &str,
    attempt_id: Option<Uuid>,
    ref_id: Option<Uuid>,
    today: NaiveDate,
) -> AppResult<i32> {
    let Some(c) = cfg.get(event) else {
        return Ok(0);
    };
    if !c.enabled {
        return Ok(0);
    }
    let mut amount = amount_override.unwrap_or(c.amount);
    if let Some(cap) = c.daily_cap {
        let used = repo::xp_used_today(conn, user_id, event, today).await?;
        amount = amount.min((cap as i64 - used).max(0) as i32);
    }
    if amount <= 0 {
        return Ok(0);
    }
    repo::insert_ledger(conn, user_id, event, amount, key, attempt_id, ref_id, today).await
}

/// `correct_answer`: once per user per question per day, capped by `daily_cap`.
pub async fn award_correct_answers(
    conn: &mut PgConnection,
    cfg: &HashMap<String, XpCfg>,
    user_id: Uuid,
    question_ids: &[Uuid],
    attempt_id: Uuid,
    today: NaiveDate,
) -> AppResult<i64> {
    let Some(c) = cfg
        .get("correct_answer")
        .filter(|c| c.enabled && c.amount > 0)
    else {
        return Ok(0);
    };
    if question_ids.is_empty() {
        return Ok(0);
    }
    let keys: Vec<String> = question_ids
        .iter()
        .map(|q| format!("correct_answer:{user_id}:{q}:{today}"))
        .collect();
    let existing = repo::existing_keys(conn, &keys).await?;
    let mut allowed = usize::MAX;
    if let Some(cap) = c.daily_cap {
        let used = repo::xp_used_today(conn, user_id, "correct_answer", today).await?;
        allowed = ((cap as i64 - used).max(0) / c.amount as i64) as usize;
    }
    let (mut new_keys, mut refs) = (Vec::new(), Vec::new());
    for (k, q) in keys.into_iter().zip(question_ids) {
        if new_keys.len() >= allowed {
            break;
        }
        if !existing.contains(&k) {
            new_keys.push(k);
            refs.push(*q);
        }
    }
    if new_keys.is_empty() {
        return Ok(0);
    }
    repo::insert_ledger_batch(
        conn,
        user_id,
        "correct_answer",
        c.amount,
        &new_keys,
        &refs,
        Some(attempt_id),
        today,
    )
    .await
}

// ------------------------------------------------------------------ finalisation hook

pub struct FinalizedAttempt {
    pub user_id: Uuid,
    pub attempt_id: Uuid,
    pub exam_id: Uuid,
    pub mode: String,
    pub status: String,
    pub score_pct: i32,
    pub passed: Option<bool>,
    pub answered: i64,
    pub correct_question_ids: Vec<Uuid>,
    pub subject_ids: Vec<Uuid>,
    pub duration_seconds: i64,
}

pub struct MasterySettings {
    pub min_answers: i64,
    pub accuracy_pct: i32,
}

/// Runs inside the finalisation transaction. Awards XP, advances goals, grants achievements and
/// sends notifications. Returns the goals completed by this attempt.
pub async fn on_attempt_finalized(
    conn: &mut PgConnection,
    clock: &Clock,
    mastery: &MasterySettings,
    a: &FinalizedAttempt,
) -> AppResult<Vec<GoalProgress>> {
    let today = clock.today();
    let cfg = repo::xp_config(&mut *conn).await?;
    let level_cfg = repo::level_config(&mut *conn).await?;
    let xp_before = repo::total_xp(&mut *conn, a.user_id).await?;

    // No XP for repeating a Mock Board exam passed within the last 7 days.
    let xp_blocked = a.mode == "mock_board"
        && repo::passed_mock_recently(conn, a.user_id, a.exam_id, a.attempt_id).await?;
    if !xp_blocked {
        award_correct_answers(
            conn,
            &cfg,
            a.user_id,
            &a.correct_question_ids,
            a.attempt_id,
            today,
        )
        .await?;
        let aid = a.attempt_id;
        if a.mode == "practice" {
            award(
                conn,
                &cfg,
                a.user_id,
                "practice_complete",
                None,
                &format!("practice_complete:{aid}"),
                Some(aid),
                Some(a.exam_id),
                today,
            )
            .await?;
        }
        if a.mode == "mock_board" && a.passed == Some(true) {
            award(
                conn,
                &cfg,
                a.user_id,
                "mock_pass",
                None,
                &format!("mock_pass:{aid}"),
                Some(aid),
                Some(a.exam_id),
                today,
            )
            .await?;
        }
        if matches!(a.mode.as_str(), "challenge" | "mock_board") && a.score_pct >= 90 {
            award(
                conn,
                &cfg,
                a.user_id,
                "score_90_bonus",
                None,
                &format!("score_90_bonus:{aid}"),
                Some(aid),
                Some(a.exam_id),
                today,
            )
            .await?;
        }
        if !a.subject_ids.is_empty() {
            for (subject, correct, answered) in
                repo::subject_accuracy(conn, a.user_id, &a.subject_ids).await?
            {
                if answered >= mastery.min_answers
                    && crate::util::round_pct(correct, answered) >= mastery.accuracy_pct
                {
                    let key = format!("subject_mastery:{}:{subject}", a.user_id);
                    award(
                        conn,
                        &cfg,
                        a.user_id,
                        "subject_mastery",
                        None,
                        &key,
                        Some(aid),
                        Some(subject),
                        today,
                    )
                    .await?;
                }
            }
        }
    }

    // Goals.
    let size = repo::daily_goal_size(&mut *conn, a.user_id).await?;
    let goals =
        repo::goals_with_progress(&mut *conn, a.user_id, None, today, week_start(today)).await?;
    let mut completed = Vec::new();
    for g in goals {
        let delta: i64 = match g.kind.as_str() {
            "answer_questions" => a.answered,
            "review_incorrect" if a.mode == "review" => a.answered,
            "complete_practice" if a.mode == "practice" => 1,
            "complete_challenge" if a.mode == "challenge" => 1,
            "complete_mock" if a.mode == "mock_board" => 1,
            "study_minutes" => (a.duration_seconds / 60).max(if a.answered > 0 { 1 } else { 0 }),
            _ => 0,
        };
        if delta <= 0 || g.completed {
            continue;
        }
        let start = period_start(&g.period, today);
        let target = effective_target(&g.period, g.target, &size);
        let (progress, was_done) = repo::bump_goal(
            conn,
            a.user_id,
            g.id,
            start,
            delta.min(i32::MAX as i64) as i32,
        )
        .await?;
        if !was_done
            && progress >= target
            && repo::complete_goal(conn, a.user_id, g.id, start).await?
        {
            let event = if g.period == "daily" {
                "daily_goal"
            } else {
                "weekly_goal"
            };
            let key = format!("goal:{}:{}:{start}", g.id, a.user_id);
            if !xp_blocked {
                award(
                    conn,
                    &cfg,
                    a.user_id,
                    event,
                    Some(g.xp),
                    &key,
                    Some(a.attempt_id),
                    Some(g.id),
                    today,
                )
                .await?;
            }
            notify::insert(
                conn,
                a.user_id,
                "goal_completed",
                &format!("Goal complete: {}", g.title),
                "Nice work. Keep it steady.",
                Some("/progress"),
            )
            .await?;
            completed.push(GoalProgress {
                id: g.id,
                title: g.title,
                kind: g.kind,
                period: g.period,
                progress: target,
                target,
                xp: g.xp,
                completed: true,
            });
        }
    }

    // Achievements.
    let stats = repo::stats(&mut *conn, a.user_id).await?;
    let studied = repo::study_days(&mut *conn, a.user_id, today - Duration::days(400)).await?;
    let streak_days = streak::compute(&studied, today).current_days;
    let level_now = levels::progress(level_cfg, stats.total_xp).level;
    let user_stats = UserStats {
        row: stats,
        streak_days,
        level: level_now,
    };
    for ach in repo::achievements_for(&mut *conn, a.user_id).await? {
        if ach.earned_at.is_none()
            && criteria_met(&ach.criteria.0, &user_stats)
            && repo::grant_achievement(conn, a.user_id, ach.id).await?
        {
            notify::insert(
                conn,
                a.user_id,
                "achievement_earned",
                &format!("Achievement earned: {}", ach.name),
                &ach.description,
                Some("/rewards"),
            )
            .await?;
        }
    }

    // Level-up notification.
    let level_before = levels::progress(level_cfg, xp_before).level;
    if level_now > level_before {
        notify::insert(
            conn,
            a.user_id,
            "level_up",
            &format!("You reached level {level_now}"),
            "Your consistency is showing.",
            Some("/progress"),
        )
        .await?;
    }
    Ok(completed)
}

// ------------------------------------------------------------------ stats, criteria

pub struct UserStats {
    pub row: StatsRow,
    pub streak_days: i32,
    pub level: i32,
}

pub fn criteria_met(criteria: &Value, s: &UserStats) -> bool {
    let threshold = criteria
        .get("threshold")
        .and_then(Value::as_i64)
        .unwrap_or(1);
    match criteria.get("type").and_then(Value::as_str).unwrap_or("") {
        "answers_total" => s.row.answers_total >= threshold,
        "attempts_completed" => {
            let n = match criteria.get("mode").and_then(Value::as_str) {
                Some("practice") => s.row.practice_done,
                Some("challenge") => s.row.challenge_done,
                Some("mock_board") => s.row.mock_done,
                Some("review") => s.row.review_done,
                _ => {
                    s.row.practice_done + s.row.challenge_done + s.row.mock_done + s.row.review_done
                }
            };
            n >= threshold
        }
        "mock_passed" => s.row.mock_passed >= threshold,
        "score_at_least" => s.row.best_timed_score as i64 >= threshold,
        "streak_days" => s.streak_days as i64 >= threshold,
        "total_xp" => s.row.total_xp >= threshold,
        "level" => s.level as i64 >= threshold,
        _ => false,
    }
}

pub async fn user_stats(db: &PgPool, clock: &Clock, user_id: Uuid) -> AppResult<UserStats> {
    let today = clock.today();
    let row = repo::stats(db, user_id).await?;
    let level_cfg = repo::level_config(db).await?;
    let studied = repo::study_days(db, user_id, today - Duration::days(400)).await?;
    Ok(UserStats {
        streak_days: streak::compute(&studied, today).current_days,
        level: levels::progress(level_cfg, row.total_xp).level,
        row,
    })
}

// ------------------------------------------------------------------ progress

pub async fn progress(db: &PgPool, clock: &Clock, user_id: Uuid) -> AppResult<ProgressDto> {
    let today = clock.today();
    let total = repo::total_xp(db, user_id).await?;
    let cfg: LevelConfig = repo::level_config(db).await?;
    let ranks = repo::ranks(db).await?;
    let studied = repo::study_days(db, user_id, today - Duration::days(400)).await?;
    Ok(build_progress(cfg, &ranks, total, &studied, today))
}

pub fn build_progress(
    cfg: LevelConfig,
    ranks: &[levels::Rank],
    total: i64,
    studied: &std::collections::BTreeSet<NaiveDate>,
    today: NaiveDate,
) -> ProgressDto {
    let lp = levels::progress(cfg, total);
    let st = streak::compute(studied, today);
    let week = streak::week_states(studied, &st, today, week_start(today))
        .into_iter()
        .map(|(date, state)| StreakDay {
            date,
            state: state.to_string(),
        })
        .collect();
    ProgressDto {
        level: lp.level,
        rank: RankRef {
            name: levels::rank_for(ranks, total)
                .map(|r| r.name.clone())
                .unwrap_or_else(|| "Recruit".into()),
        },
        total_xp: total,
        xp_into_level: lp.xp_into_level,
        xp_for_next_level: lp.xp_for_next_level,
        xp_to_next_level: lp.xp_to_next_level,
        next_level: lp.next_level,
        streak: StreakDto {
            current_days: st.current_days,
            week,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn goal_targets_scale_for_daily_only() {
        assert_eq!(effective_target("daily", 20, "light"), 10);
        assert_eq!(effective_target("daily", 5, "light"), 3);
        assert_eq!(effective_target("daily", 20, "intensive"), 40);
        assert_eq!(effective_target("weekly", 120, "light"), 120);
        assert_eq!(effective_target("daily", 1, "light"), 1);
    }

    #[test]
    fn criteria_evaluation() {
        let s = UserStats {
            row: StatsRow {
                answers_total: 120,
                practice_done: 2,
                mock_passed: 0,
                best_timed_score: 91,
                total_xp: 1200,
                ..Default::default()
            },
            streak_days: 3,
            level: 4,
        };
        assert!(criteria_met(
            &serde_json::json!({"type":"answers_total","threshold":100}),
            &s
        ));
        assert!(criteria_met(
            &serde_json::json!({"type":"attempts_completed","mode":"practice","threshold":1}),
            &s
        ));
        assert!(!criteria_met(
            &serde_json::json!({"type":"mock_passed","threshold":1}),
            &s
        ));
        assert!(criteria_met(
            &serde_json::json!({"type":"score_at_least","threshold":90}),
            &s
        ));
        assert!(!criteria_met(
            &serde_json::json!({"type":"streak_days","threshold":7}),
            &s
        ));
        assert!(criteria_met(
            &serde_json::json!({"type":"total_xp","threshold":1000}),
            &s
        ));
        assert!(!criteria_met(
            &serde_json::json!({"type":"level","threshold":5}),
            &s
        ));
        assert!(!criteria_met(&serde_json::json!({"type":"unknown"}), &s));
    }
}
