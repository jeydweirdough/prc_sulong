//! Integration tests: boot the real router against the local `sulong_test` database
//! (created and migrated on first run). Override with TEST_DATABASE_URL.

use std::{collections::HashMap, sync::Arc};

use axum::{
    body::Body,
    http::{header, Method, Request, StatusCode},
    Router,
};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use sqlx::{postgres::PgPoolOptions, Connection, PgConnection, PgPool};
use sulong_api::{build_router, config::Config, mailer::MemoryMailer, state::AppState, MIGRATOR};
use tokio::sync::OnceCell;
use tower::ServiceExt;
use uuid::Uuid;

const DEFAULT_URL: &str = "postgresql://sulong@localhost:54329/sulong_test";

static SETUP: OnceCell<()> = OnceCell::const_new();

async fn ensure_db(url: &str) {
    SETUP
        .get_or_init(|| async {
            let (base, name) = url.rsplit_once('/').expect("db url");
            let name = name.split('?').next().unwrap().to_string();
            let mut admin = PgConnection::connect(&format!("{base}/postgres"))
                .await
                .expect("connect postgres db");
            let exists: (bool,) =
                sqlx::query_as("SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1)")
                    .bind(&name)
                    .fetch_one(&mut admin)
                    .await
                    .unwrap();
            if !exists.0 {
                // Identifier cannot be bound; it comes from our own constant/env, not user input.
                sqlx::query(&format!("CREATE DATABASE \"{}\"", name.replace('"', "")))
                    .execute(&mut admin)
                    .await
                    .expect("create test database");
            }
            let pool = PgPoolOptions::new()
                .max_connections(2)
                .connect(url)
                .await
                .unwrap();
            MIGRATOR.run(&pool).await.expect("migrate test db");
            sulong_api::seed::apply_dev_sample(&pool)
                .await
                .expect("seed sample data");
            pool.close().await;
        })
        .await;
}

async fn app() -> (Router, PgPool) {
    let url = std::env::var("TEST_DATABASE_URL").unwrap_or_else(|_| DEFAULT_URL.to_string());
    ensure_db(&url).await;
    let pool = PgPoolOptions::new()
        .max_connections(5)
        .connect(&url)
        .await
        .unwrap();
    let state = AppState::new(
        pool.clone(),
        Config::for_tests(&url),
        Arc::new(MemoryMailer::default()),
    );
    (build_router(state), pool)
}

/// Minimal browser: keeps cookies and sends the CSRF header on unsafe requests.
struct Client {
    app: Router,
    cookies: HashMap<String, String>,
    csrf: Option<String>,
}

impl Client {
    fn new(app: Router) -> Self {
        Self {
            app,
            cookies: HashMap::new(),
            csrf: None,
        }
    }

    async fn req(
        &mut self,
        method: Method,
        path: &str,
        body: Option<Value>,
    ) -> (StatusCode, Value, String) {
        self.req_opts(method, path, body, true).await
    }

    async fn req_opts(
        &mut self,
        method: Method,
        path: &str,
        body: Option<Value>,
        send_csrf: bool,
    ) -> (StatusCode, Value, String) {
        let raw = body.map(|v| ("application/json".to_string(), v.to_string().into_bytes()));
        self.send(method, path, raw, send_csrf).await
    }

    async fn send(
        &mut self,
        method: Method,
        path: &str,
        body: Option<(String, Vec<u8>)>,
        send_csrf: bool,
    ) -> (StatusCode, Value, String) {
        let mut b = Request::builder().method(method.clone()).uri(path);
        if !self.cookies.is_empty() {
            let c = self
                .cookies
                .iter()
                .map(|(k, v)| format!("{k}={v}"))
                .collect::<Vec<_>>()
                .join("; ");
            b = b.header(header::COOKIE, c);
        }
        if send_csrf && method != Method::GET {
            if let Some(t) = &self.csrf {
                b = b.header("x-csrf-token", t);
            }
        }
        let req = match body {
            Some((ct, bytes)) => b.header(header::CONTENT_TYPE, ct).body(Body::from(bytes)),
            None => b.body(Body::empty()),
        }
        .unwrap();
        let res = self.app.clone().oneshot(req).await.unwrap();
        let status = res.status();
        for v in res.headers().get_all(header::SET_COOKIE) {
            let s = v.to_str().unwrap();
            let pair = s.split(';').next().unwrap();
            if let Some((k, val)) = pair.split_once('=') {
                if val.is_empty() {
                    self.cookies.remove(k);
                } else {
                    self.cookies.insert(k.to_string(), val.to_string());
                }
            }
        }
        let bytes = res.into_body().collect().await.unwrap().to_bytes();
        let raw = String::from_utf8_lossy(&bytes).to_string();
        let json = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
        (status, json, raw)
    }

