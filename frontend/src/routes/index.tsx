import { Title } from "@solidjs/meta";
import { useContext } from "solid-js";
import { SessionContext } from "../lib/session";
import { paths } from "../router";

// The Main Dashboard: the landing page after signing in. It's a grid of cards,
// and each role can add its own, for quick insights and pressing actions.
//
// TO DO: decide the first real cards.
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
