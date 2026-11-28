use diesel::prelude::*;
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use serde::Serialize;

use crate::schema::majors;

/// A row of the `majors` table. A member's `major` must be one of these names.
#[derive(Queryable, Selectable, Serialize, Debug)]
#[diesel(table_name = crate::schema::majors)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct Major {
	pub name: String,
	pub description: String,
}

/// Every major, sorted by name.
pub async fn list_majors(
	conn: &mut AsyncPgConnection,
) -> QueryResult<Vec<Major>> {
	majors::table
		.select(Major::as_select())
		.order(majors::name)
		.load(conn)
		.await
}
