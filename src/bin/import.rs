//! Fills the local database with the real data exported from SALAD's
//! predecessor. Needs the gitignored `sensitive/` folder.
//!
//! Run with `cargo run --bin import`.
//!
//! Run it once per database. Payments and events get new random IDs each time,
//! so a second run would add a second copy of them.
//!
//! Rows the database rejects are printed and skipped. Anything else that goes
//! wrong, such as a missing file or a renamed CSV column, stops the program.

use std::collections::{HashMap, HashSet};
use std::error::Error;

use chrono::{DateTime, NaiveDate, Utc};
use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use diesel::result::Error::DatabaseError;
use salad::domain::payments::PaymentMethod;
use salad::schema::{attendance, events, members, reservations, term_payments};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::json;
use uuid::Uuid;

const MAJORS: &str = include_str!("../../seeds/majors.sql");
const PROJECTS: &str = include_str!("../../seeds/projects.sql");
const TERMS: &str = include_str!("../../seeds/terms.sql");

const SENSITIVE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/sensitive");

fn main() -> Result<(), Box<dyn Error>> {
	dotenvy::dotenv().ok();
	let db_url = std::env::var("DATABASE_URL")
		.expect("Environment variables not configured!");
	let mut conn = PgConnection::establish(&db_url)?;

	load_reference_data(&mut conn);
	import_members(&mut conn)?;
	load_staff(&mut conn)?;
	import_term_payments(&mut conn)?;
	import_events(&mut conn)?;
	Ok(())
}

/// Step 1: `majors`, `projects`, and `terms`.
fn load_reference_data(conn: &mut PgConnection) {
	run_sql(conn, "majors", MAJORS);
	run_sql(conn, "projects", PROJECTS);
	run_sql(conn, "terms", TERMS);
}

/// Runs a whole SQL file that fills `table`, printing the error if it fails.
fn run_sql(conn: &mut PgConnection, table: &str, sql: &str) {
	match conn.batch_execute(sql) {
		Ok(()) => println!("{table}: loaded"),
		Err(e) => eprintln!("{table}: {}", describe(&e)),
	}
}

/// The columns we need from `auth_user.csv`.
#[derive(Deserialize)]
struct OldUser {
	id: i32,
	/// Their NetID.
	username: String,
	first_name: String,
	last_name: String,
	/// Looks like `2024-08-20 12:34:37.540426+00`.
	date_joined: String,
}

/// The columns we need from `core_userprofile.csv`. Empty cells become `None`.
#[derive(Deserialize)]
struct OldProfile {
	/// The `id` of an `OldUser`.
	user_id: i32,
	discord_id: Option<String>,
	comet_card_serial_number: Option<String>,
	major: Option<String>,
}

/// Step 2: `members`. A user without a profile is still imported, with no
/// Discord ID, card ID, or major.
fn import_members(conn: &mut PgConnection) -> Result<(), Box<dyn Error>> {
	let users: Vec<OldUser> = read_csv("auth_user")?;
	let mut profiles: HashMap<i32, OldProfile> = read_csv("core_userprofile")?
		.into_iter()
		.map(|profile: OldProfile| (profile.user_id, profile))
		.collect();

	let mut inserted = 0;
	let mut duplicates = 0;
	let mut failed = 0;
	for user in users {
		let profile = profiles.remove(&user.id);
		let (discord_id, card_id, major) = match profile {
			Some(p) => (p.discord_id, p.comet_card_serial_number, p.major),
			None => (None, None, None),
		};
		let major = match major.as_deref() {
			Some("unknown") => None,
			Some("AIM") => Some("ACCT"),
			Some("ATCM") => Some("ATEC"),
			other => other,
		};

		let result = diesel::insert_into(members::table)
			.values((
				members::net_id.eq(&user.username),
				members::first_name.eq(&user.first_name),
				members::last_name.eq(&user.last_name),
				members::date_joined.eq(parse_timestamp(&user.date_joined)?),
				members::discord_id.eq(discord_id),
				members::card_id.eq(card_id),
				members::major.eq(major),
			))
			// Only a taken NetID counts as a duplicate. Someone else having
			// the same card or Discord ID is still an error.
			.on_conflict(members::net_id)
			.do_nothing()
			.execute(conn);
		match result {
			Ok(0) => duplicates += 1,
			Ok(_) => inserted += 1,
			Err(e) => {
				failed += 1;
				eprintln!(
					"members: could not insert {}: {}",
					user.username,
					describe(&e)
				);
			}
		}
	}
	println!(
		"members: inserted {inserted} ({duplicates} already there, {failed} failed)"
	);
	Ok(())
}

/// Step 3: `staff`. Read at runtime because the file is gitignored.
fn load_staff(conn: &mut PgConnection) -> Result<(), Box<dyn Error>> {
	let sql =
		std::fs::read_to_string(format!("{SENSITIVE}/current_staff.sql"))?;
	run_sql(conn, "staff", &sql);
	Ok(())
}

