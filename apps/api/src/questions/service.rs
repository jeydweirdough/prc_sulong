//! Question bank rules: validation, versioning, status changes, duplicate detection.
//! Every edit creates a new immutable version; attempts pin `question_version_id`, so past
//! results never change.

use serde::{Deserialize, Serialize};
use sqlx::PgConnection;
use utoipa::ToSchema;
use uuid::Uuid;

use super::repo::{self, DuplicateMatch, NewVersion, QuestionDto, VersionDto};
use crate::{
    attempts::repo::Choice,
    audit::service::{record, AuditEntry},
    error::{AppError, AppResult, FieldErrors},
    http::extract::ClientMeta,
    state::AppState,
    util::{content_hash, normalize_stem},
};

pub const KEYS: [&str; 6] = ["A", "B", "C", "D", "E", "F"];

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct QuestionBody {
    pub subject_id: Uuid,
    pub topic_id: Uuid,
    pub competency_id: Option<Uuid>,
    /// `easy` | `medium` | `hard`
    pub difficulty: String,
    pub stem: String,
    /// 2 to 6 choices keyed A, B, C... in order.
    pub choices: Vec<Choice>,
    pub correct_key: String,
    #[serde(default)]
    pub explanation: String,
    pub hint: Option<String>,
    /// Required (non-empty) before the question can be published.
    pub source: Option<String>,
    /// Up to 20 tags, 1 to 40 characters each. Stored lower-case and de-duplicated.
    #[serde(default)]
    pub tags: Vec<String>,
}

pub const MAX_TAGS: usize = 20;

