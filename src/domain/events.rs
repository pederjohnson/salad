use chrono::NaiveDate;
use diesel::dsl::{count, now};
use diesel::prelude::*;
use diesel::sql_types::Timestamptz;
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use serde::Serialize;
use uuid::Uuid;

use crate::schema::{attendance, events};

mod sql {
	use diesel::expression::functions::declare_sql_function;
	use diesel::sql_types::{Date, Timestamptz};

	// Defined in migrations/0002_dues_logic. Arguments are passed by name, so
	// these parameter names must match the SQL function's.
	#[declare_sql_function(named_parameters = true)]
	extern "SQL" {
		/// The calendar day in the club's time zone at a given moment.
		fn club_date(at: Timestamptz) -> Date;
	}
}

/// One event in the Events Dashboard. Loaded straight from the query in
/// `list_events`, whose columns must be in this order.
#[derive(Queryable, Serialize, Debug)]
pub struct EventSummary {
	pub id: Uuid,
	pub name: String,
	pub date: NaiveDate,
	/// `None` for a club-wide event.
	pub project: Option<String>,
	/// How many members came. Reservations don't count.
	pub attendance: i64,
}

/// Every event, latest first, so future events come before past ones. Events
/// on the same day are sorted by name.
pub async fn list_events(
	conn: &mut AsyncPgConnection,
) -> QueryResult<Vec<EventSummary>> {
	events::table
		.left_join(attendance::table)
		.group_by(events::id)
		.select((
			events::id,
			events::name,
			events::date,
			events::project,
			// Counts 0 for an event nobody came to: its one joined row has a
			// NULL NetID, which `count` skips.
			count(attendance::net_id.nullable()),
		))
		.order((events::date.desc(), events::name))
		.load(conn)
		.await
}

/// Today's date in the club's time zone.
pub async fn today(conn: &mut AsyncPgConnection) -> QueryResult<NaiveDate> {
	diesel::select(sql::club_date(now.into_sql::<Timestamptz>()))
		.get_result(conn)
		.await
}
