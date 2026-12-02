//! Question bank SQL.

use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::{types::Json, FromRow, PgConnection, PgExecutor};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{attempts::repo::Choice, error::AppResult};

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct QuestionDto {
    pub id: Uuid,
    pub subject_id: Uuid,
    pub subject_name: String,
    pub topic_id: Uuid,
    pub topic_name: String,
    pub competency_id: Option<Uuid>,
    /// `easy` | `medium` | `hard`
    pub difficulty: String,
    /// `draft` | `published` | `archived`
    pub status: String,
    pub current_version_id: Option<Uuid>,
    /// Current version number.
    pub version: i32,
    /// Stem of the current version.
    pub stem: String,
    /// Free-form labels (lower-case), filterable with `?tag=`.
    pub tags: Vec<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub published_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct VersionDto {
    pub id: Uuid,
    pub version: i32,
    pub stem: String,
    #[schema(value_type = Vec<Choice>)]
    pub choices: Json<Vec<Choice>>,
    pub correct_key: String,
    pub explanation: String,
    pub hint: Option<String>,
    pub source: Option<String>,
    pub content_hash: String,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

const QUESTION_SELECT: &str = "
    SELECT q.id, q.subject_id, s.name AS subject_name, q.topic_id, t.name AS topic_name, q.competency_id,
           q.difficulty, q.status, q.current_version_id, COALESCE(v.version, 0) AS version,
           COALESCE(v.stem, '') AS stem, q.tags, q.created_at, q.updated_at, q.published_at
    FROM questions q
    JOIN subjects s ON s.id = q.subject_id
    JOIN topics t ON t.id = q.topic_id
    LEFT JOIN question_versions v ON v.id = q.current_version_id";

pub struct ListFilter<'a> {
    pub q: Option<&'a str>,
    pub subject_id: Option<Uuid>,
    pub topic_id: Option<Uuid>,
    pub difficulty: Option<&'a str>,
    pub status: Option<&'a str>,
    pub tag: Option<&'a str>,
}

pub async fn list<'e>(
    db: impl PgExecutor<'e>,
    f: &ListFilter<'_>,
    cursor: (Option<DateTime<Utc>>, Option<Uuid>),
    limit: i64,
) -> AppResult<Vec<QuestionDto>> {
    let sql = format!(
        "{QUESTION_SELECT}
         WHERE ($1::text IS NULL OR position(lower($1) IN lower(v.stem)) > 0)
           AND ($2::uuid IS NULL OR q.subject_id = $2)
           AND ($3::uuid IS NULL OR q.topic_id = $3)
           AND ($4::text IS NULL OR q.difficulty = $4)
           AND ($5::text IS NULL OR q.status = $5)
           AND ($6::timestamptz IS NULL OR (q.created_at, q.id) < ($6, $7))
           AND ($9::text IS NULL OR q.tags @> ARRAY[$9::text])
         ORDER BY q.created_at DESC, q.id DESC
         LIMIT $8"
    );
    Ok(sqlx::query_as(&sql)
        .bind(f.q)
        .bind(f.subject_id)
        .bind(f.topic_id)
        .bind(f.difficulty)
        .bind(f.status)
        .bind(cursor.0)
        .bind(cursor.1)
        .bind(limit + 1)
        .bind(f.tag)
        .fetch_all(db)
        .await?)
}

pub async fn set_tags(conn: &mut PgConnection, id: Uuid, tags: &[String]) -> AppResult<()> {
    sqlx::query("UPDATE questions SET tags = $2, updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(tags)
        .execute(conn)
        .await?;
    Ok(())
}

pub async fn get<'e>(db: impl PgExecutor<'e>, id: Uuid) -> AppResult<Option<QuestionDto>> {
    Ok(
        sqlx::query_as(&format!("{QUESTION_SELECT} WHERE q.id = $1"))
            .bind(id)
            .fetch_optional(db)
            .await?,
    )
}

