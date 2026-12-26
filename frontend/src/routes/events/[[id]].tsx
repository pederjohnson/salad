import { Title } from "@solidjs/meta";
import { useParams } from "@solidjs/router";
import { createMemo, Errored, Loading, Show, useContext } from "solid-js";
import EventsOverview from "../../components/EventsOverview";
import EventModal from "../../components/EventModal";
import { api } from "../../lib/api";
import type { EventList } from "../../lib/events";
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
// keeps the dashboard as it is behind the Event Modal.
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
				<OpenEvent list={list()} />
				<EventsOverview list={list()} />
			</Loading>
		</Errored>
	);
}

/** The Event Modal for the event in the address, if there is one. */
function OpenEvent(props: { list: EventList }) {
	const params = useParams(paths.events);
	// TO DO: load `GET /api/events/{id}` once it exists. Until then every event
	// looks like it has no members and allows QR check-in.
	const event = createMemo(() => {
		const summary = props.list.events.find((e) => e.id === params.id);
		return summary && { ...summary, qr_allowed: true, members: [] };
	});

	return (
		<Show when={params.id}>
			<Show when={event()} fallback={<p class="error">No such event.</p>}>
				{(event) => (
					<EventModal
						event={event()}
						today={props.list.today}
						projects={props.list.projects}
					/>
				)}
			</Show>
		</Show>
	);
}
