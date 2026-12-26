import Bookmark from "@lucide/solid/icons/bookmark";
import BookmarkCheck from "@lucide/solid/icons/bookmark-check";
import Ghost from "@lucide/solid/icons/ghost";
import PersonWalking from "@lucide/solid/icons/person-walking";
import { Dynamic } from "@solidjs/web";
import type { MemberStatus } from "../lib/events";
import "./Badge.css";

const LABELS = {
	attended: "Attended",
	"walk-in": "Walk-in",
	reserved: "Reserved",
	missing: "Missing",
};

const ICONS = {
	attended: BookmarkCheck,
	"walk-in": PersonWalking,
	reserved: Bookmark,
	missing: Ghost,
};

export function StatusIcon(props: { status: MemberStatus }) {
	return <Dynamic component={ICONS[props.status]} />;
}

/** A small badge for whether a member reserved, came, or both. */
export default function StatusBadge(props: { status: MemberStatus }) {
	return (
		<span class={["badge", props.status]}>
			<StatusIcon status={props.status} />
			{LABELS[props.status]}
		</span>
	);
}
