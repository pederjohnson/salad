import { createMemo, createSignal, For, Show } from "solid-js";
import ArrowUpDown from "@lucide/solid/icons/arrow-up-down";
import ArrowUpZA from "@lucide/solid/icons/arrow-up-z-a";
import ArrowDownAZ from "@lucide/solid/icons/arrow-down-a-z";
import TriangleExclamationPoint from "@lucide/solid/icons/triangle-exclamation-point";
import BadgeCheck from "@lucide/solid/icons/badge-check";
import Funnel from "@lucide/solid/icons/funnel";
import type { MemberSummary } from "../lib/members";
import PaidIcon from "./PaidIcon";
import RoleBadge from "./RoleBadge";
import "./MembersTable.css";
import "./Table.css";

type SortColumn = "net_id" | "first_name" | "last_name";
/** `null` keeps the order the members came in: newest first. */
type Sort = { column: SortColumn; descending: boolean } | null;
type PaidFilter = "all" | "paid" | "unpaid";

/** Clicking the Paid header shows paid only, then unpaid only, then all. */
function nextPaidFilter(filter: PaidFilter): PaidFilter {
	return filter === "all" ? "paid" : filter === "paid" ? "unpaid" : "all";
}

/** The Paid header's name for screen readers, which can't see its icon. */
const PAID_FILTER_LABEL: Record<PaidFilter, string> = {
	all: "Paid: showing everyone",
	paid: "Paid: showing paid only",
	unpaid: "Paid: showing not paid only",
};

/** Clicking a header sorts by it ascending, then descending, then not at all. */
function nextSort(sort: Sort, column: SortColumn): Sort {
	if (sort?.column !== column) return { column, descending: false };
	return sort.descending ? null : { column, descending: true };
}

/**
 * Every member in a table, with search, a paid filter, and sortable columns.
 * All of it runs in the browser, on the list it's given. A filter that doesn't
 * belong to a column goes above the header row, beside the search box.
 *
 * TO DO:
 * - Clicking a row opens that member's MemberModal.
 * - A "New" button beside the search box opens a NewMemberModal.
 * - Filter by whether they've been active in any events this semester. The
 *   backend doesn't send this yet, but the tables exist (migrations/0004_events).
 * - Tolerate typos in the search.
 */
export default function MembersTable(props: { members: MemberSummary[] }) {
	const [search, setSearch] = createSignal("");
	const [paid, setPaid] = createSignal<PaidFilter>("all");
	const [sort, setSort] = createSignal<Sort>(null);

	const rows = createMemo(() => {
		// Every word typed must appear in the NetID or a name.
		const words = search().toLowerCase().split(/\s+/).filter(Boolean);
		const filter = paid();
		const matches = props.members.filter(
			(m) =>
				(filter === "all" || m.paid === (filter === "paid")) &&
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

	const header = (column: SortColumn, label: string) => (
		<th
			aria-sort={
				sort()?.column === column
					? sort()?.descending
						? "descending"
						: "ascending"
					: undefined
			}
		>
			<button
				type="button"
				class="sort-button"
				onClick={() => setSort((s) => nextSort(s, column))}
			>
				{label}
				<span aria-hidden="true">
					{sort()?.column === column ? (
						sort()?.descending ? (
							<ArrowUpZA />
						) : (
							<ArrowDownAZ />
						)
					) : (
						<ArrowUpDown />
					)}
				</span>
			</button>
		</th>
	);

	return (
		<>
			<div class="members-toolbar">
				<input
					type="search"
					placeholder="Search NetID or name"
					aria-label="Search NetID or name"
					value={search()}
					onInput={(e) => setSearch(e.currentTarget.value)}
				/>
			</div>
			<p class="muted">
				Showing {rows().length} of {props.members.length} members
			</p>
			<div class="table-frame">
				<table class="data-table">
					{/* Fixed widths, so filtering rows never resizes the columns. Paid
					    and Role are just wide enough for their header, icon, or widest
					    badge, plus padding. The two names split what's left. */}
					<colgroup>
						<col style={{ width: "18%" }} />
						<col />
						<col />
						<col style={{ width: "5rem" }} />
						<col style={{ width: "6.75rem" }} />
					</colgroup>
					<thead>
						<tr>
							{header("net_id", "NetID")}
							{header("first_name", "First name")}
							{header("last_name", "Last name")}
							<th>
								{/* A filter, not a sort, but styled like the sort headers */}
								<button
									type="button"
									class="sort-button"
									aria-label={PAID_FILTER_LABEL[paid()]}
									title={PAID_FILTER_LABEL[paid()]}
									onClick={() => setPaid(nextPaidFilter)}
								>
									Paid
									<span aria-hidden="true">
										{paid() === "paid" ? (
											<BadgeCheck />
										) : paid() === "unpaid" ? (
											<TriangleExclamationPoint />
										) : (
											<Funnel />
										)}
									</span>
								</button>
							</th>
							<th>Role</th>
						</tr>
					</thead>
					<tbody>
						<For each={rows()}>
							{(member) => (
								<tr>
									<td>{member.net_id}</td>
									<td>{member.first_name}</td>
									<td>{member.last_name}</td>
									<td>
										<PaidIcon paid={member.paid} />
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
		</>
	);
}
