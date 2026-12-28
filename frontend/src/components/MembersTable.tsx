import ArrowDownAZ from "@lucide/solid/icons/arrow-down-a-z";
import ArrowUpDown from "@lucide/solid/icons/arrow-up-down";
import ArrowUpZA from "@lucide/solid/icons/arrow-up-z-a";
import DollarSign from "@lucide/solid/icons/dollar-sign";
import Plus from "@lucide/solid/icons/plus";
import Search from "@lucide/solid/icons/search";
import { createMemo, createSignal, For, Show } from "solid-js";
import type { MemberSummary } from "../lib/members";
import { paths } from "../router";
import PaidIcon from "./PaidIcon";
import RoleBadge from "./RoleBadge";
import "./MembersTable.css";
import "./Table.css";

type SortColumn = "net_id" | "first_name" | "last_name";
/** `null` keeps the order the members came in: newest first. */
type Sort = { column: SortColumn; descending: boolean } | null;

/** The buttons above the table. Each one shows only the members it's true for. */
const FILTERS: { label: string; shows: (m: MemberSummary) => boolean }[] = [
	{ label: "Everyone", shows: () => true },
	{ label: "Paid", shows: (m) => m.paid },
	{ label: "Not paid", shows: (m) => !m.paid },
	{ label: "Staff", shows: (m) => m.role !== "member" },
];

/** Clicking a header sorts by it ascending, then descending, then not at all. */
function nextSort(sort: Sort, column: SortColumn): Sort {
	if (sort?.column !== column) return { column, descending: false };
	return sort.descending ? null : { column, descending: true };
}

/**
 * Every member in a table, with search, filters, and sorting by name or NetID.
 * All of it runs in the browser, on the list it's given.
 *
 * Clicking a row opens that member's MemberModal, and "New" opens a
 * NewMemberModal.
 *
 * TO DO:
 * - Filter by whether they've been active in any events this semester. The
 *   backend doesn't send this yet, but the tables exist (migrations/0004_events).
 * - Tolerate typos in the search.
 */
export default function MembersTable(props: { members: MemberSummary[] }) {
	const [search, setSearch] = createSignal("");
	const [filter, setFilter] = createSignal(FILTERS[0]);
	const [sort, setSort] = createSignal<Sort>(null);

	const rows = createMemo(() => {
		// Every word typed must appear in the NetID or a name.
		const words = search().toLowerCase().split(/\s+/).filter(Boolean);
		const matches = props.members.filter(
			(m) =>
				filter().shows(m) &&
				words.every((word) =>
					[m.net_id, m.first_name, m.last_name].some((field) =>
						field.toLowerCase().includes(word),
					),
				),
		);

		const by = sort();
		if (!by) return matches;
		const direction = by.descending ? -1 : 1;
		return matches.sort(
			(a, b) => a[by.column].localeCompare(b[by.column]) * direction,
		);
	});

	const sortButton = (column: SortColumn, label: string) => (
		<button
			type="button"
			class="sort-button"
			onClick={() => setSort((s) => nextSort(s, column))}
		>
			{label}
			<Show when={sort()?.column === column} fallback={<ArrowUpDown />}>
				<Show when={sort()?.descending} fallback={<ArrowDownAZ />}>
					<ArrowUpZA />
				</Show>
			</Show>
		</button>
	);
	/** For screen readers, since both names share a column. */
	const sortedBy = (...columns: SortColumn[]) => {
		const by = sort();
		if (!by || !columns.includes(by.column)) return undefined;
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
				<a class="new-member" href={paths.members("new")} noscroll>
					<Plus />
					New
				</a>
			</div>
			<div class="filters" role="group" aria-label="Show">
				<For each={FILTERS}>
					{(f) => (
						<button
							type="button"
							aria-pressed={filter() === f ? "true" : "false"}
							onClick={() => setFilter(f)}
						>
							{f.label}
							<span>
								{props.members.filter(f.shows).length.toLocaleString("en-US")}
							</span>
						</button>
					)}
				</For>
			</div>
			<div class="table-frame">
				<table class="data-table quiet members-table" aria-label="Members">
					{/* Fixed widths, so filtering rows never resizes the columns */}
					<colgroup>
						<col style={{ width: "3.5rem" }} />
						<col style={{ width: "42%" }} />
						<col style={{ width: "22%" }} />
						<col />
					</colgroup>
					<thead>
						<tr>
							<th aria-label="Paid" title="Paid">
								<DollarSign />
							</th>
							<th aria-sort={sortedBy("first_name", "last_name")}>
								{sortButton("first_name", "First name")}
								{sortButton("last_name", "Last name")}
							</th>
							<th aria-sort={sortedBy("net_id")}>
								{sortButton("net_id", "NetID")}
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
											{member.first_name} {member.last_name}
										</a>
									</th>
									<td class="mono muted">{member.net_id}</td>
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
		</div>
	);
}
