import Shield from "@lucide/solid/icons/shield";
import Star from "@lucide/solid/icons/star";
import { Show } from "solid-js";
import { type Role, roleLabel } from "../lib/session";
import "./Badge.css";

/**
 * A small badge for a role: "Member", a lead's project, or "Officer". Leads get a
 * shield before the text, and officers a star. The colors are in Badge.css.
 */
export default function RoleBadge(props: { role: Role }) {
	return (
		<span class={["badge", props.role.role]} title={roleLabel(props.role)}>
			<Show when={props.role.role === "lead"}>
				<Shield />
			</Show>
			<Show when={props.role.role === "officer"}>
				<Star />
			</Show>
			{props.role.role === "lead"
				? props.role.project
				: props.role.role === "officer"
					? "Officer"
					: "Member"}
		</span>
	);
}
