//! Dev convenience: start the local PostgreSQL cluster before connecting, so `cargo run` is all you need.
//!
//! Active only in debug builds and only when `DEV_PG_DATA` is set (in apps/api/.env). It never runs in
//! release builds, and it does nothing for remote databases (Neon): only `localhost` / `127.0.0.1` URLs.

use std::{
    net::{SocketAddr, TcpStream},
    path::PathBuf,
    process::Command,
    time::Duration,
};

/// Starts the local cluster with `pg_ctl` if `DEV_PG_DATA` is set, the database URL is local and nothing
/// is listening on its port yet. Errors are reported, not fatal: the normal connect error follows.
pub fn ensure_local_postgres(database_url: &str) {
    if !cfg!(debug_assertions) {
        return;
    }
    let Some(data_dir) = std::env::var("DEV_PG_DATA")
        .ok()
        .filter(|v| !v.trim().is_empty())
    else {
        return;
    };
    let Some(port) = local_port(database_url) else {
        return; // Remote database (e.g. Neon): leave it alone.
    };
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    if TcpStream::connect_timeout(&addr, Duration::from_millis(300)).is_ok() {
        return; // Already running.
    }

    let data_dir = absolute(PathBuf::from(data_dir.trim()));
    let log = data_dir.with_file_name("pg.log");
    let pg_ctl = std::env::var("DEV_PG_CTL").unwrap_or_else(|_| "pg_ctl".into());
    tracing::info!(data = %data_dir.display(), port, "dev: starting local PostgreSQL");
    let status = Command::new(&pg_ctl)
        .arg("-D")
        .arg(&data_dir)
        .arg("-o")
        .arg(format!("-p {port}"))
        .arg("-l")
        .arg(&log)
        .arg("-w") // wait until it accepts connections
        .arg("start")
        .status();
    match status {
        Ok(s) if s.success() => tracing::info!("dev: local PostgreSQL started"),
        Ok(s) => {
            tracing::warn!(code = ?s.code(), log = %log.display(), "dev: pg_ctl could not start PostgreSQL")
        }
        Err(e) => {
            tracing::warn!(error = %e, "dev: could not run pg_ctl (is PostgreSQL on PATH? set DEV_PG_CTL)")
        }
    }
}

/// The port of a `localhost`/`127.0.0.1` database URL, or None for any other host.
fn local_port(url: &str) -> Option<u16> {
    let rest = url.split_once("://")?.1;
    let authority = rest.split(['/', '?']).next()?;
    let host_port = authority.rsplit_once('@').map_or(authority, |(_, hp)| hp);
    let (host, port) = match host_port.rsplit_once(':') {
        Some((h, p)) => (h, p.parse().ok()?),
        None => (host_port, 5432),
    };
    matches!(host, "localhost" | "127.0.0.1").then_some(port)
}

fn absolute(p: PathBuf) -> PathBuf {
    if p.is_absolute() {
        p
    } else {
        std::env::current_dir().map(|d| d.join(&p)).unwrap_or(p)
    }
}

#[cfg(test)]
mod tests {
    use super::local_port;

    #[test]
    fn detects_local_urls_only() {
        assert_eq!(
            local_port("postgresql://sulong@localhost:54329/sulong_dev"),
            Some(54329)
        );
        assert_eq!(local_port("postgres://u:p@127.0.0.1/db"), Some(5432));
        assert_eq!(
            local_port("postgresql://u:p@ep-x.aws.neon.tech/db?sslmode=require"),
            None
        );
    }
}
