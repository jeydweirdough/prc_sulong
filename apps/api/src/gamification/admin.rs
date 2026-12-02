//! Admin configuration for XP, levels, ranks, goals, achievements and rewards.

use axum::{extract::State, http::StatusCode, routing::get, Json, Router};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::{FromRow, PgConnection};
use utoipa::{OpenApi, ToSchema};
use uuid::Uuid;

use crate::{
    audit::service::{record, AuditEntry},
    error::{AppError, AppResult, ErrorBody, FieldErrors},
    http::extract::{AdminUser, ClientMeta, JsonBody, Path},
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(
        admin_get_xp_config,
        admin_put_xp_config,
        admin_get_levels,
        admin_put_levels,
        admin_get_ranks,
        admin_put_ranks,
        admin_list_goals,
        admin_create_goal,
        admin_get_goal,
        admin_update_goal,
        admin_delete_goal,
        admin_list_achievements,
        admin_create_achievement,
        admin_get_achievement,
        admin_update_achievement,
        admin_delete_achievement,
        admin_list_rewards,
        admin_create_reward,
        admin_get_reward,
        admin_update_reward,
        admin_delete_reward
    ),
    components(schemas(
        XpConfigItem,
        LevelConfig,
        RankItem,
        GoalDto,
        GoalBody,
        CriteriaItemDto,
        CriteriaBody,
        ErrorBody
    ))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/xp-config",
            get(admin_get_xp_config).put(admin_put_xp_config),
        )
        .route("/levels", get(admin_get_levels).put(admin_put_levels))
        .route("/ranks", get(admin_get_ranks).put(admin_put_ranks))
        .route("/goals", get(admin_list_goals).post(admin_create_goal))
        .route(
            "/goals/{id}",
            get(admin_get_goal)
                .put(admin_update_goal)
                .patch(admin_update_goal)
                .delete(admin_delete_goal),
        )
        .route(
            "/achievements",
            get(admin_list_achievements).post(admin_create_achievement),
        )
        .route(
            "/achievements/{id}",
            get(admin_get_achievement)
                .put(admin_update_achievement)
                .patch(admin_update_achievement)
                .delete(admin_delete_achievement),
        )
        .route(
            "/rewards",
            get(admin_list_rewards).post(admin_create_reward),
        )
        .route(
            "/rewards/{id}",
            get(admin_get_reward)
                .put(admin_update_reward)
                .patch(admin_update_reward)
                .delete(admin_delete_reward),
        )
}

const XP_EVENTS: &[&str] = &[
    "correct_answer",
    "daily_goal",
    "weekly_goal",
    "practice_complete",
    "mock_pass",
    "score_90_bonus",
    "subject_mastery",
];

// ------------------------------------------------------------------ xp config

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct XpConfigItem {
    pub event: String,
    pub amount: i32,
    pub daily_cap: Option<i32>,
    pub enabled: bool,
}

async fn load_xp(conn: &mut PgConnection) -> AppResult<Vec<XpConfigItem>> {
    Ok(
        sqlx::query_as("SELECT event, amount, daily_cap, enabled FROM xp_config ORDER BY event")
            .fetch_all(conn)
            .await?,
    )
}

#[utoipa::path(get, path = "/api/v1/admin/xp-config", tag = "admin", responses((status = 200, body = [XpConfigItem])))]
async fn admin_get_xp_config(
    State(state): State<AppState>,
    _a: AdminUser,
) -> AppResult<Json<Vec<XpConfigItem>>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(load_xp(&mut conn).await?))
}

/// Upserts the listed events; events not listed are unchanged.
#[utoipa::path(put, path = "/api/v1/admin/xp-config", tag = "admin", request_body = [XpConfigItem],
    responses((status = 200, body = [XpConfigItem]), (status = 422, body = ErrorBody)))]
