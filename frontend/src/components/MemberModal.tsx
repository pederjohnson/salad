import Pen from "@lucide/solid/icons/pen";
import PenOff from "@lucide/solid/icons/pen-off";
import SavePen from "@lucide/solid/icons/save-pen";
import Shield from "@lucide/solid/icons/shield";
import Star from "@lucide/solid/icons/star";
import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, For, Show } from "solid-js";
import { api } from "../lib/api";
import type { Project } from "../lib/events";
import {
	type FieldError,
	fieldError,
	formatTime,
	type Major,
	type MemberDetails,
} from "../lib/members";
import { type Role, roleLabel } from "../lib/session";
import { paths } from "../router";
import MemberFieldInputs, { Field, type MemberFields } from "./MemberFields";
import Modal, { SAVED } from "./Modal";
import PaidIcon from "./PaidIcon";
import "./MemberModal.css";
import "./Table.css";

type Draft = MemberFields & {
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
 */
export default function MemberModal(props: {
	member: MemberDetails;
	majors: Major[];
	projects: Project[];
	/** Loads the member and the members table again. */
	onChange: () => void;
}) {
	const navigate = useNavigate();
	const [editing, setEditing] = createSignal(false);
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

	const update = async () => {
		const { net_id } = props.member;
		const body = Object.fromEntries(
			changes().map(([field, value]) =>
				field === "role" ? [field, draftRole()] : [field, value],
			),
		);
		const newNetId = draft().net_id.toLowerCase();
		setBusy(true);
		try {
			await api(`/members/${net_id}`, {
				method: "PATCH",
				body: JSON.stringify(body),
			});
			// The address has the NetID in it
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
			title={`${props.member.first_name} ${props.member.last_name}`}
			unsaved={unsaved()}
			onClose={() => navigate(paths.members(), { scroll: false })}
			actions={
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
					<form
						id="member-fields"
						class="modal-fields"
						onSubmit={(e) => {
							e.preventDefault();
							void update();
						}}
					>
						<h1>Edit member</h1>
						<MemberFieldInputs
							draft={draft()}
							majors={props.majors}
							error={error()}
							onChange={edit}
						/>
						<Field
							label="Comet Card ID"
							error={
								error()?.field === "card_id" ? error()?.message : undefined
							}
						>
							<input
								class="mono"
								inputmode="numeric"
								autocomplete="off"
								value={draft().card_id}
								onInput={(e) => edit({ card_id: e.currentTarget.value })}
							/>
						</Field>
						<Field
							label="Role"
							error={error()?.field === "role" ? error()?.message : undefined}
						>
							<select onChange={(e) => edit({ role: e.currentTarget.value })}>
								<For each={roles().map(roleLabel)}>
									{(label) => (
										<option selected={label === draft().role}>{label}</option>
									)}
								</For>
							</select>
						</Field>
					</form>
				</Show>
			</section>
			<Dues member={props.member} />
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
					<table class="data-table quiet payments">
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
