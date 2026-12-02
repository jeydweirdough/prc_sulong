//! Background expiry: every 30 s, finalise overdue in-progress attempts (status `expired`).
//! Reads also finalise lazily, so the sweeper is a backstop, not the only path.

use std::time::Duration;

use super::{repo, service};
use crate::{error::AppResult, state::AppState};

pub async fn sweep_once(state: &AppState) -> AppResult<usize> {
    let ids = repo::overdue_ids(&state.db, None, 200).await?;
    let n = ids.len();
    for id in ids {
        if let Err(e) = service::finalize(state, id).await {
            tracing::warn!(attempt_id = %id, error = %e, "sweeper failed to finalise attempt");
        }
    }
    // Housekeeping: stale idempotency records and expired sessions.
    sqlx::query("DELETE FROM idempotency_keys WHERE created_at < now() - interval '7 days'")
        .execute(&state.db)
        .await?;
    sqlx::query("DELETE FROM sessions WHERE expires_at < now()")
        .execute(&state.db)
        .await?;
    Ok(n)
}

pub fn spawn(state: AppState) {
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(Duration::from_secs(30));
        tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            tick.tick().await;
            match sweep_once(&state).await {
                Ok(0) => {}
                Ok(n) => tracing::info!(count = n, "expired overdue attempts"),
                Err(e) => tracing::warn!(error = %e, "attempt sweeper error"),
            }
        }
    });
}
