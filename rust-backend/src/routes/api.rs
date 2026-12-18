use std::time::{SystemTime, UNIX_EPOCH};

use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation, decode, encode};
use laravel::http::UploadedFile;
use laravel::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

pub fn routes(route: &mut Router) {
    route.get("/health", health);
    route.post("/auth/login", login);
    route.get("/menus", public_menus);
    route.get("/menus/{number}", public_menu);
    route.get("/admin/menus", admin_menus);
    route.get("/admin/users", admin_users);
    route.post("/admin/users", create_user);
    route.put("/admin/users/{id}", update_user);
    route.delete("/admin/users/{id}", delete_user);
    route.post("/admin/menus", create_menu);
    route.put("/admin/menus/{id}", update_menu);
    route.delete("/admin/menus/{id}", delete_menu);
    route.post("/admin/menus/{menu_id}/items", create_card);
    route.post("/admin/menus/{menu_id}/schedules", create_schedule);
    route.post("/admin/menus/{menu_id}/media", create_media);
    route.put("/admin/items/{id}", update_card);
    route.put("/admin/schedules/{id}", update_schedule);
    route.put("/admin/media/{id}", update_media);
    route.delete("/admin/items/{id}", delete_card);
    route.delete("/admin/schedules/{id}", delete_schedule);
    route.delete("/admin/media/{id}", delete_media);
    route.get("/admin/trash", list_trash);
    route.post("/admin/trash/{id}/restore", restore_trash);
    route.delete("/admin/trash/{id}", delete_trash);
    route.put("/admin/reorder/{entity}", reorder);
    route.post("/admin/bulk-import", bulk_import);
    route.post("/admin/media/upload", upload_media);
    route.delete("/admin/media/upload", delete_uploaded_media);
    route.get("/admin/activity", activity);
    route.get("/admin/export", export_backup);
    route.post("/admin/import", import_backup);
    route.get("/search", search);
}

#[derive(Debug)]
struct ApiError {
    status: StatusCode,
    message: String,
}

impl ApiError {
    fn new(status: StatusCode, message: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
        }
    }

    fn bad_request(message: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, message)
    }

    fn unauthorized(message: impl Into<String>) -> Self {
        Self::new(StatusCode::UNAUTHORIZED, message)
    }
}

impl From<laravel::Error> for ApiError {
    fn from(error: laravel::Error) -> Self {
        tracing::error!(%error, "Request failed");
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Terjadi kesalahan pada server",
        )
    }
}

impl From<serde_json::Error> for ApiError {
    fn from(error: serde_json::Error) -> Self {
        tracing::error!(%error, "Could not serialize API response");
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Terjadi kesalahan pada server",
        )
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        Response::new(Json(json!({ "error": self.message }))).with_status(self.status)
    }
}

#[derive(Debug, Deserialize, Serialize)]
struct Claims {
    sub: i64,
    username: String,
    role: String,
    exp: usize,
}

#[derive(Debug, laravel::db::FromRow)]
struct UserRecord {
    id: i64,
    username: String,
    password_hash: String,
    role: String,
    active: bool,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct MenuRecord {
    id: i64,
    number: i32,
    name: String,
    chinese: String,
    #[db(json)]
    lines: Vec<i32>,
    #[serde(rename = "cardLayout")]
    card_layout: String,
    judgment: String,
    image: String,
    icon: String,
    published: bool,
    #[serde(rename = "isDraft")]
    is_draft: bool,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct CardRecord {
    id: i64,
    title: String,
    url: String,
    sort_order: i32,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct ScheduleRecord {
    id: i64,
    day: String,
    topic: String,
    time: String,
    duration: String,
    sort_order: i32,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct MediaRecord {
    id: i64,
    src: String,
    caption: String,
    date: String,
    sort_order: i32,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct SearchMenuRecord {
    id: i64,
    number: i32,
    name: String,
    icon: String,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct SearchCardRecord {
    id: i64,
    menu_id: i64,
    title: String,
    url: String,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct SearchScheduleRecord {
    id: i64,
    menu_id: i64,
    day: String,
    topic: String,
    time: String,
    duration: String,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct SearchMediaRecord {
    id: i64,
    menu_id: i64,
    src: String,
    caption: String,
    date: String,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct AdminUserRecord {
    id: i64,
    username: String,
    role: String,
    active: bool,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct TrashRecord {
    id: i64,
    entity: String,
    entity_id: String,
    #[db(json)]
    payload: Value,
    deleted_at: String,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct ActivityRecord {
    id: i64,
    user_id: Option<i64>,
    username: String,
    action: String,
    entity: String,
    entity_id: String,
    #[db(json)]
    details: Value,
    created_at: String,
}

#[derive(Debug, laravel::db::FromRow)]
struct IdRecord {
    id: i64,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct CardWithMenuRecord {
    id: i64,
    menu_id: i64,
    menu_number: i32,
    title: String,
    url: String,
    sort_order: i32,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct ScheduleWithMenuRecord {
    id: i64,
    menu_id: i64,
    menu_number: i32,
    day: String,
    topic: String,
    time: String,
    duration: String,
    sort_order: i32,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct MediaWithMenuRecord {
    id: i64,
    menu_id: i64,
    menu_number: i32,
    src: String,
    caption: String,
    date: String,
    sort_order: i32,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct BackupMenuRecord {
    id: i64,
    number: i32,
    name: String,
    chinese: String,
    #[db(json)]
    lines: Vec<i32>,
    card_layout: String,
    judgment: String,
    image: String,
    icon: String,
    published: bool,
    is_draft: bool,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct BackupCardRecord {
    menu_id: i64,
    menu_number: i32,
    title: String,
    url: String,
    sort_order: i32,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct BackupScheduleRecord {
    menu_id: i64,
    menu_number: i32,
    day: String,
    topic: String,
    time: String,
    duration: String,
    sort_order: i32,
}

#[derive(Debug, Serialize, laravel::db::FromRow)]
struct BackupMediaRecord {
    menu_id: i64,
    menu_number: i32,
    src: String,
    caption: String,
    date: String,
    sort_order: i32,
}

#[derive(Debug, laravel::db::FromRow)]
struct MenuLookupRecord {
    id: i64,
    card_layout: String,
}

#[derive(Debug, Deserialize, laravel::validation::Validate)]
#[validate(anyone)]
struct MediaUploadForm {
    #[validate(required, max_kilobytes(5120))]
    photo: UploadedFile,
}

#[laravel::query]
struct SearchParams {
    #[default]
    q: String,
}

fn jwt_secret() -> Result<String, ApiError> {
    std::env::var("JWT_SECRET")
        .ok()
        .filter(|secret| secret.trim().len() >= 32)
        .ok_or_else(|| {
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "JWT_SECRET harus diatur dengan nilai acak minimal 32 karakter",
            )
        })
}

async fn require_auth(request: &Request) -> Result<Claims, ApiError> {
    let token = request
        .bearer_token()
        .ok_or_else(|| ApiError::unauthorized("Token diperlukan"))?;
    let secret = jwt_secret()?;
    let mut claims = decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|_| ApiError::unauthorized("Token tidak valid atau kedaluwarsa"))?;
    let user = laravel::db::query!(
        "SELECT id, username, role, active FROM users WHERE id = {claims.sub}"
    )
    .select_one_as::<AdminUserRecord>()
    .await?
    .filter(|user| user.active)
    .ok_or_else(|| ApiError::unauthorized("Akun tidak aktif atau tidak ditemukan"))?;
    claims.username = user.username;
    claims.role = user.role;
    Ok(claims)
}

async fn require_super_admin(request: &Request) -> Result<Claims, ApiError> {
    let claims = require_auth(request).await?;
    if claims.role != "super_admin" {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "Akses super admin diperlukan",
        ));
    }
    Ok(claims)
}

fn required_string(body: &Value, key: &str) -> Option<String> {
    body.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
}

fn required_password(body: &Value, key: &str) -> Option<String> {
    body.get(key)
        .and_then(Value::as_str)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
}

fn optional_string(body: &Value, key: &str, fallback: &str) -> String {
    body.get(key)
        .and_then(Value::as_str)
        .unwrap_or(fallback)
        .to_owned()
}

fn optional_bool(body: &Value, key: &str, fallback: bool) -> bool {
    body.get(key).and_then(Value::as_bool).unwrap_or(fallback)
}

fn optional_i32(body: &Value, key: &str, fallback: i32) -> i32 {
    body.get(key)
        .and_then(Value::as_i64)
        .and_then(|value| i32::try_from(value).ok())
        .unwrap_or(fallback)
}

fn required_lines(body: &Value) -> Result<Vec<i32>, ApiError> {
    let lines = body
        .get("lines")
        .and_then(Value::as_array)
        .ok_or_else(|| ApiError::bad_request("lines harus berupa array"))?;
    let lines = lines
        .iter()
        .map(|line| {
            line.as_i64()
                .and_then(|value| i32::try_from(value).ok())
                .filter(|value| *value == 0 || *value == 1)
                .ok_or_else(|| ApiError::bad_request("Pola simbol menu tidak valid"))
        })
        .collect::<Result<Vec<_>, _>>()?;
    if lines.is_empty() {
        return Err(ApiError::bad_request("lines wajib diisi"));
    }
    Ok(lines)
}

async fn write_audit(
    claims: &Claims,
    action: &str,
    entity: &str,
    entity_id: &str,
    details: Value,
) -> Result<(), ApiError> {
    let user_id = claims.sub;
    let username = claims.username.as_str();
    let details = details.to_string();
    laravel::db::query!(
        "INSERT INTO activity_logs(user_id, username, action, entity, entity_id, details)
         VALUES ({user_id}, {username}, {action}, {entity}, {entity_id}, ({details})::jsonb)"
    )
    .insert()
    .await?;
    Ok(())
}

async fn write_audit_tx(
    tx: &mut laravel::db::Transaction<'_>,
    claims: &Claims,
    action: &str,
    entity: &str,
    entity_id: &str,
    details: Value,
) -> laravel::Result<()> {
    let user_id = claims.sub;
    let username = claims.username.as_str();
    let details = details.to_string();
    laravel::db::query!(
        tx,
        "INSERT INTO activity_logs(user_id, username, action, entity, entity_id, details)
         VALUES ({user_id}, {username}, {action}, {entity}, {entity_id}, ({details})::jsonb)"
    )
    .insert()
    .await?;
    Ok(())
}

async fn insert_trash_tx(
    tx: &mut laravel::db::Transaction<'_>,
    entity: &str,
    entity_id: &str,
    payload: &Value,
) -> laravel::Result<i64> {
    let payload = payload.to_string();
    let entry = laravel::db::query!(
        tx,
        "INSERT INTO admin_trash(entity, entity_id, payload)
         VALUES ({entity}, {entity_id}, ({payload})::jsonb) RETURNING id"
    )
    .select_one_as::<IdRecord>()
    .await?
    .or_abort(500)?;
    Ok(entry.id)
}

async fn health() -> Result<Json<Value>, ApiError> {
    let result = laravel::db::query!("SELECT 1")
        .scalar::<i64>()
        .await?;
    if result != Some(1) {
        return Err(ApiError::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "Database tidak tersedia",
        ));
    }

    Ok(Json(json!({
        "status": "ok",
        "database": "supabase-postgresql"
    })))
}

async fn ensure_initial_admin() -> Result<(), ApiError> {
    let user_count = laravel::db::query!("SELECT COUNT(*)")
        .scalar::<i64>()
        .await?;
    if user_count != Some(0) {
        return Ok(());
    }

    let username = std::env::var("ADMIN_USERNAME").unwrap_or_else(|_| "admin".to_owned());
    let username = username.trim().to_owned();
    let password = std::env::var("ADMIN_PASSWORD")
        .ok()
        .filter(|password| password.chars().count() >= 12)
        .ok_or_else(|| {
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "ADMIN_PASSWORD minimal 12 karakter untuk membuat admin pertama",
            )
        })?;
    if username.is_empty() {
        return Err(ApiError::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "ADMIN_USERNAME tidak boleh kosong",
        ));
    }

    let password_hash = hash_password(password).await?;
    laravel::db::query!(
        "INSERT INTO users(username, password_hash, role, active)
         SELECT {username}, {password_hash}, 'super_admin', true
         WHERE NOT EXISTS (SELECT 1 FROM users)
         ON CONFLICT (username) DO NOTHING"
    )
    .insert()
    .await?;
    Ok(())
}

async fn login(Json(body): Json<Value>) -> Result<Json<Value>, ApiError> {
    let username = body
        .get("username")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_owned();
    let password = body
        .get("password")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned();
    if username.is_empty() || password.is_empty() {
        return Err(ApiError::bad_request("Username dan password wajib diisi"));
    }

    ensure_initial_admin().await?;

    let user = laravel::db::query!(
        "SELECT id, username, password_hash, role, active FROM users WHERE username = {username}"
    )
    .select_one_as::<UserRecord>()
    .await?;

    let Some(user) = user.filter(|user| user.active) else {
        return Err(ApiError::unauthorized(
            "Username atau password salah atau akun dinonaktifkan",
        ));
    };
    let hash = user.password_hash.clone();
    let password_matches = tokio::task::spawn_blocking(move || bcrypt::verify(password, &hash))
        .await
        .map_err(|error| {
            tracing::error!(%error, "Password verification task failed");
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Terjadi kesalahan pada server",
            )
        })?
        .map_err(|error| {
            tracing::error!(%error, "Stored password hash is invalid");
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Terjadi kesalahan pada server",
            )
        })?;
    if !password_matches {
        return Err(ApiError::unauthorized(
            "Username atau password salah atau akun dinonaktifkan",
        ));
    }

    let exp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| {
            tracing::error!(%error, "System clock is before UNIX epoch");
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Terjadi kesalahan pada server",
            )
        })?
        .as_secs() as usize
        + 8 * 60 * 60;
    let secret = jwt_secret()?;
    let token = encode(
        &Header::default(),
        &Claims {
            sub: user.id,
            username: user.username.clone(),
            role: user.role.clone(),
            exp,
        },
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|error| {
        tracing::error!(%error, "Could not create login token");
        ApiError::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Terjadi kesalahan pada server",
        )
    })?;

    Ok(Json(json!({
        "token": token,
        "user": {
            "id": user.id,
            "username": user.username,
            "role": user.role
        }
    })))
}

async fn admin_users(request: Request) -> Result<Json<Value>, ApiError> {
    let _claims = require_super_admin(&request).await?;
    let users = laravel::db::query!(
        "SELECT id, username, role, active FROM users ORDER BY id"
    )
    .select_as::<AdminUserRecord>()
    .await?;
    Ok(Json(serde_json::to_value(users)?))
}

async fn hash_password(password: String) -> Result<String, ApiError> {
    tokio::task::spawn_blocking(move || bcrypt::hash(password, 12))
        .await
        .map_err(|error| {
            tracing::error!(%error, "Password hashing task failed");
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Terjadi kesalahan pada server",
            )
        })?
        .map_err(|error| {
            tracing::error!(%error, "Password hashing failed");
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Terjadi kesalahan pada server",
            )
        })
}

async fn create_user(request: Request) -> Result<Response, ApiError> {
    let claims = require_super_admin(&request).await?;
    let body = request.json::<Value>()?;
    let username = required_string(&body, "username")
        .ok_or_else(|| ApiError::bad_request("Username dan password wajib diisi"))?;
    let password = required_password(&body, "password")
        .ok_or_else(|| ApiError::bad_request("Username dan password wajib diisi"))?;
    if password.chars().count() < 6 {
        return Err(ApiError::bad_request("Password minimal 6 karakter"));
    }
    let role = body
        .get("role")
        .and_then(Value::as_str)
        .filter(|role| *role == "super_admin" || *role == "editor")
        .unwrap_or("editor")
        .to_owned();
    let active = optional_bool(&body, "active", true);
    let password_hash = hash_password(password).await?;

    let created = laravel::db::query!(
        "INSERT INTO users(username, password_hash, role, active)
         VALUES ({username}, {password_hash}, {role}, {active})
         ON CONFLICT (username) DO NOTHING RETURNING id"
    )
    .select_one_as::<IdRecord>()
    .await?;
    let Some(created) = created else {
        return Err(ApiError::new(
            StatusCode::CONFLICT,
            "Username sudah digunakan",
        ));
    };

    write_audit(
        &claims,
        "create",
        "admin",
        &created.id.to_string(),
        json!({ "username": username, "role": role }),
    )
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id": created.id,
            "username": username,
            "role": role,
            "active": active
        })),
    )
        .into_response())
}