async fn admin_put_xp_config(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(items): JsonBody<Vec<XpConfigItem>>,
) -> AppResult<Json<Vec<XpConfigItem>>> {
    let mut e = FieldErrors::new();
    for (i, it) in items.iter().enumerate() {
        e.check(
            XP_EVENTS.contains(&it.event.as_str()),
            &format!("{i}.event"),
            "Unknown XP event.",
        );
        e.check(
            (0..=100_000).contains(&it.amount),
            &format!("{i}.amount"),
            "Amount must be 0 to 100000.",
        );
        e.check(
            it.daily_cap.is_none_or(|c| c >= 0),
            &format!("{i}.daily_cap"),
            "Daily cap must be 0 or more.",
        );
    }
    e.finish()?;
    let mut tx = state.db.begin().await?;
    let before = load_xp(&mut tx).await?;
    for it in &items {
        sqlx::query(
            "INSERT INTO xp_config (event, amount, daily_cap, enabled, updated_at) VALUES ($1, $2, $3, $4, now())
             ON CONFLICT (event) DO UPDATE SET amount = EXCLUDED.amount, daily_cap = EXCLUDED.daily_cap,
                 enabled = EXCLUDED.enabled, updated_at = now()",
        )
        .bind(&it.event)
        .bind(it.amount)
        .bind(it.daily_cap)
        .bind(it.enabled)
        .execute(&mut *tx)
        .await?;
    }
    let after = load_xp(&mut tx).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "xp_config.update", "xp_config")
            .before(&before)
            .after(&after),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

// ------------------------------------------------------------------ levels

/// XP for level n→n+1 = round(base_xp × (1 + growth_pct/100)^(n−1)).
#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct LevelConfig {
    pub base_xp: i32,
    pub growth_pct: f64,
}

async fn load_levels(conn: &mut PgConnection) -> AppResult<LevelConfig> {
    Ok(sqlx::query_as::<_, LevelConfig>(
        "SELECT base_xp, growth_pct FROM level_config WHERE id = 1",
    )
    .fetch_optional(conn)
    .await?
    .unwrap_or(LevelConfig {
        base_xp: 100,
        growth_pct: 15.0,
    }))
}

#[utoipa::path(get, path = "/api/v1/admin/levels", tag = "admin", responses((status = 200, body = LevelConfig)))]
async fn admin_get_levels(
    State(state): State<AppState>,
    _a: AdminUser,
) -> AppResult<Json<LevelConfig>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(load_levels(&mut conn).await?))
}

#[utoipa::path(put, path = "/api/v1/admin/levels", tag = "admin", request_body = LevelConfig,
    responses((status = 200, body = LevelConfig), (status = 422, body = ErrorBody)))]
async fn admin_put_levels(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(b): JsonBody<LevelConfig>,
) -> AppResult<Json<LevelConfig>> {
    let mut e = FieldErrors::new();
    e.check(
        (1..=1_000_000).contains(&b.base_xp),
        "base_xp",
        "Base XP must be 1 to 1000000.",
    );
    e.check(
        b.growth_pct.is_finite() && (0.0..=500.0).contains(&b.growth_pct),
        "growth_pct",
        "Growth must be 0 to 500%.",
    );
    e.finish()?;
    let mut tx = state.db.begin().await?;
    let before = load_levels(&mut tx).await?;
    sqlx::query(
        "INSERT INTO level_config (id, base_xp, growth_pct, updated_at) VALUES (1, $1, $2, now())
         ON CONFLICT (id) DO UPDATE SET base_xp = EXCLUDED.base_xp, growth_pct = EXCLUDED.growth_pct, updated_at = now()",
    )
    .bind(b.base_xp)
    .bind(b.growth_pct)
    .execute(&mut *tx)
    .await?;
    let after = load_levels(&mut tx).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "levels.update", "level_config")
            .entity(1)
            .before(&before)
            .after(&after),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

// ------------------------------------------------------------------ ranks

#[derive(Debug, Clone, Serialize, Deserialize, FromRow, ToSchema)]
pub struct RankItem {
    pub name: String,
    pub min_xp: i32,
}

async fn load_ranks(conn: &mut PgConnection) -> AppResult<Vec<RankItem>> {
    Ok(
        sqlx::query_as("SELECT name, min_xp FROM ranks ORDER BY min_xp")
            .fetch_all(conn)
            .await?,
    )
}

