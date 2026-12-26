# SALAD Development Roadmap

This is a map of every feature in SALAD: what it's for, whether it's done, and which file to open first. The details are in that file's comments.

```mermaid
flowchart LR
	signin[Sign-In Screen] --> dashboard[Main Dashboard]

	subgraph Everyone
		dashboard --> payments[My Payments]
	end

	subgraph Officers
		members[Members List] --> member[Member Modal]
		members --> newmember[New Member Modal]
		newmember --> member
		events[Events Dashboard] --> event[Event Modal]
		events --> newevent[New Event Modal]
		newevent --> event
		event --> qr[QR Check-In]
		projects[Projects]
		terms[Terms]
	end

	dashboard --> members
	dashboard --> events
	dashboard --> projects
	dashboard --> terms
```

Every signed-in page has the nav bar, so its pages can be reached from anywhere, not just the Main Dashboard.

# Features

Every role can also do everything the roles before it can, and every endpoint must uphold this. Leads can do anything members can, and officers can do anything at all. Keeping someone from doing their subordinates' job is an administrative blunder.

## Everyone

| Feature | What it's for | Status | Start at |
| --- | --- | --- | --- |
| Sign-In Screen | Sign in with a NetID and an emailed code | In progress: codes aren't emailed yet | [SignInModal.tsx](frontend/src/components/SignInModal.tsx) |
| Main Dashboard | See what matters to you at a glance | In progress: no real cards yet | [index.tsx](frontend/src/routes/index.tsx) |
| User Menu | See who's signed in, and sign out | Done | [UserMenu.tsx](frontend/src/components/UserMenu.tsx) |
| My Payments | Pay dues, and see past terms | Not started | [my-payments.tsx](frontend/src/routes/my-payments.tsx) |
| QR Check-In | Check in to an event by scanning a code | On the back burner | [qr/[id].tsx](<frontend/src/routes/qr/[id].tsx>) |

## Leads

Nothing here is started or planned in detail. The [README](README.md#leads) lists everything leads should be able to do.

| Feature | What it's for | Status | Start at |
| --- | --- | --- | --- |
| Project events | Create events and check in members for their own project | Not started | [events/[[id]].tsx](<frontend/src/routes/events/[[id]].tsx>) |
| Project members | See everyone who has come to their project's events, and who has paid | Not started | No file yet |

## Officers

| Feature | What it's for | Status | Start at |
| --- | --- | --- | --- |
| Members List | Find any member, and see who has paid | In progress | [members.tsx](frontend/src/routes/members.tsx) |
| Member Modal | See and edit one member, including their role | In progress: backend only | [MemberModal.tsx](frontend/src/components/MemberModal.tsx) |
| New Member Modal | Add a member by hand | In progress: backend only | [NewMemberModal.tsx](frontend/src/components/NewMemberModal.tsx) |
| Projects | See each project's events and attendance, and set its color and whether it's active | Not started | [projects.tsx](frontend/src/routes/projects.tsx) |
| Terms | Set each semester's dates and dues | Not started | [terms.tsx](frontend/src/routes/terms.tsx) |
| Events Dashboard | See today's, future, and past events | In progress: "New" does nothing yet | [events/[[id]].tsx](<frontend/src/routes/events/[[id]].tsx>) |
| Event Modal | See who came, check members in, and edit the event | In progress: frontend only | [EventModal.tsx](frontend/src/components/EventModal.tsx) |
| New Event Modal | Create an event | Not started | [EventsOverview.tsx](frontend/src/components/EventsOverview.tsx) |

# Where details go

Each file explains itself and points to the next one down:

1. **This file** links to a page or component.
2. **Pages** (`frontend/src/routes`) say what the page is for, who can see it, and what isn't obvious about the components it uses.
3. **Components** (`frontend/src/components`) explain how they behave, and why. Whichever file makes a request names its endpoint.
4. **Endpoints** (`src/api`) explain what they accept, refuse, and answer. Rules enforced by the database are in `migrations`.

Unfinished work is a `TO DO` comment where the code will go. A feature that has no code yet gets a placeholder file with its plan. As it's built, replace the plan with comments about what the code does.

To list everything left to do:

```sh
grep -rnE "TO ?DO" src migrations frontend/src
```

When a feature's status changes, update its row here. Everything else belongs in the comments.