/// Trim, lower-case, collapse whitespace and de-duplicate tags (order kept).
pub fn normalize_tags(tags: &[String]) -> Result<Vec<String>, &'static str> {
    let mut out: Vec<String> = Vec::new();
    for t in tags {
        let t = t
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .to_lowercase();
        if t.is_empty() {
            continue;
        }
        if t.chars().count() > 40 {
            return Err("Keep each tag under 40 characters.");
        }
        if !out.contains(&t) {
            out.push(t);
        }
    }
    if out.len() > MAX_TAGS {
        return Err("Use at most 20 tags.");
    }
    Ok(out)
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct QuestionDetail {
    #[serde(flatten)]
    pub question: QuestionDto,
    pub current: Option<VersionDto>,
    pub versions: Vec<VersionDto>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct DuplicateCheckBody {
    pub stem: String,
    /// Ignore this question (when editing it).
    pub exclude_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct DuplicateCheckResult {
    pub matches: Vec<DuplicateMatch>,
}

fn opt_trim(s: &Option<String>) -> Option<String> {
    s.as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

/// Validates content fields (shared with CSV import). Field names match `QuestionBody`.
pub fn check_content(
    e: &mut FieldErrors,
    difficulty: &str,
    stem: &str,
    choices: &[Choice],
    correct_key: &str,
    explanation: &str,
    hint: Option<&str>,
) {
    e.check(
        matches!(difficulty, "easy" | "medium" | "hard"),
        "difficulty",
        "Difficulty must be easy, medium or hard.",
    );
    e.check(
        (1..=4000).contains(&stem.trim().chars().count()),
        "stem",
        "Enter a question stem of 1 to 4000 characters.",
    );
    if !(2..=6).contains(&choices.len()) {
        e.add("choices", "Provide 2 to 6 choices.");
    } else {
        let keys_ok = choices.iter().zip(KEYS.iter()).all(|(c, k)| c.key == *k);
        e.check(
            keys_ok,
            "choices",
            "Choice keys must be A, B, C... in order.",
        );
        let texts_ok = choices
            .iter()
            .all(|c| (1..=500).contains(&c.text.trim().chars().count()));
        e.check(
            texts_ok,
            "choices",
            "Each choice needs 1 to 500 characters.",
        );
        let mut texts: Vec<String> = choices.iter().map(|c| normalize_stem(&c.text)).collect();
        texts.sort();
        texts.dedup();
        e.check(
            texts.len() == choices.len(),
            "choices",
            "Choices must be different from each other.",
        );
        e.check(
            choices.iter().any(|c| c.key == correct_key),
            "correct_key",
            "The correct key must be one of the choices.",
        );
    }
    e.check(
        explanation.chars().count() <= 4000,
        "explanation",
        "Keep the explanation under 4000 characters.",
    );
    e.check(
        hint.map(|h| h.chars().count() <= 1000).unwrap_or(true),
        "hint",
        "Keep the hint under 1000 characters.",
    );
}

fn normalized_choices(choices: &[Choice]) -> Vec<Choice> {
    choices
        .iter()
        .map(|c| Choice {
            key: c.key.trim().to_uppercase(),
            text: c.text.trim().to_string(),
        })
        .collect()
}

async fn validate(
    conn: &mut PgConnection,
    b: &QuestionBody,
) -> AppResult<(Vec<Choice>, Vec<String>)> {
    let choices = normalized_choices(&b.choices);
    let mut e = FieldErrors::new();
    let tags = match normalize_tags(&b.tags) {
        Ok(t) => t,
        Err(m) => {
            e.add("tags", m);
            vec![]
        }
    };
    check_content(
        &mut e,
        &b.difficulty,
        &b.stem,
        &choices,
        b.correct_key.trim(),
        &b.explanation,
        b.hint.as_deref(),
    );
    let (topic_ok, comp_ok) =
        repo::classification_ok(conn, b.subject_id, b.topic_id, b.competency_id).await?;
    e.check(
        topic_ok,
        "topic_id",
        "Choose a topic that belongs to the subject.",
    );
    e.check(
        comp_ok,
        "competency_id",
        "Choose a competency that belongs to the topic.",
    );
    e.finish()?;
    Ok((choices, tags))
}

pub async fn detail(conn: &mut PgConnection, id: Uuid) -> AppResult<QuestionDetail> {
    let question = repo::get(&mut *conn, id).await?.ok_or(AppError::NotFound)?;
    let versions = repo::versions(&mut *conn, id).await?;
    let current = versions
        .iter()
        .find(|v| Some(v.id) == question.current_version_id)
        .cloned();
    Ok(QuestionDetail {
        question,
        current,
        versions,
    })
}

pub async fn create(
    state: &AppState,
    meta: &ClientMeta,
    admin_id: Uuid,
    b: &QuestionBody,
) -> AppResult<QuestionDetail> {
    let mut tx = state.db.begin().await?;
    let (choices, tags) = validate(&mut tx, b).await?;
    let hint = opt_trim(&b.hint);
    let source = opt_trim(&b.source);
    let hash = content_hash(&b.stem);
    let nv = NewVersion {
        stem: b.stem.trim(),
        choices: &choices,
        correct_key: b.correct_key.trim(),
        explanation: b.explanation.trim(),
        hint: hint.as_deref(),
        source: source.as_deref(),
        content_hash: &hash,
    };
    let id = repo::insert_question(
        &mut tx,
        b.subject_id,
        b.topic_id,
        b.competency_id,
        &b.difficulty,
        admin_id,
        &nv,
    )
    .await?;
    repo::set_tags(&mut tx, id, &tags).await?;
    let d = detail(&mut tx, id).await?;
    record(
        &mut tx,
        meta,
        AuditEntry::new(admin_id, "question.create", "question")
            .entity(id)
            .after(&d),
    )
    .await?;
    tx.commit().await?;
    Ok(d)
}

pub async fn update(
    state: &AppState,
    meta: &ClientMeta,
    admin_id: Uuid,
    id: Uuid,
    b: &QuestionBody,
) -> AppResult<QuestionDetail> {
    let mut tx = state.db.begin().await?;
    let before = detail(&mut tx, id).await?;
    let (choices, tags) = validate(&mut tx, b).await?;
    let hint = opt_trim(&b.hint);
    let source = opt_trim(&b.source);
    let hash = content_hash(&b.stem);
    repo::update_classification(
        &mut tx,
        id,
        b.subject_id,
        b.topic_id,
        b.competency_id,
        &b.difficulty,
    )
    .await?;
    let nv = NewVersion {
        stem: b.stem.trim(),
        choices: &choices,
        correct_key: b.correct_key.trim(),
        explanation: b.explanation.trim(),
        hint: hint.as_deref(),
        source: source.as_deref(),
        content_hash: &hash,
    };
    repo::insert_version(&mut tx, id, admin_id, &nv).await?;
    repo::set_tags(&mut tx, id, &tags).await?;
    let after = detail(&mut tx, id).await?;
    record(
        &mut tx,
        meta,
        AuditEntry::new(admin_id, "question.update", "question")
            .entity(id)
            .before(&serde_json::json!({ "version": before.current, "tags": before.question.tags }))
            .after(&serde_json::json!({ "version": after.current, "tags": after.question.tags })),
    )
    .await?;
    tx.commit().await?;
    Ok(after)
}

pub async fn set_status(
    state: &AppState,
    meta: &ClientMeta,
    admin_id: Uuid,
    id: Uuid,
    status: &str,
) -> AppResult<QuestionDetail> {
    let mut tx = state.db.begin().await?;
    let before = repo::get(&mut *tx, id).await?.ok_or(AppError::NotFound)?;
    if status == "published" {
        if before.current_version_id.is_none() {
            return Err(AppError::Conflict(
                "This question has no content to publish yet.".into(),
            ));
        }
        let current = detail(&mut tx, id).await?.current;
        let has_source = current
            .and_then(|v| v.source)
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
        if !has_source {
            return Err(AppError::field(
                "source",
                "Add a source before publishing this question.",
            ));
        }
    }
    repo::set_status(&mut tx, id, status).await?;
    let after = detail(&mut tx, id).await?;
    let action = if status == "published" {
        "question.publish"
    } else {
        "question.archive"
    };
    record(
        &mut tx,
        meta,
        AuditEntry::new(admin_id, action, "question")
            .entity(id)
            .before(&before)
            .after(&after.question),
    )
    .await?;
    tx.commit().await?;
    Ok(after)
}

pub async fn check_duplicate(
    state: &AppState,
    b: &DuplicateCheckBody,
) -> AppResult<DuplicateCheckResult> {
    if b.stem.trim().is_empty() {
        return Err(AppError::field("stem", "Enter a stem to check."));
    }
    let norm = normalize_stem(&b.stem);
    let prefix: String = norm.chars().take(60).collect();
    let matches =
        repo::duplicates(&state.db, &content_hash(&b.stem), &prefix, b.exclude_id).await?;
    Ok(DuplicateCheckResult { matches })
}
