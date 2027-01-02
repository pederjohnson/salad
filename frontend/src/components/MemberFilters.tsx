import Banknote from "@lucide/solid/icons/banknote";
import FunnelX from "@lucide/solid/icons/funnel-x";
import GraduationCap from "@lucide/solid/icons/graduation-cap";
import Shield from "@lucide/solid/icons/shield";
import UserPlus from "@lucide/solid/icons/user-plus";
import type { JSX } from "@solidjs/web";
import { For } from "solid-js";
import type { Project } from "../lib/events";
import type { MemberSummary } from "../lib/members";
import "./FadeScroll.css";
import "./MemberFilters.css";

/** A member, with what the table shows for the chosen project and term. */
export type MemberRow = MemberSummary & {
	/** How many of the project's events they came to in the term. */
	events: number;
	/** The day of the latest one, or "" if they came to none. */
	last: string;
	/** The chosen term, or the current one if any term is allowed. */
	term: string | undefined;
	/** Whether they paid dues for `term`. */
	paid: boolean;
};

/** A pill in the last row. Several can be on, to show who all of them fit. */
type Flag = {
	label: string;
	icon: () => JSX.Element;
	fits: (m: MemberRow) => boolean;
};

const FLAGS: Flag[] = [
	{
		label: "Owes dues",
		icon: () => <Banknote />,
		// Coming to only club-wide events doesn't count
		fits: (m) =>
			!m.paid &&
			m.attendance.some((a) => a.semester === m.term && a.project !== null),
	},
	{
		label: "No major",
		icon: () => <GraduationCap />,
		fits: (m) => !m.has_major,
	},
	{
		label: "Joined this term",
		icon: () => <UserPlus />,
		fits: (m) => m.joined === m.term,
	},
	{
		label: "Staff",
		icon: () => <Shield />,
		fits: (m) => m.role !== "member",
	},
];

/** Which pills are on. */
export type Filters = {
	/** `undefined` allows any. */
	project: string | undefined;
	/** `undefined` allows any. */
	term: string | undefined;
	flags: Flag[];
};

/**
 * The rows of pills above the members table: one project, one term, and any
 * number of `FLAGS`. Each row scrolls sideways if it doesn't fit.
 */
export default function MemberFilters(props: {
	filters: Filters;
	projects: Project[];
	/** Newest first. */
	semesters: string[];
	/** Everyone who fits the chosen project and term, to count each flag from. */
	members: MemberRow[];
	onChange: (change: Partial<Filters>) => void;
	/** Left out if there's nothing to reset. */
	onReset: (() => void) | undefined;
}) {
	const toggle = (flag: Flag) => {
		const { flags } = props.filters;
		props.onChange({
			flags: flags.includes(flag)
				? flags.filter((f) => f !== flag)
				: [...flags, flag],
		});
	};

	return (
		<div class="member-filters">
			<div class="fade-scroll" role="group" aria-label="Project">
				<Pill
					on={props.filters.project === undefined}
					onClick={() => props.onChange({ project: undefined })}
				>
					Any project
				</Pill>
				<For each={props.projects}>
					{(project) => (
						<Pill
							on={props.filters.project === project.name}
							onClick={() => props.onChange({ project: project.name })}
						>
							<span class="project-dot" style={{ background: project.color }} />
							{project.name}
						</Pill>
					)}
				</For>
			</div>
			<div class="fade-scroll" role="group" aria-label="Term">
				<Pill
					on={props.filters.term === undefined}
					onClick={() => props.onChange({ term: undefined })}
				>
					Any term
				</Pill>
				<For each={props.semesters}>
					{(semester) => (
						<Pill
							on={props.filters.term === semester}
							onClick={() => props.onChange({ term: semester })}
						>
							{semester}
						</Pill>
					)}
				</For>
			</div>
			<div class="fade-scroll flags" role="group" aria-label="More filters">
				<button
					type="button"
					class="pill reset"
					disabled={!props.onReset}
					onClick={() => props.onReset?.()}
				>
					<FunnelX />
					Reset filters
				</button>
				<For each={FLAGS}>
					{(flag) => (
						<Pill
							on={props.filters.flags.includes(flag)}
							onClick={() => toggle(flag)}
						>
							{flag.icon()}
							{flag.label}
							<span class="count">
								{props.members.filter(flag.fits).length.toLocaleString("en-US")}
							</span>
						</Pill>
					)}
				</For>
			</div>
		</div>
	);
}

function Pill(props: {
	on: boolean;
	onClick: () => void;
	children: JSX.Element;
}) {
	return (
		<button
			type="button"
			class="pill"
			aria-pressed={props.on ? "true" : "false"}
			onClick={() => props.onClick()}
		>
			{props.children}
		</button>
	);
}