    async fn sign_up(&mut self) -> Value {
        let (s, v, _) = self.req(Method::GET, "/api/v1/auth/csrf", None).await;
        assert_eq!(s, StatusCode::OK);
        self.csrf = Some(v["csrf_token"].as_str().unwrap().to_string());
        let email = format!("learner-{}@example.test", Uuid::now_v7());
        let (s, v, raw) = self
            .req(
                Method::POST,
                "/api/v1/auth/sign-up",
                Some(json!({ "email": email, "password": "a-long-password", "display_name": "Andrea Cruz" })),
            )
            .await;
        assert_eq!(s, StatusCode::CREATED, "{raw}");
        assert!(self.cookies.contains_key("sulong_session"));
        v["user"].clone()
    }

    async fn setup(&mut self, level: &str) {
        let (s, v, raw) = self
            .req(
                Method::PUT,
                "/api/v1/me/profile",
                Some(json!({ "level": level, "daily_goal_size": "standard" })),
            )
            .await;
        assert_eq!(s, StatusCode::OK, "{raw}");
        assert_eq!(v["setup_completed"], true);
    }

    async fn exam_id(&mut self, mode: &str, title_part: &str) -> String {
        let (s, v, raw) = self
            .req(Method::GET, &format!("/api/v1/exams?mode={mode}"), None)
            .await;
        assert_eq!(s, StatusCode::OK, "{raw}");
        v.as_array()
            .unwrap()
            .iter()
            .find(|e| e["title"].as_str().unwrap().contains(title_part))
            .unwrap_or_else(|| panic!("no {mode} exam with {title_part}: {raw}"))["id"]
            .as_str()
            .unwrap()
            .to_string()
    }
}