async fn update_user(
    Params(id): Params<i64>,
    request: Request,
) -> Result<Json<Value>, ApiError> {
    let claims = require_super_admin(&request).await?;
    let body = request.json::<Value>()?;
    let existing = laravel::db::query!(
        "SELECT id, username, role, active FROM users WHERE id = {id}"
    )
    .select_one_as::<AdminUserRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Akun admin tidak ditemukan"))?;

    let username = required_string(&body, "username").unwrap_or(existing.username);
    let role = body
        .get("role")
        .and_then(Value::as_str)
        .filter(|role| *role == "super_admin" || *role == "editor")
        .unwrap_or(&existing.role)
        .to_owned();
    let active = body
        .get("active")
        .and_then(Value::as_bool)
        .unwrap_or(existing.active);
    let password = required_password(&body, "password");
    if password.as_ref().is_some_and(|password| password.chars().count() < 6) {
        return Err(ApiError::bad_request("Password minimal 6 karakter"));
    }

    if let Some(password) = password {
        let password_hash = hash_password(password).await?;
        laravel::db::query!(
            "UPDATE users SET username = {username}, password_hash = {password_hash},
             role = {role}, active = {active} WHERE id = {id}"
        )
        .update()
        .await?;
    } else {
        laravel::db::query!(
            "UPDATE users SET username = {username}, role = {role}, active = {active}
             WHERE id = {id}"
        )
        .update()
        .await?;
    }
    write_audit(
        &claims,
        if body.get("password").is_some() {
            "reset_password"
        } else {
            "update"
        },
        "admin",
        &id.to_string(),
        json!({ "username": username, "role": role, "active": active }),
    )
    .await?;

    Ok(Json(json!({
        "id": id,
        "username": username,
        "role": role,
        "active": active
    })))
}

async fn delete_user(Params(id): Params<i64>, request: Request) -> Result<Response, ApiError> {
    let claims = require_super_admin(&request).await?;
    let count = laravel::db::query!("SELECT COUNT(*) FROM users")
        .scalar::<i64>()
        .await?
        .unwrap_or(0);
    if count <= 1 {
        return Err(ApiError::bad_request("Minimal satu akun admin harus tersedia"));
    }
    if claims.sub == id {
        return Err(ApiError::bad_request(
            "Akun yang sedang login tidak dapat dihapus",
        ));
    }
    let deleted = laravel::db::query!("DELETE FROM users WHERE id = {id}")
        .delete()
        .await?;
    if deleted == 0 {
        return Err(ApiError::new(
            StatusCode::NOT_FOUND,
            "Akun admin tidak ditemukan",
        ));
    }
    write_audit(&claims, "delete", "admin", &id.to_string(), json!({})).await?;
    Ok(StatusCode::NO_CONTENT.into_response())
}

