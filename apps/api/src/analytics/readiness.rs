//! Exam Readiness estimate (pure). Rules (contract "Rules owned by the backend"):
//! - Locked until at least one Mock Board attempt has finished.
//! - Part estimate = recency-weighted mean of Mock Board scores for that part, blended with
//!   Challenge/Practice accuracy at weight 0.25 (relative to 1.0 for the mock mean).
//! - Overall estimate uses PRC weights: Elementary 40/60, or 20/40/40 with a specialization;
//!   Secondary 20/40/40.
//! - Band half-width = max(3, 12 - evidence_exams). `below_floor` when a part is under the floor.

use std::collections::HashMap;

use serde::Serialize;
use utoipa::ToSchema;

#[derive(Debug, Clone, Serialize, ToSchema, PartialEq)]
pub struct ReadinessPart {
    /// `gen_ed` | `prof_ed` | `specialization`
    pub subject_kind: String,
    pub weight: i32,
    pub estimate: i32,
    pub below_floor: bool,
}

#[derive(Debug, Clone, Serialize, ToSchema, PartialEq)]
pub struct Evidence {
    pub exams: i64,
    pub answers: i64,
}

#[derive(Debug, Clone, Serialize, ToSchema, PartialEq)]
pub struct Readiness {
    pub locked: bool,
    pub unlock_hint: Option<String>,
    pub estimate_low: i32,
    pub estimate_high: i32,
    pub passing_mark: i32,
    pub part_floor: i32,
    pub average_score: i32,
    pub change_pct: i32,
    pub evidence: Evidence,
    pub parts: Vec<ReadinessPart>,
}

#[derive(Debug, Clone)]
pub struct MockScore {
    /// Part kind of the exam's subject.
    pub kind: String,
    pub score: i32,
}

#[derive(Debug, Clone)]
pub struct ReadinessInput {
    pub level: Option<String>,
    pub has_specialization: bool,
    /// Finished Mock Board scores, newest first.
    pub mocks: Vec<MockScore>,
    /// Challenge + Practice accuracy per part kind: (correct, answered).
    pub accuracy: HashMap<String, (i64, i64)>,
    pub evidence_exams: i64,
    pub evidence_answers: i64,
    pub passing_mark: i32,
    pub part_floor: i32,
    pub decay: f64,
    pub practice_weight: f64,
}

pub fn part_weights(level: Option<&str>, has_specialization: bool) -> Vec<(&'static str, i32)> {
    if level == Some("elementary") && !has_specialization {
        vec![("gen_ed", 40), ("prof_ed", 60)]
    } else if level.is_none() && !has_specialization {
        // Track not set up yet: assume the Elementary core parts.
        vec![("gen_ed", 40), ("prof_ed", 60)]
    } else {
        vec![("gen_ed", 20), ("prof_ed", 40), ("specialization", 40)]
    }
}

fn part_estimate(
    kind: &str,
    mocks: &[MockScore],
    accuracy: &HashMap<String, (i64, i64)>,
    decay: f64,
    pw: f64,
) -> f64 {
    let (mut num, mut den) = (0.0, 0.0);
    let mut w = 1.0;
    for m in mocks.iter().filter(|m| m.kind == kind) {
        num += w * m.score as f64;
        den += w;
        w *= decay;
    }
    let mock_mean = (den > 0.0).then(|| num / den);
    let acc = accuracy
        .get(kind)
        .filter(|(_, answered)| *answered > 0)
        .map(|(c, a)| *c as f64 / *a as f64 * 100.0);
    match (mock_mean, acc) {
        (Some(m), Some(a)) => (m + pw * a) / (1.0 + pw),
        (Some(m), None) => m,
        (None, Some(a)) => a,
        (None, None) => 0.0,
    }
}

fn overall(
    weights: &[(&str, i32)],
    mocks: &[MockScore],
    input: &ReadinessInput,
) -> (f64, Vec<(String, i32, f64)>) {
    let parts: Vec<(String, i32, f64)> = weights
        .iter()
        .map(|(k, w)| {
            (
                k.to_string(),
                *w,
                part_estimate(
                    k,
                    mocks,
                    &input.accuracy,
                    input.decay,
                    input.practice_weight,
                ),
            )
        })
        .collect();
    let wsum: f64 = parts.iter().map(|p| p.1 as f64).sum();
    let total = if wsum > 0.0 {
        parts.iter().map(|p| p.1 as f64 * p.2).sum::<f64>() / wsum
    } else {
        0.0
    };
    (total, parts)
}

fn clamp_pct(v: f64) -> i32 {
    v.round().clamp(0.0, 100.0) as i32
}

