// TO DO: the Member Modal. Not built yet; this is the plan for it.
//
// Everything about one member, above the members table. Opened by clicking a row
// of the MembersTable, or by creating a member in the NewMemberModal.
//
// Shows, from `GET /api/members/{net_id}` (src/api/members.rs):
// - Every field of the member: NetID, name, date joined, major, Comet Card ID,
//   and Discord ID
// - Their role, and their project if they're a lead
// - Every term they paid for, newest first
// - Every payment they made, newest first: time, amount, and method
//
// Can edit the NetID, first name, last name, major, and Comet Card ID, with
// `PATCH /api/members/{net_id}`:
// - The fields are text inputs filled with the current values. Only the ones that
//   changed are sent.
// - Clearing the major or Comet Card ID empties it. Names can't be emptied.
// - An error (taken NetID or card, malformed value, no such major) is shown next
//   to its field, and nothing is saved.
//
// Can also edit the role, which the backend doesn't support yet:
// - It's a drop-down of "General Member", "[project] Lead" for each active
//   project, and "Officer".
// - Officers can't change their own role. The backend must enforce this, and the
//   modal must show its error.
//
// Can't edit the Discord ID. A Discord bot will set it, which doesn't exist yet
// either.

export {};
