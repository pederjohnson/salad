//! Events. Officers only for now: every route here takes `RequireOfficer`.
//!
//! - `GET /api/events` lists every event with how many members came, and every
//!   project with its color.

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
