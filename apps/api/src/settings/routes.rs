//! `/admin/settings`: key/value system settings.

use std::collections::BTreeMap;

use axum::{extract::State, routing::get, Json, Router};
use serde_json::Value;
use utoipa::OpenApi;

use crate::{
    audit::service::{record, AuditEntry},
    error::{AppResult, ErrorBody, FieldErrors},
    http::extract::{AdminUser, ClientMeta, JsonBody},
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(paths(get_settings, put_settings), components(schemas(ErrorBody)))]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new().route("/settings", get(get_settings).put(put_settings))
}

fn valid_key(k: &str) -> bool {
    (2..=80).contains(&k.len())
        && k.chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '.')
}

async fn load(db: &sqlx::PgPool) -> AppResult<BTreeMap<String, Value>> {
    let rows: Vec<(String, Value)> =
        sqlx::query_as("SELECT key, value FROM system_settings ORDER BY key")
            .fetch_all(db)
            .await?;
    Ok(rows.into_iter().collect())
}

/// All system settings as a `{ key: value }` object.
#[utoipa::path(get, path = "/api/v1/admin/settings", tag = "admin",
    responses((status = 200, description = "Settings map", body = Object)))]
async fn get_settings(
    State(state): State<AppState>,
    _admin: AdminUser,
) -> AppResult<Json<BTreeMap<String, Value>>> {
    Ok(Json(load(&state.db).await?))
}

/// Upsert the given keys. Keys not in the body are left unchanged. Only known keys are
/// accepted, each with its type and range checked (see `settings::service::validate_setting`).
#[utoipa::path(put, path = "/api/v1/admin/settings", tag = "admin", request_body = Object,
    responses((status = 200, description = "Settings map", body = Object), (status = 422, body = ErrorBody)))]
async fn put_settings(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(body): JsonBody<BTreeMap<String, Value>>,
) -> AppResult<Json<BTreeMap<String, Value>>> {
    let mut errs = FieldErrors::new();
    if body.is_empty() {
        errs.add("settings", "Send at least one setting.");
    }
    for (k, v) in &body {
        if !valid_key(k) {
            errs.add(k, "Unknown setting.");
        } else if let Err(m) = super::service::validate_setting(k, v) {
            errs.add(k, m);
        }
    }
    errs.finish()?;
    let before = load(&state.db).await?;
    let mut tx = state.db.begin().await?;
    for (k, v) in &body {
        sqlx::query(
            "INSERT INTO system_settings (key, value, updated_by, updated_at) VALUES ($1, $2, $3, now())
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()",
        )
        .bind(k)
        .bind(v)
        .bind(admin.0.id)
        .execute(&mut *tx)
        .await?;
    }
    let changed_before: BTreeMap<&String, Option<&Value>> =
        body.keys().map(|k| (k, before.get(k))).collect();
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "settings.update", "system_settings")
            .before(&changed_before)
            .after(&body),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(load(&state.db).await?))
}
