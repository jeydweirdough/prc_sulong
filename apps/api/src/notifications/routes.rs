use axum::{
    extract::State,
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use utoipa::OpenApi;
use uuid::Uuid;

use super::repo::{self, AnnouncementDto, NotificationDto};
use crate::{
    error::{AppError, AppResult},
    http::{
        extract::{CurrentUser, Path, Query},
        pagination::{Page, PageParams},
    },
    state::AppState,
};

#[derive(OpenApi)]
#[openapi(
    paths(list_notifications, mark_read, announcements),
    components(schemas(NotificationDto, AnnouncementDto))
)]
pub struct Doc;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/me/notifications", get(list_notifications))
        .route("/me/notifications/{id}/read", post(mark_read))
        .route("/announcements", get(announcements))
}

#[utoipa::path(get, path = "/api/v1/me/notifications", tag = "learner", params(PageParams),
    responses((status = 200, body = Page<NotificationDto>)))]
async fn list_notifications(
    State(state): State<AppState>,
    user: CurrentUser,
    Query(p): Query<PageParams>,
) -> AppResult<Json<Page<NotificationDto>>> {
    let rows = repo::list(&state.db, user.id, p.cursor_parts()?, p.limit()).await?;
    Ok(Json(p.page(rows, |n| (n.created_at, n.id))))
}

#[utoipa::path(post, path = "/api/v1/me/notifications/{id}/read", tag = "learner", responses((status = 204)))]
async fn mark_read(
    State(state): State<AppState>,
    user: CurrentUser,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    if repo::mark_read(&state.db, user.id, id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(AppError::NotFound)
    }
}

#[utoipa::path(get, path = "/api/v1/announcements", tag = "learner", responses((status = 200, body = [AnnouncementDto])))]
async fn announcements(
    State(state): State<AppState>,
    _user: CurrentUser,
) -> AppResult<Json<Vec<AnnouncementDto>>> {
    Ok(Json(repo::published_announcements(&state.db).await?))
}
