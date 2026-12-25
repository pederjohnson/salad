# SALAD Development Roadmap

This document lists every feature of SALAD at a high level. It is meant to be referenced and edited by humans and agents alike. Each feature specifies:

- Implementation status (not started/in progress/done)
- How the user reaches this feature
	- Does it depend on the context of another feature?
- How the feature is displayed visually
	- Main content, modal, notification, etc.
- Sub-features
	- Frontend/backend (as applicable) with implementation status and, optionally, how it's implemented (endpoint, element, etc.)

Like stated in the README, remember that any feature is available per-role by a trickle-up effect (e.g. all lead features are accessible by officers), which every endpoint must uphold. Neglecting this philosophy can produce lower-privilege features that conflict with higher-privilege ones, and preventing a user from doing the functions of their subordinate is an administrative blunder.

## Signed Out

### Sign-In Screen

- Implementation: in progress
- Reachable at `portal.cometrobotics.org` with HTTP 401 response (no auth token or invalid session)
- Shown as modal on decorative background, in two steps: NetID, then code
- Step 1 accepts a NetID and sends a 6-digit code to `<net_id>@utdallas.edu`
	- The `<input>` accepts only letters and digits, up to 9 characters; anything else typed or pasted is dropped
	- The backend still accepts any case and surrounding whitespace, and normalizes to lowercase
	- The response is the same whether or not the NetID is a member, so the screen can't be used to find out who is in the club. The screen always moves on to step 2
	- Asking again within 60 seconds keeps the pending code instead of sending a new one
	- Frontend: done (src/components/SignInModal.tsx)
	- Backend: in progress (`POST /api/auth/code` stores the code but does not send an email)
- Step 2 accepts the 6-digit code and gives an auth token to the browser
	- A code lasts 10 minutes and allows 5 wrong guesses; after that, the member goes back to step 1
	- A wrong, expired or used-up code all answer 401 with the same message
	- The token lasts 14 days and is sent as `Authorization: Bearer <token>` on every later request
	- Frontend: done (token kept in localStorage by src/lib/api.ts)
	- Backend: done (as `POST /api/auth/verify`)
- Accepts any 6-digit code for debug builds
	- The server logs a warning at startup; a debug build must never be deployed
	- Skips the code check entirely, so step 1 isn't needed; only members can sign in
	- Backend: done (through `ACCEPT_ANY_CODE` in src/api/auth.rs)

## General Member

### Main Dashboard

- Implementation: in progress (src/routes/index.tsx greets the user; no real cards yet)
- Reachable at `portal.cometrobotics.org` when signed in; the landing page after signing in
- Shown as main content, as a grid of cards
- Each role can add "dashboard features" for quick insights, pressing actions, etc.
	- TO DO: decide the first cards

### User Menu

- Implementation: done (src/components/UserMenu.tsx)
- Reachable by clicking the right-most button of the nav bar, on every signed-in page
- Shown as drop-down menu of that button
- Greets user by name
	- Frontend: done
	- Backend: done (as `GET /api/auth/me`)
- Shows the user's role (member/lead/officer)
	- Frontend: done
	- Backend: done (as `GET /api/auth/me`)
- "Sign Out" menu item ends the session on this device only and returns to the Sign-In Screen
	- Frontend: done
	- Backend: done (as `POST /api/auth/signout`)

## Officer

### Full Members List

- Implementation: in progress
- Reachable by clicking "Members" in nav bar
- Shown as main content in table form
	- Columns: NetID, name first name, last name, paid dues for current term, role
	- As applicable, columns can be sorted or filtered by clicking on the header row
	- Above the header row is a "New" button, a text search box, and buttons for filtering/sorting when not related to a column
	- Filtering/sorting are done client-side whenever possible
- Displays every member in the database, active or not, in one request
	- About 600 members is about 70 KB, so no paging is needed
	- Sorted by date joined, newest first, until the user picks another sort
	- Frontend: done (src/routes/members.tsx, table in src/components/MembersTable.tsx)
	- Backend: done (as `GET /api/members`)
- Sort by NetID
	- Frontend: done (click the header: ascending, descending, then back to date joined)
- Sort by name (first or last)
	- Frontend: done
- Filter by paid status
	- Frontend: done (click column header)
- Filter by whether they've been active in any events this semester
	- Frontend: not started
	- Backend: not started (the tables exist, from migrations/0004_events)
- Fuzzy search NetID and name
	- Frontend: in progress (every typed word must appear in the NetID or a name; no typo tolerance yet)
- Clicking a row opens that member's Member Modal
	- Frontend: not started
- "New" button launches a New Member Modal
	- Frontend: not started

### Member Modal

