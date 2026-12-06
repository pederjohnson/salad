import { Title } from "@solidjs/meta";
import type { RouteDefinition } from "@solidjs/router";
import { httpStatus } from "@solidjs/web";
import { paths } from "../router";

// Catch-all. httpStatus() is a no-op in the browser and only takes effect
// if SSR is turned on later.
export const route = {
	preload: () => httpStatus(404),
} satisfies RouteDefinition;

export default function NotFound() {
	return (
		<main>
			<Title>Not found | Comet Robotics</Title>
			<h1>Page not found</h1>
			<p>
				<a href={paths()}>Back to home</a>
			</p>
		</main>
	);
}
