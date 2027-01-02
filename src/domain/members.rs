use std::collections::HashMap;

use chrono::{DateTime, NaiveDate, Utc};
use diesel::prelude::*;
use diesel_async::{AsyncConnection, AsyncPgConnection, RunQueryDsl};
use serde::Serialize;

use crate::domain::auth::Role;
use crate::domain::events::{sql::club_date, today};
use crate::domain::payments::{self, TermPayment, sql::has_paid_term};
use crate::domain::terms::{Term, semester_on, term_on};
use crate::schema::{attendance, events, members, staff, term_payments, terms};

/// A row of the `members` table. Select it with `Member::as_select()`, and
/// embed it in a response with `#[serde(flatten)]` to send every column.
#[derive(Queryable, Selectable, Serialize, Debug)]
#[diesel(table_name = crate::schema::members)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct Member {
	net_id: String,
	first_name: String,
	last_name: String,
	date_joined: DateTime<Utc>,
	discord_id: Option<String>,
	card_id: Option<String>,
	major: Option<String>,
}

/// The fields an officer fills in to create a member. The rest of the row
/// takes its defaults: `date_joined` is now, and the IDs start empty.
#[derive(Insertable, Debug)]
#[diesel(table_name = crate::schema::members)]
#[diesel(check_for_backend(diesel::pg::Pg))]
pub struct NewMember {
	pub net_id: String,
	pub first_name: String,
	pub last_name: String,
	/// Must match a `majors.name`.
	pub major: Option<String>,
}

/// Creates a member and returns everything about them, as `member_detail`
/// would. Never overwrites: a taken NetID fails with a unique violation.
pub async fn create_member(
	conn: &mut AsyncPgConnection,
	new: NewMember,
) -> QueryResult<MemberDetail> {
	conn.transaction(async |conn| {
		diesel::insert_into(members::table)
			.values(&new)
			.execute(conn)
			.await?;
		// The row was just inserted, so it's there.
		member_detail(conn, &new.net_id)
			.await?
			.ok_or(diesel::result::Error::NotFound)
	})
	.await
}

/// Changes to one member's `members` row, turned into a single `UPDATE` by
/// Diesel's `AsChangeset`. Each field is a column, and the outer `Option` says
/// whether to touch it: `None` leaves the column out of the `UPDATE`.
///
/// Columns that can be NULL (`major`, `card_id`) need a second `Option` for the
/// value itself, because an edit can do three different things to them:
///
/// | Value                 | SQL                     | Meaning           |
/// |-----------------------|-------------------------|-------------------|
/// | `None`                | (column left out)       | keep it as it is  |
/// | `Some(None)`          | `SET major = NULL`      | clear it          |
/// | `Some(Some("CS"))`    | `SET major = 'CS'`      | change it         |
///
/// A plain `Option<String>` can only say two of these. Diesel's alternative,
/// `#[diesel(treat_none_as_null = true)]`, makes `None` mean "clear", so every
/// update would wipe the major unless the caller re-sent it.
///
/// Columns that can't be NULL (`net_id`, the names) only need "keep" or
/// "change", so they have a single `Option`.
#[derive(AsChangeset, Default, Debug)]
#[diesel(table_name = crate::schema::members)]
pub struct MemberChanges {
	pub net_id: Option<String>,
	pub first_name: Option<String>,
	pub last_name: Option<String>,
	/// Must match a `majors.name`. See above for why this is a double `Option`.
	pub major: Option<Option<String>>,
	/// See above for why this is a double `Option`.
	pub card_id: Option<Option<String>>,
}

impl MemberChanges {
	pub fn is_empty(&self) -> bool {
		// Listing every field means adding one won't compile until it's
		// handled here too.
		let MemberChanges {
			net_id,
			first_name,
			last_name,
			major,
			card_id,
		} = self;
		net_id.is_none()
			&& first_name.is_none()
			&& last_name.is_none()
			&& major.is_none()
			&& card_id.is_none()
	}
}

/// Saves `changes` to `net_id`'s row, and gives them `role` unless it's `None`.
/// It's one transaction, so either all of it is saved or none of it is. Never
/// creates a member: returns `false` if `net_id` isn't one.
///
/// A new NetID carries over to their staff row, payments, and sessions
/// (`ON UPDATE CASCADE`).
pub async fn update_member(
	conn: &mut AsyncPgConnection,
	net_id: &str,
	changes: MemberChanges,
	role: Option<Role>,
) -> QueryResult<bool> {
	conn.transaction(async |conn| {
		let exists: bool =
			diesel::select(diesel::dsl::exists(members::table.find(net_id)))
				.get_result(conn)
				.await?;
		if !exists {
			return Ok(false);
		}
		// Before `changes`, which may give them a new NetID
		if let Some(role) = role {
			set_role(conn, net_id, role).await?;
		}
		// Diesel refuses to build an `UPDATE` that changes nothing
		if !changes.is_empty() {
			diesel::update(members::table.find(net_id))
				.set(&changes)
				.execute(conn)
				.await?;
		}
		Ok(true)
	})
	.await
}

/// Replaces `net_id`'s row in `staff`. Officers have no project, and general
/// members have no row (see migrations/0001_initial).
async fn set_role(
	conn: &mut AsyncPgConnection,
	net_id: &str,
	role: Role,
) -> QueryResult<()> {
	diesel::delete(staff::table.find(net_id))
		.execute(conn)
		.await?;
	let project = match role {
		Role::Member => return Ok(()),
		Role::Lead { project } => Some(project),
		Role::Officer => None,
	};
	diesel::insert_into(staff::table)
		.values((staff::net_id.eq(net_id), staff::project.eq(project)))
		.execute(conn)
		.await?;
	Ok(())
}