#[utoipa::path(get, path = "/api/v1/admin/ranks", tag = "admin", responses((status = 200, body = [RankItem])))]
async fn admin_get_ranks(
    State(state): State<AppState>,
    _a: AdminUser,
) -> AppResult<Json<Vec<RankItem>>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(load_ranks(&mut conn).await?))
}

/// Replaces the whole rank ladder. Must include a rank with `min_xp` 0; names and thresholds are unique.
#[utoipa::path(put, path = "/api/v1/admin/ranks", tag = "admin", request_body = [RankItem],
    responses((status = 200, body = [RankItem]), (status = 422, body = ErrorBody)))]
async fn admin_put_ranks(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(items): JsonBody<Vec<RankItem>>,
) -> AppResult<Json<Vec<RankItem>>> {
    let mut e = FieldErrors::new();
    e.check(!items.is_empty(), "ranks", "Add at least one rank.");
    e.check(
        items.iter().any(|r| r.min_xp == 0),
        "ranks",
        "One rank must start at 0 XP.",
    );
    let mut names = std::collections::HashSet::new();
    let mut mins = std::collections::HashSet::new();
    for (i, r) in items.iter().enumerate() {
        e.check(
            (1..=60).contains(&r.name.trim().chars().count()),
            &format!("{i}.name"),
            "Enter a name of 1 to 60 characters.",
        );
        e.check(
            r.min_xp >= 0,
            &format!("{i}.min_xp"),
            "Minimum XP must be 0 or more.",
        );
        e.check(
            names.insert(r.name.trim().to_lowercase()),
            &format!("{i}.name"),
            "Rank names must be unique.",
        );
        e.check(
            mins.insert(r.min_xp),
            &format!("{i}.min_xp"),
            "Thresholds must be unique.",
        );
    }
    e.finish()?;
    let mut tx = state.db.begin().await?;
    let before = load_ranks(&mut tx).await?;
    sqlx::query("DELETE FROM ranks").execute(&mut *tx).await?;
    for r in &items {
        sqlx::query("INSERT INTO ranks (id, name, min_xp) VALUES ($1, $2, $3)")
            .bind(Uuid::now_v7())
            .bind(r.name.trim())
            .bind(r.min_xp)
            .execute(&mut *tx)
            .await?;
    }
    let after = load_ranks(&mut tx).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "ranks.replace", "ranks")
            .before(&before)
            .after(&after),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

// ------------------------------------------------------------------ goals

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct GoalDto {
    pub id: Uuid,
    pub title: String,
    /// `daily` | `weekly`
    pub period: String,
    /// goal_kind enum
    pub kind: String,
    pub target: i32,
    pub xp: i32,
    pub active: bool,
    pub sort_order: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct GoalBody {
    pub title: Option<String>,
    pub period: Option<String>,
    pub kind: Option<String>,
    pub target: Option<i32>,
    pub xp: Option<i32>,
    pub active: Option<bool>,
    pub sort_order: Option<i32>,
}

const GOAL_SELECT: &str = "SELECT id, title, period, kind, target, xp, active, sort_order, created_at, updated_at FROM goal_definitions";
const GOAL_KINDS: &[&str] = &[
    "answer_questions",
    "review_incorrect",
    "complete_practice",
    "complete_challenge",
    "complete_mock",
    "study_minutes",
];

fn check_goal(b: &GoalBody, creating: bool) -> AppResult<()> {
    let mut e = FieldErrors::new();
    match &b.title {
        Some(t) => e.check(
            (1..=120).contains(&t.trim().chars().count()),
            "title",
            "Enter a title of 1 to 120 characters.",
        ),
        None if creating => e.add("title", "Title is required."),
        None => {}
    }
    match &b.period {
        Some(p) => e.check(
            matches!(p.as_str(), "daily" | "weekly"),
            "period",
            "Period must be daily or weekly.",
        ),
        None if creating => e.add("period", "Period is required."),
        None => {}
    }
    match &b.kind {
        Some(k) => e.check(
            GOAL_KINDS.contains(&k.as_str()),
            "kind",
            "Unknown goal kind.",
        ),
        None if creating => e.add("kind", "Kind is required."),
        None => {}
    }
    match b.target {
        Some(t) => e.check(
            (1..=100_000).contains(&t),
            "target",
            "Target must be 1 to 100000.",
        ),
        None if creating => e.add("target", "Target is required."),
        None => {}
    }
    match b.xp {
        Some(x) => e.check((0..=100_000).contains(&x), "xp", "XP must be 0 to 100000."),
        None if creating => e.add("xp", "XP is required."),
        None => {}
    }
    e.finish()
}

async fn goal(conn: &mut PgConnection, id: Uuid) -> AppResult<GoalDto> {
    sqlx::query_as::<_, GoalDto>(&format!("{GOAL_SELECT} WHERE id = $1"))
        .bind(id)
        .fetch_optional(conn)
        .await?
        .ok_or(AppError::NotFound)
}

#[utoipa::path(get, path = "/api/v1/admin/goals", tag = "admin", responses((status = 200, body = [GoalDto])))]
async fn admin_list_goals(
    State(state): State<AppState>,
    _a: AdminUser,
) -> AppResult<Json<Vec<GoalDto>>> {
    Ok(Json(
        sqlx::query_as(&format!(
            "{GOAL_SELECT} ORDER BY period, sort_order, created_at"
        ))
        .fetch_all(&state.db)
        .await?,
    ))
}

#[utoipa::path(post, path = "/api/v1/admin/goals", tag = "admin", request_body = GoalBody,
    responses((status = 201, body = GoalDto), (status = 422, body = ErrorBody)))]