pub fn compute(input: &ReadinessInput) -> Readiness {
    let weights = part_weights(input.level.as_deref(), input.has_specialization);
    let evidence = Evidence {
        exams: input.evidence_exams,
        answers: input.evidence_answers,
    };
    if input.mocks.is_empty() {
        return Readiness {
            locked: true,
            unlock_hint: Some("Finish one Mock Board Exam to see your Exam Readiness.".into()),
            estimate_low: 0,
            estimate_high: 0,
            passing_mark: input.passing_mark,
            part_floor: input.part_floor,
            average_score: 0,
            change_pct: 0,
            evidence,
            parts: weights
                .iter()
                .map(|(k, w)| ReadinessPart {
                    subject_kind: k.to_string(),
                    weight: *w,
                    estimate: 0,
                    below_floor: false,
                })
                .collect(),
        };
    }
    let (total, parts) = overall(&weights, &input.mocks, input);
    let change = if input.mocks.len() > 1 {
        let (prev, _) = overall(&weights, &input.mocks[1..], input);
        (total - prev).round() as i32
    } else {
        0
    };
    let half = (12 - input.evidence_exams).max(3) as f64;
    let average =
        input.mocks.iter().map(|m| m.score as f64).sum::<f64>() / input.mocks.len() as f64;
    Readiness {
        locked: false,
        unlock_hint: None,
        estimate_low: clamp_pct(total - half),
        estimate_high: clamp_pct(total + half),
        passing_mark: input.passing_mark,
        part_floor: input.part_floor,
        average_score: clamp_pct(average),
        change_pct: change,
        evidence,
        parts: parts
            .into_iter()
            .map(|(k, w, e)| ReadinessPart {
                subject_kind: k,
                weight: w,
                estimate: clamp_pct(e),
                below_floor: e < input.part_floor as f64,
            })
            .collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input(
        mocks: Vec<(&str, i32)>,
        acc: Vec<(&str, i64, i64)>,
        level: &str,
        spec: bool,
        exams: i64,
    ) -> ReadinessInput {
        ReadinessInput {
            level: Some(level.into()),
            has_specialization: spec,
            mocks: mocks
                .into_iter()
                .map(|(k, s)| MockScore {
                    kind: k.into(),
                    score: s,
                })
                .collect(),
            accuracy: acc
                .into_iter()
                .map(|(k, c, a)| (k.to_string(), (c, a)))
                .collect(),
            evidence_exams: exams,
            evidence_answers: 100,
            passing_mark: 75,
            part_floor: 50,
            decay: 0.8,
            practice_weight: 0.25,
        }
    }

    #[test]
    fn locked_without_mock() {
        let r = compute(&input(
            vec![],
            vec![("gen_ed", 8, 10)],
            "secondary",
            true,
            0,
        ));
        assert!(r.locked);
        assert!(r.unlock_hint.is_some());
        assert_eq!(r.parts.len(), 3);
    }

    #[test]
    fn weights_per_track() {
        assert_eq!(
            part_weights(Some("elementary"), false),
            vec![("gen_ed", 40), ("prof_ed", 60)]
        );
        assert_eq!(part_weights(Some("elementary"), true).len(), 3);
        assert_eq!(
            part_weights(Some("secondary"), false),
            vec![("gen_ed", 20), ("prof_ed", 40), ("specialization", 40)]
        );
    }

    #[test]
    fn elementary_weighted_estimate_and_band() {
        // gen_ed mocks newest-first 80 then 70: mean = (80 + 0.8*70)/1.8 = 75.555..
        // prof_ed mock 60, accuracy 80% -> (60 + 0.25*80)/1.25 = 64
        // overall = 0.4*75.56 + 0.6*64 = 68.62 ; exams=2 -> half width 10
        let r = compute(&input(
            vec![("gen_ed", 80), ("prof_ed", 60), ("gen_ed", 70)],
            vec![("prof_ed", 8, 10)],
            "elementary",
            false,
            2,
        ));
        assert!(!r.locked);
        assert_eq!(r.parts[0].estimate, 76);
        assert_eq!(r.parts[1].estimate, 64);
        assert_eq!((r.estimate_low, r.estimate_high), (59, 79));
        assert_eq!(r.average_score, 70);
        assert!(!r.parts.iter().any(|p| p.below_floor));
    }

    #[test]
    fn band_has_minimum_width_and_floor_flag() {
        let r = compute(&input(
            vec![("gen_ed", 90), ("prof_ed", 90), ("specialization", 40)],
            vec![],
            "secondary",
            true,
            20,
        ));
        // overall = 0.2*90 + 0.4*90 + 0.4*40 = 70 ; half width = max(3, 12-20) = 3
        assert_eq!((r.estimate_low, r.estimate_high), (67, 73));
        assert!(r.parts[2].below_floor);
        assert!(!r.parts[0].below_floor);
    }

    #[test]
    fn change_compares_with_previous_evidence() {
        let r = compute(&input(
            vec![("gen_ed", 90), ("gen_ed", 60)],
            vec![],
            "elementary",
            false,
            2,
        ));
        // with latest: gen_ed = (90 + .8*60)/1.8 = 76.67 -> overall 30.67 ; without: 60 -> 24 ; change ~ 7
        assert_eq!(r.change_pct, 7);
    }
}
