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
import EventsOverview from "../../components/EventsOverview";
import EventModal from "../../components/EventModal";
import { api } from "../../lib/api";
import {
	type EventDetails,
	type EventList,
	NEW_EVENT,
	type Project,
} from "../../lib/events";
import { SessionContext } from "../../lib/session";
import { describeError } from "../../lib/toasts";
import { paths } from "../../router";

// The Events Dashboard: every event, future and past. Officers only for now.
//
// TO DO: leads should be able to create events and check in members for their
// own project (see README.md).
//
// The brackets in this file's name make the ID optional, so it's the page for
// both /events and /events/{id}. Opening an event only changes the ID, which
// keeps the dashboard as it is behind the Event Modal. The New Event Modal is at
// /events/new.
export default function Events() {
	const session = useContext(SessionContext);

	return (
		<main class="wide">
			<Title>Events | Comet Robotics</Title>
			<h1>Events</h1>
			<Show
				when={session.me().role === "officer"}
				fallback={<p class="muted">Only officers can see events.</p>}
			>
				<AllEvents />
			</Show>
		</main>
	);
}

function AllEvents() {
	const list = createMemo(() => api<EventList>("/events"));

	return (
		<Errored
			fallback={(err, reset) => (
				<>
					<p class="error">Couldn't load events: {describeError(err())}</p>
					<button type="button" onClick={reset}>
						Try again
					</button>
				</>
			)}
		>
			<Loading fallback={<p class="muted">Loading events…</p>}>
				<OpenEvent
					today={list().today}
					projects={list().projects}
					onChange={() => refresh(list)}
				/>
				<EventsOverview list={list()} />
			</Loading>
		</Errored>
	);
}

/** The Event Modal for the event in the address, if there is one. */
function OpenEvent(props: {
	today: string;
	projects: Project[];
	/** Loads the dashboard again. */
	onChange: () => void;
}) {
	const params = useParams(paths.events);
	const open = createMemo(() => {
		if (!params.id) return undefined;
		if (params.id === NEW_EVENT.id) return NEW_EVENT;
		return api<EventDetails>(`/events/${params.id}`);
	});

	// An event that fails to load doesn't take the dashboard down with it
	return (
		<Errored
			fallback={(err) => (
				<p class="error">Couldn't load the event: {describeError(err())}</p>
			)}
		>
			<Loading>
				<Show when={open()}>
					{(event) => (
						<EventModal
							event={event()}
							today={props.today}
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