async fn create_menu(request: Request) -> Result<Response, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let number = body
        .get("number")
        .and_then(Value::as_i64)
        .and_then(|value| i32::try_from(value).ok())
        .filter(|number| *number > 0)
        .ok_or_else(|| ApiError::bad_request("number, name, dan lines wajib diisi"))?;
    let name = required_string(&body, "name")
        .ok_or_else(|| ApiError::bad_request("number, name, dan lines wajib diisi"))?;
    let lines = serde_json::to_string(&required_lines(&body)?)?;
    let chinese = optional_string(&body, "chinese", "");
    let card_layout = optional_string(&body, "cardLayout", "rect");
    let judgment = optional_string(&body, "judgment", "");
    let image = optional_string(&body, "image", "");
    let icon = optional_string(&body, "icon", "");
    let published = optional_bool(&body, "published", true);
    let is_draft = optional_bool(&body, "isDraft", false);

    let inserted = laravel::db::query!(
        "INSERT INTO menus(number, name, chinese, lines, card_layout, judgment, image, icon, published, is_draft)
         VALUES ({number}, {name}, {chinese},
                 ARRAY(SELECT jsonb_array_elements_text({lines}::jsonb)::integer),
                 {card_layout}, {judgment}, {image}, {icon}, {published}, {is_draft})
         ON CONFLICT (number) DO NOTHING RETURNING id"
    )
    .select_one_as::<IdRecord>()
    .await?;
    let Some(inserted) = inserted else {
        return Err(ApiError::new(StatusCode::CONFLICT, "Nomor menu sudah digunakan"));
    };
    write_audit(
        &claims,
        "create",
        "menu",
        &inserted.id.to_string(),
        json!({ "number": number, "name": name, "cardLayout": card_layout }),
    )
    .await?;
    let menu = load_menu(inserted.id)
        .await?
        .ok_or_else(|| ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, "Menu gagal dibuat"))?;
    Ok((StatusCode::CREATED, Json(menu)).into_response())
}

async fn update_menu(
    Params(id): Params<i64>,
    request: Request,
) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let current = load_menu(id)
        .await?
        .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Menu tidak ditemukan"))?;
    let id = current["id"]
        .as_i64()
        .ok_or_else(|| ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, "ID menu tidak valid"))?;
    let number = body
        .get("number")
        .and_then(Value::as_i64)
        .and_then(|value| i32::try_from(value).ok())
        .unwrap_or_else(|| current["number"].as_i64().unwrap_or_default() as i32);
    if number < 1 {
        return Err(ApiError::bad_request("Nomor menu tidak valid"));
    }
    let duplicate = laravel::db::query!(
        "SELECT id FROM menus WHERE number = {number} AND id <> {id}"
    )
    .select_one_as::<IdRecord>()
    .await?;
    if duplicate.is_some() {
        return Err(ApiError::new(StatusCode::CONFLICT, "Nomor menu sudah digunakan"));
    }
    let name = required_string(&body, "name")
        .unwrap_or_else(|| current["name"].as_str().unwrap_or_default().to_owned());
    let chinese = optional_string(
        &body,
        "chinese",
        current["chinese"].as_str().unwrap_or_default(),
    );
    let lines = if body.get("lines").is_some() {
        required_lines(&body)?
    } else {
        current["lines"]
            .as_array()
            .map(|values| {
                values
                    .iter()
                    .filter_map(Value::as_i64)
                    .map(|value| value as i32)
                    .collect()
            })
            .unwrap_or_default()
    };
    let lines = serde_json::to_string(&lines)?;
    let card_layout = optional_string(
        &body,
        "cardLayout",
        current["cardLayout"].as_str().unwrap_or("rect"),
    );
    let judgment = optional_string(
        &body,
        "judgment",
        current["judgment"].as_str().unwrap_or_default(),
    );
    let image = optional_string(
        &body,
        "image",
        current["image"].as_str().unwrap_or_default(),
    );
    let icon = optional_string(
        &body,
        "icon",
        current["icon"].as_str().unwrap_or_default(),
    );
    let published = body
        .get("published")
        .and_then(Value::as_bool)
        .unwrap_or(current["published"].as_bool().unwrap_or(true));
    let is_draft = body
        .get("isDraft")
        .and_then(Value::as_bool)
        .unwrap_or(current["isDraft"].as_bool().unwrap_or(false));

    laravel::db::query!(
        "UPDATE menus SET number = {number}, name = {name}, chinese = {chinese},
         lines = ARRAY(SELECT jsonb_array_elements_text({lines}::jsonb)::integer),
         card_layout = {card_layout}, judgment = {judgment},
         image = {image}, icon = {icon}, published = {published}, is_draft = {is_draft}
         WHERE id = {id}"
    )
    .update()
    .await?;
    write_audit(
        &claims,
        "update",
        "menu",
        &id.to_string(),
        json!({
            "number": body.get("number"),
            "name": body.get("name"),
            "published": body.get("published"),
            "isDraft": body.get("isDraft")
        }),
    )
    .await?;

    let updated = load_menu(id)
        .await?
        .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Menu tidak ditemukan"))?;
    Ok(Json(updated))
}

async fn delete_menu(Params(id): Params<i64>, request: Request) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let menu = load_menu(id)
        .await?
        .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Menu tidak ditemukan"))?;
    let id = menu["id"]
        .as_i64()
        .ok_or_else(|| ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, "ID menu tidak valid"))?;
    let payload = menu.to_string();
    let entity_id = id.to_string();
    let trash_id = laravel::db::transaction(async |tx| {
        let entry = laravel::db::query!(
            tx,
            "INSERT INTO admin_trash(entity, entity_id, payload)
             VALUES ('menu', {entity_id}, ({payload})::jsonb) RETURNING id"
        )
        .select_one_as::<IdRecord>()
        .await?
        .or_abort(500)?;
        laravel::db::query!(tx, "DELETE FROM menus WHERE id = {id}")
            .delete()
            .await?;
        write_audit_tx(
            tx,
            &claims,
            "delete",
            "menu",
            &entity_id,
            json!({ "trashId": entry.id }),
        )
        .await?;
        Ok(entry.id)
    })
    .await?;
    Ok(Json(json!({ "trashId": trash_id })))
}

async fn create_card(
    Params(menu_id): Params<i64>,
    request: Request,
) -> Result<Response, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let title = required_string(&body, "title")
        .ok_or_else(|| ApiError::bad_request("title wajib diisi"))?;
    let url = optional_string(&body, "url", "");
    if !url.is_empty() && !valid_http_url(&url) {
        return Err(ApiError::bad_request(
            "URL harus diawali http:// atau https://",
        ));
    }
    ensure_menu_exists(menu_id).await?;
    let sort_order = optional_i32(&body, "sortOrder", 0);
    let inserted = laravel::db::query!(
        "INSERT INTO menu_items(menu_id, title, url, sort_order)
         VALUES ({menu_id}, {title}, {url}, {sort_order}) RETURNING id"
    )
    .select_one_as::<IdRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, "Item gagal dibuat"))?;
    write_audit(
        &claims,
        "create",
        "card",
        &inserted.id.to_string(),
        json!({ "menuId": menu_id, "title": title, "url": url }),
    )
    .await?;
    Ok((StatusCode::CREATED, Json(json!({ "id": inserted.id }))).into_response())
}

async fn create_schedule(
    Params(menu_id): Params<i64>,
    request: Request,
) -> Result<Response, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let day = required_string(&body, "day")
        .ok_or_else(|| ApiError::bad_request("day, topic, dan time wajib diisi"))?;
    let topic = required_string(&body, "topic")
        .ok_or_else(|| ApiError::bad_request("day, topic, dan time wajib diisi"))?;
    let time = required_string(&body, "time")
        .ok_or_else(|| ApiError::bad_request("day, topic, dan time wajib diisi"))?;
    let duration = optional_string(&body, "duration", "");
    let sort_order = optional_i32(&body, "sortOrder", 0);
    ensure_menu_exists(menu_id).await?;
    let inserted = laravel::db::query!(
        "INSERT INTO schedule_items(menu_id, day, topic, time, duration, sort_order)
         VALUES ({menu_id}, {day}, {topic}, {time}, {duration}, {sort_order}) RETURNING id"
    )
    .select_one_as::<IdRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, "Jadwal gagal dibuat"))?;
    write_audit(
        &claims,
        "create",
        "schedule",
        &inserted.id.to_string(),
        json!({ "menuId": menu_id, "day": day, "topic": topic }),
    )
    .await?;
    Ok((StatusCode::CREATED, Json(json!({ "id": inserted.id }))).into_response())
}

async fn create_media(
    Params(menu_id): Params<i64>,
    request: Request,
) -> Result<Response, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let src = required_string(&body, "src")
        .ok_or_else(|| ApiError::bad_request("src wajib diisi"))?;
    let caption = optional_string(&body, "caption", "");
    let date = optional_string(&body, "date", "");
    let sort_order = optional_i32(&body, "sortOrder", 0);
    ensure_menu_exists(menu_id).await?;
    let inserted = laravel::db::query!(
        "INSERT INTO media_items(menu_id, src, caption, date, sort_order)
         VALUES ({menu_id}, {src}, {caption}, {date}, {sort_order}) RETURNING id"
    )
    .select_one_as::<IdRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, "Media gagal dibuat"))?;
    write_audit(
        &claims,
        "create",
        "media",
        &inserted.id.to_string(),
        json!({ "menuId": menu_id, "caption": caption, "date": date }),
    )
    .await?;
    Ok((StatusCode::CREATED, Json(json!({ "id": inserted.id }))).into_response())
}

async fn ensure_menu_exists(menu_id: i64) -> Result<(), ApiError> {
    let menu = laravel::db::query!("SELECT id FROM menus WHERE id = {menu_id}")
        .select_one_as::<IdRecord>()
        .await?;
    if menu.is_none() {
        return Err(ApiError::new(StatusCode::NOT_FOUND, "Menu tidak ditemukan"));
    }
    Ok(())
}

