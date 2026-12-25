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
