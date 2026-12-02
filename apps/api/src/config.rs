use std::env;

/// Deployment kind. `production` turns on the startup safety checks in [`Config::check`].
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AppEnv {
    Development,
    /// A shared demo/test server: production-like, but sample data is allowed.
    Staging,
    Production,
}

/// SMTP settings for outgoing email. Absent = emails are only logged (dev).
#[derive(Clone, Debug)]
pub struct SmtpConfig {
    pub host: String,
    pub port: u16,
    pub username: Option<String>,
    pub password: Option<String>,
    /// `starttls` (port 587, default), `tls` (implicit TLS, port 465) or `none` (local relay only).
    pub security: String,
    /// The From header, e.g. `Sulong <no-reply@example.com>`.
    pub from: String,
}

/// The example password shipped in .env.example files. Refused in production.
pub const EXAMPLE_ADMIN_PASSWORD: &str = "change-me-now-please";

/// Runtime configuration, read from the environment (and `apps/api/.env` in dev).
#[derive(Clone, Debug)]
pub struct Config {
    pub app_env: AppEnv,
    pub database_url: String,
    pub bind: String,
    pub app_origin: String,
    pub cookie_secure: bool,
    /// Trust the first `X-Forwarded-For` hop for client IPs (set when behind the Next.js rewrite / a proxy).
    pub trust_proxy: bool,
    pub bootstrap_admin_email: Option<String>,
    pub bootstrap_admin_password: Option<String>,
    /// Learner day boundary offset from UTC in minutes (Asia/Manila = +480).
    pub tz_offset_minutes: i32,
    pub session_days: i64,
    pub max_body_bytes: usize,
    pub run_sweeper: bool,
    pub db_max_connections: u32,
    /// Apply database/seeds/dev_sample.sql (sample questions/exams). Dev and demo only.
    pub seed_sample_data: bool,
    pub smtp: Option<SmtpConfig>,
}

fn flag(name: &str, default: bool) -> bool {
    env::var(name)
        .map(|v| {
            matches!(
                v.trim().to_ascii_lowercase().as_str(),
                "1" | "true" | "yes" | "on"
            )
        })
        .unwrap_or(default)
}

