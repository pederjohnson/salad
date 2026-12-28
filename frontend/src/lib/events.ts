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

/** The parts of an event that can be edited: `EventFields` in the same file. */
export type EventFields = {
	name: string;
	date: string;
	project: string | null;
	/** Whether members can check in by scanning the event's QR code. */
	qr_allowed: boolean;
};

/** One member who attended or reserved, or both: `EventMember` there too. */
export type EventMember = {
	net_id: string;
	first_name: string;
	last_name: string;
	/** Whether they paid dues for the term the event is in. */
	paid: boolean;
	attended: boolean;
	reserved: boolean;
};

/** `GET /api/events/{id}`: `EventDetail` in src/domain/events.rs. */
export type EventDetails = EventFields & {
	id: string;
	/** Latest to check in first, then those who only reserved. */
	members: EventMember[];
};

/**
 * What the New Event Modal starts from. Its ID puts it at /events/new, so it
 * opens and closes by address like any other event.
 */
export const NEW_EVENT: EventDetails = {
	id: "new",
	name: "",
	date: "",
	project: null,
	qr_allowed: false,
	members: [],
};

/**
 * - "attended": reserved and came
 * - "walk-in": came without reserving
 * - "reserved": reserved and hasn't come yet
 * - "missing": reserved but didn't come. Replaces "reserved" the day after the
 *   event
 */
export type MemberStatus = "attended" | "walk-in" | "reserved" | "missing";

/** `past` is whether the event's day is over. */
export function memberStatus(member: EventMember, past: boolean): MemberStatus {
	if (member.attended) return member.reserved ? "attended" : "walk-in";
	return past ? "missing" : "reserved";
}

/** One project of `GET /api/events`: `Project` in src/domain/projects.rs. */
export type Project = {
	name: string;
	active: boolean;
	/** Like "#206694". */
	color: string;
};

/** `GET /api/events`: `ListResponse` in src/api/events.rs. */
export type EventList = {
	/** Today in the club's time zone, in the same format as an event's date. */
	today: string;
	/** Every project, active or not, sorted by name. */
	projects: Project[];
	/** Latest first. */
	events: EventSummary[];
};

/**
 * The color for an event of the given project. Club-wide events are always the
 * club's red.
 */
export function projectColor(name: string | null, projects: Project[]): string {
	return projects.find((p) => p.name === name)?.color ?? "var(--accent)";
}

/** `formatDatePart("2026-09-01", { weekday: "short" })` → "Tue" */
export function formatDatePart(
	date: string,
	parts: Intl.DateTimeFormatOptions,
): string {
	// `new Date("2026-09-01")` is midnight in UTC. Formatting it in a time zone
	// behind UTC, like the club's, would show the day before.
	return new Date(date).toLocaleDateString("en-US", {
		...parts,
		timeZone: "UTC",
	});
}

/** "2026-09-01" → "Tue, Sep 1" */
export function formatEventDate(date: string): string {
	return formatDatePart(date, {
		weekday: "short",
		month: "short",
		day: "numeric",
	});
}
