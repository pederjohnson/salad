use chrono::NaiveDate;
use diesel::prelude::*;
use diesel_async::{AsyncPgConnection, RunQueryDsl};

use crate::schema::terms;

#[derive(Queryable, Selectable, Insertable, Identifiable, Debug)]
#[diesel(table_name = crate::schema::terms)]
#[diesel(primary_key(semester))]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct Term {
	semester: String,
	normal_fee_cents: i32,
	effective_date: NaiveDate,
	late_fee_cents: Option<i32>,
	due_date: Option<NaiveDate>,
}

pub async fn create_term(
	conn: &mut AsyncPgConnection,
	t: &Term,
) -> QueryResult<usize> {
	diesel::insert_into(terms::table)
		.values(t)
		.execute(conn)
		.await
}

/// The term a day is in: the latest one to start by then. `None` if it's before
/// the first term.
pub async fn term_on(
	conn: &mut AsyncPgConnection,
	date: NaiveDate,
) -> QueryResult<Option<String>> {
	terms::table
		.filter(terms::effective_date.le(date))
		.order(terms::effective_date.desc())
		.select(terms::semester)
		.first(conn)
		.await
		.optional()
}
