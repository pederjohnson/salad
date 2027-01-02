import ArrowDown from "@lucide/solid/icons/arrow-down";
import ArrowUp from "@lucide/solid/icons/arrow-up";
import ArrowUpDown from "@lucide/solid/icons/arrow-up-down";
import Check from "@lucide/solid/icons/check";
import DollarSign from "@lucide/solid/icons/dollar-sign";
import FileSpreadsheet from "@lucide/solid/icons/file-spreadsheet";
import Funnel from "@lucide/solid/icons/funnel";
import Mail from "@lucide/solid/icons/mail";
import Plus from "@lucide/solid/icons/plus";
import Search from "@lucide/solid/icons/search";
import { createMemo, createSignal, For, Show } from "solid-js";
import { downloadCsv } from "../lib/csv";
import { formatDatePart, type Project } from "../lib/events";
import type { MemberSummary } from "../lib/members";
import { roleLabel } from "../lib/session";
import { paths } from "../router";
import MemberFilters, { type Filters, type MemberRow } from "./MemberFilters";
import PaidIcon from "./PaidIcon";
import RoleBadge from "./RoleBadge";
import "./MembersTable.css";
import "./Table.css";

type SortColumn = "name" | "events" | "last";
/** `null` keeps the order the members came in: newest first. */
type Sort = { column: SortColumn; descending: boolean } | null;

const COMPARE: Record<SortColumn, (a: MemberRow, b: MemberRow) => number> = {
	name: (a, b) => fullName(a).localeCompare(fullName(b)),
	events: (a, b) => a.events - b.events,
	last: (a, b) => a.last.localeCompare(b.last),
};

/**
 * Clicking a header sorts by it one way, then the other, then not at all. Names
 * start from A, but numbers and dates start from the highest.
 */
function nextSort(sort: Sort, column: SortColumn): Sort {
	const first = column !== "name";
	if (sort?.column !== column) return { column, descending: first };
	return sort.descending === first ? { column, descending: !first } : null;
}

const fullName = (m: MemberSummary) => `${m.first_name} ${m.last_name}`;
const email = (m: MemberSummary) => `${m.net_id}@utdallas.edu`;

/** 1234 → "1,234" */
const formatCount = (count: number) => count.toLocaleString("en-US");

/** "2026-09-01" → "Sep 1, 2026" */
const formatDay = (date: string) =>
	formatDatePart(date, { month: "short", day: "numeric", year: "numeric" });

/** Whether every word typed is in the member's NetID or name. */
function matchesSearch(m: MemberSummary, search: string): boolean {
	const text = `${m.net_id} ${fullName(m)}`.toLowerCase();
	const words = search.toLowerCase().split(/\s+/);
	return words.every((word) => text.includes(word));
}

/** Adds up what a member attended for the chosen project and term. */
function toRow(
	member: MemberSummary,
	{ project, term }: Filters,
	currentTerm: string | undefined,
): MemberRow {
	const attended = member.attendance.filter(
		(a) =>
			(project === undefined || a.project === project) &&
			(term === undefined || a.semester === term),
	);
	const duesTerm = term ?? currentTerm;
	return {
		...member,
		events: attended.reduce((total, a) => total + a.events, 0),
		last: attended[0]?.last ?? "", // the latest comes first
		term: duesTerm,
		paid: duesTerm !== undefined && member.terms_paid.includes(duesTerm),
	};
}

/**
 * Every member in a table, with search, filters, and sorting. All of it runs in
 * the browser, on the list it's given.
 *
 * It starts with everyone who came to an event this term. The funnel button hides
 * the filters without turning them off, so it's red while any are on and hidden.
 *
 * "Copy emails" and "Spreadsheet" are for exactly the members shown.
 *
 * Clicking a row opens that member's MemberModal, and "New" opens a blank one.
 *
 * TO DO: tolerate typos in the search.
 */
