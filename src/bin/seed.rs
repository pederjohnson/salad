//! Fills an empty local database with everything in `seeds/`, plus a large pool
//! of fictional members who attend events and pay dues.
//!
//! Run with `cargo run --bin seed`. For the real data, use the `import` binary
//! instead.
//!
//! The pool is random, so it's different every time. Every probability is a
//! constant below.

use std::error::Error;

use chrono::{DateTime, Datelike, Days, NaiveDate, Utc, Weekday};
use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use rand::seq::IndexedRandom;
use rand::{random_bool, random_range};
use salad::domain::payments::PaymentMethod;
use salad::schema::{
	attendance, events, majors, members, staff, term_payments, terms,
};
use uuid::Uuid;

const MAJORS: &str = include_str!("../../seeds/majors.sql");
const TERMS: &str = include_str!("../../seeds/terms.sql");
const PROJECTS: &str = include_str!("../../seeds/projects.sql");

// Projects that members are split between, spelled as in `seeds/projects.sql`.
const SRP: &str = "Solis Rover Project";
const VEX: &str = "VEX U";
const PLANTS: &str = "Plant Combat";

/// The percentage of members in each project.
const PROJECT_WEIGHTS: [(&str, u32); 3] = [(SRP, 60), (VEX, 30), (PLANTS, 10)];

/// The percentage of members with each major. The rest have a random other one.
const MAJOR_WEIGHTS: [(&str, u32); 6] = [
	("CS", 40),
	("MECH", 20),
	("CE", 15),
	("EE", 10),
	("BMEN", 5),
	("SE", 4),
];

/// Chance that a new member's first event is the kickoff, not a later one.
const JOINS_AT_KICKOFF: f64 = 0.9;
/// Chance that a member goes to any one meeting they're invited to.
const ATTENDS_MEETING: f64 = 0.9;
/// Chance that a new member never comes back after their first event.
const QUITS_AFTER_FIRST: f64 = 0.5;
/// Chance that a new member never comes back after their second event.
const QUITS_AFTER_SECOND: f64 = 0.2;
/// Chance that a paid member stays for the next term.
const STAYS_NEXT_TERM: f64 = 0.4;
/// Chance that dues are paid in cash. Otherwise the method is `other`.
const PAYS_CASH: f64 = 0.2;

#[derive(Queryable)]
struct Term {
	/// Looks like `Fall 2026`.
	semester: String,
	normal_fee_cents: i32,
	effective_date: NaiveDate,
	late_fee_cents: Option<i32>,
	due_date: Option<NaiveDate>,
}

impl Term {
	fn is_fall(&self) -> bool {
		self.semester.starts_with("Fall")
	}

	fn date(&self, month: u32, day: u32) -> NaiveDate {
		NaiveDate::from_ymd_opt(self.effective_date.year(), month, day)
			.expect("only called with real dates")
	}

	/// The first Wednesday on or after August 20 or January 20.
	fn kickoff_date(&self) -> NaiveDate {
		let month = if self.is_fall() { 8 } else { 1 };
		self.date(month, 20)
			.iter_days()
			.find(|day| day.weekday() == Weekday::Wed)
			.expect("every week has a Wednesday")
	}

	/// Every Monday after the kickoff, until early December or early May.
	fn mondays(&self) -> impl Iterator<Item = NaiveDate> {
		let last_day = if self.is_fall() {
			self.date(12, 7)
		} else {
			self.date(5, 7)
		};
		// The kickoff is a Wednesday, so the next Monday is 5 days later.
		(self.kickoff_date() + Days::new(5))
			.iter_weeks()
			.take_while(move |monday| *monday <= last_day)
	}

	/// The last day that a payment counts toward this term.
	fn last_payment_date(&self) -> NaiveDate {
		if self.is_fall() {
			self.date(12, 31)
		} else {
			self.date(4, 30)
		}
	}

	fn price_on(&self, date: NaiveDate) -> i32 {
		match (self.late_fee_cents, self.due_date) {
			(Some(late_fee), Some(due_date)) if date > due_date => late_fee,
			_ => self.normal_fee_cents,
		}
	}
}

struct Event {
	id: Uuid,
	date: NaiveDate,
	/// `None` if everyone is invited.
	project: Option<&'static str>,
}

struct Member {
	net_id: String,
	project: &'static str,
}

fn main() -> Result<(), Box<dyn Error>> {
	dotenvy::dotenv().ok();
	let db_url = std::env::var("DATABASE_URL")
		.expect("Environment variables not configured!");
	let mut conn = PgConnection::establish(&db_url)?;

	// Fictional members must never get mixed in with real ones.
	let member_count: i64 = members::table.count().get_result(&mut conn)?;
	if member_count > 0 {
		return Err("the database already has members. To erase EVERYTHING \
			in it and start over, run `diesel database reset`"
			.into());
	}

	// In a transaction, so an error leaves the database as it was.
	conn.transaction(|conn| {
		conn.batch_execute(MAJORS)?;
		conn.batch_execute(TERMS)?;
		conn.batch_execute(PROJECTS)?;
		println!("loaded seeds/");
		create_role_members(conn)?;
		create_pool(conn)
	})?;
	Ok(())
}

