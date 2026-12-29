import CalendarPlus from "@lucide/solid/icons/calendar-plus";
import Eraser from "@lucide/solid/icons/eraser";
import Pen from "@lucide/solid/icons/pen";
import PenOff from "@lucide/solid/icons/pen-off";
import SavePen from "@lucide/solid/icons/save-pen";
import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, For, Show } from "solid-js";
import { api } from "../lib/api";
import {
	type EventDetails,
	type EventFields,
	formatDatePart,
	formatEventDate,
	memberStatus,
	NEW_EVENT,
	type Project,
	projectColor,
} from "../lib/events";
import { paths } from "../router";
import ConfirmDialog from "./ConfirmDialog";
import EventMembers from "./EventMembers";
import Modal, { SAVED } from "./Modal";
import QrCode from "./QrCode";
import { StatusIcon } from "./StatusBadge";
import "./EventModal.css";

/**
 * One event, with everyone who attended or reserved.
 *
 * Edits are kept here until "Update" is clicked: the event's fields in
 * `draft`, and the members to remove in `removed`. "Update" sends both in one
 * `PATCH /api/events/{id}`, so either everything is saved or nothing is.
 * "Cancel" discards them without asking, but closing the modal asks first.
 *
 * Removing a member deletes both their attendance and their reservation. An
 * event can only be deleted once it has neither.
 *
 * Given `NEW_EVENT`, this is the New Event Modal: always editing, with blank
 * fields and no members. "Create Event" takes the place of "Update". It then
 * goes to the new event's address, and this same modal shows that event.
 */
