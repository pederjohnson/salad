import { Title } from "@solidjs/meta";
import { useParams } from "@solidjs/router";
import {
	createMemo,
	Errored,
	Loading,
	refresh,
	Show,
	useContext,
} from "solid-js";
import MemberModal from "../../components/MemberModal";
import MembersTable from "../../components/MembersTable";
import { api } from "../../lib/api";
import type { Project } from "../../lib/events";
import {
	type Major,
	type MemberDetails,
	type MemberList,
	NEW_MEMBER,
} from "../../lib/members";
import { SessionContext } from "../../lib/session";
import { describeError } from "../../lib/toasts";
import { paths } from "../../router";

// The Members List: every member in the database, active or not. Officers only.
//
// They're all loaded in one request, so the table can search, filter, and sort
// in the browser. About 1,700 members is about 530 KB, so no paging is needed.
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
	const list = createMemo(() => api<MemberList>("/members"));
	// For the table's project filter and the modal's drop-down
	const projects = createMemo(() => api<Project[]>("/projects"));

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
				<OpenMember projects={projects()} onChange={() => refresh(list)} />
				<MembersTable
					members={list().members}
					semesters={list().semesters}
					projects={projects()}
				/>
			</Loading>
		</Errored>
	);
}

/** The modal for the member in the address, if there is one. */
function OpenMember(props: {
	projects: Project[];
	/** Loads the members table again. */
	onChange: () => void;
}) {
	const params = useParams(paths.members);
	const open = createMemo(() => {
		if (!params.net_id) return undefined;
		if (params.net_id === "new") return NEW_MEMBER;
		return api<MemberDetails>(`/members/${params.net_id}`);
	});
	// For the modal's drop-down
	const majors = createMemo(() => api<Major[]>("/majors"));

	// A member who fails to load doesn't take the table down with them
	return (
		<Errored
			fallback={(err) => (
				<p class="error">Couldn't load the member: {describeError(err())}</p>
			)}
		>
			<Loading>
				<Show when={open()}>
					{(member) => (
						<MemberModal
							member={member()}
							majors={majors()}
							projects={props.projects}
							onChange={() => {
								props.onChange();
								refresh(open);
							}}
						/>
					)}
				</Show>
			</Loading>
		</Errored>
	);
}
