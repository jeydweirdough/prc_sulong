use axum::{extract::State, routing::get, Json, Router};
use serde::Serialize;
use sqlx::{FromRow, PgExecutor};
use utoipa::{OpenApi, ToSchema};
use uuid::Uuid;

use crate::{error::AppResult, http::extract::CurrentUser, state::AppState};

#[derive(OpenApi)]
#[openapi(paths(specializations), components(schemas(IdName)))]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new().route("/catalog/specializations", get(specializations))
}

#[derive(Debug, Clone, Serialize, FromRow, ToSchema)]
pub struct IdName {
    pub id: Uuid,
    pub name: String,
}

pub async fn specialization_exists<'e>(db: impl PgExecutor<'e>, id: Uuid) -> AppResult<bool> {
    let row: (bool,) = sqlx::query_as(
        "SELECT EXISTS (SELECT 1 FROM subjects WHERE id = $1 AND kind = 'specialization' AND status = 'published')",
    )
    .bind(id)
    .fetch_one(db)
    .await?;
    Ok(row.0)
}

#[utoipa::path(get, path = "/api/v1/catalog/specializations", tag = "learner", responses((status = 200, body = [IdName])))]
async fn specializations(
    State(state): State<AppState>,
    _user: CurrentUser,
) -> AppResult<Json<Vec<IdName>>> {
    Ok(Json(
        sqlx::query_as(
            "SELECT id, name FROM subjects WHERE kind = 'specialization' AND status = 'published' ORDER BY sort_order, name",
        )
        .fetch_all(&state.db)
        .await?,
    ))
}
