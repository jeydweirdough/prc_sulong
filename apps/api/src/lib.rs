//! Sulong API: modular monolith. Each domain module owns its routes (thin handlers),
//! service (business rules) and repo (SQL).

pub mod analytics;
pub mod attempts;
pub mod audit;
pub mod auth;
pub mod catalog;
pub mod config;
pub mod error;
pub mod exams;
pub mod gamification;
pub mod http;
pub mod learning;
pub mod mailer;
pub mod notifications;
pub mod questions;
pub mod seed;
pub mod settings;
pub mod state;
pub mod sync;
pub mod users;
pub mod util;

use sqlx::{postgres::PgPoolOptions, PgPool};

pub use http::build_router;

pub static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!("../../database/migrations");

pub async fn connect(config: &config::Config) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(config.db_max_connections)
        .acquire_timeout(std::time::Duration::from_secs(10))
        .connect(&config.database_url)
        .await
}
