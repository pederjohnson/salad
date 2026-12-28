//! Events. Officers only for now: every route here takes `RequireOfficer`.
//!
//! - `GET /api/events` lists every event with how many members came, and every
//!   project with its color.
//!
//! - `POST /api/events` creates an event.
//! - `GET /api/events/{id}` is everything about one event, with every member who
//!   attended or reserved.
//! - `PATCH /api/events/{id}` changes its name, date, project, or `qr_allowed`,
//!   and removes the members whose NetIDs are in `remove_members`.
//! - `DELETE /api/events/{id}` deletes the event. The database refuses if
//!   anyone attended or reserved (migrations/0004_events).
//! - `POST /api/events/{id}/reservations` reserves a spot for a member. Only
//!   before the event's date.
//! - `POST /api/events/{id}/attendance` checks a member in. Only from the
//!   event's date on.

use axum::{
	Json, Router,
	extract::Path,
	http::StatusCode,
	routing::{get, post},
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::{
	AppError, AppState, Db, RequireOfficer,
	auth::normalize_net_id,
	members::{clearable, non_empty, required},
};
use crate::domain::events::{
	self, EventChanges, EventDetail, EventFields, EventSummary,
};
use crate::domain::projects::{self, Project};

const EMPTY_NAME: &str = "Name can't be empty";
const NO_SUCH_EVENT: AppError = AppError::NotFound("No such event");

pub fn router() -> Router<AppState> {
	Router::new()
		.route("/", get(list).post(create))
		.route("/{id}", get(detail).patch(update).delete(remove))
		.route("/{id}/reservations", post(reserve))
		.route("/{id}/attendance", post(check_in))
}

#[derive(Serialize)]
struct ListResponse {
	/// Today in the club's time zone. The browser compares event dates to this
	/// rather than its own clock, which may be in another time zone.
	today: NaiveDate,
	/// Every project, including inactive ones: their past events are still
	/// listed, and need a color.
	projects: Vec<Project>,
	/// Latest first.
	events: Vec<EventSummary>,
}

async fn list(
	_: RequireOfficer,
	Db(mut conn): Db,
) -> Result<Json<ListResponse>, AppError> {
	Ok(Json(ListResponse {
		today: events::today(&mut conn).await?,
		projects: projects::list_projects(&mut conn).await?,
		events: events::list_events(&mut conn).await?,
	}))
}

async fn detail(
	_: RequireOfficer,
	Db(mut conn): Db,
	Path(id): Path<Uuid>,
) -> Result<Json<EventDetail>, AppError> {
	events::event_detail(&mut conn, id)
		.await?
		.map(Json)
		.ok_or(NO_SUCH_EVENT)
}

/// The body of `POST /api/events`. Unknown fields are rejected.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CreateRequest {
	name: String,
	date: NaiveDate,
	/// Optional; an empty string means club-wide.
	project: Option<String>,
	qr_allowed: bool,
}

#[derive(Serialize)]
struct CreateResponse {
	id: Uuid,
}

/// Responds 201 with the new event's ID.
async fn create(
	_: RequireOfficer,
	Db(mut conn): Db,
	Json(body): Json<CreateRequest>,
) -> Result<(StatusCode, Json<CreateResponse>), AppError> {
	let new = EventFields {
		name: non_empty(body.name, EMPTY_NAME)?,
		date: body.date,
		project: clearable(body.project).flatten(),
		qr_allowed: body.qr_allowed,
	};
	let id = events::create_event(&mut conn, new).await?;
	Ok((StatusCode::CREATED, Json(CreateResponse { id })))
}

/// The body of `PATCH /api/events/{id}`. Send only the fields that changed.
/// Unknown fields are rejected.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UpdateRequest {
	name: Option<String>,
	date: Option<NaiveDate>,
	/// An empty string makes the event club-wide.
	project: Option<String>,
	qr_allowed: Option<bool>,
	/// NetIDs whose attendance and reservation for this event are deleted.
	#[serde(default)]
	remove_members: Vec<String>,
}

/// Responds 204 if everything was saved. After any error, nothing was.
async fn update(
	_: RequireOfficer,
	Db(mut conn): Db,
	Path(id): Path<Uuid>,
	Json(body): Json<UpdateRequest>,
) -> Result<StatusCode, AppError> {
	let changes = EventChanges {
		name: required(body.name, EMPTY_NAME)?,
		date: body.date,
		project: clearable(body.project),
		qr_allowed: body.qr_allowed,
	};
	if events::update_event(&mut conn, id, changes, &body.remove_members)
		.await?
	{
		Ok(StatusCode::NO_CONTENT)
	} else {
		Err(NO_SUCH_EVENT)
	}
}

async fn remove(
	_: RequireOfficer,
	Db(mut conn): Db,
	Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
	if events::delete_event(&mut conn, id).await? {
		Ok(StatusCode::NO_CONTENT)
	} else {
		Err(NO_SUCH_EVENT)
	}
}

/// The body of the two requests that add a member to an event.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct AddMemberRequest {
	net_id: String,
}

async fn reserve(
	_: RequireOfficer,
	Db(mut conn): Db,
	Path(id): Path<Uuid>,
	Json(body): Json<AddMemberRequest>,
) -> Result<StatusCode, AppError> {
	let net_id = normalize_net_id(&body.net_id)?;
	let date = events::event_date(&mut conn, id)
		.await?
		.ok_or(NO_SUCH_EVENT)?;
	if events::today(&mut conn).await? >= date {
		return Err(AppError::BadRequest(
			"Reservations closed when the event's day began",
		));
	}
	events::reserve(&mut conn, id, &net_id).await?;
	Ok(StatusCode::NO_CONTENT)
}

async fn check_in(
	_: RequireOfficer,
	Db(mut conn): Db,
	Path(id): Path<Uuid>,
	Json(body): Json<AddMemberRequest>,
) -> Result<StatusCode, AppError> {
	let net_id = normalize_net_id(&body.net_id)?;
	let date = events::event_date(&mut conn, id)
		.await?
		.ok_or(NO_SUCH_EVENT)?;
	if events::today(&mut conn).await? < date {
		return Err(AppError::BadRequest(
			"Check-in opens on the day of the event",
		));
	}
	events::check_in(&mut conn, id, &net_id).await?;
	Ok(StatusCode::NO_CONTENT)
}
