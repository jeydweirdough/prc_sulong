//! Dev/demo sample content (sample questions and exams). Never part of the migrations, so it
//! cannot reach production unless `SEED_SAMPLE_DATA=true` is set explicitly.

use sqlx::PgPool;

const SAMPLE_SQL: &str = include_str!("../../../database/seeds/dev_sample.sql");
const MARKER_KEY: &str = "dev.sample_seed";
const MARKER_VERSION: i64 = 1;

/// Apply `database/seeds/dev_sample.sql` once. Returns true when it was applied now.
/// The marker row and the content commit in the same transaction; a per-database advisory lock
/// keeps two starting instances from racing.
pub async fn apply_dev_sample(pool: &PgPool) -> Result<bool, sqlx::Error> {
    let mut tx = pool.begin().await?;
    sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended('sulong.dev_sample_seed', 0))")
        .execute(&mut *tx)
        .await?;
    let seeded: (bool,) =
        sqlx::query_as("SELECT EXISTS (SELECT 1 FROM system_settings WHERE key = $1)")
            .bind(MARKER_KEY)
            .fetch_one(&mut *tx)
            .await?;
    if seeded.0 {
        return Ok(false);
    }
    sqlx::raw_sql(SAMPLE_SQL).execute(&mut *tx).await?;
    sqlx::query("INSERT INTO system_settings (key, value) VALUES ($1, $2)")
        .bind(MARKER_KEY)
        .bind(serde_json::json!({ "version": MARKER_VERSION, "applied_at": chrono::Utc::now() }))
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(true)
}
