import { createSignal } from "solid-js";
import { ApiError, NO_RESPONSE } from "./api";

/*
 * Error toasts, for errors that no element on screen handled itself.
 *
 * The rule: an element catches only the errors it has its own way of showing
 * (like SignInModal turning a wrong code into a shake) and rethrows the rest.
 * Whatever escapes an event handler, as a thrown error or a rejected promise
 * such as `void sendCode()`, reaches the window listeners in <Toasts>, which
 * call `showError`. Nothing needs to register.
 *
 * Data that fails to load (an async memo) goes to the nearest <Errored>
 * instead, since the view has nothing to show without it.
 */

export type Toast = { id: number; message: string };

const [toasts, setToasts] = createSignal<Toast[]>([]);
export { toasts };

const SHOWN_FOR_MS = 6000;
let nextId = 0;

/**
 * The text to show for anything thrown. Errors from the server end with
 * their HTTP status, e.g. "No such major (HTTP 400)".
 */
export function describeError(e: unknown): string {
	if (e instanceof ApiError && e.status !== NO_RESPONSE) {
		return `${e.message} (HTTP ${e.status})`;
	}
	return e instanceof Error ? e.message : String(e);
}

/** Shows `e` as a toast for a few seconds. */
export function showError(e: unknown) {
	// api() already answered a 401 by returning to the Sign-In Screen.
	if (e instanceof ApiError && e.status === 401) return;
	const id = nextId++;
	setToasts((list) => [...list, { id, message: describeError(e) }]);
	setTimeout(() => dismissToast(id), SHOWN_FOR_MS);
}

export function dismissToast(id: number) {
	setToasts((list) => list.filter((toast) => toast.id !== id));
}
