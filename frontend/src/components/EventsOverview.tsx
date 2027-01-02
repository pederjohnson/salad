import Plus from "@lucide/solid/icons/plus";
import { createMemo, For, Show } from "solid-js";
import {
	type EventList,
	type EventSummary,
	formatEventDate,
	NEW_EVENT,
	type Project,
	projectColor,
} from "../lib/events";
import { paths } from "../router";
import EventTimeline from "./EventTimeline";
import "./EventsOverview.css";
import "./FadeScroll.css";

/**
 * Today's events as a row of cards, above every other event. The API's order is
 * kept (latest first), so future events come before past ones.
 *
 * "Today" is the club's day, which comes from the backend, not the browser's.
 * Clicking an event opens its EventModal.
 */
export default function EventsOverview(props: { list: EventList }) {
	const todays = createMemo(() =>
		props.list.events.filter((e) => e.date === props.list.today),
	);
	const future = createMemo(() =>
		props.list.events.filter((e) => e.date > props.list.today),
	);
	const past = createMemo(() =>
		props.list.events.filter((e) => e.date < props.list.today),
	);

	return (
		<>
			<h2 class="events-heading">
				Today <span>{formatEventDate(props.list.today)}</span>
			</h2>
			<div class="event-cards fade-scroll">
				<NewEventCard />
				<For each={todays()}>
					{(event) => (
						<EventCard event={event} projects={props.list.projects} />
					)}
				</For>
			</div>
			<Show when={future().length > 0}>
				<h2 class="events-heading">Coming up</h2>
				<EventTimeline
					events={future()}
					projects={props.list.projects}
					upcoming
				/>
			</Show>
			<Show when={past().length > 0}>
				<h2 class="events-heading past">Past events</h2>
				<EventTimeline events={past()} projects={props.list.projects} />
			</Show>
		</>
	);
}

/**
 * Always the first card. With no events today it fills the row and says so (see
 * EventsOverview.css). Opens the New Event Modal, which is an EventModal given
 * `NEW_EVENT`.
 */
function NewEventCard() {
	return (
		<a href={paths.events(NEW_EVENT.id)} noscroll class="event-card new">
			<Plus />
			<span class="card-name">New</span>
		</a>
	);
}

function EventCard(props: { event: EventSummary; projects: Project[] }) {
	return (
		<a
			href={paths.events(props.event.id)}
			noscroll
			class="event-card"
			style={{ "--color": projectColor(props.event.project, props.projects) }}
		>
			<span class="card-track">
				<span class={["stop", { "club-wide": props.event.project === null }]} />
			</span>
			<span class="card-name">{props.event.name}</span>
			<span class="event-project">{props.event.project ?? "Club-wide"}</span>
			<span class="event-attendance">
				<strong>{props.event.attendance}</strong> attended
			</span>
		</a>
	);
}