/// The columns we need from `payments_payment.csv`.
#[derive(Deserialize)]
struct OldPayment {
	id: i32,
	created_at: String,
	notes: Option<String>,
	/// JSON from the payment processor.
	metadata: Option<String>,
	method: String,
	/// The `id` of an `OldUser`.
	user_id: i32,
	amount_cents: i32,
	/// `t` or `f`.
	is_successful: String,
}

/// The columns we need from `payments_purchasedproduct.csv`.
#[derive(Deserialize)]
struct OldPurchase {
	/// The `id` of an `OldPayment`.
	payment_id: i32,
	product_id: i32,
}

/// Step 4: `term_payments`.
fn import_term_payments(conn: &mut PgConnection) -> Result<(), Box<dyn Error>> {
	let net_ids = read_net_ids()?;
	let payments: Vec<OldPayment> = read_csv("payments_payment")?;
	let nhrl_payments: HashSet<i32> = read_csv("payments_purchasedproduct")?
		.into_iter()
		.filter(|purchase: &OldPurchase| matches!(purchase.product_id, 7 | 10))
		.map(|purchase| purchase.payment_id)
		.collect();

	let mut inserted = 0;
	let mut failed = 0;
	for payment in payments {
		// exclude NHRL payments
		if nhrl_payments.contains(&payment.id) {
			continue;
		}
		// Any row in `term_payments` counts as paid dues, so a payment that
		// didn't go through can't have one.
		if payment.is_successful != "t" {
			continue;
		}

		let net_id = net_ids
			.get(&payment.user_id)
			.ok_or_else(|| format!("payment {} has no user", payment.id))?;
		let method = match payment.method.as_str() {
			"cash" => PaymentMethod::Cash,
			"square_api" => PaymentMethod::Square,
			"paypal" => PaymentMethod::Paypal,
			"venmo" => PaymentMethod::Venmo,
			"cashapp" => PaymentMethod::Cashapp,
			"other" => PaymentMethod::Other,
			unknown => return Err(format!("unknown method {unknown}").into()),
		};
		// Notes are plain text, so they're wrapped to make them JSON.
		let metadata = match (payment.metadata, payment.notes) {
			(Some(metadata), _) => serde_json::from_str(&metadata)?,
			(None, Some(notes)) => json!({ "notes": notes }),
			(None, None) => json!({}),
		};

		let result = diesel::insert_into(term_payments::table)
			.values((
				term_payments::net_id.eq(net_id),
				term_payments::time_purchased
					.eq(parse_timestamp(&payment.created_at)?),
				term_payments::amount_paid_cents.eq(payment.amount_cents),
				term_payments::method.eq(method),
				term_payments::metadata.eq(metadata),
			))
			.execute(conn);
		match result {
			Ok(_) => inserted += 1,
			Err(e) => {
				failed += 1;
				eprintln!(
					"term_payments: could not insert payment {}: {}",
					payment.id,
					describe(&e)
				);
			}
		}
	}
	println!("term_payments: inserted {inserted} ({failed} failed)");
	Ok(())
}

/// The columns we need from `events_event.csv`.
#[derive(Deserialize)]
struct OldEvent {
	id: i32,
	event_name: String,
	event_date: NaiveDate,
}

/// The columns we need from `events_attendance.csv`.
#[derive(Deserialize)]
struct OldAttendance {
	timestamp: String,
	/// The `id` of an `OldUser`. A few rows don't have one.
	user_id: Option<i32>,
	/// The `id` of an `OldEvent`.
	event_id: i32,
	/// `self_qr` or `staff_initiated`.
	sign_in_method: String,
}

impl OldAttendance {
	fn is_qr(&self) -> bool {
		self.sign_in_method == "self_qr"
	}
}

/// The columns we need from `events_reservation.csv`.
#[derive(Deserialize)]
struct OldReservation {
	timestamp: String,
	/// The `id` of an `OldEvent`.
	event_id: i32,
	/// The `id` of an `OldUser`.
	user_id: i32,
}

/// Step 5: `events`, `attendance`, and `reservations`.
fn import_events(conn: &mut PgConnection) -> Result<(), Box<dyn Error>> {
	let old_events: Vec<OldEvent> = read_csv("events_event")?;
	let old_attendance: Vec<OldAttendance> = read_csv("events_attendance")?;

	// The old database didn't record which events allow QR check-in, so allow
	// it for those where someone used it.
	let qr_events: HashSet<i32> = old_attendance
		.iter()
		.filter(|row| row.is_qr())
		.map(|row| row.event_id)
		.collect();

	// Each event's old ID, and the new one Postgres generated for it.
	let mut event_ids: HashMap<i32, Uuid> = HashMap::new();
	let mut failed = 0;
	for event in old_events {
		let result = diesel::insert_into(events::table)
			.values((
				events::name.eq(&event.event_name),
				events::date.eq(event.event_date),
				events::project.eq(project_for(&event.event_name)),
				events::qr_allowed.eq(qr_events.contains(&event.id)),
			))
			.returning(events::id)
			.get_result(conn);
		match result {
			Ok(new_id) => {
				event_ids.insert(event.id, new_id);
			}
			Err(e) => {
				failed += 1;
				eprintln!(
					"events: could not insert {}: {}",
					event.event_name,
					describe(&e)
				);
			}
		}
	}
	println!("events: inserted {} ({failed} failed)", event_ids.len());

	let net_ids = read_net_ids()?;
	import_attendance(conn, old_attendance, &net_ids, &event_ids)?;
	import_reservations(conn, &net_ids, &event_ids)
}

