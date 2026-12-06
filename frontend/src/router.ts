import { pageRoutes } from "virtual:file-routes";
import { createRouter, intentPreload } from "@solidjs/router";
import { fileRoutes } from "@solidjs/router/fs";

// Routes come from the files in src/routes. intentPreload() warms a link's
// code and data when the pointer rests on it.
export const Router = createRouter({
	routes: fileRoutes(pageRoutes),
	preloadLinks: intentPreload(),
});

export const { paths } = Router;
