use laravel::{Application, config::cors::Allowed, foundation::ApplicationBuilder};

use crate::routes;

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_config(|config, env| {
            let origins = env
                .get::<String>("CORS_ALLOWED_ORIGINS")
                .unwrap_or_else(|| "http://localhost:3000,http://127.0.0.1:3000".to_owned());
            config.cors.origins = Allowed::only(
                origins
                    .split(',')
                    .map(str::trim)
                    .filter(|origin| !origin.is_empty()),
            );
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .health("/up");
        })
}
