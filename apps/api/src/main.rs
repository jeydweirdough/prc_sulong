use std::{io::BufRead, net::SocketAddr, sync::Arc};

use sulong_api::{
    attempts, auth, build_router,
    config::{AppEnv, Config},
    connect,
    mailer::{LogMailer, Mailer, SmtpMailer},
    state::AppState,
    MIGRATOR,
};
use tracing_subscriber::EnvFilter;

mod devdb;

const USAGE: &str = "sulong-api                      run the API server (default)
sulong-api check-config         validate the environment and exit (no database needed)
sulong-api create-admin EMAIL [--name \"Display Name\"]
                                create an admin, or make EMAIL an admin with a new password.
                                Password from ADMIN_PASSWORD, otherwise read from stdin.";

enum Command {
    Serve,
    CheckConfig,
    CreateAdmin { email: String, name: String },
}

fn parse_args() -> Command {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        None | Some("serve") => Command::Serve,
        Some("check-config") => Command::CheckConfig,
        Some("create-admin") => {
            let Some(email) = args.get(1).filter(|a| !a.starts_with("--")).cloned() else {
                eprintln!(
                    "create-admin needs an email.

{USAGE}"
                );
                std::process::exit(2);
            };
            let name = args
                .iter()
                .position(|a| a == "--name")
                .and_then(|i| args.get(i + 1))
                .cloned()
                .unwrap_or_else(|| "Administrator".into());
            Command::CreateAdmin { email, name }
        }
        Some("-h") | Some("--help") | Some("help") => {
            println!("{USAGE}");
            std::process::exit(0);
        }
        Some(other) => {
            eprintln!(
                "unknown command {other:?}

{USAGE}"
            );
            std::process::exit(2);
        }
    }
}

/// Print config problems; exit on errors (production) so a bad deploy fails fast and visibly.
fn enforce_config(config: &Config) {
    let (errors, warnings) = config.check();
    for w in &warnings {
        tracing::warn!("config: {w}");
    }
    if !errors.is_empty() {
        for e in &errors {
            eprintln!("configuration error: {e}");
        }
        eprintln!("Fix the environment variables above (production: .env.production, guide: docs/deploy/coolify.md).");
        std::process::exit(2);
    }
}

async fn build_mailer(config: &Config) -> Arc<dyn Mailer> {
    match &config.smtp {
        Some(smtp) => match SmtpMailer::new(smtp) {
            Ok(m) => {
                match m.verify().await {
                    Ok(()) => tracing::info!(host = %smtp.host, "SMTP connection verified"),
                    Err(e) => {
                        tracing::error!(host = %smtp.host, error = %e, "SMTP check failed; emails may not send")
                    }
                }
                Arc::new(m)
            }
            Err(e) => {
                eprintln!("configuration error: {e}");
                std::process::exit(2);
            }
        },
        None => Arc::new(LogMailer),
    }
}

fn read_admin_password() -> String {
    if let Ok(pw) = std::env::var("ADMIN_PASSWORD") {
        if !pw.trim().is_empty() {
            return pw.trim().to_string();
        }
    }
    eprintln!("Password for the admin (at least 10 characters), then Enter:");
    let mut line = String::new();
    let _ = std::io::stdin().lock().read_line(&mut line);
    line.trim_end_matches(char::is_control).to_string()
}

