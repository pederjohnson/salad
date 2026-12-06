// Thin wrapper over fetch for the axum backend. In dev, /api is proxied by
// Vite (see vite.config.ts); in production it is served from the same origin.

/** A failed request. `message` is meant to be shown to the user. */
export class ApiError extends Error {
	constructor(
		public status: number,
		message: string,
	) {
		super(message);
	}
}

// The session token from `POST /api/auth/verify`. It's kept in localStorage
// so a reload or a new tab stays signed in, and sent with every request.
const TOKEN_KEY = "salad.token";

export function storedToken(): string | null {
	return localStorage.getItem(TOKEN_KEY);
}

export function storeToken(token: string | null) {
	if (token) localStorage.setItem(TOKEN_KEY, token);
	else localStorage.removeItem(TOKEN_KEY);
}

let unauthorized = () => {};

/**
 * Sets what happens when any request answers 401 (no session, or it
 * expired). The stored token is already cleared by then.
 */
export function onUnauthorized(handler: () => void) {
	unauthorized = handler;
}

/**
 * Calls `/api${path}` and returns the JSON body, or `undefined` for a 204.
 * Throws `ApiError` for any non-2xx response.
 */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
	const token = storedToken();
	const res = await fetch(`/api${path}`, {
		...init,
		headers: {
			"content-type": "application/json",
			...(token && { authorization: `Bearer ${token}` }),
			...init?.headers,
		},
	});
	if (res.status === 401 && token) {
		storeToken(null);
		unauthorized();
	}
	if (!res.ok) throw new ApiError(res.status, await errorMessage(res));
	if (res.status === 204) return undefined as T;
	return (await res.json()) as T;
}

/**
 * The backend's errors are `{"error": "..."}`. A few (such as malformed
 * JSON, answered by axum itself) are plain text, so fall back to that.
 */
async function errorMessage(res: Response): Promise<string> {
	const text = await res.text();
	try {
		const body: unknown = JSON.parse(text);
		if (
			typeof body === "object" &&
			body !== null &&
			"error" in body &&
			typeof body.error === "string"
		) {
			return body.error;
		}
	} catch {
		// Not JSON: use the text as is.
	}
	return text || res.statusText;
}