/// Part of step 5. Must run after the events are inserted.
fn import_attendance(
	conn: &mut PgConnection,
	old_attendance: Vec<OldAttendance>,
	net_ids: &HashMap<i32, String>,
	event_ids: &HashMap<i32, Uuid>,
) -> Result<(), Box<dyn Error>> {
	let mut inserted = 0;
	let mut failed = 0;
	for row in old_attendance {
		let net_id = row.user_id.and_then(|id| net_ids.get(&id));
		let event_id = event_ids.get(&row.event_id);
		let (Some(net_id), Some(event_id)) = (net_id, event_id) else {
			failed += 1;
			eprintln!(
				"attendance: no user or event for the row at {}",
				row.timestamp
			);
			continue;
		};

		let result = diesel::insert_into(attendance::table)
			.values((
				attendance::net_id.eq(net_id),
				attendance::event_id.eq(event_id),
				attendance::time.eq(parse_timestamp(&row.timestamp)?),
				attendance::qr.eq(row.is_qr()),
			))
			.execute(conn);
		match result {
			Ok(_) => inserted += 1,
			Err(e) => {
				failed += 1;
				eprintln!(
					"attendance: could not insert {net_id}: {}",
					describe(&e)
				);
			}
		}
	}
	println!("attendance: inserted {inserted} ({failed} failed)");
	Ok(())
}

/// Part of step 5. Must run after the events are inserted.
fn import_reservations(
	conn: &mut PgConnection,
	net_ids: &HashMap<i32, String>,
	event_ids: &HashMap<i32, Uuid>,
) -> Result<(), Box<dyn Error>> {
	let old_reservations: Vec<OldReservation> = read_csv("events_reservation")?;

	let mut inserted = 0;
	let mut failed = 0;
	for row in old_reservations {
		let net_id = net_ids.get(&row.user_id);
		let event_id = event_ids.get(&row.event_id);
		let (Some(net_id), Some(event_id)) = (net_id, event_id) else {
			failed += 1;
			eprintln!(
				"reservations: no user or event for the row at {}",
				row.timestamp
			);
			continue;
		};

		let result = diesel::insert_into(reservations::table)
			.values((
				reservations::net_id.eq(net_id),
				reservations::event_id.eq(event_id),
				reservations::time.eq(parse_timestamp(&row.timestamp)?),
			))
			.execute(conn);
		match result {
			Ok(_) => inserted += 1,
			Err(e) => {
				failed += 1;
				eprintln!(
					"reservations: could not insert {net_id}: {}",
					describe(&e)
				);
			}
		}
	}
	println!("reservations: inserted {inserted} ({failed} failed)");
	Ok(())
}

/// Guesses an event's project from its name. `None` means club-wide.
fn project_for(event_name: &str) -> Option<&'static str> {
	const PROJECTS_BY_KEYWORD: [(&str, &str); 8] = [
		("cometrx", "CometRX"),
		("chessbot", "ChessBots"),
		("vex", "VEX U"),
		("janta", "Corporate | Janta"),
		("plant", "Plant Combat"),
		("srp", "Solis Rover Project"),
		("sumo", "SumoBots"),
		("ti general", "Corporate | TI"),
	];

	let event_name = event_name.to_lowercase();
	PROJECTS_BY_KEYWORD
		.iter()
		.find(|(keyword, _)| event_name.contains(keyword))
		.map(|(_, project)| *project)
}

/// Every old user's NetID, by the `id` that the other CSV files refer to.
fn read_net_ids() -> Result<HashMap<i32, String>, csv::Error> {
	let users: Vec<OldUser> = read_csv("auth_user")?;
	Ok(users.into_iter().map(|u| (u.id, u.username)).collect())
}

/// Reads every row of `sensitive/export/<name>.csv`. Columns are matched to
/// `T`'s fields by name, and columns `T` doesn't mention are ignored.
fn read_csv<T: DeserializeOwned>(name: &str) -> Result<Vec<T>, csv::Error> {
	csv::Reader::from_path(format!("{SENSITIVE}/export/{name}.csv"))?
		.deserialize()
		.collect()
}

/// Parses a timestamp as Postgres exports it. The offset is part of the text
/// (`+00`), so the result is the exact same instant.
fn parse_timestamp(text: &str) -> chrono::ParseResult<DateTime<Utc>> {
	// `%.f` is optional fractional seconds; `%#z` is an offset that may leave
	// out its minutes.
	let time = DateTime::parse_from_str(text, "%Y-%m-%d %H:%M:%S%.f%#z")?;
	Ok(time.to_utc())
}

/// The error's message, plus Postgres's detail line if it has one. The detail
/// names the offending value, which the message alone doesn't.
fn describe(error: &diesel::result::Error) -> String {
	match error {
		DatabaseError(_, info) if let Some(details) = info.details() => {
			format!("{error} ({details})")
		}
		_ => error.to_string(),
	}
}