#[tokio::main]
async fn main() {
    // apps/api/.env in dev; real environment variables win.
    let _ = dotenvy::dotenv();
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("sulong_api=info,tower_http=info")),
        )
        .init();
    let command = parse_args();

    let config = match Config::from_env() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("configuration error: {e}");
            std::process::exit(2);
        }
    };
    enforce_config(&config);
    if let Command::CheckConfig = command {
        println!("configuration OK ({:?})", config.app_env);
        return;
    }

    devdb::ensure_local_postgres(&config.database_url);
    let db = connect_with_retry(&config, matches!(command, Command::Serve)).await;
    if let Err(e) = MIGRATOR.run(&db).await {
        eprintln!("database migrations failed: {e}");
        std::process::exit(1);
    }
    tracing::info!("migrations applied");

    if let Command::CreateAdmin { email, name } = command {
        let password = read_admin_password();
        match auth::service::upsert_admin(&db, &email, &name, password).await {
            Ok(true) => println!("Created admin {email}. Sign in at {}/sign-in", config.app_origin),
            Ok(false) => println!(
                "{email} is now an admin with the new password (old sessions signed out). Sign in at {}/sign-in",
                config.app_origin
            ),
            Err(e) => {
                eprintln!("create-admin failed: {e}");
                std::process::exit(1);
            }
        }
        return;
    }

    if config.seed_sample_data {
        match sulong_api::seed::apply_dev_sample(&db).await {
            Ok(true) => tracing::info!("dev sample data applied (SEED_SAMPLE_DATA=true)"),
            Ok(false) => tracing::info!("dev sample data already present"),
            Err(e) => {
                eprintln!("dev sample seed failed: {e}");
                std::process::exit(1);
            }
        }
    }

    let mailer = build_mailer(&config).await;
    let state = AppState::new(db, config.clone(), mailer);
    // A configured-but-invalid first admin is fatal: otherwise the server runs with no way in.
    if let Err(e) = auth::service::bootstrap_admin(&state).await {
        eprintln!("admin bootstrap failed: {e}");
        std::process::exit(2);
    }
    if config.app_env != AppEnv::Development {
        tracing::info!(env = ?config.app_env, origin = %config.app_origin, "starting");
    }
    if config.run_sweeper {
        attempts::sweeper::spawn(state.clone());
    }

    let app = build_router(state);
    let listener = tokio::net::TcpListener::bind(&config.bind)
        .await
        .expect("bind API address");
    tracing::info!(addr = %config.bind, "sulong-api listening");
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await
    .expect("server error");
}

/// Plain-language hint for a failed database connection.
fn db_hint(err: &str) -> &'static str {
    if err.contains("28P01") || err.contains("password authentication failed") {
        "the database rejected the user or password in DATABASE_URL. Copy the internal Postgres URL again from the Postgres resource in Coolify."
    } else if err.contains("does not exist") {
        "the database name at the end of DATABASE_URL does not exist. Create it (psql -U postgres -c \"CREATE DATABASE sulong;\") or fix the URL."
    } else if err.contains("failed to lookup address")
        || err.contains("Name or service not known")
        || err.contains("No such host")
    {
        "the database host in DATABASE_URL cannot be found. In Coolify turn on Advanced > Connect To Predefined Network, and check the host name."
    } else if err.contains("Connection refused")
        || err.contains("timed out")
        || err.contains("pool timed out")
    {
        "nothing answered at the host/port in DATABASE_URL. Check that the Postgres resource is running and the port is 5432."
    } else {
        "check DATABASE_URL (host, port, user, password, database name) and that Postgres is running."
    }
}

/// Connect to Postgres. The server keeps retrying (with the reason in the log every time) so the
/// container stays up, its logs stay readable in Coolify, and it recovers by itself once the
/// database is fixed. One-off commands fail immediately instead.
async fn connect_with_retry(config: &Config, keep_trying: bool) -> sqlx::PgPool {
    let mut attempt: u32 = 0;
    loop {
        attempt += 1;
        match connect(config).await {
            Ok(db) => {
                if attempt > 1 {
                    tracing::info!(attempt, "connected to the database");
                }
                return db;
            }
            Err(e) => {
                let text = e.to_string();
                eprintln!("DATABASE ERROR (attempt {attempt}): cannot connect: {text}");
                eprintln!("DATABASE HINT: {}", db_hint(&text));
                if !keep_trying {
                    std::process::exit(1);
                }
                let wait = std::time::Duration::from_secs(u64::from(attempt.min(6)) * 5);
                eprintln!("retrying in {}s ...", wait.as_secs());
                tokio::time::sleep(wait).await;
            }
        }
    }
}

/// Ctrl+C locally; SIGTERM from Docker/Coolify on redeploy or stop, so in-flight requests finish.
async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut s) => {
                s.recv().await;
            }
            Err(_) => std::future::pending::<()>().await,
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("shutting down");
}
