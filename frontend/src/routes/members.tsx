import { Title } from "@solidjs/meta";
import { createMemo, Loading, Show, useContext } from "solid-js";
import MembersTable from "../components/MembersTable";
import { api } from "../lib/api";
import type { MemberSummary } from "../lib/members";
import { SessionContext } from "../lib/session";

// The Full Members List (see ROADMAP.md). Officers only.
export default function Members() {
	const session = useContext(SessionContext);

	return (
		<main class="wide">
			<Title>Members | Comet Robotics</Title>
			<h1>Members</h1>
			<Show
				when={session.me().role === "officer"}
				fallback={<p class="muted">Only officers can see the members list.</p>}
			>
				<AllMembers />
			</Show>
		</main>
	);
}

function AllMembers() {
	const members = createMemo(() => api<MemberSummary[]>("/members"));

	return (
		<Loading fallback={<p class="muted">Loading members…</p>}>
			<MembersTable members={members()} />
		</Loading>
	);
}
