//! Sign-in endpoints. The `AuthUser` extractor they create sessions for is
//! in extract.rs.
//!
//! 1. `POST /api/auth/code` with `{"net_id": "abc123456"}` emails a code to
//!    abc123456@utdallas.edu.
//! 2. `POST /api/auth/verify` with `{"net_id": ..., "code": "123456"}`
//!    returns `{"token": ..., "expires_at": ...}`.
//! 3. Send `Authorization: Bearer <token>` on later requests.
//!
//! - `GET /api/auth/me` says who is signed in, and their role.
//! - `POST /api/auth/signout` ends this session, but not the member's others.
//!
//! A code lasts 10 minutes and allows 5 wrong guesses, and a new one can be
//! sent every 60 seconds. A session lasts 14 days. Those rules are enforced by
//! the database, in migrations/0003_auth.

use axum::{
	Json, Router,
	http::StatusCode,
	routing::{get, post},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::{AppError, AppState, AuthUser, Db};
use crate::domain::auth::{self, Role};
use crate::domain::members;

/// Until sign-in emails are sent, debug builds accept any 6-digit code for
/// any member, without asking for a code first.
/// Release builds check the code for real, so nobody can sign in to a
/// release build until sending is implemented in `send_sign_in_code`.
const ACCEPT_ANY_CODE: bool = cfg!(debug_assertions);

pub fn router() -> Router<AppState> {
	Router::new()
		.route("/code", post(request_code))
		.route("/verify", post(verify_code))
		.route("/me", get(me))
		.route("/signout", post(sign_out))
}

/// Trims and lowercases a NetID, then checks it looks like abc123456.
pub(super) fn normalize_net_id(raw: &str) -> Result<String, AppError> {
	let net_id = raw.trim().to_ascii_lowercase();
	let (letters, digits) = net_id.split_at_checked(3).unwrap_or(("", ""));
	let valid = letters.len() == 3
		&& letters.bytes().all(|b| b.is_ascii_lowercase())
		&& digits.len() == 6
		&& digits.bytes().all(|b| b.is_ascii_digit());
	if valid {
		Ok(net_id)
	} else {
		Err(AppError::BadRequest("NetID should look like abc123456"))
	}
}

/// TODO: email `code` to `net_id`@utdallas.edu. Never log the code itself once email works.
fn send_signin_code(net_id: &str, _code: &str) {
	tracing::info!(
		"not sending sign-in code {_code} to {net_id}@utdallas.edu: email isn't set up"
	);
}

#[derive(Deserialize)]
struct CodeRequest {
	net_id: String,
}

/// Always answers the same way for a valid NetID, member or not, so this
/// can't be used to find out who is in the club.
async fn request_code(
	Db(mut conn): Db,
	Json(body): Json<CodeRequest>,
) -> Result<(StatusCode, Json<Value>), AppError> {
	let net_id = normalize_net_id(&body.net_id)?;

	if let Some(code) = auth::issue_login_code(&mut conn, &net_id).await? {
		send_signin_code(&net_id, &code);
	}

	Ok((
		StatusCode::ACCEPTED,
		Json(json!({
			"message": format!(
				"A code was sent to {net_id}@utdallas.edu"
			),
		})),
	))
}

#[derive(Deserialize)]
struct VerifyRequest {
	net_id: String,
	code: String,
}

#[derive(Serialize)]
struct SessionResponse {
	token: String,
	expires_at: DateTime<Utc>,
}

/// A wrong, expired, or used-up code, and a NetID that isn't a member's, all
/// answer 401 with the same message.
async fn verify_code(
	Db(mut conn): Db,
	Json(body): Json<VerifyRequest>,
) -> Result<Json<SessionResponse>, AppError> {
	let net_id = normalize_net_id(&body.net_id)?;
	let code = body.code.trim().to_string();
	if code.len() != 6 || !code.bytes().all(|b| b.is_ascii_digit()) {
		return Err(AppError::BadRequest("The code should be 6 digits"));
	}

	// Debug builds skip the code entirely, but still sign in only members.
	let accepted = if ACCEPT_ANY_CODE {
		members::member_detail(&mut conn, &net_id).await?.is_some()
	} else {
		auth::redeem_login_code(&mut conn, &net_id, &code).await?
	};
	if !accepted {
		return Err(AppError::Unauthorized);
	}
	let (token, expires_at) = auth::create_session(&mut conn, &net_id).await?;
	Ok(Json(SessionResponse { token, expires_at }))
}

#[derive(Serialize)]
struct MeResponse {
	net_id: String,
	first_name: String,
	last_name: String,
	/// `"role"`, plus `"project"` for a lead.
	#[serde(flatten)]
	role: Role,
}

async fn me(user: AuthUser) -> Json<MeResponse> {
	let m = user.member;
	Json(MeResponse {
		net_id: m.net_id,
		first_name: m.first_name,
		last_name: m.last_name,
		role: m.role,
	})
}

async fn sign_out(
	user: AuthUser,
	Db(mut conn): Db,
) -> Result<StatusCode, AppError> {
	auth::delete_session(&mut conn, &user.token).await?;
	Ok(StatusCode::NO_CONTENT)
}
