import Pen from "@lucide/solid/icons/pen";
import PenOff from "@lucide/solid/icons/pen-off";
import SavePen from "@lucide/solid/icons/save-pen";
import Shield from "@lucide/solid/icons/shield";
import Star from "@lucide/solid/icons/star";
import UserRoundPlus from "@lucide/solid/icons/user-round-plus";
import { useNavigate } from "@solidjs/router";
import {
	createMemo,
	createSignal,
	For,
	type ParentProps,
	Show,
} from "solid-js";
import { api } from "../lib/api";
import type { Project } from "../lib/events";
import {
	cleanNetId,
	type FieldError,
	fieldError,
	formatTime,
	type Major,
	type MemberDetails,
	NEW_MEMBER,
} from "../lib/members";
import { type Role, roleLabel } from "../lib/session";
import { paths } from "../router";
import Modal, { SAVED } from "./Modal";
import PaidIcon from "./PaidIcon";
import "./MemberModal.css";
import "./Table.css";

/** What the form holds. An empty string means none. */
type Draft = {
	first_name: string;
	last_name: string;
	net_id: string;
	/** A `Major`'s name. */
	major: string;
	card_id: string;
	/** A `roleLabel`, since the drop-down needs text. */
	role: string;
};

/**
 * Everything about one member: their details on the left, tinted blue for a lead
 * and red for an officer, and their dues on the right.
 *
 * Edits are kept in `draft` until "Update" is clicked, which sends the changed
 * ones in one `PATCH /api/members/{net_id}`. If that's refused, nothing is saved,
 * and the reason is shown under its field. "Cancel" discards the edits without
 * asking, but closing the modal asks first.
 *
 * Officers can't change their own role. The backend refuses it.
 *
 * The Discord ID can't be edited. A Discord bot will set it, which doesn't exist
 * yet.
 *
 * Given `NEW_MEMBER`, this is the New Member Modal: always editing, with blank
 * fields and no dues. "Create Member" takes the place of "Update", and sends
 * `POST /api/members`. It then goes to the new member's address, and this same
 * modal shows that member.
 */
export default function MemberModal(props: {
	member: MemberDetails;
	majors: Major[];
	projects: Project[];
	/** Loads the member and the members table again. */
	onChange: () => void;
}) {
	const navigate = useNavigate();
	const isNew = () => props.member.net_id === NEW_MEMBER.net_id;
	const title = () =>
		isNew()
			? "New member"
			: `${props.member.first_name} ${props.member.last_name}`;

	// Starts over when the new member has been created
	const [editing, setEditing] = createSignal<boolean>(() => isNew());
	const [error, setError] = createSignal<FieldError>();
	const [busy, setBusy] = createSignal(false);

	// Starts over from the member whenever they change
	const [draft, setDraft] = createSignal<Draft>(() => toDraft(props.member));
	const changes = createMemo(() => {
		const before = new Map(Object.entries(toDraft(props.member)));
		return Object.entries(draft()).filter(
			([field, value]) => value !== before.get(field),
		);
	});
	const unsaved = () => changes().length > 0;

	// Every role they can be given. An inactive project can stay, but not be
	// chosen anew.
	const roles = createMemo((): Role[] => {
		const { member } = props;
		const leads = props.projects
			.filter(
				(p) =>
					p.active || (member.role === "lead" && member.project === p.name),
			)
			.map((p) => ({ role: "lead" as const, project: p.name }));
		return [{ role: "member" }, ...leads, { role: "officer" }];
	});
	const draftRole = () => roles().find((r) => roleLabel(r) === draft().role);

	const edit = (change: Partial<Draft>) => {
		setDraft((d) => ({ ...d, ...change }));
		setError(undefined);
	};

	const stopEditing = () => {
		setDraft(toDraft(props.member));
		setError(undefined);
		setEditing(false);
	};

	const save = async () => {
		const { net_id } = props.member;
		const body = Object.fromEntries(
			changes().map(([field, value]) =>
				field === "role" ? [field, draftRole()] : [field, value],
			),
		);
		const newNetId = draft().net_id.toLowerCase();
		setBusy(true);
		try {
			await api(isNew() ? "/members" : `/members/${net_id}`, {
				method: isNew() ? "POST" : "PATCH",
				body: JSON.stringify(body),
			});
			// The address has the NetID in it. Replaces the old one, so that the
			// back button doesn't return to it.
			if (newNetId !== net_id) {
				navigate(paths.members(newNetId), { ...SAVED, replace: true });
			}
			props.onChange();
			stopEditing();
		} catch (e) {
			setError(fieldError(e));
		} finally {
			setBusy(false);
		}
	};

	return (
		<Modal
			title={title()}
			narrow={isNew()}
			unsaved={unsaved()}
			onClose={() => navigate(paths.members(), { scroll: false })}
			actions={
				<>
					<Show when={isNew()}>
						<button
							type="submit"
							form="member-fields"
							disabled={busy() || !unsaved()}
						>
							<UserRoundPlus />
							Create Member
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
						{/* Submits FieldsForm, so that the browser checks its inputs */}
						<button
							type="submit"
							form="member-fields"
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
							onClick={stopEditing}
						>
							<PenOff />
						</button>
					</Show>
				</>
			}
		>
			<section
				class={["side-pane", "member-pane", draftRole()?.role]}
				aria-label="Details"
			>
				<Show
					when={editing()}
					fallback={<Overview member={props.member} majors={props.majors} />}
				>
					<FieldsForm
						isNew={isNew()}
						draft={draft()}
						majors={props.majors}
						roles={roles()}
						error={error()}
						onChange={edit}
						onSubmit={() => void save()}
					/>
				</Show>
			</section>
			<Show when={!isNew()}>
				<Dues member={props.member} />
			</Show>
		</Modal>
	);
}