export default function MembersTable(props: {
	members: MemberSummary[];
	/** Newest first. */
	semesters: string[];
	projects: Project[];
}) {
	const currentTerm = createMemo(() => props.semesters[0]);
	const unfiltered = (): Filters => ({
		project: undefined,
		term: currentTerm(),
		flags: [],
	});

	const [search, setSearch] = createSignal("");
	const [showFilters, setShowFilters] = createSignal(true);
	// Starts over only if a new term begins. `currentTerm` is a memo so that
	// loading the members again, such as after an edit, doesn't count as a change.
	const [filters, setFilters] = createSignal<Filters>(() => unfiltered());
	const [sort, setSort] = createSignal<Sort>(null);
	const [copied, setCopied] = createSignal(false);

	const filtered = () => {
		const { project, term, flags } = filters();
		return project !== undefined || term !== currentTerm() || flags.length > 0;
	};

	/** Everyone who fits the chosen project and term. */
	const attendees = createMemo(() => {
		const { project, term } = filters();
		const all = props.members.map((m) => toRow(m, filters(), currentTerm()));
		// With any project and any term, include those who never came to anything
		if (project === undefined && term === undefined) return all;
		return all.filter((m) => m.events > 0);
	});
	const mostEvents = createMemo(() =>
		attendees().reduce((most, m) => Math.max(most, m.events), 1),
	);

	const rows = createMemo(() => {
		const matches = attendees().filter(
			(m) =>
				filters().flags.every((flag) => flag.fits(m)) &&
				matchesSearch(m, search()),
		);
		const by = sort();
		if (!by) return matches;
		const direction = by.descending ? -1 : 1;
		return matches.sort((a, b) => COMPARE[by.column](a, b) * direction);
	});
	const paidCount = () => rows().filter((m) => m.paid).length;

	/** How many members the search would find if it weren't for the filters. */
	const hiddenMatches = createMemo(() => {
		if (!search().trim()) return 0;
		const all = props.members.filter((m) => matchesSearch(m, search()));
		return all.length - rows().length;
	});

	const copyEmails = async () => {
		await navigator.clipboard.writeText(rows().map(email).join(", "));
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	const downloadRows = () =>
		downloadCsv("members.csv", [
			[
				"First name",
				"Last name",
				"NetID",
				"Email",
				"Role",
				`Paid for ${filters().term ?? currentTerm()}`,
				"Activity",
				"Last seen",
			],
			...rows().map((m) => [
				m.first_name,
				m.last_name,
				m.net_id,
				email(m),
				roleLabel(m),
				m.paid ? "Yes" : "No",
				String(m.events),
				m.last,
			]),
		]);

	const sortButton = (column: SortColumn, label: string) => (
		<button
			type="button"
			class="sort-button"
			onClick={() => setSort((s) => nextSort(s, column))}
		>
			{label}
			<Show when={sort()?.column === column} fallback={<ArrowUpDown />}>
				<Show when={sort()?.descending} fallback={<ArrowUp />}>
					<ArrowDown />
				</Show>
			</Show>
		</button>
	);
	/** For screen readers. */
	const sortedBy = (column: SortColumn) => {
		const by = sort();
		if (by?.column !== column) return undefined;
		return by.descending ? "descending" : "ascending";
	};

	return (
		<div class="members">
			<div class="members-toolbar">
				<div class="search">
					<Search />
					<input
						type="search"
						placeholder="Search NetID or name"
						aria-label="Search NetID or name"
						value={search()}
						onInput={(e) => setSearch(e.currentTarget.value)}
					/>
				</div>
				<button
					type="button"
					class={["toggle-filters", { filtered: filtered() }]}
					aria-label="Filters"
					title={showFilters() ? "Hide filters" : "Show filters"}
					aria-expanded={showFilters() ? "true" : "false"}
					onClick={() => setShowFilters((shown) => !shown)}
				>
					<Funnel />
				</button>
				<a class="new-member" href={paths.members("new")} noscroll>
					<Plus />
					New
				</a>
			</div>
			<Show when={showFilters()}>
				<MemberFilters
					filters={filters()}
					projects={props.projects}
					semesters={props.semesters}
					members={attendees()}
					onChange={(change) => setFilters((f) => ({ ...f, ...change }))}
					onReset={filtered() ? () => setFilters(unfiltered()) : undefined}
				/>
			</Show>
			<div class="members-summary">
				<p aria-live="polite">
					<strong>
						{formatCount(rows().length)}{" "}
						{rows().length === 1 ? "member" : "members"}
					</strong>{" "}
					<span class="muted">
						{formatCount(paidCount())} paid,{" "}
						{formatCount(rows().length - paidCount())} not paid
					</span>
				</p>
				<button
					type="button"
					class="plain"
					disabled={rows().length === 0}
					onClick={() => void copyEmails()}
				>
					<Show when={copied()} fallback={<Mail />}>
						<Check />
					</Show>
					{copied() ? "Copied" : "Copy emails"}
				</button>
				<button
					type="button"
					class="plain"
					disabled={rows().length === 0}
					onClick={downloadRows}
				>
					<FileSpreadsheet />
					Spreadsheet
				</button>
			</div>
			<div class="table-frame">
				<table class="data-table members-table" aria-label="Members">
					{/* Fixed widths, so filtering rows never resizes the columns */}
					<colgroup>
						<col style={{ width: "3.5rem" }} />
						<col style={{ width: "26%" }} />
						<col style={{ width: "14%" }} />
						<col style={{ width: "17%" }} />
						<col style={{ width: "15%" }} />
						<col />
					</colgroup>
					<thead>
						<tr>
							<th aria-label="Paid" title="Paid">
								<DollarSign />
							</th>
							<th aria-sort={sortedBy("name")}>{sortButton("name", "Name")}</th>
							<th>NetID</th>
							<th aria-sort={sortedBy("events")}>
								{sortButton("events", "Activity")}
							</th>
							<th aria-sort={sortedBy("last")}>
								{sortButton("last", "Last seen")}
							</th>
							<th>Role</th>
						</tr>
					</thead>
					<tbody>
						<For each={rows()}>
							{(member) => (
								<tr>
									<td>
										<PaidIcon paid={member.paid} />
									</td>
									<th scope="row">
										{/* Covers the whole row (see MembersTable.css) */}
										<a href={paths.members(member.net_id)} noscroll>
											{fullName(member)}
										</a>
									</th>
									<td class="mono muted">{member.net_id}</td>
									<td>
										<div class="activity">
											{member.events}
											<span
												class="bar"
												style={{
													"--full": `${(member.events / mostEvents()) * 100}%`,
												}}
											/>
										</div>
									</td>
									<td class="muted">
										{member.last ? formatDay(member.last) : "Never"}
									</td>
									<td>
										<RoleBadge role={member} />
									</td>
								</tr>
							)}
						</For>
					</tbody>
				</table>
				<Show when={rows().length === 0}>
					<p class="muted empty">No members match.</p>
				</Show>
			</div>
			<Show when={hiddenMatches() > 0}>
				<button
					type="button"
					class="show-hidden"
					onClick={() => setFilters({ ...unfiltered(), term: undefined })}
				>
					Also show {formatCount(hiddenMatches())} outside these filters
				</button>
			</Show>
		</div>
	);
}
