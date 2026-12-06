import type { ParentProps } from "solid-js";
import { HydrationScript } from "@solidjs/web";

// The document shell (replaces index.html). Rendered only into the static
// shell at build time; it ships no client JS.
//
// HydrationScript is abstracted away while SSR is disabled.
//
// If anything needs to be in <head>, it goes here.
export default function Document(props: ParentProps) {
	return (
		<html lang="en">
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<meta name="description" content="Comet Robotics portal" />
				<title>Comet Robotics</title>
				<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
				<HydrationScript />
			</head>
			<body>{props.children}</body>
		</html>
	);
}
