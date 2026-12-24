import { Title } from "@solidjs/meta";
import { createMemo, Errored, Loading, Show, useContext } from "solid-js";
import EventsOverview from "../components/EventsOverview";
import { api } from "../lib/api";
import type { EventList } from "../lib/events";
import { SessionContext } from "../lib/session";
import { describeError } from "../lib/toasts";

// The Events Dashboard (see ROADMAP.md). Officers only for now.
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
				<EventsOverview today={list().today} events={list().events} />
			</Loading>
		</Errored>
	);
}
