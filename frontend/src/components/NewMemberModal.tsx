// TO DO: the New Member Modal. Not built yet; this is the plan for it.
//
// Creates a member. Opened by "New" above the MembersTable, and shown in the same
// frame as the MemberModal.
//
// - The fields are NetID, first name, last name, and major (optional). The
//   major is chosen from a drop-down of `GET /api/majors`, not typed.
// - "Create" sends `POST /api/members` (src/api/members.rs).
// - An error (taken or malformed NetID, empty name) is shown next to its field.
//   The modal stays open and keeps what was typed.
// - When it succeeds, the modal becomes the new member's MemberModal without
//   closing, and the member appears in the table behind it. The response already
//   has everything about them, so no second request is needed.
// - Closing it with unsaved fields asks for confirmation (ConfirmDialog.tsx).

export {};
