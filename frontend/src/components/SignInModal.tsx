import { Title } from "@solidjs/meta";
import { createEffect, createSignal, onSettled, Show } from "solid-js";
import { IdCard, KeyRound } from "@lucide/solid";
import { api, ApiError } from "../lib/api";
import OtpInput from "./OtpInput";
import "./SignInModal.css";

/**
 * The Sign-In Screen: a NetID, then the 6-digit code emailed to that NetID.
 * Calls `onSignedIn` with the session token.
 */
export default function SignInModal(props: {
	onSignedIn: (token: string) => void;
}) {
	// Whether a code was sent for the NetID in the box, which shows the code
	// form under the NetID form.
	const [codeSent, setCodeSent] = createSignal(false);
	const [netId, setNetId] = createSignal("");
	const [code, setCode] = createSignal("");
	const [error, setError] = createSignal("");
	const [busy, setBusy] = createSignal(false);
	// Puts the cursor in the code boxes.
	const focusCode = () => document.getElementById("code")?.focus();
	// Do so as soon as they appear.
	createEffect(
		() => codeSent(),
		(sent) => {
			if (sent) focusCode();
		},
	);
	// How many wrong codes were entered since the last code was sent. Each one
	// shakes the code boxes, and any at all changes the code form's text.
	const [wrongCodes, setWrongCodes] = createSignal(0);

	// Runs a request, showing its error message if it fails. Returns the
	// request's result, or undefined if it failed.
	async function submit<T>(request: () => Promise<T>) {
		setError("");
		setBusy(true);
		try {
			return await request();
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setBusy(false);
		}
	}

	// The form handlers read the signals and pass their values in.
	const sendCode = (net_id: string) =>
		submit(async () => {
			await api("/auth/code", {
				method: "POST",
				body: JSON.stringify({ net_id }),
			});
			// The answer is the same for non-members, so always move on.
			setCode("");
			setCodeSent(true);
			setWrongCodes(0);
		});

	// Returns the session token.
	const verify = (net_id: string, code: string) =>
		submit(async () => {
			try {
				const session = await api<{ token: string }>("/auth/verify", {
					method: "POST",
					body: JSON.stringify({ net_id, code }),
				});
				return session.token;
			} catch (e) {
				// Wrong, expired and used-up codes all answer 401. The code form
				// shows this itself, so it isn't an error message.
				if (e instanceof ApiError && e.status === 401) {
					setWrongCodes((n) => n + 1);
					// Clear the boxes for the next try.
					setCode("");
					focusCode();
					return undefined;
				}
				throw e;
			}
		});

	// Step 1. Stays on screen after the code is sent, to fix a typo or get a
	// new code.
	const netIdForm = (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				void sendCode(netId());
			}}
		>
			<label for="net-id">
				<IdCard />
				NetID
			</label>
			<input
				id="net-id"
				autocomplete="username"
				placeholder="abc123456"
				maxlength={9}
				value={netId()}
				onInput={(e) => {
					// Letters and digits only. Write the cleaned text back,
					// since an unchanged signal won't revert the input.
					const next = e.currentTarget.value
						.replace(/[^a-z0-9]/gi, "")
						.slice(0, 9);
					e.currentTarget.value = next;
					// A sent code belongs to the old NetID, so hide the code form.
					if (next !== netId()) setCodeSent(false);
					setNetId(next);
				}}
			/>
			<button type="submit" disabled={busy() || netId().length !== 9}>
				{codeSent() ? "Send a new code" : "Send code"}
			</button>
		</form>
	);

	// Step 2, shown under step 1 once a code is sent.
	const codeForm = (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				void verify(netId(), code()).then((token) => {
					if (token) props.onSignedIn(token);
				});
			}}
		>
			<label for="code">
				<KeyRound />
				Verification code
			</label>
			<OtpInput
				id="code"
				value={code()}
				onInput={setCode}
				shakes={wrongCodes()}
			/>
			<span class={wrongCodes() ? "error" : "muted"} aria-live="polite">
				{wrongCodes()
					? "Code wrong or expired"
					: "Please check your school email for a code."}
			</span>
			<button type="submit" disabled={busy() || code().length !== 6}>
				{wrongCodes() ? "Retry" : "Sign in"}
			</button>
		</form>
	);

	// The modal's height follows its content's, so CSS can animate the change.
	// Plain `height: auto` can't be animated when the content grows.
	const [height, setHeight] = createSignal<number>();
	let content!: HTMLDivElement;
	onSettled(() => {
		const observer = new ResizeObserver(([entry]) =>
			setHeight(entry.borderBoxSize[0].blockSize),
		);
		observer.observe(content);
		return () => observer.disconnect();
	});

	return (
		<div class="sign-in-backdrop">
			<Title>Sign in | Comet Robotics</Title>
			<div
				class="modal"
				role="dialog"
				aria-labelledby="sign-in-title"
				style={{ height: height() === undefined ? undefined : `${height()}px` }}
			>
				<div class="modal-content" ref={content}>
					<header class="modal-header">
						<img src="/logo_square.svg" alt="Comet Robotics" />
						<h1 id="sign-in-title">Sign in</h1>
					</header>
					{netIdForm}
					<Show when={codeSent()}>{codeForm}</Show>
					<Show when={error()}>
						<p class="error" role="alert">
							{error()}
						</p>
					</Show>
				</div>
			</div>
		</div>
	);
}
