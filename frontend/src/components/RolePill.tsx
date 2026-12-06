import { Shield, Star } from "@lucide/solid";
import { Show } from "solid-js";
import type { Role } from "../lib/session";
import "./RolePill.css";

/**
 * A small pill naming a role, colored by the role: see RolePill.css. Leads
 * get a shield before the name, officers a star.
 */
export default function RolePill(props: { role: Role }) {
	return (
		<span class={["pill", props.role.role]}>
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
