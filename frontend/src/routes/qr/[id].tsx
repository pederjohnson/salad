import { Title } from "@solidjs/meta";

// An event's QR code, for members to scan at the event. Reached by clicking the
// code in the EventModal.
//
// QR check-in is on the back burner: everything else comes first. TO DO:
// - Show the code as large as the screen allows.
// - Plan and build /check-in/{id}, the page the code opens. Members have to sign
//   in there, so it depends on sign-in codes being emailed (src/api/auth.rs).
export default function EventQr() {
	return (
		<main>
			<Title>Check in | Comet Robotics</Title>
			<p class="muted">The event's QR code will be shown here, enlarged.</p>
		</main>
	);
}
