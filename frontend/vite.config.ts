import { fileRoutes } from "filesystem-routing/vite";
import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";

// Where the axum backend listens in local dev: the default BIND_ADDR in
// src/main.rs. Requests to /api/* from the dev server are proxied there, so
// the frontend can use relative URLs.
const API_TARGET = "http://127.0.0.1:8000";

export default defineConfig({
	// Turnkey client mode: no index.html and no mount file. The plugin generates
	// the entries around src/App.tsx (wrapped in src/Document.tsx), and
	// `vite build` emits a static site to dist/client.
	plugins: [
		// `extensions` lets the Solid plugin also compile the `?pick=` route
		// modules that fileRoutes emits.
		solid({ start: true, extensions: [".jsx", ".tsx"], diagnostics: true }),
		fileRoutes({ types: true }),
	],
	server: {
		port: 3000,
		proxy: {
			"/api": { target: API_TARGET, changeOrigin: true },
		},
	},
	build: {
		target: "esnext",
		assetsInlineLimit: 0,
	},
});
