import { For, type ParentProps, Show } from "solid-js";
import { cleanNetId, type FieldError, type Major } from "../lib/members";
import "./MemberFields.css";

/** What a member's form holds. An empty string means none. */
export type MemberFields = {
	first_name: string;
	last_name: string;
	net_id: string;
	/** A `Major`'s name. */
	major: string;
};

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

/** The fields that the MemberModal and the NewMemberModal have in common. */
export default function MemberFieldInputs(props: {
	draft: MemberFields;
	majors: Major[];
	error?: FieldError;
	onChange: (change: Partial<MemberFields>) => void;
}) {
	const error = (field: keyof MemberFields) =>
		props.error?.field === field ? props.error.message : undefined;

	return (
		<>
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
		</>
	);
}
