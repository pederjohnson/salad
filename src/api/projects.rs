//! - `GET /api/projects` lists every project, active or not, for drop-downs.
//!   Officers only.
//!
//! TO DO: what the Projects page needs (frontend/src/routes/projects.tsx).

use axum::{Json, Router, routing::get};

use super::{AppError, AppState, Db, RequireOfficer};
use crate::domain::projects::{self, Project};

pub fn router() -> Router<AppState> {
	Router::new().route("/", get(list))
}

async fn list(
	_: RequireOfficer,
	Db(mut conn): Db,
) -> Result<Json<Vec<Project>>, AppError> {
	Ok(Json(projects::list_projects(&mut conn).await?))
}