async fn ledger_count(pool: &PgPool, user_id: &str) -> (i64, i64) {
    sqlx::query_as(
        "SELECT count(*), COALESCE(sum(amount), 0)::bigint FROM xp_ledger WHERE user_id = $1::uuid",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await
    .unwrap()
}

#[tokio::test]
async fn practice_flow_awards_xp_once() {
    let (app, pool) = app().await;
    let mut c = Client::new(app);
    let user = c.sign_up().await;
    let user_id = user["id"].as_str().unwrap().to_string();
    assert_eq!(user["setup_completed"], false);
    c.setup("elementary").await;

    let exam = c.exam_id("practice", "General Education").await;
    let (s, st, raw) = c
        .req(
            Method::POST,
            &format!("/api/v1/exams/{exam}/attempts"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::CREATED, "{raw}");
    assert_eq!(st["status"], "in_progress");
    assert!(st["server_now"].is_string());
    assert!(st["deadline_at"].is_null(), "practice is untimed");
    let attempt = st["id"].as_str().unwrap().to_string();
    let items = st["items"].as_array().unwrap().clone();
    assert_eq!(items.len(), 20);

    // Answer every item with "A"; immediate feedback reveals the correct key after answering.
    let mut correct = 0;
    for it in &items {
        let pos = it["position"].as_i64().unwrap();
        let op = Uuid::now_v7();
        let body = json!({ "selected_key": "A", "op_id": op });
        let (s, v, raw) = c
            .req(
                Method::PUT,
                &format!("/api/v1/attempts/{attempt}/items/{pos}"),
                Some(body.clone()),
            )
            .await;
        assert_eq!(s, StatusCode::OK, "{raw}");
        let fb = &v["item"]["feedback"];
        assert!(fb.is_object(), "immediate feedback after answering");
        if fb["is_correct"] == true {
            correct += 1;
        }
        // Replaying the same op_id returns the stored response.
        let (s2, v2, _) = c
            .req(
                Method::PUT,
                &format!("/api/v1/attempts/{attempt}/items/{pos}"),
                Some(body),
            )
            .await;
        assert_eq!(s2, StatusCode::OK);
        assert_eq!(v2["server_now"], v["server_now"]);
    }
    // Immediate mode: changing an answered item is rejected.
    let wrong = if items[0]["choices"].as_array().unwrap().len() > 1 {
        "B"
    } else {
        "A"
    };
    let (s, _, _) = c
        .req(
            Method::PUT,
            &format!("/api/v1/attempts/{attempt}/items/1"),
            Some(json!({ "selected_key": wrong, "op_id": Uuid::now_v7() })),
        )
        .await;
    assert_eq!(s, StatusCode::CONFLICT);

    let op = Uuid::now_v7();
    let (s, res, raw) = c
        .req(
            Method::POST,
            &format!("/api/v1/attempts/{attempt}/submit"),
            Some(json!({ "op_id": op })),
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    assert_eq!(res["status"], "submitted");
    assert_eq!(res["correct"].as_i64().unwrap(), correct);
    assert_eq!(
        res["score_pct"].as_i64().unwrap(),
        ((correct as f64 / 20.0) * 100.0).round() as i64
    );
    assert!(res["passed"].is_null(), "practice has no pass/fail");
    assert_eq!(res["message"], "Progress, not perfection.");
    let xp: i64 = res["xp_awarded"]
        .as_array()
        .unwrap()
        .iter()
        .map(|x| x["amount"].as_i64().unwrap())
        .sum();
    assert!(res["xp_awarded"]
        .as_array()
        .unwrap()
        .iter()
        .any(|x| x["event"] == "practice_complete"));
    assert_eq!(
        xp,
        correct * 10
            + 100
            + res["goals_completed"]
                .as_array()
                .unwrap()
                .iter()
                .map(|g| g["xp"].as_i64().unwrap())
                .sum::<i64>()
    );
    let before = ledger_count(&pool, &user_id).await;
    assert_eq!(before.1, xp);

    // Replays: same op_id, a new op_id, and no op_id. XP must not change.
    for body in [
        json!({ "op_id": op }),
        json!({ "op_id": Uuid::now_v7() }),
        json!({}),
    ] {
        let (s, res2, raw) = c
            .req(
                Method::POST,
                &format!("/api/v1/attempts/{attempt}/submit"),
                Some(body),
            )
            .await;
        assert_eq!(s, StatusCode::OK, "{raw}");
        assert_eq!(res2["score_pct"], res["score_pct"]);
        assert_eq!(res2["xp_awarded"], res["xp_awarded"]);
    }
    assert_eq!(
        ledger_count(&pool, &user_id).await,
        before,
        "XP granted exactly once"
    );

    let (s, r, _) = c
        .req(
            Method::GET,
            &format!("/api/v1/attempts/{attempt}/results"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(r["xp_awarded"], res["xp_awarded"]);
    assert!(!r["topics"].as_array().unwrap().is_empty());

    // Answers after submission are rejected.
    let (s, v, _) = c
        .req(
            Method::PUT,
            &format!("/api/v1/attempts/{attempt}/items/2"),
            Some(json!({ "selected_key": "A", "op_id": Uuid::now_v7() })),
        )
        .await;
    assert_eq!(s, StatusCode::CONFLICT);
    assert_eq!(v["error"]["code"], "attempt_closed");

    let (s, p, _) = c.req(Method::GET, "/api/v1/me/progress", None).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(p["total_xp"].as_i64().unwrap(), xp);
    assert_eq!(p["streak"]["current_days"], 1);

    let (s, o, raw) = c.req(Method::GET, "/api/v1/me/overview", None).await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    assert_eq!(o["greeting_name"], "Andrea");
    assert_eq!(o["readiness"]["locked"], true);
    assert_eq!(o["recent_attempts"].as_array().unwrap().len(), 1);

    let (s, page, _) = c
        .req(Method::GET, "/api/v1/me/attempts?limit=1", None)
        .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(page["items"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn mock_board_never_leaks_answers() {
    let (app, _pool) = app().await;
    let mut c = Client::new(app);
    c.sign_up().await;
    c.setup("elementary").await;
    let (_, modes, _) = c.req(Method::GET, "/api/v1/exams/modes", None).await;
    let mock = modes
        .as_array()
        .unwrap()
        .iter()
        .find(|m| m["mode"] == "mock_board")
        .unwrap();
    assert_eq!(mock["timing_label"], "Strict · 2 to 3 hours"); // elementary track: GenEd + ProfEd only
    assert_eq!(mock["xp_label"], "+300 XP when you pass");
    let practice = modes
        .as_array()
        .unwrap()
        .iter()
        .find(|m| m["mode"] == "practice")
        .unwrap();
    assert_eq!(practice["timing_label"], "Untimed");
    assert_eq!(practice["attempts_label"], "Unlimited attempts");
    let exam = c.exam_id("mock_board", "General Education").await;
    let (s, st, raw) = c
        .req(
            Method::POST,
            &format!("/api/v1/exams/{exam}/attempts"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::CREATED, "{raw}");
    assert_eq!(st["feedback"], "after_submit");
    assert!(
        st["deadline_at"].is_string(),
        "server-authoritative deadline"
    );
    let attempt = st["id"].as_str().unwrap().to_string();
    for forbidden in ["correct_key", "explanation", "is_correct"] {
        assert!(!raw.contains(forbidden), "attempt state leaked {forbidden}");
    }

    let (s, _, raw) = c
        .req(
            Method::PUT,
            &format!("/api/v1/attempts/{attempt}/items/1"),
            Some(json!({ "selected_key": "C", "marked": true, "op_id": Uuid::now_v7() })),
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    assert!(!raw.contains("correct_key") && !raw.contains("explanation"));
    let (_, _, raw) = c
        .req(Method::GET, &format!("/api/v1/attempts/{attempt}"), None)
        .await;
    assert!(!raw.contains("correct_key") && !raw.contains("explanation"));

    // Only one live timed attempt.
    let (s, v, _) = c
        .req(
            Method::POST,
            &format!("/api/v1/exams/{exam}/attempts"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::CONFLICT);
    assert_eq!(v["error"]["code"], "exam_unavailable");

    // Review is closed until submission; results reveal pass/fail afterwards.
    let (s, _, _) = c
        .req(
            Method::GET,
            &format!("/api/v1/attempts/{attempt}/review"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::CONFLICT);
    let (s, res, _) = c
        .req(
            Method::POST,
            &format!("/api/v1/attempts/{attempt}/submit"),
            Some(json!({ "op_id": Uuid::now_v7() })),
        )
        .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(res["passed"], false);
    assert_eq!(res["passing_score"], 75);
    let (s, rv, raw) = c
        .req(
            Method::GET,
            &format!("/api/v1/attempts/{attempt}/review"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    assert!(rv["items"][0]["correct_key"].is_string());
    assert_eq!(rv["items"][0]["marked"], true);
    assert_eq!(rv["items"][1]["marked"], false);
    assert_eq!(
        res["message"],
        "Every attempt is an opportunity to improve."
    );

    // Readiness unlocks after one finished Mock Board Exam.
    let (_, o, _) = c.req(Method::GET, "/api/v1/me/overview", None).await;
    assert_eq!(o["readiness"]["locked"], false);
}

#[tokio::test]
async fn security_rules() {
    let (app, pool) = app().await;
    let mut a = Client::new(app.clone());
    a.sign_up().await;
    a.setup("elementary").await;
    let exam = a.exam_id("practice", "Professional Education").await;
    let (_, st, _) = a
        .req(
            Method::POST,
            &format!("/api/v1/exams/{exam}/attempts"),
            None,
        )
        .await;
    let attempt = st["id"].as_str().unwrap().to_string();

    // Missing CSRF header -> 403.
    let (s, v, _) = a
        .req_opts(
            Method::POST,
            &format!("/api/v1/attempts/{attempt}/submit"),
            Some(json!({})),
            false,
        )
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    assert_eq!(v["error"]["code"], "forbidden");

    // Another learner cannot see the attempt.
    let mut b = Client::new(app.clone());
    b.sign_up().await;
    let (s, _, _) = b
        .req(Method::GET, &format!("/api/v1/attempts/{attempt}"), None)
        .await;
    assert_eq!(s, StatusCode::NOT_FOUND);

    // Learners are denied admin routes; anonymous requests are unauthenticated.
    let (s, _, _) = b.req(Method::GET, "/api/v1/admin/overview", None).await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    let mut anon = Client::new(app.clone());
    let (s, v, _) = anon.req(Method::GET, "/api/v1/auth/me", None).await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
    assert_eq!(v["error"]["code"], "unauthenticated");

    // Wrong password -> generic 401; security headers present.
    let (_, t, _) = anon.req(Method::GET, "/api/v1/auth/csrf", None).await;
    anon.csrf = Some(t["csrf_token"].as_str().unwrap().into());
    let (s, v, _) = anon
        .req(
            Method::POST,
            "/api/v1/auth/sign-in",
            Some(json!({ "email": "nobody@example.test", "password": "whatever-123" })),
        )
        .await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
    assert_eq!(
        v["error"]["message"],
        "That email and password combination did not work."
    );
    let res = app
        .clone()
        .oneshot(Request::get("/healthz").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.headers()["x-frame-options"], "DENY");
    assert_eq!(res.headers()["x-content-type-options"], "nosniff");
    assert!(res.headers().contains_key("content-security-policy"));
    assert!(res.headers().contains_key("x-request-id"));

    // Expired attempts are finalised lazily and reject answers.
    sqlx::query("UPDATE attempts SET started_at = now() - interval '2 hours', deadline_at = now() - interval '1 minute' WHERE id = $1::uuid")
        .bind(&attempt)
        .execute(&pool)
        .await
        .unwrap();
    let (s, v, _) = a
        .req(
            Method::PUT,
            &format!("/api/v1/attempts/{attempt}/items/1"),
            Some(json!({ "selected_key": "A", "op_id": Uuid::now_v7() })),
        )
        .await;
    assert_eq!(s, StatusCode::CONFLICT);
    assert_eq!(v["error"]["code"], "attempt_closed");
    let (_, st, _) = a
        .req(Method::GET, &format!("/api/v1/attempts/{attempt}"), None)
        .await;
    assert_eq!(st["status"], "expired");

    // OpenAPI serves.
    let (s, doc, _) = anon.req(Method::GET, "/api/openapi.json", None).await;
    assert_eq!(s, StatusCode::OK);
    assert!(doc["paths"]["/api/v1/attempts/{id}/submit"].is_object());
    assert!(doc["paths"]["/api/v1/admin/questions"].is_object());
}

#[tokio::test]
async fn offline_sync_is_idempotent_and_rescored() {
    let (app, pool) = app().await;
    let mut c = Client::new(app);
    let user = c.sign_up().await;
    c.setup("elementary").await;
    let exam = c.exam_id("practice", "General Education").await;
    let (s, set, raw) = c
        .req(
            Method::GET,
            &format!("/api/v1/practice/sets/{exam}/download"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    let items = set["items"].as_array().unwrap();
    // Answer every item correctly using the downloaded key.
    let answers: Vec<Value> = items
        .iter()
        .map(|i| json!({ "question_version_id": i["question_version_id"], "selected_key": i["correct_key"], "answered_at": chrono::Utc::now() }))
        .collect();
    let op = Uuid::now_v7();
    let body = json!({ "op_id": op, "exam_id": exam, "started_at": chrono::Utc::now(), "answers": answers });
    let (s, r1, raw) = c
        .req(Method::POST, "/api/v1/practice/sync", Some(body.clone()))
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    let before = ledger_count(&pool, user["id"].as_str().unwrap()).await;
    let (s, r2, _) = c
        .req(Method::POST, "/api/v1/practice/sync", Some(body))
        .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(r1["attempt_id"], r2["attempt_id"]);
    assert_eq!(
        ledger_count(&pool, user["id"].as_str().unwrap()).await,
        before
    );
    let (_, res, _) = c
        .req(
            Method::GET,
            &format!(
                "/api/v1/attempts/{}/results",
                r1["attempt_id"].as_str().unwrap()
            ),
            None,
        )
        .await;
    assert_eq!(res["score_pct"], 100);
}

// ------------------------------------------------------------------ admin

/// Sign up a fresh user and promote it to admin directly in the DB.
async fn admin_client(app: Router, pool: &PgPool) -> Client {
    let mut c = Client::new(app);
    let u = c.sign_up().await;
    sqlx::query("UPDATE users SET role = 'admin' WHERE id = $1::uuid")
        .bind(u["id"].as_str().unwrap())
        .execute(pool)
        .await
        .unwrap();
    c
}

async fn catalog_ids(pool: &PgPool, topic_code: &str) -> (String, String) {
    let (s, t): (Uuid, Uuid) = sqlx::query_as("SELECT subject_id, id FROM topics WHERE code = $1")
        .bind(topic_code)
        .fetch_one(pool)
        .await
        .unwrap();
    (s.to_string(), t.to_string())
}

#[tokio::test]
async fn admin_publish_requires_source_and_tags_filter() {
    let (app, pool) = app().await;
    let mut a = admin_client(app, &pool).await;
    let (sid, tid) = catalog_ids(&pool, "gened-math").await;
    let tag = format!("t{}", Uuid::now_v7().simple());
    let body = json!({
        "subject_id": sid, "topic_id": tid, "difficulty": "easy",
        "stem": format!("What is 3 + 4? ({tag})"),
        "choices": [{"key":"A","text":"6"},{"key":"B","text":"7"}],
        "correct_key": "B", "explanation": "Three plus four is seven.",
        "tags": [tag.to_uppercase(), format!("  {tag} "), "Arithmetic"]
    });
    let (s, q, raw) = a
        .req(Method::POST, "/api/v1/admin/questions", Some(body.clone()))
        .await;
    assert_eq!(s, StatusCode::CREATED, "{raw}");
    assert_eq!(q["tags"], json!([tag, "arithmetic"]));
    let id = q["id"].as_str().unwrap().to_string();

    let (s, list, _) = a
        .req(
            Method::GET,
            &format!("/api/v1/admin/questions?tag={tag}"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(list["items"].as_array().unwrap().len(), 1);
    assert_eq!(list["items"][0]["id"], id.as_str());

    // No source -> 422 with fields.source.
    let (s, v, _) = a
        .req(
            Method::POST,
            &format!("/api/v1/admin/questions/{id}/publish"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(v["error"]["code"], "validation_failed");
    assert!(v["error"]["fields"]["source"].is_string());

    let mut with_source = body.clone();
    with_source["source"] = json!("Sulong test item");
    let (s, _, raw) = a
        .req(
            Method::PUT,
            &format!("/api/v1/admin/questions/{id}"),
            Some(with_source),
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    let (s, v, raw) = a
        .req(
            Method::POST,
            &format!("/api/v1/admin/questions/{id}/publish"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    assert_eq!(v["status"], "published");
    assert_eq!(v["version"], 2);
}

async fn upload(c: &mut Client, csv: &str) -> (StatusCode, Value, String) {
    c.send(
        Method::POST,
        "/api/v1/admin/questions/import",
        Some(multipart(csv)),
        true,
    )
    .await
}

fn multipart(csv: &str) -> (String, Vec<u8>) {
    let boundary = "----sulongtestboundary";
    let body = format!(
        "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"q.csv\"\r\nContent-Type: text/csv\r\n\r\n{csv}\r\n--{boundary}--\r\n"
    );
    (
        format!("multipart/form-data; boundary={boundary}"),
        body.into_bytes(),
    )
}

#[tokio::test]
async fn admin_import_commits_valid_rows_unless_warnings_included() {
    let (app, pool) = app().await;
    let mut a = admin_client(app, &pool).await;
    let (existing,): (String,) = sqlx::query_as(
        "SELECT v.stem FROM questions q JOIN question_versions v ON v.id = q.current_version_id
         WHERE v.stem NOT LIKE '%\"%' AND v.stem NOT LIKE '%' || chr(10) || '%' LIMIT 1",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    let u = Uuid::now_v7().simple().to_string();
    let csv = format!(
        "subject_code,topic_code,difficulty,stem,choice_a,choice_b,choice_c,choice_d,choice_e,choice_f,correct_key,explanation,hint,source,tags\n\
         GENED,gened-math,easy,Unique four-choice {u},1,2,3,4,,,C,expl,,Test,math\n\
         GENED,gened-math,medium,Unique six-choice {u},1,2,3,4,5,6,F,expl,,Test,math;six\n\
         GENED,gened-math,easy,\"{existing}\",1,2,,,,,A,dup,,Test,\n\
         GENED,nope,easy,Broken {u},1,,,,,,Z,,,,\n"
    );
    let (s, prev, raw) = upload(&mut a, &csv).await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    let statuses: Vec<&str> = prev["rows"]
        .as_array()
        .unwrap()
        .iter()
        .map(|r| r["status"].as_str().unwrap())
        .collect();
    assert_eq!(statuses, vec!["valid", "valid", "warning", "error"]);
    assert_eq!(
        prev["rows"][1]["data"]["choices"].as_array().unwrap().len(),
        6
    );

    // Default commit (no body): valid rows only.
    let id = prev["import_id"].as_str().unwrap();
    let (s, res, raw) = a
        .req(
            Method::POST,
            &format!("/api/v1/admin/questions/import/{id}/commit"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    assert_eq!(res["imported"], 2);
    let (s, _, _) = a
        .req(
            Method::POST,
            &format!("/api/v1/admin/questions/import/{id}/commit"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::CONFLICT, "already committed");

    // A second preview with include_warnings imports the warning row too (the 2 valid rows are
    // now duplicates of the first commit, so they become warnings as well).
    let (_, prev2, _) = upload(&mut a, &csv).await;
    let id2 = prev2["import_id"].as_str().unwrap();
    let (s, res2, raw) = a
        .req(
            Method::POST,
            &format!("/api/v1/admin/questions/import/{id2}/commit"),
            Some(json!({ "include_warnings": true })),
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    assert_eq!(res2["imported"], 3);
}

#[tokio::test]
async fn admin_settings_are_validated() {
    let (app, pool) = app().await;
    let mut a = admin_client(app, &pool).await;
    let (s, v, _) = a
        .req(
            Method::PUT,
            "/api/v1/admin/settings",
            Some(json!({ "made.up_key": 1 })),
        )
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(v["error"]["fields"]["made.up_key"], "Unknown setting.");
    let (s, v, _) = a
        .req(
            Method::PUT,
            "/api/v1/admin/settings",
            Some(json!({ "readiness.passing_mark": 150, "review.set_size": "20" })),
        )
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(v["error"]["fields"]["readiness.passing_mark"].is_string());
    assert!(v["error"]["fields"]["review.set_size"].is_string());
    let (s, v, raw) = a
        .req(
            Method::PUT,
            "/api/v1/admin/settings",
            Some(json!({ "readiness.passing_mark": 75 })),
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    assert_eq!(v["readiness.passing_mark"], 75);
}

#[tokio::test]
async fn admin_reports_and_extend() {
    let (app, pool) = app().await;
    let mut learner = Client::new(app.clone());
    learner.sign_up().await;
    learner.setup("elementary").await;
    let mut a = admin_client(app, &pool).await;

    // Live Challenge attempt -> extend it.
    let exam = learner.exam_id("challenge", "Professional Education").await;
    let (_, st, _) = learner
        .req(
            Method::POST,
            &format!("/api/v1/exams/{exam}/attempts"),
            None,
        )
        .await;
    let attempt = st["id"].as_str().unwrap().to_string();
    let before: chrono::DateTime<chrono::Utc> =
        st["deadline_at"].as_str().unwrap().parse().unwrap();

    for bad in [
        json!({ "minutes": 0, "reason": "x" }),
        json!({ "minutes": 121, "reason": "x" }),
        json!({ "minutes": 10, "reason": " " }),
    ] {
        let (s, v, _) = a
            .req(
                Method::POST,
                &format!("/api/v1/admin/attempts/{attempt}/extend"),
                Some(bad),
            )
            .await;
        assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(v["error"]["code"], "validation_failed");
    }
    let (s, v, raw) = a
        .req(
            Method::POST,
            &format!("/api/v1/admin/attempts/{attempt}/extend"),
            Some(json!({ "minutes": 10, "reason": "Power outage at test centre" })),
        )
        .await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    let after: chrono::DateTime<chrono::Utc> = v["deadline_at"].as_str().unwrap().parse().unwrap();
    assert_eq!((after - before).num_minutes(), 10);
    let (_, st2, _) = learner
        .req(Method::GET, &format!("/api/v1/attempts/{attempt}"), None)
        .await;
    let seen: chrono::DateTime<chrono::Utc> = st2["deadline_at"].as_str().unwrap().parse().unwrap();
    assert_eq!(
        seen, after,
        "learner sees the new deadline on the next read"
    );

    // Audit log, filtered by the new action filter.
    let (s, logs, _) = a
        .req(
            Method::GET,
            "/api/v1/admin/audit-logs?action=attempt.extend&limit=100",
            None,
        )
        .await;
    assert_eq!(s, StatusCode::OK);
    assert!(logs["items"]
        .as_array()
        .unwrap()
        .iter()
        .any(|l| l["entity_id"] == attempt.as_str()
            && l["after"]["reason"] == "Power outage at test centre"));

    // Learners cannot extend; untimed and finished attempts cannot be extended.
    let (s, _, _) = learner
        .req(
            Method::POST,
            &format!("/api/v1/admin/attempts/{attempt}/extend"),
            Some(json!({ "minutes": 5, "reason": "me" })),
        )
        .await;
    assert_eq!(s, StatusCode::FORBIDDEN);
    let (s, _, _) = learner
        .req(
            Method::POST,
            &format!("/api/v1/attempts/{attempt}/submit"),
            Some(json!({})),
        )
        .await;
    assert_eq!(s, StatusCode::OK);
    let (s, v, _) = a
        .req(
            Method::POST,
            &format!("/api/v1/admin/attempts/{attempt}/extend"),
            Some(json!({ "minutes": 5, "reason": "late" })),
        )
        .await;
    assert_eq!(s, StatusCode::CONFLICT);
    assert_eq!(v["error"]["code"], "attempt_closed");
    let px = learner.exam_id("practice", "General Education").await;
    let (_, pst, _) = learner
        .req(Method::POST, &format!("/api/v1/exams/{px}/attempts"), None)
        .await;
    let (s, _, _) = a
        .req(
            Method::POST,
            &format!(
                "/api/v1/admin/attempts/{}/extend",
                pst["id"].as_str().unwrap()
            ),
            Some(json!({ "minutes": 5, "reason": "x" })),
        )
        .await;
    assert_eq!(
        s,
        StatusCode::CONFLICT,
        "untimed attempts cannot be extended"
    );

    // Reports include the finished challenge (score 0 -> bucket 0-9).
    let (s, r, raw) = a.req(Method::GET, "/api/v1/admin/reports", None).await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    let days = r["attempts_by_day"].as_array().unwrap();
    assert_eq!(days.len(), 30);
    assert!(days.last().unwrap()["count"].as_i64().unwrap() >= 1);
    let buckets = r["score_distribution"].as_array().unwrap();
    assert_eq!(buckets.len(), 10);
    assert_eq!(buckets[0]["bucket"], "0-9");
    assert_eq!(buckets[9]["bucket"], "90-100");
    assert!(buckets[0]["count"].as_i64().unwrap() >= 1);
    let modes: Vec<&str> = r["pass_rate_by_mode"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m["mode"].as_str().unwrap())
        .collect();
    assert_eq!(modes, vec!["challenge", "mock_board"]);
    assert!(r["pass_rate_by_mode"][0]["attempts"].as_i64().unwrap() >= 1);
    let (s, _, _) = a
        .req(
            Method::GET,
            "/api/v1/admin/reports?from=2026-12-10&to=2026-12-01",
            None,
        )
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);

    // User list status filter.
    let (s, users, _) = a
        .req(
            Method::GET,
            "/api/v1/admin/users?status=active&limit=5",
            None,
        )
        .await;
    assert_eq!(s, StatusCode::OK);
    assert!(users["items"]
        .as_array()
        .unwrap()
        .iter()
        .all(|u| u["status"] == "active"));
    let (s, _, _) = a
        .req(Method::GET, "/api/v1/admin/users?status=weird", None)
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
}

/// Sign in an existing account in a fresh client (a second, independent session).
async fn sign_in_as(app: Router, email: &str, password: &str) -> (Client, StatusCode) {
    let mut c = Client::new(app);
    let (_, t, _) = c.req(Method::GET, "/api/v1/auth/csrf", None).await;
    c.csrf = Some(t["csrf_token"].as_str().unwrap().into());
    let (s, _, _) = c
        .req(
            Method::POST,
            "/api/v1/auth/sign-in",
            Some(json!({ "email": email, "password": password })),
        )
        .await;
    (c, s)
}

async fn change_pw(c: &mut Client, current: &str, new: &str) -> (StatusCode, Value, String) {
    c.req(
        Method::POST,
        "/api/v1/me/password",
        Some(json!({ "current_password": current, "new_password": new })),
    )
    .await
}

#[tokio::test]
async fn change_own_password_keeps_current_session_only() {
    let (app, _pool) = app().await;
    let mut a = Client::new(app.clone());
    let u = a.sign_up().await;
    let email = u["email"].as_str().unwrap().to_string();
    let (mut other, s) = sign_in_as(app.clone(), &email, "a-long-password").await;
    assert_eq!(s, StatusCode::OK);

    // Wrong current password.
    let (s, v, raw) = change_pw(&mut a, "not-the-password", "brand-new-password").await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY, "{raw}");
    assert_eq!(
        v["error"]["fields"]["current_password"],
        "That password is not correct."
    );

    // Too short, and same as current.
    let (s, v, _) = change_pw(&mut a, "a-long-password", "short").await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(v["error"]["fields"]["new_password"].is_string());
    let (s, v, _) = change_pw(&mut a, "a-long-password", "a-long-password").await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(v["error"]["fields"]["new_password"].is_string());
    assert!(v["error"]["fields"]["current_password"].is_null());

    // Happy path.
    let (s, _, raw) = change_pw(&mut a, "a-long-password", "brand-new-password").await;
    assert_eq!(s, StatusCode::NO_CONTENT, "{raw}");

    // Current session still works; the other one was revoked.
    let (s, _, _) = a.req(Method::GET, "/api/v1/auth/me", None).await;
    assert_eq!(s, StatusCode::OK);
    let (s, _, _) = other.req(Method::GET, "/api/v1/auth/me", None).await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);

    // Old password no longer signs in; the new one does.
    let (_, s) = sign_in_as(app.clone(), &email, "a-long-password").await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
    let (_, s) = sign_in_as(app.clone(), &email, "brand-new-password").await;
    assert_eq!(s, StatusCode::OK);
}

#[tokio::test]
async fn admin_user_account_actions() {
    let (app, pool) = app().await;
    let mut admin = admin_client(app.clone(), &pool).await;
    let mut learner = Client::new(app.clone());
    let u = learner.sign_up().await;
    let id = u["id"].as_str().unwrap().to_string();
    let email = u["email"].as_str().unwrap().to_string();
    let actions = [
        "password",
        "send-password-reset",
        "verify-email",
        "sign-out",
    ];
    let body = json!({ "new_password": "some-long-password" });

    // Learners are denied every new admin action.
    for a in actions {
        let path = format!("/api/v1/admin/users/{id}/{a}");
        let (s, _, _) = learner.req(Method::POST, &path, Some(body.clone())).await;
        assert_eq!(s, StatusCode::FORBIDDEN, "{path}");
    }

    // Unknown user -> 404.
    let missing = Uuid::now_v7();
    for a in actions {
        let path = format!("/api/v1/admin/users/{missing}/{a}");
        let (s, _, _) = admin.req(Method::POST, &path, Some(body.clone())).await;
        assert_eq!(s, StatusCode::NOT_FOUND, "{path}");
    }

    // Verify email returns the admin user detail shape (same as GET), and is idempotent.
    let verify = format!("/api/v1/admin/users/{id}/verify-email");
    let (s, d, raw) = admin.req(Method::POST, &verify, None).await;
    assert_eq!(s, StatusCode::OK, "{raw}");
    assert_eq!(d["user"]["id"], id.as_str());
    assert_eq!(d["user"]["email_verified"], true);
    let (_, got, _) = admin
        .req(Method::GET, &format!("/api/v1/admin/users/{id}"), None)
        .await;
    assert_eq!(d, got);
    let (s, _, _) = admin.req(Method::POST, &verify, None).await;
    assert_eq!(s, StatusCode::OK);

    // Send password reset stores a reset token.
    let (s, _, raw) = admin
        .req(
            Method::POST,
            &format!("/api/v1/admin/users/{id}/send-password-reset"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::NO_CONTENT, "{raw}");
    let (tokens,): (i64,) = sqlx::query_as(
        "SELECT count(*) FROM email_tokens WHERE user_id = $1::uuid AND purpose = 'reset_password'",
    )
    .bind(&id)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(tokens, 1);

    // Sign-out revokes the learner's sessions.
    let (s, _, _) = learner.req(Method::GET, "/api/v1/auth/me", None).await;
    assert_eq!(s, StatusCode::OK);
    let (s, _, _) = admin
        .req(
            Method::POST,
            &format!("/api/v1/admin/users/{id}/sign-out"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::NO_CONTENT);
    let (s, _, _) = learner.req(Method::GET, "/api/v1/auth/me", None).await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);

    // Set password: validated; then old password fails, new one works, sessions revoked.
    let (mut again, s) = sign_in_as(app.clone(), &email, "a-long-password").await;
    assert_eq!(s, StatusCode::OK);
    let set = format!("/api/v1/admin/users/{id}/password");
    let (s, v, _) = admin
        .req(Method::POST, &set, Some(json!({ "new_password": "short" })))
        .await;
    assert_eq!(s, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(v["error"]["fields"]["new_password"].is_string());
    let (s, _, raw) = admin
        .req(
            Method::POST,
            &set,
            Some(json!({ "new_password": "admin-chosen-password" })),
        )
        .await;
    assert_eq!(s, StatusCode::NO_CONTENT, "{raw}");
    let (s, _, _) = again.req(Method::GET, "/api/v1/auth/me", None).await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
    let (_, s) = sign_in_as(app.clone(), &email, "a-long-password").await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
    let (_, s) = sign_in_as(app.clone(), &email, "admin-chosen-password").await;
    assert_eq!(s, StatusCode::OK);

    // Every action was audited.
    let (audits,): (i64,) = sqlx::query_as(
        "SELECT count(*) FROM audit_logs WHERE entity_type = 'user' AND entity_id = $1
           AND action IN ('user.email_verify', 'user.password_reset_sent', 'user.sign_out', 'user.password_set')",
    )
    .bind(&id)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(audits, 4);

    // An admin may sign themselves out.
    let (_, me, _) = admin.req(Method::GET, "/api/v1/auth/me", None).await;
    let admin_id = me["user"]["id"].as_str().unwrap().to_string();
    let (s, _, _) = admin
        .req(
            Method::POST,
            &format!("/api/v1/admin/users/{admin_id}/sign-out"),
            None,
        )
        .await;
    assert_eq!(s, StatusCode::NO_CONTENT);
    let (s, _, _) = admin.req(Method::GET, "/api/v1/auth/me", None).await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
}
