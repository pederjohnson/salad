import UserRoundPlus from "@lucide/solid/icons/user-round-plus";
import { useNavigate } from "@solidjs/router";
import { createSignal } from "solid-js";
import { api } from "../lib/api";
import {
	type FieldError,
	fieldError,
	type Major,
	type MemberDetails,
} from "../lib/members";
import { paths } from "../router";
import MemberFieldInputs, { type MemberFields } from "./MemberFields";
import Modal, { SAVED } from "./Modal";

const BLANK: MemberFields = {
	first_name: "",
	last_name: "",
	net_id: "",
	major: "",
};

/**
 * Creates a member with `POST /api/members`. If that's refused, the reason is
 * shown under its field, and what was typed is kept. If it succeeds, this goes
 * to the new member's address, which puts their MemberModal in its place.
 */
export default function NewMemberModal(props: {
	majors: Major[];
	/** Loads the members table again. */
	onChange: () => void;
}) {
	const navigate = useNavigate();
	const [draft, setDraft] = createSignal(BLANK);
	const [error, setError] = createSignal<FieldError>();
	const [busy, setBusy] = createSignal(false);
	const unsaved = () => Object.values(draft()).some((value) => value !== "");

	const create = async (draft: MemberFields) => {
		setBusy(true);
		try {
			const member = await api<MemberDetails>("/members", {
				method: "POST",
				body: JSON.stringify(draft),
			});
			// Replaces /members/new, so that the back button doesn't return to it
			navigate(paths.members(member.net_id), { ...SAVED, replace: true });
			props.onChange();
		} catch (e) {
			setError(fieldError(e));
		} finally {
			setBusy(false);
		}
	};

	return (
		<Modal
			title="New member"
			narrow
			unsaved={unsaved()}
			onClose={() => navigate(paths.members(), { scroll: false })}
			actions={
				<button
					type="submit"
					form="member-fields"
					disabled={busy() || !unsaved()}
				>
					<UserRoundPlus />
					Create Member
				</button>
			}
		>
			<section class="side-pane" aria-label="Details">
				<form
					id="member-fields"
					class="modal-fields"
					onSubmit={(e) => {
						e.preventDefault();
						void create(draft());
					}}
				>
					<h1>New member</h1>
					<MemberFieldInputs
						draft={draft()}
						majors={props.majors}
						error={error()}
						onChange={(change) => {
							setDraft((d) => ({ ...d, ...change }));
							setError(undefined);
						}}
					/>
				</form>
			</section>
		</Modal>
	);
}