async fn update_card(
    Params(id): Params<i64>,
    request: Request,
) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let existing = laravel::db::query!(
        "SELECT id, title, url, sort_order FROM menu_items WHERE id = {id}"
    )
    .select_one_as::<CardRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Item tidak ditemukan"))?;
    let title = optional_string(&body, "title", &existing.title);
    let url = optional_string(&body, "url", &existing.url);
    if !url.is_empty() && !valid_http_url(&url) {
        return Err(ApiError::bad_request(
            "URL harus diawali http:// atau https://",
        ));
    }
    let sort_order = optional_i32(&body, "sortOrder", existing.sort_order);
    laravel::db::query!(
        "UPDATE menu_items SET title = {title}, url = {url}, sort_order = {sort_order}
         WHERE id = {id}"
    )
    .update()
    .await?;
    write_audit(
        &claims,
        "update",
        "card",
        &id.to_string(),
        json!({ "title": title, "url": url }),
    )
    .await?;
    Ok(Json(json!({
        "id": id,
        "title": title,
        "url": url,
        "sort_order": sort_order
    })))
}

async fn update_schedule(
    Params(id): Params<i64>,
    request: Request,
) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let existing = laravel::db::query!(
        "SELECT id, day, topic, time, duration, sort_order FROM schedule_items WHERE id = {id}"
    )
    .select_one_as::<ScheduleRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Jadwal tidak ditemukan"))?;
    let day = optional_string(&body, "day", &existing.day);
    let topic = optional_string(&body, "topic", &existing.topic);
    let time = optional_string(&body, "time", &existing.time);
    let duration = optional_string(&body, "duration", &existing.duration);
    let sort_order = optional_i32(&body, "sortOrder", existing.sort_order);
    laravel::db::query!(
        "UPDATE schedule_items SET day = {day}, topic = {topic}, time = {time},
         duration = {duration}, sort_order = {sort_order} WHERE id = {id}"
    )
    .update()
    .await?;
    write_audit(
        &claims,
        "update",
        "schedule",
        &id.to_string(),
        json!({ "day": day, "topic": topic }),
    )
    .await?;
    Ok(Json(json!({
        "id": id,
        "day": day,
        "topic": topic,
        "time": time,
        "duration": duration,
        "sort_order": sort_order
    })))
}

async fn update_media(
    Params(id): Params<i64>,
    request: Request,
) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let existing = laravel::db::query!(
        "SELECT id, src, caption, date, sort_order FROM media_items WHERE id = {id}"
    )
    .select_one_as::<MediaRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Media tidak ditemukan"))?;
    let src = optional_string(&body, "src", &existing.src);
    let caption = optional_string(&body, "caption", &existing.caption);
    let date = optional_string(&body, "date", &existing.date);
    let sort_order = optional_i32(&body, "sortOrder", existing.sort_order);
    laravel::db::query!(
        "UPDATE media_items SET src = {src}, caption = {caption}, date = {date},
         sort_order = {sort_order} WHERE id = {id}"
    )
    .update()
    .await?;
    write_audit(
        &claims,
        "update",
        "media",
        &id.to_string(),
        json!({ "caption": caption, "date": date }),
    )
    .await?;
    Ok(Json(json!({
        "id": id,
        "src": src,
        "caption": caption,
        "date": date,
        "sort_order": sort_order
    })))
}

fn valid_http_url(url: &str) -> bool {
    url.get(..7)
        .is_some_and(|scheme| scheme.eq_ignore_ascii_case("http://"))
        || url
            .get(..8)
            .is_some_and(|scheme| scheme.eq_ignore_ascii_case("https://"))
}

async fn load_menu(id_or_number: i64) -> Result<Option<Value>, ApiError> {
    let Some(menu) = laravel::db::query!(
        "SELECT id, number, name, chinese, to_json(lines) AS lines, card_layout, judgment, image, icon,
                published, is_draft
         FROM menus WHERE number = {id_or_number} OR id = {id_or_number} LIMIT 1"
    )
    .select_one_as::<MenuRecord>()
    .await?
    else {
        return Ok(None);
    };

    let cards = laravel::db::query!(
        "SELECT id, title, url, sort_order FROM menu_items
         WHERE menu_id = {menu.id} ORDER BY sort_order, id"
    )
    .select_as::<CardRecord>()
    .await?;
    let schedule = laravel::db::query!(
        "SELECT id, day, topic, time, duration, sort_order FROM schedule_items
         WHERE menu_id = {menu.id} ORDER BY sort_order, id"
    )
    .select_as::<ScheduleRecord>()
    .await?;
    let media_items = laravel::db::query!(
        "SELECT id, src, caption, date, sort_order FROM media_items
         WHERE menu_id = {menu.id} ORDER BY sort_order, id"
    )
    .select_as::<MediaRecord>()
    .await?;

    let mut value = serde_json::to_value(menu)?;
    value["cards"] = serde_json::to_value(cards)?;
    value["schedule"] = serde_json::to_value(schedule)?;
    value["mediaItems"] = serde_json::to_value(media_items)?;
    Ok(Some(value))
}

async fn public_menus() -> Result<Json<Value>, ApiError> {
    let numbers = laravel::db::query!(
        "SELECT number FROM menus WHERE published = true AND is_draft = false ORDER BY number"
    )
    .select_as::<i32>()
    .await?;
    let mut result = Vec::with_capacity(numbers.len());
    for number in numbers {
        if let Some(menu) = load_menu(i64::from(number)).await? {
            result.push(menu);
        }
    }
    Ok(Json(Value::Array(result)))
}

async fn admin_menus(request: Request) -> Result<Json<Value>, ApiError> {
    require_auth(&request).await?;
    let numbers = laravel::db::query!("SELECT number FROM menus ORDER BY number")
        .select_as::<i32>()
        .await?;
    let mut result = Vec::with_capacity(numbers.len());
    for number in numbers {
        if let Some(menu) = load_menu(i64::from(number)).await? {
            result.push(menu);
        }
    }
    Ok(Json(Value::Array(result)))
}

async fn public_menu(Params(number): Params<i64>) -> Result<Response, ApiError> {
    let Some(menu) = load_menu(number).await? else {
        return Err(ApiError::new(StatusCode::NOT_FOUND, "Menu tidak ditemukan"));
    };
    if menu["published"] != true || menu["isDraft"] == true {
        return Err(ApiError::new(StatusCode::NOT_FOUND, "Menu tidak ditemukan"));
    }
    Ok(Json(menu).into_response())
}

async fn search(
    Query(params): Query<SearchParams>,
    request: Request,
) -> Result<Json<Value>, ApiError> {
    require_auth(&request).await?;
    let search = params.q.trim().to_owned();
    if search.is_empty() {
        return Ok(Json(json!({
            "menus": [],
            "cards": [],
            "schedules": [],
            "media": []
        })));
    }

    let pattern = format!("%{search}%");
    let menus = laravel::db::query!(
        "SELECT id, number, name, icon FROM menus
         WHERE published = true AND is_draft = false
           AND (name ILIKE {pattern} OR chinese ILIKE {pattern}) ORDER BY number"
    )
    .select_as::<SearchMenuRecord>()
    .await?;
    let cards = laravel::db::query!(
        "SELECT id, menu_id, title, url FROM menu_items
         WHERE title ILIKE {pattern} OR url ILIKE {pattern} ORDER BY sort_order, id"
    )
    .select_as::<SearchCardRecord>()
    .await?;
    let schedules = laravel::db::query!(
        "SELECT id, menu_id, day, topic, time, duration FROM schedule_items
         WHERE day ILIKE {pattern} OR topic ILIKE {pattern} OR time ILIKE {pattern}
            OR duration ILIKE {pattern} ORDER BY sort_order, id"
    )
    .select_as::<SearchScheduleRecord>()
    .await?;
    let media = laravel::db::query!(
        "SELECT id, menu_id, src, caption, date FROM media_items
         WHERE src ILIKE {pattern} OR caption ILIKE {pattern} OR date ILIKE {pattern}
         ORDER BY sort_order, id"
    )
    .select_as::<SearchMediaRecord>()
    .await?;

    Ok(Json(json!({
        "menus": menus,
        "cards": cards,
        "schedules": schedules,
        "media": media
    })))
}

async fn activity(request: Request) -> Result<Json<Value>, ApiError> {
    let _claims = require_auth(&request).await?;
    let rows = laravel::db::query!(
        "SELECT id, user_id, username, action, entity, entity_id, details,
                created_at::text AS created_at
         FROM activity_logs ORDER BY created_at DESC LIMIT 200"
    )
    .select_as::<ActivityRecord>()
    .await?;
    Ok(Json(serde_json::to_value(rows)?))
}

async fn export_backup(request: Request) -> Result<Response, ApiError> {
    require_auth(&request).await?;
    let menus = laravel::db::query!(
        "SELECT id, number, name, chinese, to_json(lines) AS lines, card_layout, judgment, image, icon,
                published, is_draft FROM menus ORDER BY number"
    )
    .select_as::<BackupMenuRecord>()
    .await?;
    let cards = laravel::db::query!(
        "SELECT i.menu_id, m.number AS menu_number, i.title, i.url, i.sort_order
         FROM menu_items i JOIN menus m ON m.id = i.menu_id
         ORDER BY m.number, i.sort_order"
    )
    .select_as::<BackupCardRecord>()
    .await?;
    let schedules = laravel::db::query!(
        "SELECT i.menu_id, m.number AS menu_number, i.day, i.topic, i.time, i.duration, i.sort_order
         FROM schedule_items i JOIN menus m ON m.id = i.menu_id
         ORDER BY m.number, i.sort_order"
    )
    .select_as::<BackupScheduleRecord>()
    .await?;
    let media = laravel::db::query!(
        "SELECT i.menu_id, m.number AS menu_number, i.src, i.caption, i.date, i.sort_order
         FROM media_items i JOIN menus m ON m.id = i.menu_id
         ORDER BY m.number, i.sort_order"
    )
    .select_as::<BackupMediaRecord>()
    .await?;
    let value = json!({
        "exportedAt": chrono::Utc::now().to_rfc3339(),
        "menus": menus,
        "cards": cards,
        "schedules": schedules,
        "media": media
    });
    let mut response = Json(value).into_response();
    response.headers_mut().insert(
        axum::http::header::CONTENT_DISPOSITION,
        axum::http::HeaderValue::from_static(
            "attachment; filename=\"himsi-learning-hub-backup.json\"",
        ),
    );
    Ok(response)
}

