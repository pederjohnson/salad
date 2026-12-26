import type { Role } from "./session";

// TO DO: generate these from the Rust structs with ts-rs.

/** Text typed into a NetID input, without what a NetID can't have. */
export function cleanNetId(text: string): string {
	return text.replace(/[^a-z0-9]/gi, "").slice(0, 9);
}

/** One row of `GET /api/members`: `MemberSummary` in src/domain/members.rs. */
export type MemberSummary = {
	net_id: string;
	first_name: string;
	last_name: string;
	/** Whether they paid dues for the current term. */
	paid: boolean;
} & Role;