function toDraft(member: MemberDetails): Draft {
	return {
		first_name: member.first_name,
		last_name: member.last_name,
		net_id: member.net_id,
		major: member.major ?? "",
		card_id: member.card_id ?? "",
		role: roleLabel(member),
	};
}

/**
 * The left side while editing. A new member has no Comet Card ID yet, and is
 * always a general member.
 */
function FieldsForm(props: {
	isNew: boolean;
	draft: Draft;
	majors: Major[];
	roles: Role[];
	error?: FieldError;
	onChange: (change: Partial<Draft>) => void;
	onSubmit: () => void;
}) {
	const error = (field: keyof Draft) =>
		props.error?.field === field ? props.error.message : undefined;

	return (
		<form
			id="member-fields"
			class="modal-fields"
			onSubmit={(e) => {
				e.preventDefault();
				props.onSubmit();
			}}
		>
			<h1>{props.isNew ? "New member" : "Edit member"}</h1>
			<div class="name-fields">
				<Field label="First name" error={error("first_name")}>
					<input
						required
						autocomplete="off"
						value={props.draft.first_name}
						onInput={(e) =>
							props.onChange({ first_name: e.currentTarget.value })
						}
					/>
				</Field>
				<Field label="Last name" error={error("last_name")}>
					<input
						required
						autocomplete="off"
						value={props.draft.last_name}
						onInput={(e) =>
							props.onChange({ last_name: e.currentTarget.value })
						}
					/>
				</Field>
			</div>
			<Field label="NetID" error={error("net_id")}>
				<input
					required
					class="mono"
					autocomplete="off"
					placeholder="abc123456"
					value={props.draft.net_id}
					onInput={(e) => {
						// Write the cleaned text back, since an unchanged signal won't
						// revert the input.
						e.currentTarget.value = cleanNetId(e.currentTarget.value);
						props.onChange({ net_id: e.currentTarget.value });
					}}
				/>
			</Field>
			<Field label="Major" error={error("major")}>
				<select
					onChange={(e) => props.onChange({ major: e.currentTarget.value })}
				>
					<option value="" selected={props.draft.major === ""}>
						None
					</option>
					<For each={props.majors}>
						{(major) => (
							<option
								value={major.name}
								selected={major.name === props.draft.major}
							>
								{major.description}
							</option>
						)}
					</For>
				</select>
			</Field>
			<Show when={!props.isNew}>
				<Field label="Comet Card ID" error={error("card_id")}>
					<input
						class="mono"
						inputmode="numeric"
						autocomplete="off"
						value={props.draft.card_id}
						onInput={(e) => props.onChange({ card_id: e.currentTarget.value })}
					/>
				</Field>
				<Field label="Role" error={error("role")}>
					<select
						onChange={(e) => props.onChange({ role: e.currentTarget.value })}
					>
						<For each={props.roles.map(roleLabel)}>
							{(label) => (
								<option selected={label === props.draft.role}>{label}</option>
							)}
						</For>
					</select>
				</Field>
			</Show>
		</form>
	);
}

