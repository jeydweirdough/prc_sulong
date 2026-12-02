//! Audit trail for admin mutations. Call `record` inside the same transaction as the change so the
//! log and the mutation commit (or roll back) together.

use serde::Serialize;
use serde_json::Value;
use sqlx::PgConnection;
use uuid::Uuid;

use crate::{error::AppResult, http::extract::ClientMeta};

pub struct AuditEntry<'a> {
    pub actor_id: Uuid,
    pub action: &'a str,
    pub entity_type: &'a str,
    pub entity_id: Option<String>,
    pub before: Option<Value>,
    pub after: Option<Value>,
}

impl<'a> AuditEntry<'a> {
    pub fn new(actor_id: Uuid, action: &'a str, entity_type: &'a str) -> Self {
        Self {
            actor_id,
            action,
            entity_type,
            entity_id: None,
            before: None,
            after: None,
        }
    }
    pub fn entity(mut self, id: impl ToString) -> Self {
        self.entity_id = Some(id.to_string());
        self
    }
    pub fn before<T: Serialize>(mut self, v: &T) -> Self {
        self.before = serde_json::to_value(v).ok();
        self
    }
    pub fn after<T: Serialize>(mut self, v: &T) -> Self {
        self.after = serde_json::to_value(v).ok();
        self
    }
}

pub async fn record(
    conn: &mut PgConnection,
    meta: &ClientMeta,
    e: AuditEntry<'_>,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, before, after, ip, request_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    )
    .bind(e.actor_id)
    .bind(e.action)
    .bind(e.entity_type)
    .bind(e.entity_id)
    .bind(e.before)
    .bind(e.after)
    .bind(meta.ip.as_deref())
    .bind(meta.request_id.as_deref())
    .execute(conn)
    .await?;
    Ok(())
}
