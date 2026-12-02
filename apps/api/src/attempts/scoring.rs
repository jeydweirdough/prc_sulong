//! Scoring and pass rules, plus display-key mapping for shuffled choices.

pub const DISPLAY_KEYS: [&str; 6] = ["A", "B", "C", "D", "E", "F"];

/// `round(correct / total * 100)`; unanswered items count as incorrect.
pub fn score_pct(correct: i64, total: i64) -> i32 {
    crate::util::round_pct(correct, total)
}

/// Practice and Review have no pass/fail. Challenge and Mock Board pass at `passing_score`
/// (default 75).
pub fn passed(mode: &str, score: i32, passing_score: Option<i32>) -> Option<bool> {
    match mode {
        "challenge" | "mock_board" => Some(score >= passing_score.unwrap_or(75)),
        _ => None,
    }
}

/// LET rule for a multi-part rating: weighted average >= passing mark and no part below the floor.
/// `parts` = (score, weight).
pub fn let_passed(parts: &[(f64, f64)], passing_mark: f64, part_floor: f64) -> bool {
    let wsum: f64 = parts.iter().map(|p| p.1).sum();
    if wsum <= 0.0 {
        return false;
    }
    let avg = parts.iter().map(|(s, w)| s * w).sum::<f64>() / wsum;
    avg >= passing_mark && parts.iter().all(|(s, _)| *s >= part_floor)
}

/// Display key ("A".."F") for the original key stored at that display position.
pub fn to_display(choice_order: &[String], original: &str) -> Option<String> {
    choice_order
        .iter()
        .position(|k| k == original)
        .and_then(|i| DISPLAY_KEYS.get(i))
        .map(|s| s.to_string())
}

/// Original key for a display key the client sent.
pub fn to_original(choice_order: &[String], display: &str) -> Option<String> {
    DISPLAY_KEYS
        .iter()
        .position(|k| *k == display)
        .and_then(|i| choice_order.get(i))
        .cloned()
}

/// Approved result messages only.
pub fn result_message(passed: Option<bool>) -> &'static str {
    match passed {
        Some(true) => "Your preparation is paying off.",
        Some(false) => "Every attempt is an opportunity to improve.",
        None => "Progress, not perfection.",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn score_rounding() {
        assert_eq!(score_pct(0, 20), 0);
        assert_eq!(score_pct(15, 20), 75);
        assert_eq!(score_pct(2, 3), 67);
        assert_eq!(score_pct(1, 8), 13); // 12.5 rounds half away from zero
        assert_eq!(score_pct(0, 0), 0);
    }

    #[test]
    fn pass_rules_by_mode() {
        assert_eq!(passed("practice", 100, None), None);
        assert_eq!(passed("review", 100, Some(75)), None);
        assert_eq!(passed("mock_board", 75, Some(75)), Some(true));
        assert_eq!(passed("mock_board", 74, Some(75)), Some(false));
        assert_eq!(passed("challenge", 74, None), Some(false));
        assert_eq!(passed("challenge", 80, Some(80)), Some(true));
    }

    #[test]
    fn let_rule_needs_average_and_floor() {
        assert!(let_passed(
            &[(80.0, 20.0), (75.0, 40.0), (74.0, 40.0)],
            75.0,
            50.0
        ));
        assert!(
            !let_passed(&[(100.0, 20.0), (100.0, 40.0), (45.0, 40.0)], 75.0, 50.0),
            "floor"
        );
        assert!(
            !let_passed(&[(70.0, 40.0), (74.0, 60.0)], 75.0, 50.0),
            "average"
        );
    }

    #[test]
    fn approved_messages() {
        assert_eq!(
            result_message(Some(true)),
            "Your preparation is paying off."
        );
        assert_eq!(
            result_message(Some(false)),
            "Every attempt is an opportunity to improve."
        );
        assert_eq!(result_message(None), "Progress, not perfection.");
    }

    #[test]
    fn display_mapping_roundtrip() {
        let order: Vec<String> = ["C", "A", "D", "B"].iter().map(|s| s.to_string()).collect();
        assert_eq!(to_display(&order, "C").as_deref(), Some("A"));
        assert_eq!(to_display(&order, "B").as_deref(), Some("D"));
        assert_eq!(to_original(&order, "B").as_deref(), Some("A"));
        assert_eq!(to_original(&order, "E"), None);
        for k in ["A", "B", "C", "D"] {
            let disp = to_display(&order, k).unwrap();
            assert_eq!(to_original(&order, &disp).as_deref(), Some(k));
        }
    }
}
