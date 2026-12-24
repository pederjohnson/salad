import Shield from "@lucide/solid/icons/shield";
import Star from "@lucide/solid/icons/star";
import { Show } from "solid-js";
import type { Role } from "../lib/session";
import "./RoleBadge.css";

/**
 * A small badge naming a role, colored by the role: see RoleBadge.css. Leads
 * get a shield before the name, officers a star.
 */
export default function RoleBadge(props: { role: Role }) {
	return (
		<span class={["role-badge", props.role.role]}>
			<Show when={props.role.role === "lead"}>
				<Shield />
			</Show>
			<Show when={props.role.role === "officer"}>
				<Star />
			</Show>
			{props.role.role}
		</span>
	);
}