async fn admin_create_goal(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(b): JsonBody<GoalBody>,
) -> AppResult<(StatusCode, Json<GoalDto>)> {
    check_goal(&b, true)?;
    let id = Uuid::now_v7();
    let mut tx = state.db.begin().await?;
    sqlx::query(
        "INSERT INTO goal_definitions (id, title, period, kind, target, xp, active, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    )
    .bind(id)
    .bind(b.title.as_deref().unwrap_or_default().trim())
    .bind(b.period.as_deref())
    .bind(b.kind.as_deref())
    .bind(b.target)
    .bind(b.xp)
    .bind(b.active.unwrap_or(true))
    .bind(b.sort_order.unwrap_or(0))
    .execute(&mut *tx)
    .await?;
    let row = goal(&mut tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "goal.create", "goal")
            .entity(id)
            .after(&row),
    )
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(row)))
}

#[utoipa::path(get, path = "/api/v1/admin/goals/{id}", tag = "admin",
    responses((status = 200, body = GoalDto), (status = 404, body = ErrorBody)))]
async fn admin_get_goal(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<GoalDto>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(goal(&mut conn, id).await?))
}

#[utoipa::path(put, path = "/api/v1/admin/goals/{id}", tag = "admin", request_body = GoalBody,
    responses((status = 200, body = GoalDto), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_update_goal(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<GoalBody>,
) -> AppResult<Json<GoalDto>> {
    check_goal(&b, false)?;
    let mut tx = state.db.begin().await?;
    let before = goal(&mut tx, id).await?;
    sqlx::query(
        "UPDATE goal_definitions SET title = COALESCE($2, title), period = COALESCE($3, period), kind = COALESCE($4, kind),
                target = COALESCE($5, target), xp = COALESCE($6, xp), active = COALESCE($7, active),
                sort_order = COALESCE($8, sort_order), updated_at = now()
         WHERE id = $1",
    )
    .bind(id)
    .bind(b.title.as_deref().map(str::trim))
    .bind(b.period.as_deref())
    .bind(b.kind.as_deref())
    .bind(b.target)
    .bind(b.xp)
    .bind(b.active)
    .bind(b.sort_order)
    .execute(&mut *tx)
    .await?;
    let after = goal(&mut tx, id).await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "goal.update", "goal")
            .entity(id)
            .before(&before)
            .after(&after),
    )
    .await?;
    tx.commit().await?;
    Ok(Json(after))
}