/** A labeled input or drop-down, with its error under it. */
export function Field(props: ParentProps<{ label: string; error?: string }>) {
	return (
		<label>
			{props.label}
			{props.children}
			<Show when={props.error}>
				<span class="error" role="alert">
					{props.error}
				</span>
			</Show>
		</label>
	);
}

/** The left side while not editing. */
function Overview(props: { member: MemberDetails; majors: Major[] }) {
	const major = () =>
		props.majors.find((m) => m.name === props.member.major)?.description;
	const RoleIcon = () => (
		<>
			<Show when={props.member.role === "lead"}>
				<Shield />
			</Show>
			<Show when={props.member.role === "officer"}>
				<Star />
			</Show>
		</>
	);

	return (
		<>
			{/* Large and faint, in the corner */}
			<div class="member-watermark" aria-hidden="true">
				<RoleIcon />
			</div>
			<header>
				<h1>
					{props.member.first_name} <span>{props.member.last_name}</span>
				</h1>
				<div class="member-role">
					<RoleIcon />
					{roleLabel(props.member)}
				</div>
			</header>
			<dl>
				<Detail label="NetID" value={props.member.net_id} mono />
				<Detail label="Major" value={major()} />
				<Detail
					label="Joined"
					value={formatTime(props.member.date_joined, { dateStyle: "medium" })}
				/>
				<Detail label="Comet Card ID" value={props.member.card_id} mono />
				<Detail label="Discord ID" value={props.member.discord_id} mono />
			</dl>
		</>
	);
}

function Detail(props: {
	label: string;
	value: string | null | undefined;
	mono?: boolean;
}) {
	return (
		<div>
			<dt>{props.label}</dt>
			<Show when={props.value} fallback={<dd class="muted">None</dd>}>
				<dd class={{ mono: props.mono }}>{props.value}</dd>
			</Show>
		</div>
	);
}

const LIST = new Intl.ListFormat("en-US");
const DOLLARS = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
});

/** The right side: whether they paid for this term, and every payment. */
function Dues(props: { member: MemberDetails }) {
	const term = () => props.member.current_term;
	const paid = () => props.member.terms_paid.some((t) => t === term());
	const otherTerms = () =>
		LIST.format(props.member.terms_paid.filter((t) => t !== term()));

	return (
		<section class="main-pane" aria-label="Dues">
			<h2>Dues</h2>
			<div class={["dues", { paid: paid() }]}>
				<PaidIcon paid={paid()} />
				<div>
					<strong>
						{paid() ? "Paid" : "Not paid"} for {term() ?? "any term yet"}
					</strong>
					<Show
						when={otherTerms()}
						fallback={paid() ? "First time paying" : "Never paid before"}
					>
						{paid() ? "Also paid" : "Paid"} for {otherTerms()}
					</Show>
				</div>
			</div>
			<h3>Payments</h3>
			<Show
				when={props.member.payments.length > 0}
				fallback={<p class="muted">No payments yet.</p>}
			>
				<div class="table-frame">
					<table class="data-table payments">
						<colgroup>
							<col style={{ width: "50%" }} />
							<col />
							<col />
						</colgroup>
						<thead>
							<tr>
								<th>Paid on</th>
								<th>Method</th>
								<th>Amount</th>
							</tr>
						</thead>
						<tbody>
							<For each={props.member.payments}>
								{(payment) => (
									<tr>
										<td>
											{formatTime(payment.time_purchased, {
												dateStyle: "medium",
												timeStyle: "short",
											})}
										</td>
										<td>{payment.method}</td>
										<td>{DOLLARS.format(payment.amount_paid_cents / 100)}</td>
									</tr>
								)}
							</For>
						</tbody>
					</table>
				</div>
			</Show>
		</section>
	);
}
