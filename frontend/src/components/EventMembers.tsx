import DollarSign from "@lucide/solid/icons/dollar-sign";
import Trash from "@lucide/solid/icons/trash";
import TrashOff from "@lucide/solid/icons/trash-off";
import UserRoundPlus from "@lucide/solid/icons/user-round-plus";
import { createSignal, For, Show } from "solid-js";
import { ApiError } from "../lib/api";
import { type EventMember, memberStatus } from "../lib/events";
import { cleanNetId } from "../lib/members";
import PaidIcon from "./PaidIcon";
import StatusBadge from "./StatusBadge";
import "./Table.css";

/**
 * The right side of the Event Modal: everyone who attended or reserved, under
 * an input that adds one more. While editing, that input is disabled and each
 * member has a button that marks them to be removed.
 *
 * Before the event's day, adding a member reserves a spot for them. From that
 * day on it checks them in, and reservations are no longer accepted.
 *
 * The status column is left out if nobody reserved, since everyone would be a
 * walk-in.
 *
 * If the member can't be added, the reason is shown under the input: there's no
 * such member, or they already reserved or checked in.
 */
export default function EventMembers(props: {
	members: EventMember[];
	/** The event's day is over. */
	past: boolean;
	/** The event's day hasn't come yet. */
	upcoming: boolean;
	editing: boolean;
	/** A request is running. */
	busy: boolean;
	/** NetIDs marked to be removed. */
	removed: string[];
	/** Marks a member to be removed, or unmarks them. */
	onToggleRemoved: (netId: string) => void;
	onAdd: (netId: string) => Promise<void>;
}) {
	const [netId, setNetId] = createSignal("");
	const [error, setError] = createSignal("");
	let input!: HTMLInputElement;

	const add = async (netId: string) => {
		try {
			await props.onAdd(netId);
			setNetId("");
			// Ready for the next member, even if the button was clicked
			input.focus();
		} catch (e) {
			// 400 and 409 are about this member. Anything else becomes a toast.
			if (!(e instanceof ApiError && [400, 409].includes(e.status))) throw e;
			setError(e.message);
		}
	};
	const hasReservations = () => props.members.some((m) => m.reserved);
	const isRemoved = (netId: string) => props.removed.includes(netId);

	return (
		<section class="main-pane members-pane" aria-label="Members">
			<h2>Members</h2>
			<form
				class={["add-member", { disabled: props.editing }]}
				onSubmit={(e) => {
					e.preventDefault();
					void add(netId());
				}}
			>
				<label for="add-net-id">Add a member</label>
				<input
					ref={input}
					id="add-net-id"
					placeholder="NetID, like abc123456"
					autocomplete="off"
					disabled={props.editing}
					value={netId()}
					onInput={(e) => {
						// Write the cleaned text back, since an unchanged signal won't
						// revert the input.
						e.currentTarget.value = cleanNetId(e.currentTarget.value);
						setNetId(e.currentTarget.value);
						setError("");
					}}
				/>
				<button
					type="submit"
					disabled={props.editing || props.busy || netId().length !== 9}
				>
					<UserRoundPlus />
					{props.upcoming ? "Reserve" : "Check in"}
				</button>
				<span class="error" role="status">
					{error()}
				</span>
			</form>
			<div class="table-frame">
				<table class="data-table members-table" aria-label="Members">
					{/* The last column is there even when it's empty, so that the others
					    don't move when editing starts */}
					<colgroup>
						<col class="paid-column" />
						<col />
						<col class="net-id-column" />
						<Show when={hasReservations()}>
							<col class="status-column" />
						</Show>
						<col class="remove-column" />
					</colgroup>
					<thead>
						<tr>
							<th aria-label="Paid" title="Paid">
								<DollarSign />
							</th>
							<th>Name</th>
							<th class="net-id">NetID</th>
							<Show when={hasReservations()}>
								<th>Status</th>
							</Show>
							<th aria-label="Remove" />
						</tr>
					</thead>
					<tbody>
						<For each={props.members}>
							{(member) => (
								<tr class={{ removed: isRemoved(member.net_id) }}>
									<td>
										<PaidIcon paid={member.paid} />
									</td>
									<th scope="row">
										{member.first_name} {member.last_name}
									</th>
									<td class="net-id mono muted">{member.net_id}</td>
									<Show when={hasReservations()}>
										<td>
											<StatusBadge status={memberStatus(member, props.past)} />
										</td>
									</Show>
									<td>
										<Show when={props.editing}>
											<RemoveButton
												name={`${member.first_name} ${member.last_name}`}
												removed={isRemoved(member.net_id)}
												onClick={() => props.onToggleRemoved(member.net_id)}
											/>
										</Show>
									</td>
								</tr>
							)}
						</For>
					</tbody>
				</table>
				<Show when={props.members.length === 0}>
					<p class="muted empty">Nobody has attended or reserved.</p>
				</Show>
			</div>
		</section>
	);
}

function RemoveButton(props: {
	name: string;
	removed: boolean;
	onClick: () => void;
}) {
	const label = () => `${props.removed ? "Keep" : "Remove"} ${props.name}`;

	return (
		<button
			type="button"
			class="remove-button"
			aria-label={label()}
			title={label()}
			onClick={() => props.onClick()}
		>
			<Show when={props.removed} fallback={<Trash />}>
				<TrashOff />
			</Show>
		</button>
	);
}