fn non_empty(name: &str) -> Option<String> {
    env::var(name)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let database_url = non_empty("DATABASE_URL").ok_or("DATABASE_URL is required")?;
        let app_env = match non_empty("APP_ENV")
            .map(|v| v.to_ascii_lowercase())
            .as_deref()
        {
            None | Some("development") | Some("dev") => AppEnv::Development,
            Some("staging") => AppEnv::Staging,
            Some("production") | Some("prod") => AppEnv::Production,
            Some(other) => {
                return Err(format!(
                    "APP_ENV must be development, staging or production (got {other:?})"
                ))
            }
        };
        let smtp = match non_empty("SMTP_HOST") {
            None => None,
            Some(host) => {
                let security = non_empty("SMTP_SECURITY")
                    .map(|v| v.to_ascii_lowercase())
                    .unwrap_or_else(|| "starttls".into());
                let default_port = if security == "tls" { 465 } else { 587 };
                Some(SmtpConfig {
                    host,
                    port: match non_empty("SMTP_PORT") {
                        Some(p) => p.parse().map_err(|_| "SMTP_PORT must be a number")?,
                        None => default_port,
                    },
                    // SMTP_USER is accepted too (the name the Getmeds services use).
                    username: non_empty("SMTP_USERNAME").or_else(|| non_empty("SMTP_USER")),
                    password: non_empty("SMTP_PASSWORD"),
                    security,
                    from: non_empty("SMTP_FROM")
                        .ok_or("SMTP_FROM is required when SMTP_HOST is set")?,
                })
            }
        };
        Ok(Self {
            app_env,
            smtp,
            database_url,
            bind: non_empty("API_BIND").unwrap_or_else(|| "127.0.0.1:8080".into()),
            app_origin: non_empty("APP_ORIGIN")
                .map(|v| v.trim_end_matches('/').to_string())
                .unwrap_or_else(|| "http://localhost:3000".into()),
            cookie_secure: flag("COOKIE_SECURE", true),
            trust_proxy: flag("TRUST_PROXY", false),
            bootstrap_admin_email: non_empty("BOOTSTRAP_ADMIN_EMAIL"),
            bootstrap_admin_password: non_empty("BOOTSTRAP_ADMIN_PASSWORD"),
            tz_offset_minutes: non_empty("APP_TZ_OFFSET_MINUTES")
                .and_then(|v| v.parse().ok())
                .unwrap_or(480),
            session_days: 30,
            max_body_bytes: non_empty("MAX_BODY_BYTES")
                .and_then(|v| v.parse().ok())
                .unwrap_or(1024 * 1024),
            run_sweeper: flag("RUN_SWEEPER", true),
            db_max_connections: non_empty("DB_MAX_CONNECTIONS")
                .and_then(|v| v.parse().ok())
                .unwrap_or(10),
            seed_sample_data: flag("SEED_SAMPLE_DATA", false),
        })
    }

    /// Config for tests: no env needed beyond the database URL.
    pub fn for_tests(database_url: &str) -> Self {
        Self {
            app_env: AppEnv::Development,
            smtp: None,
            database_url: database_url.to_string(),
            bind: "127.0.0.1:0".into(),
            app_origin: "http://localhost:3000".into(),
            cookie_secure: false,
            trust_proxy: false,
            bootstrap_admin_email: None,
            bootstrap_admin_password: None,
            tz_offset_minutes: 480,
            session_days: 30,
            max_body_bytes: 1024 * 1024,
            run_sweeper: false,
            db_max_connections: 5,
            seed_sample_data: false,
        }
    }

    /// Startup safety checks. Returns (errors, warnings); any error stops the server.
    /// Production is strict; staging only warns; development checks nothing.
    pub fn check(&self) -> (Vec<String>, Vec<String>) {
        let mut errors = Vec::new();
        let mut warnings = Vec::new();
        if let Some(smtp) = &self.smtp {
            if !matches!(smtp.security.as_str(), "starttls" | "tls" | "none") {
                errors.push("SMTP_SECURITY must be starttls, tls or none".into());
            }
        }
        if self.app_env == AppEnv::Development {
            return (errors, warnings);
        }
        let strict = self.app_env == AppEnv::Production;
        // Hard errors in production, warnings on staging.
        let mut problems: Vec<String> = Vec::new();
        if !self.app_origin.starts_with("https://") {
            problems.push(format!(
                "APP_ORIGIN must be the public https:// URL (got {})",
                self.app_origin
            ));
        }
        if !self.cookie_secure {
            problems.push("COOKIE_SECURE must be true (sign-in cookies over HTTPS only)".into());
        }
        if self.bootstrap_admin_password.as_deref() == Some(EXAMPLE_ADMIN_PASSWORD) {
            problems
                .push("BOOTSTRAP_ADMIN_PASSWORD is the example password; set a real one".into());
        }
        if self.seed_sample_data && strict {
            errors.push(
                "SEED_SAMPLE_DATA=true is not allowed in production (use APP_ENV=staging for a demo server)"
                    .into(),
            );
        }
        if self.database_url.contains("sulong-local-only") {
            problems.push("DATABASE_URL uses the local-only example password".into());
        }
        if strict {
            errors.append(&mut problems);
        } else {
            warnings.append(&mut problems);
        }
        match &self.smtp {
            None => warnings.push(
                "SMTP_HOST is not set: verify-email and password-reset emails are only written to the log".into(),
            ),
            Some(s) if s.security == "none" => {
                warnings.push("SMTP_SECURITY=none sends email unencrypted; use only with a local relay".into())
            }
            _ => {}
        }
        (errors, warnings)
    }
}
