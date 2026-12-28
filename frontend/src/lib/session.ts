import { type Accessor, createContext } from "solid-js";

// TO DO: generate these from the Rust structs with ts-rs.

/** `Role` in src/domain/auth.rs, flattened into the objects that have one. */
export type Role =
	{ role: "member" } | { role: "lead"; project: string } | { role: "officer" };

/** `GET /api/auth/me`. */
export type Me = {
	net_id: string;
	first_name: string;
	last_name: string;
} & Role;

/** The signed-in user. Provided by App to every signed-in page. */
export type Session = {
	me: Accessor<Me>;
	signOut: () => Promise<void>;
};

export const SessionContext = createContext<Session>();

/** A role spelled out, like "Solis Rover Project Lead". */
export function roleLabel(role: Role): string {
	switch (role.role) {
		case "member":
			return "General Member";
		case "lead":
			return `${role.project} Lead`;
		case "officer":
			return "Officer";
	}
}