export default function EventModal(props: {
	event: EventDetails;
	today: string;
	projects: Project[];
	/** Loads the event and the dashboard again. */
	onChange: () => void;
}) {
	const navigate = useNavigate();
	const isNew = () => props.event.id === NEW_EVENT.id;
	const title = () => (isNew() ? "New event" : props.event.name);
	const past = () => props.event.date < props.today;

	// Starts over when the new event has been created
	const [editing, setEditing] = createSignal<boolean>(() => isNew());
	// Starts over from the event itself whenever that changes
	const [draft, setDraft] = createSignal<EventFields>(() => props.event);
	const [removed, setRemoved] = createSignal<string[]>([]);
	// The fields that were edited, which are the only ones sent
	const changes = createMemo(() => {
		const before = toRequest(props.event);
		const after = Object.entries(toRequest(draft()));
		return Object.fromEntries(
			after.filter(([key, value]) => value !== before[key]),
		);
	});
	const unsaved = () =>
		removed().length > 0 || Object.keys(changes()).length > 0;

	const toggleRemoved = (netId: string) =>
		setRemoved((ids) =>
			ids.includes(netId) ? ids.filter((id) => id !== netId) : [...ids, netId],
		);

	const discard = () => {
		setDraft(props.event);
		setRemoved([]);
		setEditing(false);
	};

	// Disables the buttons while a request runs, so that a double click can't
	// create two events or check someone in twice. Errors become toasts (see lib/toasts.ts).
	const [busy, setBusy] = createSignal(false);
	const send = async (method: string, path: string, body?: object) => {
		setBusy(true);
		try {
			return await api<{ id: string }>(`/events${path}`, {
				method,
				body: JSON.stringify(body),
			});
		} finally {
			setBusy(false);
		}
	};

	const create = async (draft: EventFields) => {
		const { id } = await send("POST", "", toRequest(draft));
		props.onChange();
		// Replaces /events/new, so that the back button doesn't return to it
		navigate(paths.events(id), { ...SAVED, replace: true });
	};

	const update = async (id: string, changes: object, removed: string[]) => {
		await send("PATCH", `/${id}`, { ...changes, remove_members: removed });
		props.onChange();
		discard();
	};

	const deleteEvent = async (id: string) => {
		await send("DELETE", `/${id}`);
		navigate(paths.events(), SAVED);
		props.onChange();
	};

	// Before the event's day this reserves a spot. EventMembers shows the errors.
	const addMember = async (id: string, upcoming: boolean, net_id: string) => {
		await send("POST", `/${id}/${upcoming ? "reservations" : "attendance"}`, {
			net_id,
		});
		props.onChange();
	};

	const upcoming = () => props.event.date > props.today;
	const submit = () => {
		if (isNew()) void create(draft());
		else if (removed().length > 0) setPopup("save");
		else void update(props.event.id, changes(), []);
	};

	const [popup, setPopup] = createSignal<"save" | "delete">();

	return (
		<>
			<Modal
				title={title()}
				narrow={isNew()}
				unsaved={unsaved()}
				onClose={() => navigate(paths.events(), { scroll: false })}
				actions={
					<>
						<Show when={isNew()}>
							<button
								type="submit"
								form="event-fields"
								disabled={busy() || !unsaved()}
							>
								<CalendarPlus />
								Create Event
							</button>
						</Show>
						<Show when={!isNew() && !editing()}>
							<button
								type="button"
								class="icon-button"
								aria-label="Edit"
								title="Edit"
								onClick={() => setEditing(true)}
							>
								<Pen />
							</button>
						</Show>
						<Show when={!isNew() && editing()}>
							<button
								type="button"
								class="icon-button danger"
								aria-label="Delete event"
								title="Delete event"
								onClick={() => setPopup("delete")}
							>
								<Eraser />
							</button>
							{/* Submits FieldsForm, so that the browser checks its inputs */}
							<button
								type="submit"
								form="event-fields"
								class="icon-button primary"
								aria-label="Update"
								title="Update"
								disabled={busy() || !unsaved()}
							>
								<SavePen />
							</button>
							<button
								type="button"
								class="icon-button"
								aria-label="Cancel"
								title="Cancel"
								onClick={discard}
							>
								<PenOff />
							</button>
						</Show>
					</>
				}
			>
				<section
					class="side-pane event-pane"
					aria-label="Event"
					style={{ "--color": projectColor(draft().project, props.projects) }}
				>
					<Show
						when={editing()}
						fallback={<Overview event={props.event} past={past()} />}
					>
						<FieldsForm
							title={isNew() ? "New event" : "Edit event"}
							draft={draft()}
							projects={props.projects}
							onChange={(change) => setDraft((d) => ({ ...d, ...change }))}
							onSubmit={submit}
						/>
					</Show>
					<Show when={editing() || props.event.qr_allowed}>
						<CheckInCode
							id={isNew() ? undefined : props.event.id}
							editing={editing()}
							allowed={draft().qr_allowed}
							onAllow={(qr_allowed) => setDraft((d) => ({ ...d, qr_allowed }))}
						/>
					</Show>
				</section>

				<Show when={!isNew()}>
					<EventMembers
						members={props.event.members}
						past={past()}
						upcoming={upcoming()}
						editing={editing()}
						busy={busy()}
						removed={removed()}
						onToggleRemoved={toggleRemoved}
						onAdd={(netId) => addMember(props.event.id, upcoming(), netId)}
					/>
				</Show>
			</Modal>

			<Show when={popup() === "save"}>
				<ConfirmDialog
					title={
						removed().length === 1
							? "Remove 1 member?"
							: `Remove ${removed().length} members?`
					}
					confirmLabel="Remove and update"
					onConfirm={() => void update(props.event.id, changes(), removed())}
					onClose={() => setPopup(undefined)}
				>
					<p>
						Their attendance and reservations for this event will be deleted.
					</p>
				</ConfirmDialog>
			</Show>
			<Show when={popup() === "delete"}>
				<Show
					when={props.event.members.length === 0}
					fallback={
						<ConfirmDialog
							title="Cannot delete an event with attendees or reservations"
							onClose={() => setPopup(undefined)}
						/>
					}
				>
					<ConfirmDialog
						title={`Delete ${props.event.name}?`}
						confirmLabel="Delete"
						onConfirm={() => void deleteEvent(props.event.id)}
						onClose={() => setPopup(undefined)}
					>
						<p>This can't be undone.</p>
					</ConfirmDialog>
				</Show>
			</Show>
		</>
	);
}