async fn reorder(
    Params(entity): Params<String>,
    request: Request,
) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let ids = body
        .get("ids")
        .and_then(Value::as_array)
        .ok_or_else(|| ApiError::bad_request("ids harus berupa array"))?;
    let ids = ids
        .iter()
        .map(|value| {
            value
                .as_i64()
                .filter(|id| *id > 0)
                .ok_or_else(|| ApiError::bad_request("ID urutan tidak valid"))
        })
        .collect::<Result<Vec<_>, _>>()?;
    if ids.len() > 10_000 {
        return Err(ApiError::new(
            StatusCode::PAYLOAD_TOO_LARGE,
            "Terlalu banyak item untuk diurutkan sekaligus",
        ));
    }
    if !["menu_items", "schedule_items", "media_items"].contains(&entity.as_str()) {
        return Err(ApiError::bad_request("Tabel urutan tidak valid"));
    }

    laravel::db::transaction(async |tx| {
        for (index, id) in ids.iter().enumerate() {
            let sort_order = index as i32;
            match entity.as_str() {
                "menu_items" => {
                    laravel::db::query!(
                        tx,
                        "UPDATE menu_items SET sort_order = {sort_order} WHERE id = {id}"
                    )
                    .update()
                    .await?;
                }
                "schedule_items" => {
                    laravel::db::query!(
                        tx,
                        "UPDATE schedule_items SET sort_order = {sort_order} WHERE id = {id}"
                    )
                    .update()
                    .await?;
                }
                "media_items" => {
                    laravel::db::query!(
                        tx,
                        "UPDATE media_items SET sort_order = {sort_order} WHERE id = {id}"
                    )
                    .update()
                    .await?;
                }
                _ => unreachable!("entity validated before starting the transaction"),
            }
        }
        Ok(())
    })
    .await?;
    write_audit(
        &claims,
        "reorder",
        &entity,
        "",
        json!({ "ids": ids }),
    )
    .await?;
    Ok(Json(json!({ "success": true })))
}

async fn bulk_import(request: Request) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let body = request.json::<Value>()?;
    let rows = body
        .get("rows")
        .and_then(Value::as_array)
        .ok_or_else(|| ApiError::bad_request("Tidak ada baris valid untuk diimpor."))?;
    if rows.is_empty() {
        return Err(ApiError::bad_request("Tidak ada baris valid untuk diimpor."));
    }
    if rows.len() > 5000 {
        return Err(ApiError::new(
            StatusCode::PAYLOAD_TOO_LARGE,
            "Maksimal 5.000 baris dapat diimpor sekaligus.",
        ));
    }

    let mut prepared = Vec::with_capacity(rows.len());
    for (index, row) in rows.iter().enumerate() {
        let line = index + 1;
        if !row.is_object() {
            return Err(ApiError::bad_request(format!(
                "Baris {line}: format data tidak valid."
            )));
        }
        let menu_number = row
            .get("menuNumber")
            .or_else(|| row.get("menu_number"))
            .and_then(Value::as_i64)
            .filter(|number| *number > 0)
            .ok_or_else(|| {
                ApiError::bad_request(format!(
                    "Baris {line}: nomor menu atau jenis data tidak valid."
                ))
            })? as i32;
        let kind = row
            .get("type")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_ascii_lowercase();
        if !["materi", "jadwal", "dokumentasi"].contains(&kind.as_str()) {
            return Err(ApiError::bad_request(format!(
                "Baris {line}: nomor menu atau jenis data tidak valid."
            )));
        }
        let menu = laravel::db::query!(
            "SELECT id, card_layout FROM menus WHERE number = {menu_number}"
        )
        .select_one_as::<MenuLookupRecord>()
        .await?
        .ok_or_else(|| {
            ApiError::bad_request(format!(
                "Baris {line}: menu nomor {menu_number} tidak ditemukan."
            ))
        })?;
        let compatible = match kind.as_str() {
            "materi" => ["rect", "square"].contains(&menu.card_layout.as_str()),
            "jadwal" => menu.card_layout == "schedule",
            _ => menu.card_layout == "media",
        };
        if !compatible {
            return Err(ApiError::bad_request(format!(
                "Baris {line}: jenis data tidak sesuai dengan menu nomor {menu_number}."
            )));
        }

        let item = match kind.as_str() {
            "materi" => {
                let title = trimmed_string(row, "title");
                let url = trimmed_string(row, "url");
                if title.is_empty() || (!url.is_empty() && !valid_http_url(&url)) {
                    return Err(ApiError::bad_request(format!(
                        "Baris {line}: materi memerlukan nama dan tautan http(s) yang valid."
                    )));
                }
                json!({ "title": title, "url": url, "sort_order": index })
            }
            "jadwal" => {
                let day = trimmed_string(row, "day");
                let topic = trimmed_string(row, "topic");
                let time = trimmed_string(row, "time");
                if day.is_empty() || topic.is_empty() || time.is_empty() {
                    return Err(ApiError::bad_request(format!(
                        "Baris {line}: jadwal memerlukan hari, topik, dan waktu."
                    )));
                }
                json!({
                    "day": day,
                    "topic": topic,
                    "time": time,
                    "duration": trimmed_string(row, "duration"),
                    "sort_order": index
                })
            }
            _ => {
                let src = trimmed_string(row, "src");
                if src.is_empty() {
                    return Err(ApiError::bad_request(format!(
                        "Baris {line}: dokumentasi memerlukan tautan foto."
                    )));
                }
                json!({
                    "src": src,
                    "caption": trimmed_string(row, "caption"),
                    "date": trimmed_string(row, "date"),
                    "sort_order": index
                })
            }
        };
        prepared.push((kind, menu.id, item));
    }

    let counts = laravel::db::transaction(async |tx| {
        let mut totals = [
            ("materi", 0_i64, 0_i64),
            ("jadwal", 0_i64, 0_i64),
            ("dokumentasi", 0_i64, 0_i64),
        ];
        for (kind, menu_id, item) in &prepared {
            let outcome = merge_backup_child_tx(tx, kind, *menu_id, item).await?;
            if let Some(total) = totals.iter_mut().find(|total| total.0 == kind) {
                if outcome == "added" {
                    total.1 += 1;
                } else {
                    total.2 += 1;
                }
            }
        }
        let counts = json!({
            "materi": { "added": totals[0].1, "updated": totals[0].2 },
            "jadwal": { "added": totals[1].1, "updated": totals[1].2 },
            "dokumentasi": { "added": totals[2].1, "updated": totals[2].2 }
        });
        write_audit_tx(tx, &claims, "import", "spreadsheet", "", counts.clone()).await?;
        Ok(counts)
    })
    .await?;
    Ok(Json(json!({ "success": true, "counts": counts })))
}

fn trimmed_string(value: &Value, key: &str) -> String {
    value
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_owned()
}

async fn merge_backup_child_tx(
    tx: &mut laravel::db::Transaction<'_>,
    entity: &str,
    menu_id: i64,
    item: &Value,
) -> laravel::Result<&'static str> {
    match entity {
        "materi" | "card" => {
            let title = item["title"].as_str().or_abort(400)?.to_owned();
            let url = item["url"].as_str().unwrap_or_default().to_owned();
            let sort_order = item["sort_order"].as_i64().or_abort(400)? as i32;
            let existing = laravel::db::query!(
                tx,
                "SELECT id, sort_order FROM menu_items
                 WHERE menu_id = {menu_id} AND lower(title) = lower({title})
                 ORDER BY id LIMIT 1"
            )
            .select_one_as::<IdRecord>()
            .await?;
            if let Some(existing) = existing {
                let id = existing.id;
                laravel::db::query!(
                    tx,
                    "UPDATE menu_items SET url = {url}, sort_order = {sort_order}
                     WHERE id = {id}"
                )
                .update()
                .await?;
                Ok("updated")
            } else {
                laravel::db::query!(
                    tx,
                    "INSERT INTO menu_items(menu_id, title, url, sort_order)
                     VALUES ({menu_id}, {title}, {url}, {sort_order})"
                )
                .insert()
                .await?;
                Ok("added")
            }
        }
        _ => merge_backup_other_child_tx(tx, entity, menu_id, item).await,
    }
}

