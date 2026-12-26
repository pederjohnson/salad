import Eraser from "@lucide/solid/icons/eraser";
import Pen from "@lucide/solid/icons/pen";
import PenOff from "@lucide/solid/icons/pen-off";
import SavePen from "@lucide/solid/icons/save-pen";
import X from "@lucide/solid/icons/x";
import { Title } from "@solidjs/meta";
import { useBeforeLeave, useNavigate } from "@solidjs/router";
import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import {
	type EventDetails,
	type EventFields,
	formatEventDate,
	memberStatus,
	type Project,
	projectColor,
} from "../lib/events";
import { showError } from "../lib/toasts";
import { paths } from "../router";
import ConfirmDialog from "./ConfirmDialog";
import EventMembers from "./EventMembers";
import QrCode from "./QrCode";
import { StatusIcon } from "./StatusBadge";
import "./EventModal.css";

// TO DO: talk to the backend. Until then, nothing here is saved. The endpoints
// it needs are listed in src/api/events.rs.
const notConnected = () =>
	showError(new Error("The event modal isn't connected to the backend yet"));

/**
 * One event, with everyone who attended or reserved. Shown for as long as the
 * event's ID is in the address, so closing it means going to /events.
 *
 * Edits are kept here until "Update" is clicked: the event's fields in
 * `draft`, and the members to remove in `removed`. "Update" sends both in one
 * request, so either everything is saved or nothing is. "Cancel" discards them
 * without asking, but closing the modal asks first.
 *
 * Removing a member deletes both their attendance and their reservation. An
 * event can only be deleted once it has neither.
 */
export default function EventModal(props: {
	event: EventDetails;
	today: string;
	projects: Project[];
}) {
	const navigate = useNavigate();
	const past = () => props.event.date < props.today;

	const [editing, setEditing] = createSignal(false);
	// Starts over from the event itself whenever that changes
	const [draft, setDraft] = createSignal<EventFields>(() => props.event);
	const [removed, setRemoved] = createSignal<string[]>([]);
	const unsaved = createMemo(
		() =>
			removed().length > 0 ||
			draft().name !== props.event.name ||
			draft().date !== props.event.date ||
			draft().project !== props.event.project ||
			draft().qr_allowed !== props.event.qr_allowed,
	);

	const toggleRemoved = (netId: string) =>
		setRemoved((ids) =>
			ids.includes(netId) ? ids.filter((id) => id !== netId) : [...ids, netId],
		);

	const discard = () => {
		setDraft(props.event);
		setRemoved([]);
		setEditing(false);
	};

	const [popup, setPopup] = createSignal<"save" | "delete" | "leave">();

	// Every way out of the modal is a navigation: the X, Escape, and the
	// browser's back button. So this one guard covers all of them.
	let leave = () => {};
	useBeforeLeave((e) => {
		if (!unsaved()) return;
		e.preventDefault();
		leave = () => e.retry(true);
		setPopup("leave");
	});

	// showModal() is what makes a <dialog> cover the page and keep the keyboard
	// inside it. close() gives focus back to the link that opened it.
	let dialog!: HTMLDialogElement;
	onSettled(() => {
		dialog.showModal();
		return () => dialog.close();
	});

	// Escape leaves the event's address. The browser would only hide the dialog,
	// so closedby="none" turns that off. This listens on the whole document since
	// the dialog can miss the key: once "Edit" is clicked it's replaced, and then
	// nothing in the dialog has focus.
	onSettled(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			// An open pop-up closes itself
			if (e.key !== "Escape" || popup()) return;
			// Or the same key press would also close the "Discard changes?" pop-up
			e.preventDefault();
			navigate(paths.events(), { scroll: false });
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	});

	return (
		<>
			<Title>{props.event.name} | Comet Robotics</Title>
			<dialog
				ref={dialog}
				class="event-modal"
				closedby="none"
				aria-label={props.event.name}
				style={{ "--color": projectColor(draft().project, props.projects) }}
			>
				<div class="modal-actions">
					<Show
						when={editing()}
						fallback={
							<button
								type="button"
								class="icon-button"
								aria-label="Edit"
								title="Edit"
								onClick={() => setEditing(true)}
							>
								<Pen />
							</button>
						}
					>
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
							disabled={!unsaved()}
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
					<a
						class="icon-button close"
						href={paths.events()}
						noscroll
						aria-label="Close"
						title="Close"
					>
						<X />
					</a>
				</div>

				<section class="event-pane" aria-label="Event">
					<Show
						when={editing()}
						fallback={<Overview event={props.event} past={past()} />}
					>
						<FieldsForm
							draft={draft()}
							projects={props.projects}
							onChange={(change) => setDraft((d) => ({ ...d, ...change }))}
							onSubmit={() =>
								removed().length > 0 ? setPopup("save") : notConnected()
							}
						/>
					</Show>
					<Show when={editing() || props.event.qr_allowed}>
						<CheckInCode
							id={props.event.id}
							editing={editing()}
							allowed={draft().qr_allowed}
							onAllow={(qr_allowed) => setDraft((d) => ({ ...d, qr_allowed }))}
						/>
					</Show>
				</section>

				<EventMembers
					members={props.event.members}
					past={past()}
					upcoming={props.event.date > props.today}
					editing={editing()}
					removed={removed()}
					onToggleRemoved={toggleRemoved}
					onAdd={notConnected}
				/>
			</dialog>

			<Show when={popup() === "save"}>
				<ConfirmDialog
					title={
						removed().length === 1
							? "Remove 1 member?"
							: `Remove ${removed().length} members?`
					}
					confirmLabel="Remove and update"
					onConfirm={notConnected}
					onClose={() => setPopup(undefined)}
				>
					<p>
						Their attendance and reservations for this event will be deleted.
					</p>
				</ConfirmDialog>
			</Show>
			<Show when={popup() === "leave"}>
				<ConfirmDialog
					title="Discard changes?"
					confirmLabel="Discard"
					onConfirm={() => leave()}
					onClose={() => setPopup(undefined)}
				>
					<p>Your changes to this event haven't been saved.</p>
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
						onConfirm={notConnected}
						onClose={() => setPopup(undefined)}
					>
						<p>This can't be undone.</p>
					</ConfirmDialog>
				</Show>
			</Show>
		</>
	);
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
					{formatEventDate(props.event.date)}, {props.event.date.slice(0, 4)}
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
	draft: EventFields;
	projects: Project[];
	onChange: (change: Partial<EventFields>) => void;
	onSubmit: () => void;
}) {
	return (
		<form
			id="event-fields"
			onSubmit={(e) => {
				e.preventDefault();
				props.onSubmit();
			}}
		>
			<h1>Edit event</h1>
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
 * The QR code: a link to its own page, or a checkbox under it in editing.
 *
 * TO DO: the /check-in/{id} page it opens doesn't exist yet (see
 * routes/qr/[id].tsx).
 */
function CheckInCode(props: {
	id: string;
	editing: boolean;
	allowed: boolean;
	onAllow: (allowed: boolean) => void;
}) {
	// A phone that scans the code needs the whole address
	const code = () => (
		<QrCode url={`${window.location.origin}/check-in/${props.id}`} />
	);

	return (
		<div class="check-in-code">
			<Show
				when={props.editing}
				fallback={
					<a href={paths.qr(props.id)}>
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