pub async fn versions<'e>(
    db: impl PgExecutor<'e>,
    question_id: Uuid,
) -> AppResult<Vec<VersionDto>> {
    Ok(sqlx::query_as(
        "SELECT id, version, stem, choices, correct_key, explanation, hint, source, content_hash, created_by, created_at
         FROM question_versions WHERE question_id = $1 ORDER BY version DESC",
    )
    .bind(question_id)
    .fetch_all(db)
    .await?)
}

/// Validated content for a new question version.
pub struct NewVersion<'a> {
    pub stem: &'a str,
    pub choices: &'a [Choice],
    pub correct_key: &'a str,
    pub explanation: &'a str,
    pub hint: Option<&'a str>,
    pub source: Option<&'a str>,
    pub content_hash: &'a str,
}

#[allow(clippy::too_many_arguments)]
pub async fn insert_question(
    conn: &mut PgConnection,
    subject_id: Uuid,
    topic_id: Uuid,
    competency_id: Option<Uuid>,
    difficulty: &str,
    created_by: Uuid,
    v: &NewVersion<'_>,
) -> AppResult<Uuid> {
    let id = Uuid::now_v7();
    sqlx::query(
        "INSERT INTO questions (id, subject_id, topic_id, competency_id, difficulty, status, created_by)
         VALUES ($1, $2, $3, $4, $5, 'draft', $6)",
    )
    .bind(id)
    .bind(subject_id)
    .bind(topic_id)
    .bind(competency_id)
    .bind(difficulty)
    .bind(created_by)
    .execute(&mut *conn)
    .await?;
    insert_version(conn, id, created_by, v).await?;
    Ok(id)
}

/// Appends version n+1 and makes it current.
pub async fn insert_version(
    conn: &mut PgConnection,
    question_id: Uuid,
    created_by: Uuid,
    v: &NewVersion<'_>,
) -> AppResult<Uuid> {
    let vid = Uuid::now_v7();
    sqlx::query(
        "INSERT INTO question_versions (id, question_id, version, stem, choices, correct_key, explanation, hint, source,
                                        content_hash, created_by)
         SELECT $1, $2, COALESCE(max(version), 0) + 1, $3, $4, $5, $6, $7, $8, $9, $10
         FROM question_versions WHERE question_id = $2",
    )
    .bind(vid)
    .bind(question_id)
    .bind(v.stem)
    .bind(Json(v.choices))
    .bind(v.correct_key)
    .bind(v.explanation)
    .bind(v.hint)
    .bind(v.source)
    .bind(v.content_hash)
    .bind(created_by)
    .execute(&mut *conn)
    .await?;
    sqlx::query(
        "UPDATE questions SET current_version_id = $2, version_count = version_count + 1, updated_at = now() WHERE id = $1",
    )
    .bind(question_id)
    .bind(vid)
    .execute(&mut *conn)
    .await?;
    Ok(vid)
}

pub async fn update_classification(
    conn: &mut PgConnection,
    id: Uuid,
    subject_id: Uuid,
    topic_id: Uuid,
    competency_id: Option<Uuid>,
    difficulty: &str,
) -> AppResult<()> {
    sqlx::query(
        "UPDATE questions SET subject_id = $2, topic_id = $3, competency_id = $4, difficulty = $5, updated_at = now()
         WHERE id = $1",
    )
    .bind(id)
    .bind(subject_id)
    .bind(topic_id)
    .bind(competency_id)
    .bind(difficulty)
    .execute(conn)
    .await?;
    Ok(())
}

pub async fn set_status(conn: &mut PgConnection, id: Uuid, status: &str) -> AppResult<()> {
    sqlx::query(
        "UPDATE questions SET status = $2, updated_at = now(),
                published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END
         WHERE id = $1",
    )
    .bind(id)
    .bind(status)
    .execute(conn)
    .await?;
    Ok(())
}