/// Creates one member per role, with NetIDs that are easy to remember, for
/// signing in as during development. The README lists them.
fn create_role_members(conn: &mut PgConnection) -> QueryResult<()> {
	diesel::insert_into(members::table)
		.values(
			[
				("off000000", "Test", "Officer"),
				("srp000000", "Test", "SRP Lead"),
				("vex000000", "Test", "VEX Lead"),
				("mem000000", "Test", "Member"),
			]
			.map(|(net_id, first_name, last_name)| {
				(
					members::net_id.eq(net_id),
					members::first_name.eq(first_name),
					members::last_name.eq(last_name),
				)
			}),
		)
		.execute(conn)?;

	// Staff without a project are officers; the others lead their project.
	diesel::insert_into(staff::table)
		.values(
			[
				("off000000", None),
				("srp000000", Some(SRP)),
				("vex000000", Some(VEX)),
			]
			.map(|(net_id, project)| {
				(staff::net_id.eq(net_id), staff::project.eq(project))
			}),
		)
		.execute(conn)?;
	println!("created a member to sign in as for each role");
	Ok(())
}

/// Plays through every term in order. Terms and events in the future are
/// created, but nobody has attended or paid for them yet.
fn create_pool(conn: &mut PgConnection) -> QueryResult<()> {
	let today = Utc::now().date_naive();
	let all_terms: Vec<Term> =
		terms::table.order(terms::effective_date).load(conn)?;
	let other_majors: Vec<String> = majors::table
		.filter(majors::name.ne_all(MAJOR_WEIGHTS.map(|(name, _)| name)))
		.select(majors::name)
		.load(conn)?;

	// Members who paid for the previous term.
	let mut active: Vec<Member> = Vec::new();
	for term in all_terms {
		let mut events = create_events(conn, &term)?;
		events.retain(|event| event.date < today);
		if events.is_empty() {
			println!("{}: hasn't started, so no members", term.semester);
			continue;
		}

		active.retain(|_| random_bool(STAYS_NEXT_TERM));
		let returning = active.len();
		for member in &active {
			pay_dues(conn, &term, member, term.kickoff_date(), today)?;
			let attended: Vec<&Event> = events_for(&events, member)
				.into_iter()
				.filter(|_| random_bool(ATTENDS_MEETING))
				.collect();
			attend(conn, member, &attended)?;
		}

		let joining = if term.is_fall() {
			random_range(250..=350)
		} else {
			random_range(100..=150)
		};
		for _ in 0..joining {
			let member =
				create_member(conn, &term, &events, &other_majors, today)?;
			active.extend(member);
		}

		println!(
			"{}: {joining} joined and {} of them stuck around; {returning} returned",
			term.semester,
			active.len() - returning,
		);
	}
	Ok(())
}

/// Creates a term's events and returns them in order, with the kickoff first.
fn create_events(
	conn: &mut PgConnection,
	term: &Term,
) -> QueryResult<Vec<Event>> {
	let mut planned = vec![(
		format!("{} Kickoff", term.semester),
		term.kickoff_date(),
		None,
	)];
	for monday in term.mondays() {
		let wednesday = monday + Days::new(2);
		let thursday = monday + Days::new(3);
		let friday = monday + Days::new(4);
		planned.extend(
			[
				("General Meeting", monday, None),
				("SRP Monday Meeting", monday, Some(SRP)),
				("SRP Wednesday Meeting", wednesday, Some(SRP)),
				("VEX U Wednesday Meeting", wednesday, Some(VEX)),
				("VEX U Thursday Meeting", thursday, Some(VEX)),
				("VEX U Friday Meeting", friday, Some(VEX)),
				("Plants Meeting", friday, Some(PLANTS)),
			]
			.map(|(name, date, project)| (name.to_string(), date, project)),
		);
	}

	planned
		.into_iter()
		.map(|(name, date, project)| {
			let id = diesel::insert_into(events::table)
				.values((
					events::name.eq(name),
					events::date.eq(date),
					events::project.eq(project),
				))
				.returning(events::id)
				.get_result(conn)?;
			Ok(Event { id, date, project })
		})
		.collect()
}

