import { Title } from "@solidjs/meta";
import { createMemo, Errored, Loading, Show, useContext } from "solid-js";
import MembersTable from "../components/MembersTable";
import { api } from "../lib/api";
import type { MemberSummary } from "../lib/members";
import { SessionContext } from "../lib/session";
import { describeError } from "../lib/toasts";

// The Members List: every member in the database, active or not. Officers only.
//
// They're all loaded in one request, so the table can search, filter, and sort
// in the browser. About 1,400 members is about 140 KB, so no paging is needed.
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

	// Without its data the table has nothing to show, so a failed load is
	// shown here instead of as a toast. The nav bar stays usable.
	return (
		<Errored
			fallback={(err, reset) => (
				<>
					<p class="error">
						Couldn't load the members list: {describeError(err())}
					</p>
					<button type="button" onClick={reset}>
						Try again
					</button>
				</>
			)}
		>
			<Loading fallback={<p class="muted">Loading members…</p>}>
				<MembersTable members={members()} />
			</Loading>
		</Errored>
	);
}
