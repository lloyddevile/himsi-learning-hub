use axum::{
    body::Body,
    http::{header, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
};
use laravel::prelude::*;

pub fn routes(route: &mut Router) {
    route.get("/", index);
    route.get("/admin", admin);
    route.get("/pages/index.html", index);
    route.get("/pages/admin/index.html", admin);
    route.fallback(static_asset);
}

async fn index() -> Response {
    serve_file("pages/index.html", "text/html; charset=utf-8").await
}

async fn admin() -> Response {
    serve_file("pages/admin/index.html", "text/html; charset=utf-8").await
}

async fn static_asset(request: Request) -> Response {
    let (path, content_type) = match request.path() {
        "/css/admin.css" => ("css/admin.css", "text/css; charset=utf-8"),
        "/css/styles.css" => ("css/styles.css", "text/css; charset=utf-8"),
        "/css/tailwind.generated.css" => {
            ("css/tailwind.generated.css", "text/css; charset=utf-8")
        }
        "/js/config.js" => ("js/config.js", "text/javascript; charset=utf-8"),
        "/js/admin.js" => ("js/admin.js", "text/javascript; charset=utf-8"),
        "/js/app.js" => ("js/app.js", "text/javascript; charset=utf-8"),
        _ => return StatusCode::NOT_FOUND.into_response(),
    };

    serve_file(path, content_type).await
}

async fn serve_file(path: &str, content_type: &'static str) -> Response {
    let base_path = std::env::var_os("APP_BASE_PATH").unwrap_or_else(|| ".".into());
    let path = std::path::PathBuf::from(base_path).join(path);

    match tokio::fs::read(path).await {
        Ok(contents) => {
            let mut response = Response::new(Body::from(contents));
            response.headers_mut().insert(
                header::CONTENT_TYPE,
                HeaderValue::from_static(content_type),
            );
            response
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            StatusCode::NOT_FOUND.into_response()
        }
        Err(error) => {
            tracing::error!(%error, "Could not read frontend asset");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}
