//! Typed reads of `system_settings` with defaults (the seed migration stores the same defaults).

use std::collections::HashMap;

use serde_json::Value;
use sqlx::PgExecutor;

use crate::error::AppResult;

#[derive(Clone, Debug)]
pub struct EngineSettings {
    pub passing_mark: i32,
    pub part_floor: i32,
    pub mock_recency_decay: f64,
    pub practice_weight: f64,
    pub mastery_min_answers: i64,
    pub mastery_accuracy_pct: i32,
    pub review_set_size: i64,
}

impl Default for EngineSettings {
    fn default() -> Self {
        Self {
            passing_mark: 75,
            part_floor: 50,
            mock_recency_decay: 0.8,
            practice_weight: 0.25,
            mastery_min_answers: 50,
            mastery_accuracy_pct: 85,
            review_set_size: 20,
        }
    }
}

pub async fn load_all<'e>(db: impl PgExecutor<'e>) -> AppResult<HashMap<String, Value>> {
    let rows: Vec<(String, Value)> = sqlx::query_as("SELECT key, value FROM system_settings")
        .fetch_all(db)
        .await?;
    Ok(rows.into_iter().collect())
}

pub async fn engine<'e>(db: impl PgExecutor<'e>) -> AppResult<EngineSettings> {
    let m = load_all(db).await?;
    let d = EngineSettings::default();
    let f = |k: &str, def: f64| m.get(k).and_then(Value::as_f64).unwrap_or(def);
    Ok(EngineSettings {
        passing_mark: f("readiness.passing_mark", d.passing_mark as f64) as i32,
        part_floor: f("readiness.part_floor", d.part_floor as f64) as i32,
        mock_recency_decay: f("readiness.mock_recency_decay", d.mock_recency_decay)
            .clamp(0.01, 1.0),
        practice_weight: f("readiness.practice_weight", d.practice_weight).clamp(0.0, 10.0),
        mastery_min_answers: f("mastery.min_answers", d.mastery_min_answers as f64) as i64,
        mastery_accuracy_pct: f("mastery.accuracy_pct", d.mastery_accuracy_pct as f64) as i32,
        review_set_size: (f("review.set_size", d.review_set_size as f64) as i64).clamp(1, 100),
    })
}

/// Kind and range for each admin-editable setting.
enum Spec {
    Int(i64, i64),
    Num(f64, f64),
}

/// Known, admin-editable keys. Anything else is rejected.
const KNOWN: &[(&str, Spec)] = &[
    ("readiness.passing_mark", Spec::Int(0, 100)),
    ("readiness.part_floor", Spec::Int(0, 100)),
    ("readiness.mock_recency_decay", Spec::Num(0.01, 1.0)),
    ("readiness.practice_weight", Spec::Num(0.0, 10.0)),
    ("mastery.min_answers", Spec::Int(1, 100_000)),
    ("mastery.accuracy_pct", Spec::Int(0, 100)),
    ("review.set_size", Spec::Int(1, 100)),
];

/// Validate one setting write. Returns the user-facing error for the key.
pub fn validate_setting(key: &str, value: &Value) -> Result<(), String> {
    let Some((_, spec)) = KNOWN.iter().find(|(k, _)| *k == key) else {
        return Err("Unknown setting.".into());
    };
    match spec {
        Spec::Int(min, max) => match value.as_i64().or_else(|| {
            value
                .as_f64()
                .filter(|f| f.fract() == 0.0)
                .map(|f| f as i64)
        }) {
            Some(n) if (*min..=*max).contains(&n) => Ok(()),
            Some(_) => Err(format!("Use a whole number from {min} to {max}.")),
            None => Err(format!("Use a whole number from {min} to {max}.")),
        },
        Spec::Num(min, max) => match value.as_f64() {
            Some(n) if n >= *min && n <= *max => Ok(()),
            _ => Err(format!("Use a number from {min} to {max}.")),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn settings_validation() {
        assert!(validate_setting("readiness.passing_mark", &json!(75)).is_ok());
        assert!(validate_setting("readiness.passing_mark", &json!(101)).is_err());
        assert!(validate_setting("readiness.passing_mark", &json!("75")).is_err());
        assert!(validate_setting("readiness.passing_mark", &json!(74.5)).is_err());
        assert!(validate_setting("readiness.mock_recency_decay", &json!(0.8)).is_ok());
        assert!(validate_setting("readiness.mock_recency_decay", &json!(0)).is_err());
        assert!(validate_setting("review.set_size", &json!(0)).is_err());
        assert_eq!(
            validate_setting("nope.key", &json!(1)).unwrap_err(),
            "Unknown setting."
        );
        assert!(
            validate_setting("dev.sample_seed", &json!({})).is_err(),
            "seed marker is read-only"
        );
    }
}
