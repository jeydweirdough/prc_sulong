//! Study streak. A day counts when the learner answers at least one question. One rest day per
//! rolling 7 days keeps the streak alive (two non-study days less than 7 days apart break it).
//! Today never breaks the streak: it is still in progress.

use std::collections::{BTreeSet, HashSet};

use chrono::{Duration, NaiveDate};

#[derive(Debug, Clone, PartialEq)]
pub struct Streak {
    /// Number of studied days in the current streak.
    pub current_days: i32,
    /// Non-study days that the streak absorbed as rest days.
    pub rest_days: HashSet<NaiveDate>,
}

pub fn compute(studied: &BTreeSet<NaiveDate>, today: NaiveDate) -> Streak {
    let mut count = 0;
    let mut rest = HashSet::new();
    let mut pending_gaps: Vec<NaiveDate> = Vec::new();
    let Some(&earliest) = studied.iter().next() else {
        return Streak {
            current_days: 0,
            rest_days: rest,
        };
    };
    if studied.contains(&today) {
        count += 1;
    }
    let mut day = today - Duration::days(1);
    let mut last_gap: Option<NaiveDate> = None;
    while day >= earliest {
        if studied.contains(&day) {
            count += 1;
            rest.extend(pending_gaps.drain(..));
        } else {
            if let Some(g) = last_gap {
                if (g - day).num_days() < 7 {
                    break;
                }
            }
            last_gap = Some(day);
            pending_gaps.push(day);
        }
        day -= Duration::days(1);
    }
    Streak {
        current_days: count,
        rest_days: rest,
    }
}

/// `studied` | `rest` | `missed` | `today` | `future` for each day of the week starting `week_start`.
pub fn week_states(
    studied: &BTreeSet<NaiveDate>,
    streak: &Streak,
    today: NaiveDate,
    week_start: NaiveDate,
) -> Vec<(NaiveDate, &'static str)> {
    (0..7)
        .map(|i| {
            let d = week_start + Duration::days(i);
            let state = if d > today {
                "future"
            } else if studied.contains(&d) {
                "studied"
            } else if d == today {
                "today"
            } else if streak.rest_days.contains(&d) {
                "rest"
            } else {
                "missed"
            };
            (d, state)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(s: &str) -> NaiveDate {
        NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
    }

    fn set(days: &[&str]) -> BTreeSet<NaiveDate> {
        days.iter().map(|s| d(s)).collect()
    }

    #[test]
    fn empty_history() {
        assert_eq!(compute(&BTreeSet::new(), d("2026-11-29")).current_days, 0);
    }

    #[test]
    fn consecutive_days_with_today_pending() {
        let s = set(&["2026-11-26", "2026-11-27", "2026-11-28"]);
        assert_eq!(compute(&s, d("2026-11-29")).current_days, 3);
        let s2 = set(&["2026-11-27", "2026-11-28", "2026-11-29"]);
        assert_eq!(compute(&s2, d("2026-11-29")).current_days, 3);
    }

    #[test]
    fn one_rest_day_keeps_streak() {
        let s = set(&["2026-11-25", "2026-11-26", "2026-11-28"]);
        let st = compute(&s, d("2026-11-29"));
        assert_eq!(st.current_days, 3);
        assert!(st.rest_days.contains(&d("2026-11-27")));
    }

    #[test]
    fn two_rest_days_in_a_week_break_it() {
        // gaps on 25th and 27th are 2 days apart -> second gap breaks.
        let s = set(&["2026-11-24", "2026-11-26", "2026-11-28"]);
        assert_eq!(compute(&s, d("2026-11-29")).current_days, 2);
    }

    #[test]
    fn rest_days_seven_apart_are_fine() {
        let mut days = vec![];
        let start = d("2026-11-01");
        for i in 0..28 {
            let day = start + Duration::days(i);
            if i != 6 && i != 13 && i != 20 {
                days.push(day);
            }
        }
        let s: BTreeSet<_> = days.into_iter().collect();
        assert_eq!(compute(&s, d("2026-11-29")).current_days, 25);
    }

    #[test]
    fn yesterday_missed_today_pending_still_alive() {
        let s = set(&["2026-11-26", "2026-11-27"]);
        assert_eq!(compute(&s, d("2026-11-29")).current_days, 2);
        // two missed days in a row (27, 28 missing) breaks
        let s2 = set(&["2026-11-25", "2026-11-26"]);
        assert_eq!(compute(&s2, d("2026-11-29")).current_days, 0);
    }

    #[test]
    fn week_view_states() {
        let s = set(&["2026-11-23", "2026-11-24", "2026-11-26"]);
        let st = compute(&s, d("2026-11-27"));
        let w = week_states(&s, &st, d("2026-11-27"), d("2026-11-23"));
        let states: Vec<_> = w.iter().map(|x| x.1).collect();
        assert_eq!(
            states,
            vec!["studied", "studied", "rest", "studied", "today", "future", "future"]
        );
    }
}
