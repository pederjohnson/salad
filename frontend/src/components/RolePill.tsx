import { type Role, roleLabel } from "../lib/session";
import "./RolePill.css";

/** A small pill naming a role, colored by the role: see RolePill.css. */
export default function RolePill(props: { role: Role }) {
	return <span class={["pill", props.role.role]}>{props.role.role}</span>;
}