async fn upload_media(
            request: Request,
        ) -> Result<Response, ApiError> {
            let claims = require_auth(&request).await?;
            let form = request
                .validate::<MediaUploadForm>()
                .await
                .map_err(|error| {
                    ApiError::new(StatusCode::UNPROCESSABLE_ENTITY, error.to_string())
                })?;
            let (supabase_url, storage_key, bucket) = storage_config()?;
            let content_type = form
                .photo
                .content_type()
                .unwrap_or_default()
                .to_ascii_lowercase();
            let extension = match content_type.as_str() {
                "image/jpeg" => "jpg",
                "image/png" => "png",
                "image/webp" => "webp",
                _ => {
                    return Err(ApiError::bad_request(
                        "File foto wajib JPEG, PNG, atau WebP",
                    ));
                }
            };
            if form.photo.size() == 0 {
                return Err(ApiError::bad_request("File foto kosong"));
            }
            let bytes = form.photo.bytes().await.map_err(|error| {
                tracing::error!(%error, "Could not read uploaded image");
                ApiError::new(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "File foto tidak dapat dibaca",
                )
            })?;

            let path = format!("documentation/{}.{}", uuid::Uuid::new_v4(), extension);
            let object_url = format!(
                "{}/storage/v1/object/{}/{}",
                supabase_url.trim_end_matches('/'),
                bucket,
                path
            );
            let response = reqwest::Client::new()
                .post(object_url)
                .header("apikey", &storage_key)
                .bearer_auth(&storage_key)
                .header(reqwest::header::CONTENT_TYPE, &content_type)
                .header("x-upsert", "false")
                .body(bytes)
                .send()
                .await
                .map_err(|error| {
                    tracing::error!(%error, "Supabase Storage upload request failed");
                    ApiError::new(
                        StatusCode::BAD_GATEWAY,
                        "Foto tidak dapat diunggah ke penyimpanan",
                    )
                })?;
            if !response.status().is_success() {
                let status = response.status();
                let error = response.text().await.unwrap_or_default();
                tracing::error!(%status, %error, "Supabase Storage rejected upload");
                return Err(ApiError::new(
                    StatusCode::BAD_GATEWAY,
                    "Foto tidak dapat diunggah ke penyimpanan",
                ));
            }

            let public_url = format!(
                "{}/storage/v1/object/public/{}/{}",
                supabase_url.trim_end_matches('/'),
                bucket,
                path
            );
            write_audit(&claims, "upload", "media", &path, json!({})).await?;
            Ok((
                StatusCode::CREATED,
                Json(json!({ "src": public_url, "path": path })),
            )
                .into_response())
        }

        async fn delete_uploaded_media(
            request: Request,
        ) -> Result<Response, ApiError> {
            let claims = require_auth(&request).await?;
            let body = request.json::<Value>()?;
            let (supabase_url, storage_key, bucket) = storage_config()?;
            let path = body
                .get("path")
                .and_then(Value::as_str)
                .filter(|path| {
                    path.starts_with("documentation/")
                        && !path.contains("..")
                        && !path.contains('\\')
                        && !path.trim().is_empty()
                })
                .ok_or_else(|| ApiError::bad_request("Path file wajib diisi"))?;
            let object_url = format!(
                "{}/storage/v1/object/{}",
                supabase_url.trim_end_matches('/'),
                bucket
            );
            let response = reqwest::Client::new()
                .delete(object_url)
                .header("apikey", &storage_key)
                .bearer_auth(&storage_key)
                .json(&json!({ "prefixes": [path] }))
                .send()
                .await
                .map_err(|error| {
                    tracing::error!(%error, "Supabase Storage delete request failed");
                    ApiError::new(
                        StatusCode::BAD_GATEWAY,
                        "File tidak dapat dihapus dari penyimpanan",
                    )
                })?;
            if !response.status().is_success() {
                let status = response.status();
                let error = response.text().await.unwrap_or_default();
                tracing::error!(%status, %error, "Supabase Storage rejected delete");
                return Err(ApiError::new(
                    StatusCode::BAD_GATEWAY,
                    "File tidak dapat dihapus dari penyimpanan",
                ));
            }
            write_audit(&claims, "delete_file", "media", path, json!({})).await?;
            Ok(StatusCode::NO_CONTENT.into_response())
        }

        fn storage_config() -> Result<(String, String, String), ApiError> {
            let url = std::env::var("SUPABASE_URL").unwrap_or_default();
            let key = std::env::var("SUPABASE_SERVICE_ROLE_KEY").unwrap_or_default();
            if url.trim().is_empty() || key.trim().is_empty() {
                return Err(ApiError::new(
                    StatusCode::SERVICE_UNAVAILABLE,
                    "Supabase Storage belum dikonfigurasi",
                ));
            }
            let bucket = std::env::var("SUPABASE_STORAGE_BUCKET")
                .unwrap_or_else(|_| "documentation".to_owned());
            if bucket.is_empty() || bucket.contains('/') || bucket.contains("..") {
                return Err(ApiError::new(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Konfigurasi bucket Supabase Storage tidak valid",
                ));
            }
            Ok((url, key, bucket))
        }

        async fn import_backup(
            request: Request,
        ) -> Result<Json<Value>, ApiError> {
            let claims = require_auth(&request).await?;
            let data = request.json::<Value>()?;
            let menus = data
                .get("menus")
                .and_then(Value::as_array)
                .ok_or_else(|| {
                    ApiError::bad_request("Format import tidak valid: menus wajib ada")
                })?;
            let empty = Vec::new();
            let cards = data.get("cards").and_then(Value::as_array).unwrap_or(&empty);
            let schedules = data
                .get("schedules")
                .and_then(Value::as_array)
                .unwrap_or(&empty);
            let media = data.get("media").and_then(Value::as_array).unwrap_or(&empty);
            if ["cards", "schedules", "media"]
                .iter()
                .any(|key| data.get(*key).is_some_and(|value| !value.is_array()))
            {
                return Err(ApiError::bad_request(
                    "Format backup tidak valid: daftar konten harus berupa array.",
                ));
            }
            if menus.len() > 500
                || cards.len() > 10_000
                || schedules.len() > 10_000
                || media.len() > 10_000
            {
                return Err(ApiError::new(
                    StatusCode::PAYLOAD_TOO_LARGE,
                    "Backup terlalu besar untuk diproses sekaligus.",
                ));
            }
            if cards
                .iter()
                .chain(schedules.iter())
                .chain(media.iter())
                .any(|item| !item.is_object())
            {
                return Err(ApiError::bad_request(
                    "Format backup tidak valid: setiap konten harus berupa objek.",
                ));
            }

            let mut menu_numbers = std::collections::HashSet::new();
            let mut legacy_ids = std::collections::HashMap::new();
            let mut normalized_menus = Vec::with_capacity(menus.len());
            for menu in menus {
                if !menu.is_object() {
                    return Err(ApiError::bad_request(
                        "Format backup tidak valid: setiap menu harus berupa objek.",
                    ));
                }
                let number = menu["number"]
                    .as_i64()
                    .filter(|number| *number > 0)
                    .ok_or_else(|| ApiError::bad_request("Setiap menu harus memiliki nomor urut dan nama."))?
                    as i32;
                let name = trimmed_string(menu, "name");
                if name.is_empty() {
                    return Err(ApiError::bad_request(
                        "Setiap menu harus memiliki nomor urut dan nama.",
                    ));
                }
                let card_layout = menu["card_layout"].as_str().unwrap_or_default();
                if !["rect", "square", "schedule", "media"].contains(&card_layout) {
                    return Err(ApiError::bad_request(format!(
                        "Jenis konten menu nomor {number} tidak valid."
                    )));
                }
                let lines = menu["lines"].as_array().ok_or_else(|| {
                    ApiError::bad_request(format!("Pola simbol menu nomor {number} tidak valid."))
                })?;
                if lines.is_empty()
                    || lines
                        .iter()
                        .any(|line| !matches!(line.as_i64(), Some(0 | 1)))
                {
                    return Err(ApiError::bad_request(format!(
                        "Pola simbol menu nomor {number} tidak valid."
                    )));
                }
                if !menu_numbers.insert(number) {
                    return Err(ApiError::bad_request(format!(
                        "Nomor menu {number} muncul lebih dari sekali."
                    )));
                }
                if let Some(id) = menu.get("id").and_then(Value::as_i64) {
                    legacy_ids.insert(id, number);
                }
                normalized_menus.push(json!({
                    "number": number,
                    "name": name,
                    "chinese": trimmed_string(menu, "chinese"),
                    "lines": lines,
                    "card_layout": card_layout,
                    "judgment": trimmed_string(menu, "judgment"),
                    "image": trimmed_string(menu, "image"),
                    "icon": trimmed_string(menu, "icon"),
                    "published": menu["published"].as_bool().unwrap_or(true),
                    "is_draft": menu["is_draft"].as_bool().unwrap_or(false)
                }));
            }

            for card in cards {
                let title = trimmed_string(card, "title");
                let url = trimmed_string(card, "url");
                if title.is_empty() {
                    return Err(ApiError::bad_request(
                        "Setiap materi harus memiliki judul.",
                    ));
                }
                if !url.is_empty() && !valid_http_url(&url) {
                    return Err(ApiError::bad_request(format!(
                        "Tautan materi \"{title}\" harus diawali http:// atau https://."
                    )));
                }
            }
            for item in schedules {
                if trimmed_string(item, "day").is_empty()
                    || trimmed_string(item, "topic").is_empty()
                    || trimmed_string(item, "time").is_empty()
                {
                    return Err(ApiError::bad_request(
                        "Setiap jadwal harus memiliki hari, topik, dan waktu.",
                    ));
                }
            }
            for item in media {
                if trimmed_string(item, "src").is_empty() {
                    return Err(ApiError::bad_request(
                        "Setiap dokumentasi harus memiliki tautan foto.",
                    ));
                }
            }

            let prepared_cards = prepare_backup_children(cards, &legacy_ids).await?;
            let prepared_schedules = prepare_backup_children(schedules, &legacy_ids).await?;
            let prepared_media = prepare_backup_children(media, &legacy_ids).await?;
            let counts = laravel::db::transaction(async |tx| {
                let mut menu_counts = [0_i64, 0_i64];
                for menu in &normalized_menus {
                    let number = menu["number"].as_i64().or_abort(400)? as i32;
                    let name = menu["name"].as_str().or_abort(400)?.to_owned();
                    let chinese = menu["chinese"].as_str().unwrap_or_default().to_owned();
                    let lines = menu["lines"].to_string();
                    let card_layout = menu["card_layout"].as_str().or_abort(400)?.to_owned();
                    let judgment = menu["judgment"].as_str().unwrap_or_default().to_owned();
                    let image = menu["image"].as_str().unwrap_or_default().to_owned();
                    let icon = menu["icon"].as_str().unwrap_or_default().to_owned();
                    let published = menu["published"].as_bool().unwrap_or(true);
                    let is_draft = menu["is_draft"].as_bool().unwrap_or(false);
                    let existing = laravel::db::query!(
                        tx,
                        "SELECT id FROM menus WHERE number = {number}"
                    )
                    .select_one_as::<IdRecord>()
                    .await?;
                    laravel::db::query!(
                        tx,
                        "INSERT INTO menus(number, name, chinese, lines, card_layout, judgment, image, icon,
                                           published, is_draft)
                         VALUES ({number}, {name}, {chinese},
                                 ARRAY(SELECT jsonb_array_elements_text({lines}::jsonb)::integer),
                                 {card_layout}, {judgment}, {image}, {icon},
                                 {published}, {is_draft})
                         ON CONFLICT (number) DO UPDATE SET name = EXCLUDED.name, chinese = EXCLUDED.chinese,
                            lines = EXCLUDED.lines, card_layout = EXCLUDED.card_layout,
                            judgment = EXCLUDED.judgment, image = EXCLUDED.image, icon = EXCLUDED.icon,
                            published = EXCLUDED.published, is_draft = EXCLUDED.is_draft"
                    )
                    .insert()
                    .await?;
                    if existing.is_some() {
                        menu_counts[1] += 1;
                    } else {
                        menu_counts[0] += 1;
                    }
                }
                let mut card_counts = [0_i64, 0_i64];
                let mut schedule_counts = [0_i64, 0_i64];
                let mut media_counts = [0_i64, 0_i64];
                for (menu_id, item) in &prepared_cards {
                    if merge_backup_child_tx(tx, "card", *menu_id, item).await? == "added" {
                        card_counts[0] += 1;
                    } else {
                        card_counts[1] += 1;
                    }
                }
                for (menu_id, item) in &prepared_schedules {
                    if merge_backup_child_tx(tx, "schedule", *menu_id, item).await? == "added" {
                        schedule_counts[0] += 1;
                    } else {
                        schedule_counts[1] += 1;
                    }
                }
                for (menu_id, item) in &prepared_media {
                    if merge_backup_child_tx(tx, "media", *menu_id, item).await? == "added" {
                        media_counts[0] += 1;
                    } else {
                        media_counts[1] += 1;
                    }
                }
                let counts = json!({
                    "menus": { "added": menu_counts[0], "updated": menu_counts[1] },
                    "cards": { "added": card_counts[0], "updated": card_counts[1] },
                    "schedules": { "added": schedule_counts[0], "updated": schedule_counts[1] },
                    "media": { "added": media_counts[0], "updated": media_counts[1] }
                });
                write_audit_tx(tx, &claims, "import", "backup", "", counts.clone()).await?;
                Ok(counts)
            })
            .await?;
            Ok(Json(json!({ "success": true, "counts": counts })))
        }

        async fn prepare_backup_children(
            rows: &[Value],
            legacy_ids: &std::collections::HashMap<i64, i32>,
        ) -> Result<Vec<(i64, Value)>, ApiError> {
            let mut prepared = Vec::with_capacity(rows.len());
            for (index, item) in rows.iter().enumerate() {
                let menu_number = item
                    .get("menu_number")
                    .and_then(Value::as_i64)
                    .or_else(|| {
                        item.get("menu_id")
                            .and_then(Value::as_i64)
                            .and_then(|id| legacy_ids.get(&id).copied().map(i64::from))
                    });
                let id_lookup = item.get("menu_id").and_then(Value::as_i64);
                let menu = if let Some(menu_number) = menu_number {
                    laravel::db::query!("SELECT id FROM menus WHERE number = {menu_number}")
                        .select_one_as::<IdRecord>()
                        .await?
                } else if let Some(id) = id_lookup {
                    laravel::db::query!("SELECT id FROM menus WHERE id = {id}")
                        .select_one_as::<IdRecord>()
                        .await?
                } else {
                    return Err(ApiError::bad_request(
                        "Ada data tanpa referensi menu.",
                    ));
                }
                .ok_or_else(|| {
                    ApiError::bad_request(format!(
                        "Menu nomor {} tidak ditemukan.",
                        menu_number
                            .map(|number| number.to_string())
                            .or_else(|| id_lookup.map(|id| id.to_string()))
                            .unwrap_or_else(|| "tidak diketahui".to_owned())
                    ))
                })?;
                let mut item = item.clone();
                if item.get("sort_order").and_then(Value::as_i64).is_none() {
                    item["sort_order"] = json!(index);
                }
                prepared.push((menu.id, item));
            }
            Ok(prepared)
        }