- Implementation: in progress
- Reachable by clicking on a row in a members list table, or by creating a member in the New Member Modal
- Shown as modal above members table
- Displays:
	- Every field of the member (as stored in database): NetID, name, date joined, major, Comet Card ID, Discord ID
	- Their role (and project if lead)
	- Past terms paid for, newest first
	- A summary of past payments they have made, newest first (currently just term payments: time, amount, method)
	- Frontend: not started
	- Backend: done (as `GET /api/members/{net_id}`)
- Can edit NetID, first name, last name, major and Comet Card ID
	- Fields are text inputs filled with the current values; only the changed fields are sent
	- Clearing major or Comet Card ID empties it. Names can't be emptied
	- A new NetID carries over to the member's role, payments and sessions
	- Errors (taken NetID or card, malformed values, no such major) are shown next to the offending field, and nothing is saved
	- Frontend: not started
	- Backend: done (as `PATCH /api/members/{net_id}`)
- Role is shown but not edited here; a link takes the user to the Staff & Projects Panel
	- Frontend: not started
- Discord ID is shown but not edited here; it's meant to be set by a Discord bot
	- Backend: not started

### New Member Modal

- Implementation: in progress
- Reachable by clicking "New" above a members list table
- Shown as modal above members table, in the same frame as the Member Modal
- Editable fields matching `NewMember` in src/domain/members.rs: NetID, first name, last name, major (optional)
	- Major is chosen from a drop-down of existing majors, not typed
	- Frontend: not started
	- Backend: done (as `GET /api/majors`)
- "Create" button submits the fields
	- Frontend: not started
	- Backend: done (as `POST /api/members`)
- Errors (taken NetID, malformed NetID, empty name) are shown next to the offending field, and the modal stays open with the entered values
	- Frontend: not started
	- Backend: done (through `constraint_message` in src/api/error.rs)
- On success, the modal becomes the new member's Member Modal without closing, and the new member appears in the table behind it
	- Uses the 201 response body, so no second request is needed
	- Frontend: not started
- Closing the modal with unsaved fields asks for confirmation
	- Frontend: not started

### Staff & Projects Panel

- Implementation: not started
- Reachable by clicking "Staff & Projects" in nav bar, or from the role in a Member Modal
- Shown as main content in table form
	- Columns: NetID, name
	- Rows are grouped under a sub-header row per group: Officers first, then every active project (even with no leads), then every inactive project, greyed out
	- Each sub-header shows the group's name and how many people are in it ("No leads" for an empty project)
- Lists every officer and every lead under their project
	- Frontend: not started
	- Backend: not started
- Each member row has a handle button
	- Clicking it opens a menu: "Move to" (Officers or any active project) and "Remove from staff"
	- An officer can't move or remove themself out of Officers. Ensure this is enforced in the backend! Have the frontend communicate this error.
	- Frontend: not started
	- Backend: not started