/** An event's fields the way the API takes them, where "" means club-wide. */
function toRequest(event: EventFields): Record<string, string | boolean> {
	return {
		name: event.name,
		date: event.date,
		project: event.project ?? "",
		qr_allowed: event.qr_allowed,
	};
}

/** The left side while not editing. */
function Overview(props: { event: EventDetails; past: boolean }) {
	// How many members have each status, leaving out statuses nobody has
	const counts = createMemo(() => {
		const past = props.past;
		return [...Map.groupBy(props.event.members, (m) => memberStatus(m, past))];
	});
	const attended = () => props.event.members.filter((m) => m.attended).length;

	return (
		<>
			<header>
				<h1>{props.event.name}</h1>
				<div class="event-project">{props.event.project ?? "Club-wide"}</div>
				<div class="muted">
					{formatEventDate(props.event.date)},{" "}
					{formatDatePart(props.event.date, { year: "numeric" })}
				</div>
			</header>
			<div>
				<div class="muted">
					<strong class="attended-count">{attended()}</strong> attended
				</div>
				<Show when={props.event.members.some((m) => m.reserved)}>
					<ul class="status-counts">
						<For each={counts()}>
							{([status, members]) => (
								<li>
									<StatusIcon status={status} />
									<span>{COUNT_LABELS[status]}</span>
									<strong>{members.length}</strong>
								</li>
							)}
						</For>
					</ul>
				</Show>
			</div>
		</>
	);
}

/** "Attended" alone would look like the total, which includes walk-ins. */
const COUNT_LABELS = {
	attended: "Reserved and came",
	"walk-in": "Walk-ins",
	reserved: "Reserved",
	missing: "Missing",
};

/** The left side while editing. */
function FieldsForm(props: {
	title: string;
	draft: EventFields;
	projects: Project[];
	onChange: (change: Partial<EventFields>) => void;
	onSubmit: () => void;
}) {
	return (
		<form
			id="event-fields"
			class="modal-fields"
			onSubmit={(e) => {
				e.preventDefault();
				props.onSubmit();
			}}
		>
			<h1>{props.title}</h1>
			<label>
				Name
				<input
					required
					value={props.draft.name}
					onInput={(e) => props.onChange({ name: e.currentTarget.value })}
				/>
			</label>
			<label>
				Date
				<input
					type="date"
					required
					value={props.draft.date}
					onInput={(e) => props.onChange({ date: e.currentTarget.value })}
				/>
			</label>
			<label>
				Project
				<select
					onChange={(e) =>
						props.onChange({ project: e.currentTarget.value || null })
					}
				>
					<option value="" selected={props.draft.project === null}>
						None (club-wide)
					</option>
					{/* An inactive project can stay, but not be chosen anew */}
					<For
						each={props.projects.filter(
							(p) => p.active || p.name === props.draft.project,
						)}
					>
						{(project) => (
							<option
								value={project.name}
								selected={project.name === props.draft.project}
							>
								{project.name}
							</option>
						)}
					</For>
				</select>
			</label>
		</form>
	);
}

/**
 * The QR code: a link to its own page, or a checkbox under it in editing. A new
 * event only has the checkbox.
 *
 * TO DO: the /check-in/{id} page it opens doesn't exist yet (see
 * routes/qr/[id].tsx).
 */
function CheckInCode(props: {
	/** Left out for a new event. */
	id?: string;
	editing: boolean;
	allowed: boolean;
	onAllow: (allowed: boolean) => void;
}) {
	// A phone that scans the code needs the whole address
	const code = () => (
		<Show when={props.id}>
			{(id) => <QrCode url={`${window.location.origin}/check-in/${id()}`} />}
		</Show>
	);

	return (
		<div class="check-in-code">
			<Show
				when={props.editing}
				fallback={
					<a href={paths.qr(props.id ?? "")}>
						{code()}
						Click to enlarge
					</a>
				}
			>
				{code()}
				<label>
					<input
						type="checkbox"
						checked={props.allowed}
						onChange={(e) => props.onAllow(e.currentTarget.checked)}
					/>
					Allow QR check-in
				</label>
			</Show>
		</div>
	);
}
