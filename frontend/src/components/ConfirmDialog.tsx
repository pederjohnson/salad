import { createUniqueId, onSettled, type ParentProps, Show } from "solid-js";
import "./ConfirmDialog.css";

/**
 * A pop-up that asks before doing something. Without `onConfirm` it only
 * tells, with an "OK" button. Render it to open it, and stop in `onClose`.
 *
 * It's a native <dialog>. A button in a `method="dialog"` form closes it and
 * leaves the button's value in `returnValue`. Escape closes it too.
 */
export default function ConfirmDialog(
	props: ParentProps<{
		title: string;
		confirmLabel?: string;
		onConfirm?: () => void;
		/** Runs however the pop-up was closed, before `onConfirm`. */
		onClose: () => void;
	}>,
) {
	const titleId = createUniqueId();
	let dialog!: HTMLDialogElement;
	onSettled(() => dialog.showModal());

	return (
		<dialog
			ref={dialog}
			class="confirm-dialog"
			aria-labelledby={titleId}
			onClose={() => {
				props.onClose();
				if (dialog.returnValue === "confirm") props.onConfirm?.();
			}}
		>
			<h2 id={titleId}>{props.title}</h2>
			{props.children}
			<form method="dialog">
				<Show when={props.onConfirm} fallback={<button>OK</button>}>
					<button class="plain">Go back</button>
					<button value="confirm">{props.confirmLabel}</button>
				</Show>
			</form>
		</dialog>
	);
}
