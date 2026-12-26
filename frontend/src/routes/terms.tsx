import { Title } from "@solidjs/meta";

// TO DO: the Terms page. Not built yet, on either side; this is the plan for it.
// Officers only. Link to it in the nav bar (App.tsx).
//
// Every term in a table, newest first, from `GET /api/terms`:
// - The columns are Semester, Effective, Normal Fee, Due, Late Fee, and
//   Payments.
// - Fees are stored in cents but shown in dollars.
// - Payments is how many payments count toward that term: those from its effective
//   date until the next term's. That's the same rule that decides who has paid
//   (`has_paid_term` in migrations/0002_dues_logic).
//
// Clicking a cell edits its row:
// - The semester is a text input, and the dates are date inputs.
// - Fees are number inputs, in cents while selected and in dollars otherwise. For
//   example: $15.00 → 1500 → 2500 → $25.00.
// - Only one row can be edited at a time, including a new one. Trying to edit
//   another tells the user so.
// - A "Cancel" button takes the place of the row's Payments cell.
//
// The last row has a "New" button, which adds a blank row to fill in. While
// anything is being edited it's "Confirm" instead, which sends `POST /api/terms`
// or `PATCH /api/terms/{semester}`. It goes back to "New" once the edit is saved
// or cancelled.
//
// The edited row explains any of the `terms` table's rules it breaks
// (migrations/0001_initial). "Confirm" checks them before sending anything. The
// backend's errors are shown too, just in case, which needs messages for them in
// `constraint_message` (src/api/error.rs):
// - The semester is "Fall" or "Spring" and a year, like "Fall 2026", and unique.
// - The effective date is unique, and before the due date.
// - The due date and late fee are both empty or both filled.
// - The normal fee is at least $0.00, and the late fee at least the normal fee.
//
// TO DO: decide what happens when a term with payments gets a new effective date.
// Payments belong to a term by date, not by a link, so they could move to another
// term, which changes who has paid. Either block it or warn about it.
export default function Terms() {
	return (
		<main>
			<Title>Terms | Comet Robotics</Title>
			<h1>Terms</h1>
			<p class="muted">Officers will set each semester's dues here.</p>
		</main>
	);
}