#[utoipa::path(delete, path = "/api/v1/admin/goals/{id}", tag = "admin",
    responses((status = 204), (status = 404, body = ErrorBody)))]
async fn admin_delete_goal(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let mut tx = state.db.begin().await?;
    let before = goal(&mut tx, id).await?;
    sqlx::query("DELETE FROM goal_definitions WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    record(
        &mut tx,
        &meta,
        AuditEntry::new(admin.0.id, "goal.delete", "goal")
            .entity(id)
            .before(&before),
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

// ------------------------------------------------------------------ achievements and rewards (same shape)

/// Achievement or reward definition.
/// `criteria` = `{ "type": answers_total|attempts_completed|mock_passed|streak_days|score_at_least|total_xp|level,
///  "threshold": int, "mode"?: exam_mode }`.
#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct CriteriaItemDto {
    pub id: Uuid,
    pub code: String,
    pub name: String,
    pub description: String,
    pub requirement: String,
    #[schema(value_type = Object)]
    pub criteria: Value,
    pub active: bool,
    pub sort_order: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CriteriaBody {
    /// `^[a-z0-9_]{2,64}$`
    pub code: Option<String>,
    pub name: Option<String>,
    pub description: Option<String>,
    pub requirement: Option<String>,
    #[schema(value_type = Option<Object>)]
    pub criteria: Option<Value>,
    pub active: Option<bool>,
    pub sort_order: Option<i32>,
}

const CRITERIA_TYPES: &[&str] = &[
    "answers_total",
    "attempts_completed",
    "mock_passed",
    "streak_days",
    "score_at_least",
    "total_xp",
    "level",
];

fn check_criteria_body(b: &CriteriaBody, creating: bool) -> AppResult<()> {
    let mut e = FieldErrors::new();
    match &b.code {
        Some(c) => e.check(
            (2..=64).contains(&c.len())
                && c.chars()
                    .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '_'),
            "code",
            "Use 2 to 64 lower-case letters, digits or underscores.",
        ),
        None if creating => e.add("code", "Code is required."),
        None => {}
    }
    match &b.name {
        Some(n) => e.check(
            (1..=120).contains(&n.trim().chars().count()),
            "name",
            "Enter a name of 1 to 120 characters.",
        ),
        None if creating => e.add("name", "Name is required."),
        None => {}
    }
    match &b.criteria {
        Some(c) => {
            let ty = c.get("type").and_then(Value::as_str);
            e.check(
                c.is_object() && ty.is_some_and(|t| CRITERIA_TYPES.contains(&t)),
                "criteria",
                "Criteria must be an object with a known type.",
            );
            if let Some(t) = c.get("threshold") {
                e.check(
                    t.as_i64().is_some_and(|v| v >= 0),
                    "criteria",
                    "Threshold must be a whole number of 0 or more.",
                );
            }
            if let Some(m) = c.get("mode") {
                e.check(
                    m.as_str().is_some_and(|m| {
                        matches!(m, "practice" | "challenge" | "mock_board" | "review")
                    }),
                    "criteria",
                    "Mode must be an exam mode.",
                );
            }
        }
        None if creating => e.add("criteria", "Criteria are required."),
        None => {}
    }
    e.finish()
}

/// Table name is one of two compile-time constants, never user input.
#[derive(Clone, Copy)]
enum CriteriaTable {
    Achievements,
    Rewards,
}

impl CriteriaTable {
    fn table(self) -> &'static str {
        match self {
            CriteriaTable::Achievements => "achievements",
            CriteriaTable::Rewards => "rewards",
        }
    }
    fn entity(self) -> &'static str {
        match self {
            CriteriaTable::Achievements => "achievement",
            CriteriaTable::Rewards => "reward",
        }
    }
    fn select(self) -> String {
        format!(
            "SELECT id, code, name, description, requirement, criteria, active, sort_order, created_at, updated_at FROM {}",
            self.table()
        )
    }
}

async fn crit_one(
    conn: &mut PgConnection,
    t: CriteriaTable,
    id: Uuid,
) -> AppResult<CriteriaItemDto> {
    sqlx::query_as::<_, CriteriaItemDto>(&format!("{} WHERE id = $1", t.select()))
        .bind(id)
        .fetch_optional(conn)
        .await?
        .ok_or(AppError::NotFound)
}