- Each project sub-header has a handle button (Officers has none)
	- Clicking it opens a menu: "Rename project" (inline text input; can't be empty or match another project), "Change color" and "Mark inactive" / "Mark active"
	- A project with leads can't be marked inactive. The menu says "To confirm de-activating this project, remove all leads."
	- A renamed project keeps its leads (`staff.project` follows the rename)
	- "Change color" opens the browser's color picker (`<input type="color">`). The color is used in the Events Dashboard (`projects.color`)
	- Frontend: not started
	- Backend: not started
- Officers and each active project's sub-header have a "+" button to add a staff member to that group
	- Opens an inline NetID input that accepts only letters and digits, up to 9 characters
	- A NetID already on staff is rejected with the group they're in; they're moved with their row's menu instead
	- Frontend: not started
	- Backend: not started

### Terms Table

- Implementation: not started
- Reachable by clicking "Terms" in nav bar
- Shown as main content in table form, newest term first
- Columns: Semester, Effective, Normal Fee, Due, Late Fee. Fees are converted from integer cents to decimal USD.
	- Due and Late Fee are both empty or both filled
	- Frontend: not started
	- Backend: not started (expect `GET /api/terms`)
- Extra column "Payments" that displays how many payments happened in that term's payment window
	- The window runs from the term's effective date until the next term's effective date (or forever, for the newest term), the same rule that decides "paid" in the members list
	- Frontend: not started
	- Backend: not started (expect `GET /api/terms`)
- Last row has a "New" button:
	- Clicking adds a blank row
	- Becomes "Confirm" after adding blank row or when there are any pending edits
	- Clicking either creates the new term or saves the modified term
	- Successful or cancelled edit reverts button back to "New"
	- Frontend: not started
	- Backend: not started (expect `POST /api/terms` and `PATCH /api/terms/{semester}`)
- Rows can be edited by clicking on a cell:
	- Text input for semester name
	- Date inputs for dates
	- Number input that is edited in cents but displayed in dollars when deselected (e.g. $15.00 → 1500 → 2500 → $25.00)
	- Only one row may be edited at a time. This includes a row created by clicking "New". Attempted edits to other rows notify this to the user.
	- "Cancel" button takes place of cell under "Payments"
	- Works without backend
	- Frontend: not started
- Changing a term's effective date moves payments between terms, since payments belong to a term by date, not by link
	- This changes "paid" in the members list and the Payments column
	- TO DO: decide whether to block this for terms that already have payments, or only warn
- The edited row communicates all constraints in the SQL table for terms. Happens after pressing "Confirm" (client-side, interrupts request) and after receiving an error message (just to be safe).
	- Semester is "Fall" or "Spring" and a year, like "Fall 2026", and is unique
	- Effective date is unique, and before the due date
	- Normal fee is at least $0.00; late fee is at least the normal fee
	- Frontend: not started
	- Backend: not started (requires adding to `constraint_message` in src/api/error.rs)

### Events Dashboard

- Implementation: in progress
- Reachable by clicking "Events" in nav bar
- Shown as main content: a horizontal row of cards for today's events, always at the top, above one vertical list of every other event, future and past
	- Both show an event's name, project and attendance; the cards show it larger
	- Attendance is how many members came, not counting no-shows
	- An event with no project is club-wide. Its color is always the club's red, which is hardcoded in the frontend
- Cards show only events happening today, which are left out of the list
	- "Today" is the current day in the club's time zone, not the browser's. It's shown beside the "Today" heading, not on the cards
	- The "New" card always comes first. When there are no events today, it fills the row and says so
	- Cards that don't fit scroll sideways, and fade out near an edge that has more cards past it
	- Frontend: done (src/components/EventsOverview.tsx)
	- Backend: done (`today` in `GET /api/events`)
- List is ordered by date, latest at the top, so future events come before past ones
	- Events on the same day are grouped beside one calendar tile with their date
	- A divider separates future events from past ones
	- Frontend: done (src/components/EventTimeline.tsx)
	- Backend: done (as `GET /api/events`)
- Clicking a card or row opens that event's Event Modal
	- Frontend: not started
- "New" card launches a New Event Modal
	- Frontend: not started
- Officers only for now, including the modals below. The README also lets leads create events and check in members for their own project; that comes later

### Event Modal

- Implementation: not started
- Reachable by clicking a card or row in the Events Dashboard
- Shown as modal above the Events Dashboard
- Displays the event's name, date, project and attendance, plus a table of every member who attended or reserved
	- Columns: full name, paid dues for the term the event is in, and status
	- The status column only appears if the event has any reservations:
		- "Attended": reserved and came
		- "Walk-in": came without reserving
		- "Reserved": reserved and hasn't come yet
		- "Missing": reserved but didn't come. Replaces "Reserved" the day after the event
	- Frontend: not started
	- Backend: not started (expect `GET /api/events/{id}`)
- NetID input above the members table adds a member by hand, without pressing "Edit"
	- Before the event's date, it makes a reservation. From that date on, it checks the member in, and reservations are no longer accepted
	- Accepts only letters and digits, up to 9 characters
	- Errors (no such member, already reserved, already checked in) are shown next to the input
	- Frontend: not started
	- Backend: not started (expect `POST /api/events/{id}/reservations` and `POST /api/events/{id}/attendance`)
- "Edit" button makes the name, date, project and "Allow QR check-in" checkbox (`qr_allowed`) editable, and becomes "Confirm Changes"
	- "Cancel" button beside it discards the changes and leaves editing mode
	- Frontend: not started
	- Backend: not started (expect `PATCH /api/events/{id}`)
- While editing, each row of the members table has a trash button that removes the member from the event
	- One click deletes both their attendance and their reservation
	- Asks for confirmation, then happens right away. "Cancel" doesn't bring the member back
	- Frontend: not started
	- Backend: not started (expect `DELETE /api/events/{id}/members/{net_id}`)
- While editing, a "Delete Event" button deletes the event and its reservations, after confirmation
	- Refused if anyone attended; the modal says to remove them first
	- Frontend: not started
	- Backend: not started (expect `DELETE /api/events/{id}`; the database already refuses)
- Shows a QR code that members scan to check in, if the event allows it
	- On the back burner: build everything else first
	- Depends on sign-in codes being emailed, and on a check-in page for members that isn't outlined yet
	- Frontend: not started
	- Backend: not started

### New Event Modal

- Implementation: not started
- Reachable by clicking "New" in the Events Dashboard
- Shown as an Event Modal that is already in editing mode, with blank fields and no members table
- "Create Event" button takes the place of "Confirm Changes" and submits the fields
	- On success, the modal becomes the new event's Event Modal without closing, like the New Member Modal
	- Frontend: not started
	- Backend: not started (expect `POST /api/events`)
