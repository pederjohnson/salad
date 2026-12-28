import { Title } from "@solidjs/meta";
import { useParams } from "@solidjs/router";
import {
	createMemo,
	Errored,
	Loading,
	Match,
	refresh,
	Show,
	Switch,
	useContext,
} from "solid-js";
import MemberModal from "../../components/MemberModal";
import MembersTable from "../../components/MembersTable";
import NewMemberModal from "../../components/NewMemberModal";
import { api } from "../../lib/api";
import type { Project } from "../../lib/events";
import type { Major, MemberDetails, MemberSummary } from "../../lib/members";
import { SessionContext } from "../../lib/session";
import { describeError } from "../../lib/toasts";
import { paths } from "../../router";

// The Members List: every member in the database, active or not. Officers only.
//
// They're all loaded in one request, so the table can search, filter, and sort
// in the browser. About 1,400 members is about 140 KB, so no paging is needed.
//
// The brackets in this file's name make the NetID optional, so it's the page for
// both /members and /members/{net_id}, like events/[[id]].tsx. The New Member
// Modal is at /members/new.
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
				<OpenMember onChange={() => refresh(members)} />
				<MembersTable members={members()} />
			</Loading>
		</Errored>
	);
}

/** The modal for the member in the address, if there is one. */
function OpenMember(props: {
	/** Loads the members table again. */
	onChange: () => void;
}) {
	const params = useParams(paths.members);
	const isNew = () => params.net_id === "new";
	const open = createMemo(() =>
		params.net_id && !isNew()
			? api<MemberDetails>(`/members/${params.net_id}`)
			: undefined,
	);
	// For the modals' drop-downs
	const majors = createMemo(() => api<Major[]>("/majors"));
	const projects = createMemo(() => api<Project[]>("/projects"));

	// A member who fails to load doesn't take the table down with them
	return (
		<Errored
			fallback={(err) => (
				<p class="error">Couldn't load the member: {describeError(err())}</p>
			)}
		>
			<Loading>
				<Switch>
					<Match when={isNew()}>
						<NewMemberModal majors={majors()} onChange={props.onChange} />
					</Match>
					<Match when={open()}>
						{(member) => (
							<MemberModal
								member={member()}
								majors={majors()}
								projects={projects()}
								onChange={() => {
									props.onChange();
									refresh(open);
								}}
							/>
						)}
					</Match>
				</Switch>
			</Loading>
		</Errored>
	);
}
