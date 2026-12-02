//! CSV import: preview (validate every row, store the preview) then commit (insert the `valid`
//! rows as drafts; `warning` rows too when `include_warnings` is true).
//!
//! Columns: `subject_code,topic_code,difficulty,stem,choice_a..choice_f,correct_key,explanation,hint,source,tags`
//! (`choice_c`..`choice_f`, `explanation`, `hint`, `source` and `tags` are optional; tags are `;`-separated).

use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use super::{
    repo::{self, NewVersion},
    service::check_content,
};
use crate::{
    attempts::repo::Choice,
    audit::service::{record, AuditEntry},
    error::{AppError, AppResult, FieldErrors},
    http::extract::ClientMeta,
    state::AppState,
    util::content_hash,
};

pub const MAX_ROWS: usize = 2000;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ImportRowData {
    pub subject_code: String,
    pub topic_code: String,
    pub difficulty: String,
    pub stem: String,
    pub choices: Vec<Choice>,
    pub correct_key: String,
    pub explanation: String,
    pub hint: Option<String>,
    pub source: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    pub subject_id: Option<Uuid>,
    pub topic_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ImportRow {
    /// 1-based data row number (header excluded).
    pub row: i32,
    /// `valid` | `warning` | `error`
    pub status: String,
    pub messages: Vec<String>,
    pub data: ImportRowData,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ImportPreview {
    pub import_id: Uuid,
    pub rows: Vec<ImportRow>,
}

#[derive(Debug, Default, Deserialize, ToSchema)]
pub struct ImportCommitBody {
    /// Also import rows flagged `warning` (possible duplicates). Default false.
    #[serde(default)]
    pub include_warnings: bool,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ImportCommitResult {
    pub import_id: Uuid,
    pub imported: i32,
    pub question_ids: Vec<Uuid>,
}

const CHOICE_COLUMNS: [&str; 6] = [
    "choice_a", "choice_b", "choice_c", "choice_d", "choice_e", "choice_f",
];

const COLUMNS: [&str; 15] = [
    "subject_code",
    "topic_code",
    "difficulty",
    "stem",
    "choice_a",
    "choice_b",
    "choice_c",
    "choice_d",
    "choice_e",
    "choice_f",
    "correct_key",
    "explanation",
    "hint",
    "source",
    "tags",
];

fn non_empty(s: Option<&str>) -> Option<String> {
    s.map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

/// Parses and validates the CSV (pure apart from the lookup maps).
pub fn parse(
    bytes: &[u8],
    catalog: &HashMap<(String, String), (Uuid, Uuid)>,
    existing_hashes: &dyn Fn(&[String]) -> HashSet<String>,
) -> AppResult<Vec<ImportRow>> {
    let mut rdr = csv::ReaderBuilder::new()
        .trim(csv::Trim::All)
        .flexible(true)
        .from_reader(bytes);
    let headers = rdr
        .headers()
        .map_err(|_| AppError::field("file", "The file is not a readable CSV."))?
        .clone();
    let idx: HashMap<&str, usize> = COLUMNS
        .iter()
        .filter_map(|c| {
            headers
                .iter()
                .position(|h| h.trim().eq_ignore_ascii_case(c))
                .map(|i| (*c, i))
        })
        .collect();
    let missing: Vec<&str> = [
        "subject_code",
        "topic_code",
        "difficulty",
        "stem",
        "choice_a",
        "choice_b",
        "correct_key",
    ]
    .into_iter()
    .filter(|c| !idx.contains_key(c))
    .collect();
    if !missing.is_empty() {
        return Err(AppError::field(
            "file",
            format!("Missing columns: {}.", missing.join(", ")),
        ));
    }

    let mut rows = Vec::new();
    for (i, rec) in rdr.records().enumerate() {
        if i >= MAX_ROWS {
            return Err(AppError::field(
                "file",
                format!("Import at most {MAX_ROWS} rows at a time."),
            ));
        }
        let rec =
            rec.map_err(|_| AppError::field("file", format!("Row {} could not be read.", i + 1)))?;
        let get = |c: &str| {
            idx.get(c)
                .and_then(|&j| rec.get(j))
                .unwrap_or("")
                .trim()
                .to_string()
        };
        let mut choices = Vec::new();
        let mut messages = Vec::new();
        let mut gap = false;
        for (k, col) in super::service::KEYS.iter().zip(CHOICE_COLUMNS) {
            let text = get(col);
            if text.is_empty() {
                gap = true;
            } else {
                if gap {
                    messages.push("Choices must be filled in order without gaps.".to_string());
                }
                choices.push(Choice {
                    key: k.to_string(),
                    text,
                });
            }
        }
        let subject_code = get("subject_code").to_uppercase();
        let topic_code = get("topic_code").to_lowercase();
        let ids = catalog
            .get(&(subject_code.clone(), topic_code.clone()))
            .copied();
        let mut data = ImportRowData {
            difficulty: get("difficulty").to_lowercase(),
            stem: get("stem"),
            correct_key: get("correct_key").to_uppercase(),
            explanation: get("explanation"),
            hint: non_empty(Some(&get("hint"))),
            source: non_empty(Some(&get("source"))),
            tags: get("tags")
                .split(';')
                .map(str::to_string)
                .collect::<Vec<_>>(),
            subject_id: ids.map(|x| x.0),
            topic_id: ids.map(|x| x.1),
            subject_code,
            topic_code,
            choices,
        };
        if ids.is_none() {
            messages.push(format!(
                "Unknown subject/topic code: {} / {}.",
                data.subject_code, data.topic_code
            ));
        }
        let mut e = FieldErrors::new();
        check_content(
            &mut e,
            &data.difficulty,
            &data.stem,
            &data.choices,
            &data.correct_key,
            &data.explanation,
            data.hint.as_deref(),
        );
        match super::service::normalize_tags(&data.tags) {
            Ok(t) => data.tags = t,
            Err(m) => e.add("tags", m),
        }
        if let Err(AppError::Validation { fields, .. }) = e.finish() {
            messages.extend(fields.into_iter().map(|(f, m)| format!("{f}: {m}")));
        }
        let status = if messages.is_empty() {
            "valid"
        } else {
            "error"
        };
        rows.push(ImportRow {
            row: i as i32 + 1,
            status: status.into(),
            messages,
            data,
        });
    }
    if rows.is_empty() {
        return Err(AppError::field("file", "The file has no data rows."));
    }

    // Duplicates (warnings): against the bank and within the file.
    let hashes: Vec<String> = rows.iter().map(|r| content_hash(&r.data.stem)).collect();
    let in_bank = existing_hashes(&hashes);
    let mut seen = HashSet::new();
    for (r, h) in rows.iter_mut().zip(&hashes) {
        let dup_bank = in_bank.contains(h);
        let dup_file = !seen.insert(h.clone());
        if r.status == "error" {
            continue;
        }
        if dup_bank {
            r.messages
                .push("A question with the same stem already exists.".into());
        }
        if dup_file {
            r.messages
                .push("This stem appears more than once in the file.".into());
        }
        if dup_bank || dup_file {
            r.status = "warning".into();
        }
    }
    Ok(rows)
}

pub async fn preview(state: &AppState, admin_id: Uuid, bytes: &[u8]) -> AppResult<ImportPreview> {
    let catalog: HashMap<(String, String), (Uuid, Uuid)> = repo::catalog_codes(&state.db)
        .await?
        .into_iter()
        .map(|(sc, sid, tc, tid)| ((sc, tc), (sid, tid)))
        .collect();
    // Collect all stem hashes first so the bank lookup is one query.
    let mut rdr = csv::ReaderBuilder::new()
        .trim(csv::Trim::All)
        .flexible(true)
        .from_reader(bytes);
    let stem_idx = rdr
        .headers()
        .ok()
        .and_then(|h| h.iter().position(|c| c.trim().eq_ignore_ascii_case("stem")));
    let all_hashes: Vec<String> = match stem_idx {
        Some(si) => rdr
            .records()
            .take(MAX_ROWS)
            .filter_map(Result::ok)
            .map(|r| content_hash(r.get(si).unwrap_or("")))
            .collect(),
        None => vec![],
    };
    let bank: HashSet<String> = repo::existing_hashes(&state.db, &all_hashes)
        .await?
        .into_iter()
        .collect();
    let rows = parse(bytes, &catalog, &|_| bank.clone())?;
    let id = Uuid::now_v7();
    repo::insert_import(&state.db, id, admin_id, &serde_json::to_value(&rows)?).await?;
    Ok(ImportPreview {
        import_id: id,
        rows,
    })
}

pub async fn commit(
    state: &AppState,
    meta: &ClientMeta,
    admin_id: Uuid,
    import_id: Uuid,
    opts: &ImportCommitBody,
) -> AppResult<ImportCommitResult> {
    let mut tx = state.db.begin().await?;
    let (status, rows) = repo::import_for_update(&mut tx, import_id)
        .await?
        .ok_or(AppError::NotFound)?;
    if status != "pending" {
        return Err(AppError::Conflict(
            "This import has already been committed.".into(),
        ));
    }
    let rows: Vec<ImportRow> = serde_json::from_value(rows.0)?;
    let mut ids = Vec::new();
    let wanted = |s: &str| s == "valid" || (opts.include_warnings && s == "warning");
    for r in rows.iter().filter(|r| wanted(&r.status)) {
        let (Some(sid), Some(tid)) = (r.data.subject_id, r.data.topic_id) else {
            continue;
        };
        let hash = content_hash(&r.data.stem);
        let nv = NewVersion {
            stem: &r.data.stem,
            choices: &r.data.choices,
            correct_key: &r.data.correct_key,
            explanation: &r.data.explanation,
            hint: r.data.hint.as_deref(),
            source: r.data.source.as_deref(),
            content_hash: &hash,
        };
        let qid = repo::insert_question(&mut tx, sid, tid, None, &r.data.difficulty, admin_id, &nv)
            .await?;
        if !r.data.tags.is_empty() {
            repo::set_tags(&mut tx, qid, &r.data.tags).await?;
        }
        ids.push(qid);
    }
    repo::mark_import_committed(&mut tx, import_id, ids.len() as i32).await?;
    let result = ImportCommitResult {
        import_id,
        imported: ids.len() as i32,
        question_ids: ids,
    };
    record(
        &mut tx,
        meta,
        AuditEntry::new(admin_id, "question.import", "question_import")
            .entity(import_id)
            .after(&serde_json::json!({ "result": &result, "include_warnings": opts.include_warnings })),
    )
    .await?;
    tx.commit().await?;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_classifies_rows() {
        let sid = Uuid::now_v7();
        let tid = Uuid::now_v7();
        let mut cat = HashMap::new();
        cat.insert(("GENED".to_string(), "gened-math".to_string()), (sid, tid));
        let csv = "subject_code,topic_code,difficulty,stem,choice_a,choice_b,choice_c,choice_d,correct_key,explanation,hint,source\n\
                   GENED,gened-math,easy,What is 2+2?,3,4,5,6,B,Two plus two is four.,,\n\
                   GENED,gened-math,easy,What is 2+2?,3,4,,,A,dup,,\n\
                   XX,nope,weird,,a,,,,Z,,,\n";
        let rows = parse(csv.as_bytes(), &cat, &|_| HashSet::new()).unwrap();
        assert_eq!(rows.len(), 3);
        assert_eq!(rows[0].status, "valid");
        assert_eq!(rows[0].data.subject_id, Some(sid));
        assert_eq!(rows[1].status, "warning");
        assert_eq!(rows[2].status, "error");
        assert!(rows[2].messages.len() >= 3);
    }

    #[test]
    fn six_choices_and_tags() {
        let sid = Uuid::now_v7();
        let tid = Uuid::now_v7();
        let mut cat = HashMap::new();
        cat.insert(("GENED".to_string(), "gened-math".to_string()), (sid, tid));
        let csv = "subject_code,topic_code,difficulty,stem,choice_a,choice_b,choice_c,choice_d,choice_e,choice_f,correct_key,source,tags\n\
                   GENED,gened-math,easy,Pick F,1,2,3,4,5,6,F,Sample,Algebra; basics;algebra\n";
        let rows = parse(csv.as_bytes(), &cat, &|_| HashSet::new()).unwrap();
        assert_eq!(rows[0].status, "valid", "{:?}", rows[0].messages);
        assert_eq!(rows[0].data.choices.len(), 6);
        assert_eq!(rows[0].data.choices[5].key, "F");
        assert_eq!(rows[0].data.tags, vec!["algebra", "basics"]);
    }

    #[test]
    fn missing_columns_rejected() {
        assert!(parse(b"stem\nhello\n", &HashMap::new(), &|_| HashSet::new()).is_err());
    }
}
