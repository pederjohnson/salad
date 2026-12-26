import { createMemo, For, Show } from "solid-js";
import {
	type EventSummary,
	formatDatePart,
	formatEventDate,
	type Project,
	projectColor,
} from "../lib/events";
import { paths } from "../router";
import "./EventTimeline.css";

/**
 * Events grouped by day, beside a map like a subway's. Every active project has
 * a track, and each event is a stop on its project's track. A club-wide event
 * stops on all of them. An inactive project's event has no stop.
 */
export default function EventTimeline(props: {
	/** Events on the same day must be next to each other. */
	events: EventSummary[];
	projects: Project[];
	/** Draws the tracks dotted, since these events haven't happened yet. */
	upcoming?: boolean;
}) {
	const tracks = createMemo(() => props.projects.filter((p) => p.active));
	// [date, that day's events] pairs, in the order the events came in
	const days = createMemo(() => [
		...Map.groupBy(props.events, (event) => event.date),
	]);

	return (
		<div
			class={["timeline", { upcoming: props.upcoming }]}
			style={{ "--track-count": tracks().length }}
		>
			{/* Behind the whole list, so the tracks run unbroken between days */}
			<div class="tracks" aria-hidden="true">
				<For each={tracks()}>
					{(project) => <span style={{ "--color": project.color }} />}
				</For>
			</div>
			<ul>
				<For each={days()}>
					{([date, events]) => (
						<li>
							<DateTile date={date} />
							<div class="day-events">
								<For each={events}>
									{(event) => (
										<EventRow
											event={event}
											color={projectColor(event.project, props.projects)}
											track={tracks().findIndex(
												(p) => p.name === event.project,
											)}
										/>
									)}
								</For>
							</div>
						</li>
					)}
				</For>
			</ul>
		</div>
	);
}

/** Looks like a page of a desk calendar, or a line of text on narrow screens. */
function DateTile(props: { date: string }) {
	return (
		<time class="date" datetime={props.date}>
			<span class="date-tile">
				<span class="month">
					{formatDatePart(props.date, { month: "short", year: "numeric" })}
				</span>
				<span class="day">
					{formatDatePart(props.date, { day: "numeric" })}
				</span>
				<span class="weekday">
					{formatDatePart(props.date, { weekday: "short" })}
				</span>
			</span>
			<span class="date-line">{formatEventDate(props.date)}</span>
		</time>
	);
}

function EventRow(props: {
	event: EventSummary;
	color: string;
	/** Which track to stop on, counted from 0, or -1 for none. */
	track: number;
}) {
	const clubWide = () => props.event.project === null;

	return (
		<a
			href={paths.events(props.event.id)}
			noscroll
			class="event-row"
			style={{ "--color": props.color, "--track": props.track }}
		>
			<span class="stop-space">
				<Show when={clubWide() || props.track >= 0}>
					<span class={["stop", { "club-wide": clubWide() }]} />
				</Show>
			</span>
			<span class="event-details">
				<span>
					<span class="event-name">{props.event.name}</span>
					<span class="event-project">
						{props.event.project ?? "Club-wide"}
					</span>
				</span>
				<span class="event-attendance">
					<strong>{props.event.attendance}</strong> attended
				</span>
			</span>
		</a>
	);
}
