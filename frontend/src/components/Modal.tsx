import X from "@lucide/solid/icons/x";
import { Title } from "@solidjs/meta";
import type { JSX } from "@solidjs/web";
import { useBeforeLeave } from "@solidjs/router";
import { createSignal, onSettled, type ParentProps, Show } from "solid-js";
import ConfirmDialog from "./ConfirmDialog";
import "./Modal.css";

/**
 * Options for `navigate` that leave a Modal without asking about unsaved
 * changes. For after a save, when nothing would be lost.
 */
export const SAVED = { scroll: false, state: { saved: true } };

/**
 * The frame of the Event Modal and the member modals. It has a `side-pane` and
 * a `main-pane` next to each other, under a few buttons in the corner.
 *
 * It's shown for as long as something's ID is in the address, so closing it
 * means going to another address. That's a navigation, whether it's by the X,
 * Escape, or the browser's back button. If there are unsaved changes, it asks
 * before letting any of them through.
 */
export default function Modal(
	props: ParentProps<{
		title: string;
		/** The buttons before the X. */
		actions: JSX.Element;
		/** Only has a `side-pane`. */
		narrow?: boolean;
		unsaved: boolean;
		/** Goes to the page's address without the ID. */
		onClose: () => void;
	}>,
) {
	const [asking, setAsking] = createSignal(false);
	let leave = () => {};
	useBeforeLeave((e) => {
		const saved = e.options?.state === SAVED.state;
		if (saved || !props.unsaved) return;
		e.preventDefault();
		leave = () => e.retry(true);
		setAsking(true);
	});

	// showModal() is what makes a <dialog> cover the page and keep the keyboard
	// inside it. close() gives focus back to the link that opened it.
	let dialog!: HTMLDialogElement;
	onSettled(() => {
		dialog.showModal();
		return () => dialog.close();
	});

	// The browser would only hide the dialog on Escape, so closedby="none" turns
	// that off. This listens on the whole document since the dialog can miss the
	// key: once "Edit" is clicked it's replaced, and then nothing in the dialog
	// has focus.
	onSettled(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			// An open pop-up closes itself
			if (e.key !== "Escape" || document.querySelector(".confirm-dialog")) {
				return;
			}
			// Or the same key press would also close the "Discard changes?" pop-up
			e.preventDefault();
			props.onClose();
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	});

	return (
		<>
			<Title>{props.title} | Comet Robotics</Title>
			<dialog
				ref={dialog}
				class={["modal-frame", { narrow: props.narrow }]}
				closedby="none"
				aria-label={props.title}
			>
				<div class="modal-actions">
					{props.actions}
					<button
						type="button"
						class="icon-button close"
						aria-label="Close"
						title="Close"
						onClick={() => props.onClose()}
					>
						<X />
					</button>
				</div>
				{props.children}
			</dialog>
			<Show when={asking()}>
				<ConfirmDialog
					title="Discard changes?"
					confirmLabel="Discard"
					onConfirm={() => leave()}
					onClose={() => setAsking(false)}
				>
					<p>Your changes haven't been saved.</p>
				</ConfirmDialog>
			</Show>
		</>
	);
}
