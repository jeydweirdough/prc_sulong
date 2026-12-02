use std::sync::Arc;

use sqlx::PgPool;

use crate::{config::Config, http::rate_limit::RateLimiter, mailer::Mailer, util::Clock};

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub config: Arc<Config>,
    pub mailer: Arc<dyn Mailer>,
    pub limiter: Arc<RateLimiter>,
    pub clock: Clock,
}

impl AppState {
    pub fn new(db: PgPool, config: Config, mailer: Arc<dyn Mailer>) -> Self {
        let clock = Clock::new(config.tz_offset_minutes);
        Self {
            db,
            config: Arc::new(config),
            mailer,
            limiter: Arc::new(RateLimiter::new(5, 60)),
            clock,
        }
    }
}
