use chrono::NaiveDate;
use diesel::dsl::{count, now};
use diesel::prelude::*;
use diesel::sql_types::Timestamptz;
use diesel_async::{AsyncConnection, AsyncPgConnection, RunQueryDsl};
use serde::Serialize;
use uuid::Uuid;

use crate::domain::payments::sql::has_paid_term;
use crate::schema::{attendance, events, members, reservations, terms};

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

/// An event's own columns, without its ID. This is what an officer fills in to
/// create one.
#[derive(Queryable, Selectable, Insertable, Serialize, Debug)]
#[diesel(table_name = crate::schema::events)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct EventFields {
	pub name: String,
	pub date: NaiveDate,
	/// Must match a `projects.name`. `None` for a club-wide event.
	pub project: Option<String>,
	/// Whether members can check in by scanning the event's QR code.
	pub qr_allowed: bool,
}

/// Everything about one event.
#[derive(Serialize, Debug)]
pub struct EventDetail {
	pub id: Uuid,
	#[serde(flatten)]
	pub fields: EventFields,
	/// Everyone who attended, latest first, then everyone who only reserved,
	/// also latest first.
	pub members: Vec<EventMember>,
}

/// One member who attended an event or reserved a spot, or both. Loaded
/// straight from the query in `event_detail`, whose columns must be in this
/// order.
#[derive(Queryable, Serialize, Debug)]
pub struct EventMember {
	pub net_id: String,
	pub first_name: String,
	pub last_name: String,
	/// Whether they paid dues for the term the event is in.
	pub paid: bool,
	pub attended: bool,
	pub reserved: bool,
}

/// `None` if there's no such event.
pub async fn event_detail(
	conn: &mut AsyncPgConnection,
	id: Uuid,
) -> QueryResult<Option<EventDetail>> {
	let fields: Option<EventFields> = events::table
		.find(id)
		.select(EventFields::as_select())
		.first(conn)
		.await
		.optional()?;
	let Some(fields) = fields else {
		return Ok(None);
	};

	// The term the event is in: the latest one to start by its date.
	let term: Option<String> = terms::table
		.filter(terms::effective_date.le(fields.date))
		.order(terms::effective_date.desc())
		.select(terms::semester)
		.first(conn)
		.await
		.optional()?;
	// An event from before the first term has none. Nobody has paid for a term
	// that doesn't exist, so an empty name makes everyone unpaid.
	let term = term.unwrap_or_default();

	// Joins each member to their attendance and reservation for this event, and
	// keeps those with at least one of the two.
	let members = members::table
		.left_join(
			attendance::table.on(attendance::net_id
				.eq(members::net_id)
				.and(attendance::event_id.eq(id))),
		)
		.left_join(
			reservations::table.on(reservations::net_id
				.eq(members::net_id)
				.and(reservations::event_id.eq(id))),
		)
		.filter(
			attendance::net_id
				.nullable()
				.is_not_null()
				.or(reservations::net_id.nullable().is_not_null()),
		)
		.select((
			members::net_id,
			members::first_name,
			members::last_name,
			has_paid_term(members::net_id, term),
			attendance::net_id.nullable().is_not_null(),
			reservations::net_id.nullable().is_not_null(),
		))
		.order((
			attendance::time.nullable().desc().nulls_last(),
			reservations::time.nullable().desc(),
		))
		.load(conn)
		.await?;

	Ok(Some(EventDetail {
		id,
		fields,
		members,
	}))
}

/// Creates an event and returns its ID.
pub async fn create_event(
	conn: &mut AsyncPgConnection,
	new: EventFields,
) -> QueryResult<Uuid> {
	diesel::insert_into(events::table)
		.values(&new)
		.returning(events::id)
		.get_result(conn)
		.await
}

/// Changes to one event's row. `None` leaves a column as it is. `project` can
/// be NULL, so it has a second `Option` (see `MemberChanges` in members.rs).
#[derive(AsChangeset, Default, Debug)]
#[diesel(table_name = crate::schema::events)]
pub struct EventChanges {
	pub name: Option<String>,
	pub date: Option<NaiveDate>,
	/// Must match a `projects.name`.
	pub project: Option<Option<String>>,
	pub qr_allowed: Option<bool>,
}

impl EventChanges {
	pub fn is_empty(&self) -> bool {
		// Listing every field means adding one won't compile until it's
		// handled here too.
		let EventChanges {
			name,
			date,
			project,
			qr_allowed,
		} = self;
		name.is_none()
			&& date.is_none()
			&& project.is_none()
			&& qr_allowed.is_none()
	}
}

/// Saves `changes`, and deletes the attendance and reservations of everyone in
/// `remove_members`. It's one transaction, so either all of it is saved or none
/// of it is.
///
/// Returns `false` if there's no such event. A NetID that isn't in the event is
/// ignored, since someone else may have just removed it.
pub async fn update_event(
	conn: &mut AsyncPgConnection,
	id: Uuid,
	changes: EventChanges,
	remove_members: &[String],
) -> QueryResult<bool> {
	conn.transaction(async |conn| {
		if event_date(conn, id).await?.is_none() {
			return Ok(false);
		}
		// Diesel refuses to build an `UPDATE` that changes nothing
		if !changes.is_empty() {
			diesel::update(events::table.find(id))
				.set(&changes)
				.execute(conn)
				.await?;
		}
		diesel::delete(attendance::table)
			.filter(attendance::event_id.eq(id))
			.filter(attendance::net_id.eq_any(remove_members))
			.execute(conn)
			.await?;
		diesel::delete(reservations::table)
			.filter(reservations::event_id.eq(id))
			.filter(reservations::net_id.eq_any(remove_members))
			.execute(conn)
			.await?;
		Ok(true)
	})
	.await
}

/// Returns `false` if there's no such event. Fails with a restrict violation if
/// anyone attended or reserved.
pub async fn delete_event(
	conn: &mut AsyncPgConnection,
	id: Uuid,
) -> QueryResult<bool> {
	let deleted = diesel::delete(events::table.find(id)).execute(conn).await?;
	Ok(deleted == 1)
}

/// `None` if there's no such event.
pub async fn event_date(
	conn: &mut AsyncPgConnection,
	id: Uuid,
) -> QueryResult<Option<NaiveDate>> {
	events::table
		.find(id)
		.select(events::date)
		.first(conn)
		.await
		.optional()
}

/// Fails with a unique violation if they already reserved.
pub async fn reserve(
	conn: &mut AsyncPgConnection,
	id: Uuid,
	net_id: &str,
) -> QueryResult<()> {
	diesel::insert_into(reservations::table)
		.values((
			reservations::event_id.eq(id),
			reservations::net_id.eq(net_id),
		))
		.execute(conn)
		.await?;
	Ok(())
}

/// Checks a member in by hand, not by QR code. Fails with a unique violation if
/// they're already checked in.
pub async fn check_in(
	conn: &mut AsyncPgConnection,
	id: Uuid,
	net_id: &str,
) -> QueryResult<()> {
	diesel::insert_into(attendance::table)
		.values((
			attendance::event_id.eq(id),
			attendance::net_id.eq(net_id),
			attendance::qr.eq(false),
		))
		.execute(conn)
		.await?;
	Ok(())
}
