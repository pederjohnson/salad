import { Title } from "@solidjs/meta";

// TO DO: the Projects page. Not built yet, on either side; this is the plan for
// it. Officers only. Link to it in the nav bar (App.tsx).
//
// Every project, with active ones first and inactive ones set apart, from
// `GET /api/projects`, which so far only has their names, colors, and whether
// they're active. Each one shows:
// - Its name, color, and leads. Leads are chosen in the MemberModal, not here.
// - Its events and attendance history. Attendance is how many members came, not
//   counting no-shows, like in the Events Dashboard.
//
// Can edit, with `PATCH /api/projects/{name}`:
// - The color, with the browser's color picker (`<input type="color">`). The
//   Events Dashboard uses it.
// - Whether it's active. A project with leads can't be marked inactive: the
//   backend must refuse, and the page must say to remove its leads first.
//
// TO DO: decide which insights to show
export default function Projects() {
	return (
		<main>
			<Title>Projects | Comet Robotics</Title>
			<h1>Projects</h1>
			<p class="muted">Officers will manage projects here.</p>
		</main>
	);
}
