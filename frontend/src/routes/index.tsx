import { Title } from "@solidjs/meta";
import { useContext } from "solid-js";
import { SessionContext } from "../lib/session";
import { paths } from "../router";

// The Main Dashboard. TO DO: the first real cards (see ROADMAP.md).
export default function Dashboard() {
	const session = useContext(SessionContext);

	return (
		<main>
			<Title>Dashboard | Comet Robotics</Title>
			<h1>Welcome, {session.me().first_name}!</h1>
			<div class="cards">
				<a class="card" href={paths["my-payments"]()}>
					<h2>Paid Terms</h2>
					<p class="muted">View your past & present membership status</p>
				</a>
			</div>
		</main>
	);
}
