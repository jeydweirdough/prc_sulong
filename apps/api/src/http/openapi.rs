use axum::Json;
use utoipa::OpenApi;

use crate::error::ErrorBody;

#[derive(OpenApi)]
#[openapi(
    info(
        title = "Sulong API",
        version = "1.0.0",
        description = "Sulong LET preparation API (contract v1). Errors use { error: { code, message, fields? } }. \
                       Unsafe methods require the X-CSRF-Token header matching the sulong_csrf cookie."
    ),
    components(schemas(ErrorBody))
)]
struct BaseDoc;

pub fn spec() -> utoipa::openapi::OpenApi {
    let mut doc = BaseDoc::openapi();
    for part in [
        crate::auth::routes::Doc::openapi(),
        crate::users::routes::Doc::openapi(),
        crate::catalog::routes::Doc::openapi(),
        crate::exams::routes::Doc::openapi(),
        crate::attempts::routes::Doc::openapi(),
        crate::gamification::routes::Doc::openapi(),
        crate::learning::routes::Doc::openapi(),
        crate::analytics::routes::Doc::openapi(),
        crate::notifications::routes::Doc::openapi(),
        crate::sync::routes::Doc::openapi(),
        crate::analytics::admin::Doc::openapi(),
        crate::analytics::reports::Doc::openapi(),
        crate::users::admin::Doc::openapi(),
        crate::catalog::admin::Doc::openapi(),
        crate::questions::routes::Doc::openapi(),
        crate::exams::admin::Doc::openapi(),
        crate::attempts::admin::Doc::openapi(),
        crate::gamification::admin::Doc::openapi(),
        crate::notifications::admin::Doc::openapi(),
        crate::audit::routes::Doc::openapi(),
        crate::settings::routes::Doc::openapi(),
    ] {
        doc.merge(part);
    }
    doc
}

pub async fn serve() -> Json<utoipa::openapi::OpenApi> {
    Json(spec())
}
