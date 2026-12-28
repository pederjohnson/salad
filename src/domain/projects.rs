use diesel::prelude::*;
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use serde::Serialize;

use crate::schema::projects;

/// A row of the `projects` table, without its description.
#[derive(Queryable, Selectable, Serialize, Debug)]
#[diesel(table_name = crate::schema::projects)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct Project {
	pub name: String,
	pub active: bool,
	/// Like `#206694`.
	pub color: String,
}

/// `None` if there's no such project.
pub async fn is_active(
	conn: &mut AsyncPgConnection,
	name: &str,
) -> QueryResult<Option<bool>> {
	projects::table
		.find(name)
		.select(projects::active)
		.first(conn)
		.await
		.optional()
}

/// Every project, active or not, sorted by name.
pub async fn list_projects(
	conn: &mut AsyncPgConnection,
) -> QueryResult<Vec<Project>> {
	projects::table
		.select(Project::as_select())
		.order(projects::name)
		.load(conn)
		.await
}
