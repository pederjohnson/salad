//! The officer-only member list. Every route here takes `RequireOfficer`,
//! which is what makes it officer-only (see extract.rs).
//!
//! - `GET /api/members` lists every member, with the semesters they paid dues
//!   for, and how often they came to each project's events.
//! - `POST /api/members` creates a member.
//! - `GET /api/members/{net_id}` has everything about one member.
//! - `PATCH /api/members/{net_id}` changes some of a member's details, or their
//!   role. Officers can't change their own role, so there's always at least one
//!   officer.

use axum::{Json, Router, extract::Path, http::StatusCode, routing::get};
use serde::{Deserialize, Serialize};

use super::{AppError, AppState, Db, RequireOfficer, auth::normalize_net_id};
use crate::domain::members::{
	self, MemberChanges, MemberDetail, MemberSummary, NewMember,
};
use crate::domain::{auth::Role, events::today, projects, terms};

pub fn router() -> Router<AppState> {
	Router::new()
		.route("/", get(list).post(create))
		.route("/{net_id}", get(detail).patch(update))
}

#[derive(Serialize)]
struct ListResponse {
	/// Every semester so far, newest first. The first is the current one.
	semesters: Vec<String>,
	/// Newest first.
	members: Vec<MemberSummary>,
}

async fn list(
	_: RequireOfficer,
	Db(mut conn): Db,
) -> Result<Json<ListResponse>, AppError> {
	let today = today(&mut conn).await?;
	let terms = terms::terms_started_by(&mut conn, today).await?;
	let members = members::list_members(&mut conn, &terms).await?;
	Ok(Json(ListResponse {
		semesters: terms.into_iter().map(|term| term.semester).collect(),
		members,
	}))
}

async fn detail(
	_: RequireOfficer,
	Db(mut conn): Db,
	Path(net_id): Path<String>,
) -> Result<Json<MemberDetail>, AppError> {
	let net_id = normalize_net_id(&net_id)?;
	members::member_detail(&mut conn, &net_id)
		.await?
		.map(Json)
		.ok_or(AppError::NotFound("No member with that NetID"))
}

/// The body of `POST /api/members`. Unknown fields are rejected.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CreateRequest {
	net_id: String,
	first_name: String,
	last_name: String,
	/// Optional; an empty string means none.
	major: Option<String>,
}

/// Responds 201 with the new member, in the same shape as
/// `GET /api/members/{net_id}`, or 400 or 409 if a field is invalid (in which
/// case nothing is created).
async fn create(
	_: RequireOfficer,
	Db(mut conn): Db,
	Json(body): Json<CreateRequest>,
) -> Result<(StatusCode, Json<MemberDetail>), AppError> {
	let new = NewMember {
		net_id: normalize_net_id(&body.net_id)?,
		first_name: non_empty(body.first_name, "First name can't be empty")?,
		last_name: non_empty(body.last_name, "Last name can't be empty")?,
		major: clearable(body.major).flatten(),
	};
	let member = members::create_member(&mut conn, new).await?;
	Ok((StatusCode::CREATED, Json(member)))
}

/// The body of `PATCH /api/members/{net_id}`. Send only the fields that
/// changed; the NetID in the path says whose. Unknown fields are rejected, so
/// a typo can't be silently ignored.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UpdateRequest {
	/// Their new NetID.
	net_id: Option<String>,
	first_name: Option<String>,
	last_name: Option<String>,
	/// An empty string clears it.
	major: Option<String>,
	/// An empty string clears it.
	card_id: Option<String>,
	/// `{"role": "member"}`, `{"role": "officer"}`, or
	/// `{"role": "lead", "project": ...}`. The project must be active.
	role: Option<Role>,
}

/// Responds 204 if the changes were saved, 404 if there's no such member,
/// and 400 or 409 if a change is invalid (in which case nothing is saved).
async fn update(
	RequireOfficer(me): RequireOfficer,
	Db(mut conn): Db,
	Path(net_id): Path<String>,
	Json(body): Json<UpdateRequest>,
) -> Result<StatusCode, AppError> {
	let net_id = normalize_net_id(&net_id)?;

	let changes = MemberChanges {
		net_id: body.net_id.as_deref().map(normalize_net_id).transpose()?,
		first_name: required(body.first_name, "First name can't be empty")?,
		last_name: required(body.last_name, "Last name can't be empty")?,
		major: clearable(body.major),
		card_id: clearable(body.card_id),
	};

	if changes.is_empty() && body.role.is_none() {
		return Err(AppError::BadRequest("Nothing to change"));
	}
	if body.role.is_some() && net_id == me.net_id {
		return Err(AppError::BadRequest("You can't change your own role"));
	}
	if let Some(Role::Lead { project }) = &body.role
		&& projects::is_active(&mut conn, project).await? == Some(false)
	{
		return Err(AppError::BadRequest("That project is inactive"));
	}
	if members::update_member(&mut conn, &net_id, changes, body.role).await? {
		Ok(StatusCode::NO_CONTENT)
	} else {
		Err(AppError::NotFound("No member with that NetID"))
	}
}

/// For a column that can't be empty: trims it, and rejects an empty string.
pub(super) fn non_empty(
	value: String,
	empty_message: &'static str,
) -> Result<String, AppError> {
	let value = value.trim();
	if value.is_empty() {
		return Err(AppError::BadRequest(empty_message));
	}
	Ok(value.to_string())
}

/// `non_empty` for a field that may be left out (`None`).
pub(super) fn required(
	value: Option<String>,
	empty_message: &'static str,
) -> Result<Option<String>, AppError> {
	value.map(|v| non_empty(v, empty_message)).transpose()
}

/// For a nullable column edited in a text box: trims it, and treats an empty
/// string as clearing it (`Some(None)`).
pub(super) fn clearable(value: Option<String>) -> Option<Option<String>> {
	value.map(|v| {
		let v = v.trim();
		(!v.is_empty()).then(|| v.to_string())
	})
}
