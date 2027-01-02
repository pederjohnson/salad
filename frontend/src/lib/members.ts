import { ApiError } from "./api";
import type { Role } from "./session";

// TO DO: generate these from the Rust structs with ts-rs.

/** Text typed into a NetID input, without what a NetID can't have. */
export function cleanNetId(text: string): string {
	return text.replace(/[^a-z0-9]/gi, "").slice(0, 9);
}

/** One member of `GET /api/members`: `MemberSummary` in src/domain/members.rs. */
export type MemberSummary = {
	net_id: string;
	first_name: string;
	last_name: string;
	/** Like "Fall 2026". `null` if they joined before the first term. */
	joined: string | null;
	has_major: boolean;
	/** Newest first. */
	terms_paid: string[];
	/** Latest first. Empty if they never came to anything. */
	attendance: Attendance[];
} & Role;

/**
 * How often a member came to one project's events in one semester: `Attendance`
 * in the same file.
 */
export type Attendance = {
	/** `null` if the events were before the first term. */
	semester: string | null;
	/** `null` for club-wide events. */
	project: string | null;
	events: number;
	/** The day of the latest one they came to, like "2026-09-01". */
	last: string;
};

/** `GET /api/members`: `ListResponse` in src/api/members.rs. */
export type MemberList = {
	/** Every semester so far, newest first. The first is the current one. */
	semesters: string[];
	/** Newest first. */
	members: MemberSummary[];
};

/** `GET /api/members/{net_id}`: `MemberDetail` in src/domain/members.rs. */
export type MemberDetails = {
	net_id: string;
	first_name: string;
	last_name: string;
	/** Like "2026-09-01T17:00:00Z". */
	date_joined: string;
	discord_id: string | null;
	card_id: string | null;
	/** A `Major`'s name. */
	major: string | null;
	/** Like "Fall 2026". `null` if no term has started yet. */
	current_term: string | null;
	/** Newest first. */
	terms_paid: string[];
	/** Newest first. */
	payments: Payment[];
} & Role;

/** What the New Member Modal starts from. It's at /members/new. */
export const NEW_MEMBER: MemberDetails = {
	net_id: "",
	first_name: "",
	last_name: "",
	date_joined: "",
	discord_id: null,
	card_id: null,
	major: null,
	current_term: null,
	terms_paid: [],
	payments: [],
	role: "member",
};

export type Payment = {
	id: string;
	time_purchased: string;
	amount_paid_cents: number;
	method: string;
};

/** One major of `GET /api/majors`. */
export type Major = {
	/** Like "CS". */
	name: string;
	/** Like "Computer Science". */
	description: string;
};

/** Why a form wasn't saved, and which of its fields is to blame. */
export type FieldError = { field: string; message: string };

/** A word that each field's error messages have. See src/api/error.rs. */
const FIELD_WORDS = {
	net_id: "NetID",
	first_name: "First name",
	last_name: "Last name",
	major: "major",
	card_id: "card",
	role: /role|project/,
};

/**
 * The field that a failed request was about, going by its message. Throws `e`
 * again if it isn't about any of them, so that it becomes a toast.
 */
export function fieldError(e: unknown): FieldError {
	if (e instanceof ApiError && [400, 409].includes(e.status)) {
		for (const [field, word] of Object.entries(FIELD_WORDS)) {
			if (e.message.search(word) >= 0) return { field, message: e.message };
		}
	}
	throw e;
}

/** Shows a moment in the club's time zone, like the backend's terms use. */
export function formatTime(
	time: string,
	parts: Intl.DateTimeFormatOptions,
): string {
	return new Date(time).toLocaleString("en-US", {
		...parts,
		timeZone: "America/Chicago",
	});
}
