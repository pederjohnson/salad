//! Events. Officers only for now: every route here takes `RequireOfficer`.
//!
//! - `GET /api/events` lists every event with how many members came, and every
//!   project with its color.
//!
//! TO DO, for the Event Modal (frontend/src/components/EventModal.tsx):
//!
//! - `GET /api/events/{id}`: the event, with every member who attended or
//!   reserved, and whether they paid dues for the term the event is in.
//! - `POST /api/events` creates an event.
//! - `PATCH /api/events/{id}` changes its name, date, project, or `qr_allowed`,
//!   and removes the members whose NetIDs are in `remove_members`. Removing a
//!   member deletes both their attendance and their reservation. All of it is
//!   one transaction, so either everything is saved or nothing is.
//! - `DELETE /api/events/{id}` refuses if anyone attended or reserved. The
//!   database only refuses for attendance: it deletes reservations along with
//!   the event, so check for those here.
//! - `POST /api/events/{id}/reservations` reserves a spot for a member. Only
//!   before the event's date.
//! - `POST /api/events/{id}/attendance` checks a member in. Only from the
//!   event's date on.

use axum::{Json, Router, routing::get};
use chrono::NaiveDate;
use serde::Serialize;

use super::{AppError, AppState, Db, RequireOfficer};
use crate::domain::events::{self, EventSummary};
use crate::domain::projects::{self, Project};

pub fn router() -> Router<AppState> {
	Router::new().route("/", get(list))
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