/// Creates a member and plays through their first term. Returns them if they
/// stuck around long enough to pay dues.
fn create_member(
	conn: &mut PgConnection,
	term: &Term,
	events: &[Event],
	other_majors: &[String],
	today: NaiveDate,
) -> QueryResult<Option<Member>> {
	let first_name = random_name();
	let last_name = random_name();
	let member = Member {
		net_id: random_net_id(&first_name, &last_name),
		project: pick_weighted(&PROJECT_WEIGHTS),
	};

	// Their first event is either the kickoff or a random later one.
	let invited = events_for(events, &member);
	let first = if invited.len() == 1 || random_bool(JOINS_AT_KICKOFF) {
		0
	} else {
		random_range(1..invited.len())
	};
	let mut attended = vec![invited[first]];
	attended.extend(
		invited[first + 1..]
			.iter()
			.filter(|_| random_bool(ATTENDS_MEETING)),
	);

	let quits = if random_bool(QUITS_AFTER_FIRST) {
		attended.truncate(1);
		true
	} else if random_bool(QUITS_AFTER_SECOND) {
		attended.truncate(2);
		true
	} else {
		false
	};

	diesel::insert_into(members::table)
		.values((
			members::net_id.eq(&member.net_id),
			members::first_name.eq(first_name),
			members::last_name.eq(last_name),
			members::date_joined.eq(evening_of(attended[0].date)),
			members::major.eq(random_major(other_majors)),
		))
		.execute(conn)?;
	attend(conn, &member, &attended)?;

	// Someone who joined at the very end of term may have had no second event.
	if quits || attended.len() < 2 {
		return Ok(None);
	}
	pay_dues(conn, term, &member, attended[1].date, today)?;
	Ok(Some(member))
}

/// The events that `member` is invited to: their project's and the club's.
fn events_for<'a>(events: &'a [Event], member: &Member) -> Vec<&'a Event> {
	events
		.iter()
		.filter(|event| {
			event
				.project
				.is_none_or(|project| project == member.project)
		})
		.collect()
}

fn attend(
	conn: &mut PgConnection,
	member: &Member,
	attended: &[&Event],
) -> QueryResult<()> {
	let rows: Vec<_> = attended
		.iter()
		.map(|event| {
			(
				attendance::net_id.eq(&member.net_id),
				attendance::event_id.eq(event.id),
				attendance::time.eq(evening_of(event.date)),
				attendance::qr.eq(false),
			)
		})
		.collect();
	diesel::insert_into(attendance::table)
		.values(rows)
		.execute(conn)?;
	Ok(())
}

/// Pays `member`'s dues for `term` within two weeks after `after`. Does nothing
/// if that turns out to be in the future: they haven't paid yet.
fn pay_dues(
	conn: &mut PgConnection,
	term: &Term,
	member: &Member,
	after: NaiveDate,
	today: NaiveDate,
) -> QueryResult<()> {
	let date =
		(after + Days::new(random_range(0..=14))).min(term.last_payment_date());
	if date >= today {
		return Ok(());
	}
	let method = if random_bool(PAYS_CASH) {
		PaymentMethod::Cash
	} else {
		PaymentMethod::Stripe
	};
	diesel::insert_into(term_payments::table)
		.values((
			term_payments::net_id.eq(&member.net_id),
			term_payments::time_purchased.eq(evening_of(date)),
			term_payments::amount_paid_cents.eq(term.price_on(date)),
			term_payments::method.eq(method),
		))
		.execute(conn)?;
	Ok(())
}

/// A random time in the half hour after 23:00 UTC, which is 5 or 6 PM in Dallas
/// on the same day.
fn evening_of(date: NaiveDate) -> DateTime<Utc> {
	date.and_hms_opt(23, random_range(0..30), random_range(0..60))
		.expect("the time is always valid")
		.and_utc()
}

/// 3 to 15 random letters, with the first one capitalized.
fn random_name() -> String {
	let mut name = String::from(random_range('A'..='Z'));
	for _ in 1..random_range(3..=15) {
		name.push(random_range('a'..='z'));
	}
	name
}

/// Like a real NetID: first initial, any letter, last initial, 6 digits.
fn random_net_id(first_name: &str, last_name: &str) -> String {
	let initials = format!(
		"{}{}{}",
		&first_name[..1],
		random_range('a'..='z'),
		&last_name[..1]
	);
	let number = random_range(0..1_000_000);
	format!("{}{number:06}", initials.to_lowercase())
}

fn random_major(other_majors: &[String]) -> &str {
	let common: u32 = MAJOR_WEIGHTS.iter().map(|(_, weight)| weight).sum();
	if random_range(0..100) < common {
		pick_weighted(&MAJOR_WEIGHTS)
	} else {
		other_majors
			.choose(&mut rand::rng())
			.expect("seeds/majors.sql has other majors")
	}
}

/// Picks one of `choices`, where a higher number is likelier.
fn pick_weighted(choices: &[(&'static str, u32)]) -> &'static str {
	choices
		.choose_weighted(&mut rand::rng(), |(_, weight)| *weight)
		.expect("the weights are valid")
		.0
}
