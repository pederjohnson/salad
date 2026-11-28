//! - `GET /api/majors` lists every major, for drop-downs. Any signed-in user
//!   may read it, since majors aren't sensitive.

use axum::{Json, Router, routing::get};

use super::{AppError, AppState, AuthUser, Db};
use crate::domain::majors::{self, Major};

pub fn router() -> Router<AppState> {
	Router::new().route("/", get(list))
}

async fn list(
	_: AuthUser,
	Db(mut conn): Db,
) -> Result<Json<Vec<Major>>, AppError> {
	Ok(Json(majors::list_majors(&mut conn).await?))
}