async fn crit_list(state: &AppState, t: CriteriaTable) -> AppResult<Vec<CriteriaItemDto>> {
    Ok(
        sqlx::query_as(&format!("{} ORDER BY sort_order, created_at", t.select()))
            .fetch_all(&state.db)
            .await?,
    )
}

async fn crit_create(
    state: &AppState,
    admin: &AdminUser,
    meta: &ClientMeta,
    t: CriteriaTable,
    b: CriteriaBody,
) -> AppResult<CriteriaItemDto> {
    check_criteria_body(&b, true)?;
    let id = Uuid::now_v7();
    let mut tx = state.db.begin().await?;
    sqlx::query(&format!(
        "INSERT INTO {} (id, code, name, description, requirement, criteria, active, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        t.table()
    ))
    .bind(id)
    .bind(b.code.as_deref())
    .bind(b.name.as_deref().map(str::trim))
    .bind(b.description.as_deref().unwrap_or_default())
    .bind(b.requirement.as_deref().unwrap_or_default())
    .bind(&b.criteria)
    .bind(b.active.unwrap_or(true))
    .bind(b.sort_order.unwrap_or(0))
    .execute(&mut *tx)
    .await?;
    let row = crit_one(&mut tx, t, id).await?;
    let action = format!("{}.create", t.entity());
    record(
        &mut tx,
        meta,
        AuditEntry::new(admin.0.id, &action, t.entity())
            .entity(id)
            .after(&row),
    )
    .await?;
    tx.commit().await?;
    Ok(row)
}

async fn crit_update(
    state: &AppState,
    admin: &AdminUser,
    meta: &ClientMeta,
    t: CriteriaTable,
    id: Uuid,
    b: CriteriaBody,
) -> AppResult<CriteriaItemDto> {
    check_criteria_body(&b, false)?;
    let mut tx = state.db.begin().await?;
    let before = crit_one(&mut tx, t, id).await?;
    sqlx::query(&format!(
        "UPDATE {} SET code = COALESCE($2, code), name = COALESCE($3, name), description = COALESCE($4, description),
                requirement = COALESCE($5, requirement), criteria = COALESCE($6, criteria), active = COALESCE($7, active),
                sort_order = COALESCE($8, sort_order), updated_at = now()
         WHERE id = $1",
        t.table()
    ))
    .bind(id)
    .bind(b.code.as_deref())
    .bind(b.name.as_deref().map(str::trim))
    .bind(b.description.as_deref())
    .bind(b.requirement.as_deref())
    .bind(&b.criteria)
    .bind(b.active)
    .bind(b.sort_order)
    .execute(&mut *tx)
    .await?;
    let after = crit_one(&mut tx, t, id).await?;
    let action = format!("{}.update", t.entity());
    record(
        &mut tx,
        meta,
        AuditEntry::new(admin.0.id, &action, t.entity())
            .entity(id)
            .before(&before)
            .after(&after),
    )
    .await?;
    tx.commit().await?;
    Ok(after)
}

async fn crit_delete(
    state: &AppState,
    admin: &AdminUser,
    meta: &ClientMeta,
    t: CriteriaTable,
    id: Uuid,
) -> AppResult<()> {
    let mut tx = state.db.begin().await?;
    let before = crit_one(&mut tx, t, id).await?;
    sqlx::query(&format!("DELETE FROM {} WHERE id = $1", t.table()))
        .bind(id)
        .execute(&mut *tx)
        .await?;
    let action = format!("{}.delete", t.entity());
    record(
        &mut tx,
        meta,
        AuditEntry::new(admin.0.id, &action, t.entity())
            .entity(id)
            .before(&before),
    )
    .await?;
    tx.commit().await?;
    Ok(())
}

#[utoipa::path(get, path = "/api/v1/admin/achievements", tag = "admin", responses((status = 200, body = [CriteriaItemDto])))]
async fn admin_list_achievements(
    State(state): State<AppState>,
    _a: AdminUser,
) -> AppResult<Json<Vec<CriteriaItemDto>>> {
    Ok(Json(crit_list(&state, CriteriaTable::Achievements).await?))
}

