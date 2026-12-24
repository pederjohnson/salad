import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import X from "@lucide/solid/icons/x";
import { For, onSettled } from "solid-js";
import { dismissToast, showError, toasts } from "../lib/toasts";
import "./Toasts.css";

/**
 * Error toasts at the top of the page, for errors nothing else handled (see
 * lib/toasts.ts). Rendered once, in App. The browser still logs each error
 * to the console too, with its stack trace.
 */
export default function Toasts() {
	onSettled(() => {
		const onRejection = (e: PromiseRejectionEvent) => showError(e.reason);
		const onError = (e: ErrorEvent) => showError(e.error ?? e.message);
		window.addEventListener("unhandledrejection", onRejection);
		window.addEventListener("error", onError);
		return () => {
			window.removeEventListener("unhandledrejection", onRejection);
			window.removeEventListener("error", onError);
		};
	});

	return (
		<div class="toasts">
			<For each={toasts()}>
				{(toast) => (
					<div class="toast" role="alert">
						<CircleAlert />
						<p>{toast.message}</p>
						<button
							type="button"
							class="toast-close"
							aria-label="Dismiss"
							onClick={() => dismissToast(toast.id)}
						>
							<X />
						</button>
					</div>
				)}
			</For>
		</div>
	);
}