async fn merge_backup_other_child_tx(
    tx: &mut laravel::db::Transaction<'_>,
    entity: &str,
    menu_id: i64,
    item: &Value,
) -> laravel::Result<&'static str> {
    match entity {
        "jadwal" | "schedule" => {
            let day = item["day"].as_str().or_abort(400)?.to_owned();
            let topic = item["topic"].as_str().or_abort(400)?.to_owned();
            let time = item["time"].as_str().or_abort(400)?.to_owned();
            let duration = item["duration"].as_str().unwrap_or_default().to_owned();
            let sort_order = item["sort_order"].as_i64().or_abort(400)? as i32;
            let existing = laravel::db::query!(
                tx,
                "SELECT id, sort_order FROM schedule_items WHERE menu_id = {menu_id}
                 AND lower(day) = lower({day}) AND lower(topic) = lower({topic})
                 ORDER BY id LIMIT 1"
            )
            .select_one_as::<IdRecord>()
            .await?;
            if let Some(existing) = existing {
                let id = existing.id;
                laravel::db::query!(
                    tx,
                    "UPDATE schedule_items SET time = {time}, duration = {duration},
                     sort_order = {sort_order} WHERE id = {id}"
                )
                .update()
                .await?;
                Ok("updated")
            } else {
                laravel::db::query!(
                    tx,
                    "INSERT INTO schedule_items(menu_id, day, topic, time, duration, sort_order)
                     VALUES ({menu_id}, {day}, {topic}, {time}, {duration}, {sort_order})"
                )
                .insert()
                .await?;
                Ok("added")
            }
        }
        "dokumentasi" | "media" => {
            let src = item["src"].as_str().or_abort(400)?.to_owned();
            let caption = item["caption"].as_str().unwrap_or_default().to_owned();
            let date = item["date"].as_str().unwrap_or_default().to_owned();
            let sort_order = item["sort_order"].as_i64().or_abort(400)? as i32;
            let existing = laravel::db::query!(
                tx,
                "SELECT id, sort_order FROM media_items WHERE menu_id = {menu_id}
                 AND src = {src} AND caption = {caption} AND date = {date}
                 ORDER BY id LIMIT 1"
            )
            .select_one_as::<IdRecord>()
            .await?;
            if let Some(existing) = existing {
                let id = existing.id;
                laravel::db::query!(
                    tx,
                    "UPDATE media_items SET sort_order = {sort_order} WHERE id = {id}"
                )
                .update()
                .await?;
                Ok("updated")
            } else {
                laravel::db::query!(
                    tx,
                    "INSERT INTO media_items(menu_id, src, caption, date, sort_order)
                     VALUES ({menu_id}, {src}, {caption}, {date}, {sort_order})"
                )
                .insert()
                .await?;
                Ok("added")
            }
        }
        _ => unreachable!("entity is selected from validated import rows"),
    }
}
async fn delete_card(Params(id): Params<i64>, request: Request) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let item = laravel::db::query!(
        "SELECT i.id, i.menu_id, m.number AS menu_number, i.title, i.url, i.sort_order
         FROM menu_items i JOIN menus m ON m.id = i.menu_id WHERE i.id = {id}"
    )
    .select_one_as::<CardWithMenuRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Item tidak ditemukan"))?;
    let payload = serde_json::to_value(&item)?;
    let entity_id = id.to_string();
    laravel::db::transaction(async |tx| {
        insert_trash_tx(tx, "card", &entity_id, &payload).await?;
        laravel::db::query!(tx, "DELETE FROM menu_items WHERE id = {id}")
            .delete()
            .await?;
        write_audit_tx(tx, &claims, "delete", "card", &entity_id, payload.clone()).await?;
        Ok(())
    })
    .await?;
    Ok(Json(json!({ "success": true })))
}

async fn delete_schedule(
    Params(id): Params<i64>,
    request: Request,
) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let item = laravel::db::query!(
        "SELECT i.id, i.menu_id, m.number AS menu_number, i.day, i.topic, i.time, i.duration,
                i.sort_order
         FROM schedule_items i JOIN menus m ON m.id = i.menu_id WHERE i.id = {id}"
    )
    .select_one_as::<ScheduleWithMenuRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Jadwal tidak ditemukan"))?;
    let payload = serde_json::to_value(&item)?;
    let entity_id = id.to_string();
    laravel::db::transaction(async |tx| {
        insert_trash_tx(tx, "schedule", &entity_id, &payload).await?;
        laravel::db::query!(tx, "DELETE FROM schedule_items WHERE id = {id}")
            .delete()
            .await?;
        write_audit_tx(tx, &claims, "delete", "schedule", &entity_id, payload.clone()).await?;
        Ok(())
    })
    .await?;
    Ok(Json(json!({ "success": true })))
}

async fn delete_media(Params(id): Params<i64>, request: Request) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let item = laravel::db::query!(
        "SELECT i.id, i.menu_id, m.number AS menu_number, i.src, i.caption, i.date, i.sort_order
         FROM media_items i JOIN menus m ON m.id = i.menu_id WHERE i.id = {id}"
    )
    .select_one_as::<MediaWithMenuRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Media tidak ditemukan"))?;
    let payload = serde_json::to_value(&item)?;
    let entity_id = id.to_string();
    laravel::db::transaction(async |tx| {
        insert_trash_tx(tx, "media", &entity_id, &payload).await?;
        laravel::db::query!(tx, "DELETE FROM media_items WHERE id = {id}")
            .delete()
            .await?;
        write_audit_tx(tx, &claims, "delete", "media", &entity_id, payload.clone()).await?;
        Ok(())
    })
    .await?;
    Ok(Json(json!({ "success": true })))
}