#[utoipa::path(post, path = "/api/v1/admin/achievements", tag = "admin", request_body = CriteriaBody,
    responses((status = 201, body = CriteriaItemDto), (status = 409, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_create_achievement(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(b): JsonBody<CriteriaBody>,
) -> AppResult<(StatusCode, Json<CriteriaItemDto>)> {
    Ok((
        StatusCode::CREATED,
        Json(crit_create(&state, &admin, &meta, CriteriaTable::Achievements, b).await?),
    ))
}

#[utoipa::path(get, path = "/api/v1/admin/achievements/{id}", tag = "admin",
    responses((status = 200, body = CriteriaItemDto), (status = 404, body = ErrorBody)))]
async fn admin_get_achievement(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<CriteriaItemDto>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(
        crit_one(&mut conn, CriteriaTable::Achievements, id).await?,
    ))
}

#[utoipa::path(put, path = "/api/v1/admin/achievements/{id}", tag = "admin", request_body = CriteriaBody,
    responses((status = 200, body = CriteriaItemDto), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_update_achievement(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<CriteriaBody>,
) -> AppResult<Json<CriteriaItemDto>> {
    Ok(Json(
        crit_update(&state, &admin, &meta, CriteriaTable::Achievements, id, b).await?,
    ))
}

#[utoipa::path(delete, path = "/api/v1/admin/achievements/{id}", tag = "admin",
    responses((status = 204), (status = 404, body = ErrorBody)))]
async fn admin_delete_achievement(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    crit_delete(&state, &admin, &meta, CriteriaTable::Achievements, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(get, path = "/api/v1/admin/rewards", tag = "admin", responses((status = 200, body = [CriteriaItemDto])))]
async fn admin_list_rewards(
    State(state): State<AppState>,
    _a: AdminUser,
) -> AppResult<Json<Vec<CriteriaItemDto>>> {
    Ok(Json(crit_list(&state, CriteriaTable::Rewards).await?))
}

#[utoipa::path(post, path = "/api/v1/admin/rewards", tag = "admin", request_body = CriteriaBody,
    responses((status = 201, body = CriteriaItemDto), (status = 409, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_create_reward(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    JsonBody(b): JsonBody<CriteriaBody>,
) -> AppResult<(StatusCode, Json<CriteriaItemDto>)> {
    Ok((
        StatusCode::CREATED,
        Json(crit_create(&state, &admin, &meta, CriteriaTable::Rewards, b).await?),
    ))
}

#[utoipa::path(get, path = "/api/v1/admin/rewards/{id}", tag = "admin",
    responses((status = 200, body = CriteriaItemDto), (status = 404, body = ErrorBody)))]
async fn admin_get_reward(
    State(state): State<AppState>,
    _a: AdminUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<CriteriaItemDto>> {
    let mut conn = state.db.acquire().await?;
    Ok(Json(crit_one(&mut conn, CriteriaTable::Rewards, id).await?))
}

#[utoipa::path(put, path = "/api/v1/admin/rewards/{id}", tag = "admin", request_body = CriteriaBody,
    responses((status = 200, body = CriteriaItemDto), (status = 404, body = ErrorBody), (status = 422, body = ErrorBody)))]
async fn admin_update_reward(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
    JsonBody(b): JsonBody<CriteriaBody>,
) -> AppResult<Json<CriteriaItemDto>> {
    Ok(Json(
        crit_update(&state, &admin, &meta, CriteriaTable::Rewards, id, b).await?,
    ))
}

#[utoipa::path(delete, path = "/api/v1/admin/rewards/{id}", tag = "admin",
    responses((status = 204), (status = 404, body = ErrorBody)))]
async fn admin_delete_reward(
    State(state): State<AppState>,
    admin: AdminUser,
    meta: ClientMeta,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    crit_delete(&state, &admin, &meta, CriteriaTable::Rewards, id).await?;
    Ok(StatusCode::NO_CONTENT)
}
