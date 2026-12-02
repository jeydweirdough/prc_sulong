//! Review-queue scheduling. An incorrect answer (any mode) schedules the question for tomorrow
//! with interval 1. A correct answer in Review doubles the interval (1, 2, 4, 8, 16 days); a
//! correct answer at 16 days removes it. An incorrect answer resets the interval to 1.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Schedule {
    /// Due in `interval_days` days from today.
    Due {
        interval_days: i32,
    },
    Remove,
    Unchanged,
}

pub const MAX_INTERVAL: i32 = 16;

pub fn next(current_interval: Option<i32>, correct: bool, in_review: bool) -> Schedule {
    if !correct {
        return Schedule::Due { interval_days: 1 };
    }
    match (in_review, current_interval) {
        (true, Some(i)) if i >= MAX_INTERVAL => Schedule::Remove,
        (true, Some(i)) => Schedule::Due {
            interval_days: (i.max(1) * 2).min(MAX_INTERVAL),
        },
        _ => Schedule::Unchanged,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn incorrect_schedules_tomorrow() {
        assert_eq!(next(None, false, false), Schedule::Due { interval_days: 1 });
        assert_eq!(
            next(Some(8), false, true),
            Schedule::Due { interval_days: 1 }
        );
    }

    #[test]
    fn correct_in_review_doubles_then_removes() {
        let mut i = 1;
        let mut seen = vec![i];
        loop {
            match next(Some(i), true, true) {
                Schedule::Due { interval_days } => {
                    i = interval_days;
                    seen.push(i);
                }
                Schedule::Remove => break,
                Schedule::Unchanged => panic!("should progress"),
            }
        }
        assert_eq!(seen, vec![1, 2, 4, 8, 16]);
    }

    #[test]
    fn correct_outside_review_is_unchanged() {
        assert_eq!(next(Some(2), true, false), Schedule::Unchanged);
        assert_eq!(next(None, true, true), Schedule::Unchanged);
    }
}