async fn list_trash(request: Request) -> Result<Json<Value>, ApiError> {
    require_auth(&request).await?;
    let entries = laravel::db::query!(
        "SELECT id, entity, entity_id, payload, deleted_at::text AS deleted_at
         FROM admin_trash ORDER BY deleted_at DESC"
    )
    .select_as::<TrashRecord>()
    .await?;
    Ok(Json(serde_json::to_value(entries)?))
}

async fn restore_trash(
    Params(id): Params<i64>,
    request: Request,
) -> Result<Json<Value>, ApiError> {
    let claims = require_auth(&request).await?;
    let entry = laravel::db::query!(
        "SELECT id, entity, entity_id, payload, deleted_at::text AS deleted_at
         FROM admin_trash WHERE id = {id}"
    )
    .select_one_as::<TrashRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Item sampah tidak ditemukan"))?;
    let payload = entry.payload;
    let trash_id = entry.id;
    let entity_id = entry.entity_id.clone();
    let entity = entry.entity.clone();
    match entity.as_str() {
        "menu" => {
            let number = payload["number"].as_i64().ok_or_else(|| {
                ApiError::bad_request("Data menu di sampah tidak valid")
            })? as i32;
            let existing = laravel::db::query!(
                "SELECT id FROM menus WHERE number = {number}"
            )
            .select_one_as::<IdRecord>()
            .await?;
            if existing.is_some() {
                return Err(ApiError::new(
                    StatusCode::CONFLICT,
                    format!(
                        "Urutan menu {number} sudah digunakan. Ubah nomor menu yang ada sebelum memulihkan."
                    ),
                ));
            }
        }
        "card" | "schedule" | "media" => {
            let menu_number = payload["menu_number"]
                .as_i64()
                .ok_or_else(|| ApiError::bad_request("Data sampah tidak valid"))?
                as i32;
            let menu = laravel::db::query!(
                "SELECT id FROM menus WHERE number = {menu_number}"
            )
            .select_one_as::<IdRecord>()
            .await?;
            if menu.is_none() {
                return Err(ApiError::new(
                    StatusCode::CONFLICT,
                    format!("Pulihkan menu nomor {menu_number} terlebih dahulu."),
                ));
            }
        }
        _ => return Err(ApiError::bad_request("Jenis data sampah tidak dikenal")),
    }
    laravel::db::transaction(async |tx| {
        match entity.as_str() {
            "menu" => restore_menu_tx(tx, &payload).await?,
            "card" => restore_card_tx(tx, &payload).await?,
            "schedule" => restore_schedule_tx(tx, &payload).await?,
            "media" => restore_media_tx(tx, &payload).await?,
            _ => unreachable!("entity validated before starting the transaction"),
        }
        laravel::db::query!(tx, "DELETE FROM admin_trash WHERE id = {trash_id}")
            .delete()
            .await?;
        write_audit_tx(
            tx,
            &claims,
            "restore",
            &entity,
            &entity_id,
            payload.clone(),
        )
        .await?;
        Ok(())
    })
    .await?;
    Ok(Json(json!({ "success": true })))
}

async fn delete_trash(
    Params(id): Params<i64>,
    request: Request,
) -> Result<Response, ApiError> {
    let claims = require_auth(&request).await?;
    let _entry = laravel::db::query!(
        "SELECT id, entity, entity_id, payload, deleted_at::text AS deleted_at
         FROM admin_trash WHERE id = {id}"
    )
    .select_one_as::<TrashRecord>()
    .await?
    .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "Item sampah tidak ditemukan"))?;
    laravel::db::transaction(async |tx| {
        laravel::db::query!(tx, "DELETE FROM admin_trash WHERE id = {id}")
            .delete()
            .await?;
        write_audit_tx(
            tx,
            &claims,
            "permanent_delete",
            "trash",
            &id.to_string(),
            json!({}),
        )
        .await?;
        Ok(())
    })
    .await?;
    Ok(StatusCode::NO_CONTENT.into_response())
}

async fn restore_menu_tx(
    tx: &mut laravel::db::Transaction<'_>,
    payload: &Value,
) -> laravel::Result<()> {
    let number = payload["number"].as_i64().or_abort(400)? as i32;
    let name = payload["name"].as_str().or_abort(400)?.to_owned();
    let chinese = payload["chinese"].as_str().unwrap_or_default().to_owned();
    let lines = payload["lines"].to_string();
    let card_layout = payload["cardLayout"].as_str().unwrap_or("grid").to_owned();
    let judgment = payload["judgment"].as_str().unwrap_or_default().to_owned();
    let image = payload["image"].as_str().unwrap_or_default().to_owned();
    let icon = payload["icon"].as_str().unwrap_or_default().to_owned();
    let published = payload["published"].as_bool().unwrap_or(false);
    let is_draft = payload["isDraft"].as_bool().unwrap_or(false);
    let menu = laravel::db::query!(
        tx,
        "INSERT INTO menus(number, name, chinese, lines, card_layout, judgment, image, icon,
                           published, is_draft)
         VALUES ({number}, {name}, {chinese},
                 ARRAY(SELECT jsonb_array_elements_text({lines}::jsonb)::integer),
                 {card_layout}, {judgment}, {image}, {icon},
                 {published}, {is_draft}) RETURNING id"
    )
    .select_one_as::<IdRecord>()
    .await?
    .or_abort(409)?;
    let menu_id = menu.id;
    for row in payload["cards"].as_array().cloned().unwrap_or_default() {
        let title = row["title"].as_str().unwrap_or_default().to_owned();
        let url = row["url"].as_str().unwrap_or_default().to_owned();
        let sort_order = row["sort_order"].as_i64().unwrap_or(0) as i32;
        laravel::db::query!(
            tx,
            "INSERT INTO menu_items(menu_id, title, url, sort_order)
             VALUES ({menu_id}, {title}, {url}, {sort_order})"
        )
        .insert()
        .await?;
    }
    for row in payload["schedule"].as_array().cloned().unwrap_or_default() {
        let day = row["day"].as_str().unwrap_or_default().to_owned();
        let topic = row["topic"].as_str().unwrap_or_default().to_owned();
        let time = row["time"].as_str().unwrap_or_default().to_owned();
        let duration = row["duration"].as_str().unwrap_or_default().to_owned();
        let sort_order = row["sort_order"].as_i64().unwrap_or(0) as i32;
        laravel::db::query!(
            tx,
            "INSERT INTO schedule_items(menu_id, day, topic, time, duration, sort_order)
             VALUES ({menu_id}, {day}, {topic}, {time}, {duration}, {sort_order})"
        )
        .insert()
        .await?;
    }
    for row in payload["mediaItems"].as_array().cloned().unwrap_or_default() {
        let src = row["src"].as_str().unwrap_or_default().to_owned();
        let caption = row["caption"].as_str().unwrap_or_default().to_owned();
        let date = row["date"].as_str().unwrap_or_default().to_owned();
        let sort_order = row["sort_order"].as_i64().unwrap_or(0) as i32;
        laravel::db::query!(
            tx,
            "INSERT INTO media_items(menu_id, src, caption, date, sort_order)
             VALUES ({menu_id}, {src}, {caption}, {date}, {sort_order})"
        )
        .insert()
        .await?;
    }
    Ok(())
}

async fn menu_id_for_restore_tx(
    tx: &mut laravel::db::Transaction<'_>,
    payload: &Value,
) -> laravel::Result<i64> {
    let menu_number = payload["menu_number"].as_i64().or_abort(400)? as i32;
    let menu = laravel::db::query!(
        tx,
        "SELECT id FROM menus WHERE number = {menu_number}"
    )
    .select_one_as::<IdRecord>()
    .await?
    .or_abort(409)?;
    Ok(menu.id)
}

async fn restore_card_tx(
    tx: &mut laravel::db::Transaction<'_>,
    payload: &Value,
) -> laravel::Result<()> {
    let menu_id = menu_id_for_restore_tx(tx, payload).await?;
    let title = payload["title"].as_str().or_abort(400)?.to_owned();
    let url = payload["url"].as_str().unwrap_or_default().to_owned();
    let sort_order = payload["sort_order"].as_i64().unwrap_or(0) as i32;
    laravel::db::query!(
        tx,
        "INSERT INTO menu_items(menu_id, title, url, sort_order)
         VALUES ({menu_id}, {title}, {url}, {sort_order})"
    )
    .insert()
    .await?;
    Ok(())
}

async fn restore_schedule_tx(
    tx: &mut laravel::db::Transaction<'_>,
    payload: &Value,
) -> laravel::Result<()> {
    let menu_id = menu_id_for_restore_tx(tx, payload).await?;
    let day = payload["day"].as_str().or_abort(400)?.to_owned();
    let topic = payload["topic"].as_str().or_abort(400)?.to_owned();
    let time = payload["time"].as_str().unwrap_or_default().to_owned();
    let duration = payload["duration"].as_str().unwrap_or_default().to_owned();
    let sort_order = payload["sort_order"].as_i64().unwrap_or(0) as i32;
    laravel::db::query!(
        tx,
        "INSERT INTO schedule_items(menu_id, day, topic, time, duration, sort_order)
         VALUES ({menu_id}, {day}, {topic}, {time}, {duration}, {sort_order})"
    )
    .insert()
    .await?;
    Ok(())
}

async fn restore_media_tx(
    tx: &mut laravel::db::Transaction<'_>,
    payload: &Value,
) -> laravel::Result<()> {
    let menu_id = menu_id_for_restore_tx(tx, payload).await?;
    let src = payload["src"].as_str().or_abort(400)?.to_owned();
    let caption = payload["caption"].as_str().unwrap_or_default().to_owned();
    let date = payload["date"].as_str().unwrap_or_default().to_owned();
    let sort_order = payload["sort_order"].as_i64().unwrap_or(0) as i32;
    laravel::db::query!(
        tx,
        "INSERT INTO media_items(menu_id, src, caption, date, sort_order)
         VALUES ({menu_id}, {src}, {caption}, {date}, {sort_order})"
    )
    .insert()
    .await?;
    Ok(())
}
