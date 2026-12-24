import { createMemo, For, Show } from "solid-js";
import { type EventSummary, formatEventDate } from "../lib/events";
import "./EventsOverview.css";
import "./Table.css";

/**
 * Today's events as cards, above a table of every other event. The table keeps
 * the order it's given (latest first), with a divider before the past events.
 */
export default function EventsOverview(props: {
	/** Today in the club's time zone, like "2026-09-01". */
	today: string;
	events: EventSummary[];
}) {
	const todays = createMemo(() =>
		props.events.filter((e) => e.date === props.today),
	);
	const future = createMemo(() =>
		props.events.filter((e) => e.date > props.today),
	);
	const past = createMemo(() =>
		props.events.filter((e) => e.date < props.today),
	);

	return (
		<>
			<Show when={todays().length > 0}>
				<h2>Today</h2>
				<div class="cards event-cards">
					<For each={todays()}>{(event) => <EventCard event={event} />}</For>
				</div>
			</Show>
			<div class="table-frame">
				<table class="data-table events-table">
					<colgroup>
						<col style={{ width: "11rem" }} />
						<col />
						<col style={{ width: "30%" }} />
						<col style={{ width: "7rem" }} />
					</colgroup>
					<thead>
						<tr>
							<th>Date</th>
							<th>Name</th>
							<th>Project</th>
							<th>Attendance</th>
						</tr>
					</thead>
					<tbody>
						<For each={future()}>{(event) => <EventRow event={event} />}</For>
						<Show when={future().length > 0 && past().length > 0}>
							<tr class="divider">
								<td colspan={4}>Past events</td>
							</tr>
						</Show>
						<For each={past()}>{(event) => <EventRow event={event} />}</For>
					</tbody>
				</table>
				<Show when={future().length === 0 && past().length === 0}>
					<p class="muted empty">No future or past events.</p>
				</Show>
			</div>
		</>
	);
}

function EventCard(props: { event: EventSummary }) {
	return (
		<div class="card">
			<h3>{props.event.name}</h3>
			<p>{formatEventDate(props.event.date)}</p>
			<p>{props.event.project ?? "Club-wide"}</p>
			<p>{props.event.attendance} attended</p>
		</div>
	);
}

function EventRow(props: { event: EventSummary }) {
	return (
		<tr>
			<td>{formatEventDate(props.event.date)}</td>
			<td>{props.event.name}</td>
			<td>{props.event.project ?? "Club-wide"}</td>
			<td>{props.event.attendance}</td>
		</tr>
	);
}