/// One row of the members table that officers see. The browser works out every
/// filter from these, so choosing one doesn't need another request.
#[derive(Serialize, Debug)]
pub struct MemberSummary {
	pub net_id: String,
	pub first_name: String,
	pub last_name: String,
	/// The semester they joined in. `None` if it was before the first term.
	pub joined: Option<String>,
	pub has_major: bool,
	#[serde(flatten)]
	pub role: Role,
	/// Every semester they paid dues for, newest first.
	pub terms_paid: Vec<String>,
	/// What they've attended, latest first. Empty if they never came.
	pub attendance: Vec<Attendance>,
}

/// How often a member came to one project's events in one semester.
#[derive(Serialize, Debug)]
pub struct Attendance {
	/// `None` if the events were before the first term.
	pub semester: Option<String>,
	/// `None` for club-wide events.
	pub project: Option<String>,
	/// How many of them they came to. Never 0.
	pub events: u32,
	/// The day of the latest one they came to.
	pub last: NaiveDate,
}

/// Every member, newest first, whether or not they're active. Members who
/// joined at the same moment (such as a batch import) are sorted by name.
///
/// `terms` is every term so far, from `terms_started_by`.
pub async fn list_members(
	conn: &mut AsyncPgConnection,
	terms: &[Term],
) -> QueryResult<Vec<MemberSummary>> {
	// Three queries, joined by NetID here. Joining them in SQL would repeat each
	// member once for every combination of their payments and events.
	let mut terms_paid = terms_paid_by_member(conn, terms).await?;
	let mut attendance = attendance_by_member(conn, terms).await?;
	let rows: Vec<(String, String, String, NaiveDate, bool, Role)> =
		members::table
			.left_join(staff::table)
			.select((
				members::net_id,
				members::first_name,
				members::last_name,
				club_date(members::date_joined),
				members::major.is_not_null(),
				Role::columns(),
			))
			.order((
				members::date_joined.desc(),
				members::last_name,
				members::first_name,
			))
			.load(conn)
			.await?;

	let mut list = Vec::new();
	for (net_id, first_name, last_name, joined, has_major, role) in rows {
		list.push(MemberSummary {
			terms_paid: terms_paid.remove(&net_id).unwrap_or_default(),
			attendance: attendance.remove(&net_id).unwrap_or_default(),
			net_id,
			first_name,
			last_name,
			joined: semester_on(terms, joined),
			has_major,
			role,
		});
	}
	Ok(list)
}

/// The semesters each member paid dues for, by NetID. A payment counts toward
/// the term it was made in, like in `has_paid_term`.
async fn terms_paid_by_member(
	conn: &mut AsyncPgConnection,
	terms: &[Term],
) -> QueryResult<HashMap<String, Vec<String>>> {
	let payments: Vec<(String, NaiveDate)> = term_payments::table
		.select((
			term_payments::net_id,
			club_date(term_payments::time_purchased),
		))
		.order(term_payments::time_purchased.desc())
		.load(conn)
		.await?;

	let mut by_member: HashMap<String, Vec<String>> = HashMap::new();
	for (net_id, date) in payments {
		let Some(semester) = semester_on(terms, date) else {
			continue;
		};
		let paid = by_member.entry(net_id).or_default();
		// Someone may have paid twice in one term
		if !paid.contains(&semester) {
			paid.push(semester);
		}
	}
	Ok(by_member)
}

/// What each member has attended, by NetID.
async fn attendance_by_member(
	conn: &mut AsyncPgConnection,
	terms: &[Term],
) -> QueryResult<HashMap<String, Vec<Attendance>>> {
	let check_ins: Vec<(String, Option<String>, NaiveDate)> = attendance::table
		.inner_join(events::table)
		.select((attendance::net_id, events::project, events::date))
		.order(events::date.desc())
		.load(conn)
		.await?;

	let mut by_member: HashMap<String, Vec<Attendance>> = HashMap::new();
	for (net_id, project, date) in check_ins {
		let semester = semester_on(terms, date);
		let attended = by_member.entry(net_id).or_default();
		let same = attended
			.iter_mut()
			.find(|a| a.semester == semester && a.project == project);
		match same {
			Some(a) => a.events += 1,
			// The latest comes first, so this is the last time they came
			None => attended.push(Attendance {
				semester,
				project,
				events: 1,
				last: date,
			}),
		}
	}
	Ok(by_member)
}

/// Everything about one member, for officers.
#[derive(Serialize, Debug)]
pub struct MemberDetail {
	/// Every column of their `members` row.
	#[serde(flatten)]
	pub member: Member,
	#[serde(flatten)]
	pub role: Role,
	/// The term it is now. `None` if none has started yet.
	pub current_term: Option<String>,
	/// Every term they paid dues for, newest first.
	pub terms_paid: Vec<String>,
	/// Newest first.
	pub payments: Vec<TermPayment>,
}

/// `None` if `net_id` isn't a member.
pub async fn member_detail(
	conn: &mut AsyncPgConnection,
	net_id: &str,
) -> QueryResult<Option<MemberDetail>> {
	let row: Option<(Member, Role)> = members::table
		.left_join(staff::table)
		.filter(members::net_id.eq(net_id))
		.select((Member::as_select(), Role::columns()))
		.first(conn)
		.await
		.optional()?;
	let Some((member, role)) = row else {
		return Ok(None);
	};

	let terms_paid = terms::table
		.filter(has_paid_term(net_id, terms::semester))
		.order(terms::effective_date.desc())
		.select(terms::semester)
		.load(conn)
		.await?;
	let payments = payments::payments_for(conn, net_id).await?;
	let today = today(conn).await?;
	let current_term = term_on(conn, today).await?;

	Ok(Some(MemberDetail {
		member,
		role,
		current_term,
		terms_paid,
		payments,
	}))
}