/// True when the topic belongs to the subject (and the competency, if any, to the topic).
pub async fn classification_ok(
    conn: &mut PgConnection,
    subject_id: Uuid,
    topic_id: Uuid,
    competency_id: Option<Uuid>,
) -> AppResult<(bool, bool)> {
    let row: (bool, bool) = sqlx::query_as(
        "SELECT EXISTS (SELECT 1 FROM topics WHERE id = $2 AND subject_id = $1),
                ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM competencies WHERE id = $3 AND topic_id = $2))",
    )
    .bind(subject_id)
    .bind(topic_id)
    .bind(competency_id)
    .fetch_one(conn)
    .await?;
    Ok(row)
}

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct DuplicateMatch {
    pub question_id: Uuid,
    pub stem: String,
    pub status: String,
    /// `exact` (same normalised stem) | `similar` (stem contains the same opening text)
    #[sqlx(rename = "match_kind")]
    #[serde(rename = "match")]
    pub match_kind: String,
}

pub async fn duplicates<'e>(
    db: impl PgExecutor<'e>,
    hash: &str,
    prefix: &str,
    exclude: Option<Uuid>,
) -> AppResult<Vec<DuplicateMatch>> {
    Ok(sqlx::query_as(
        "SELECT q.id AS question_id, v.stem, q.status,
                CASE WHEN v.content_hash = $1 THEN 'exact' ELSE 'similar' END AS match_kind
         FROM questions q JOIN question_versions v ON v.id = q.current_version_id
         WHERE ($3::uuid IS NULL OR q.id <> $3)
           AND (v.content_hash = $1 OR (char_length($2) >= 20 AND position($2 IN lower(v.stem)) > 0))
         ORDER BY (v.content_hash = $1) DESC, q.created_at DESC
         LIMIT 20",
    )
    .bind(hash)
    .bind(prefix)
    .bind(exclude)
    .fetch_all(db)
    .await?)
}

/// Content hashes (of current versions) that already exist among the given ones.
pub async fn existing_hashes<'e>(
    db: impl PgExecutor<'e>,
    hashes: &[String],
) -> AppResult<Vec<String>> {
    let rows: Vec<(String,)> = sqlx::query_as(
        "SELECT DISTINCT v.content_hash FROM questions q JOIN question_versions v ON v.id = q.current_version_id
         WHERE v.content_hash = ANY($1)",
    )
    .bind(hashes)
    .fetch_all(db)
    .await?;
    Ok(rows.into_iter().map(|r| r.0).collect())
}

/// (subject_code, subject_id, topic_code, topic_id) for every topic.
pub async fn catalog_codes<'e>(
    db: impl PgExecutor<'e>,
) -> AppResult<Vec<(String, Uuid, String, Uuid)>> {
    Ok(sqlx::query_as(
        "SELECT s.code, s.id, t.code, t.id FROM topics t JOIN subjects s ON s.id = t.subject_id",
    )
    .fetch_all(db)
    .await?)
}

pub async fn insert_import<'e>(
    db: impl PgExecutor<'e>,
    id: Uuid,
    by: Uuid,
    rows: &serde_json::Value,
) -> AppResult<()> {
    sqlx::query("INSERT INTO question_imports (id, created_by, rows) VALUES ($1, $2, $3)")
        .bind(id)
        .bind(by)
        .bind(rows)
        .execute(db)
        .await?;
    Ok(())
}

pub async fn import_for_update(
    conn: &mut PgConnection,
    id: Uuid,
) -> AppResult<Option<(String, Json<serde_json::Value>)>> {
    Ok(
        sqlx::query_as("SELECT status, rows FROM question_imports WHERE id = $1 FOR UPDATE")
            .bind(id)
            .fetch_optional(conn)
            .await?,
    )
}

pub async fn mark_import_committed(
    conn: &mut PgConnection,
    id: Uuid,
    imported: i32,
) -> AppResult<()> {
    sqlx::query("UPDATE question_imports SET status = 'committed', imported = $2, committed_at = now() WHERE id = $1")
        .bind(id)
        .bind(imported)
        .execute(conn)
        .await?;
    Ok(())
}
