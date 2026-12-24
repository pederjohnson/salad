// TO DO: generate these from the Rust structs with ts-rs.

/** One event of `GET /api/events`: `EventSummary` in src/domain/events.rs. */
export type EventSummary = {
	id: string;
	name: string;
	/** Like "2026-09-01". Dates in this format can be compared as strings. */
	date: string;
	/** `null` for a club-wide event. */
	project: string | null;
	/** How many members came. */
	attendance: number;
};

/** `GET /api/events`: `ListResponse` in src/api/events.rs. */
export type EventList = {
	/** Today in the club's time zone, in the same format as an event's date. */
	today: string;
	/** Latest first. */
	events: EventSummary[];
};

const dateFormat = new Intl.DateTimeFormat("en-US", {
	weekday: "short",
	month: "short",
	day: "numeric",
	year: "numeric",
	// `new Date("2026-09-01")` is midnight in UTC. Formatting it in a time zone
	// behind UTC, like the club's, would show the day before.
	timeZone: "UTC",
});

/** "2026-09-01" → "Tue, Sep 1, 2026" */
export function formatEventDate(date: string): string {
	return dateFormat.format(new Date(date));
}
