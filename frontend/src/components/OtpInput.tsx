import { createEffect, createSignal, For } from "solid-js";
import "./OtpInput.css";

const LENGTH = 6;
const GROUPS = [
	[0, 1, 2],
	[3, 4, 5],
];
const SHAKE: Keyframe[] = [0, -8, 8, -6, 6, -3, 0].map((x) => ({
	transform: `translateX(${x}px)`,
}));

/**
 * A 6-digit code shown as two groups of three boxes. One real <input> lies
 * invisibly over the boxes, so typing, pasting, and one-time-code autofill all
 * work as usual; the boxes only draw its value.
 */
export default function OtpInput(props: {
	id?: string;
	value: string;
	onInput: (value: string) => void;
	/** Shakes the boxes each time this goes up, e.g. after a wrong code. */
	shakes?: number;
}) {
	const [focused, setFocused] = createSignal(false);

	let root!: HTMLDivElement;
	createEffect(
		() => props.shakes ?? 0,
		(shakes) => {
			if (shakes === 0) return;
			if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
			root.animate(SHAKE, { duration: 400, easing: "ease-in-out" });
		},
	);

	return (
		<div class="otp" ref={root}>
			<input
				id={props.id}
				class="otp-input"
				inputmode="numeric"
				autocomplete="one-time-code"
				maxlength={LENGTH}
				value={props.value}
				onFocus={() => setFocused(true)}
				onBlur={() => setFocused(false)}
				onInput={(e) => {
					// Digits only. Write the cleaned text back, since an unchanged
					// value won't revert the input.
					const next = e.currentTarget.value
						.replace(/\D/g, "")
						.slice(0, LENGTH);
					e.currentTarget.value = next;
					props.onInput(next);
				}}
				// Keep the caret at the end, where the next digit goes.
				onSelect={(e) => {
					const end = e.currentTarget.value.length;
					e.currentTarget.setSelectionRange(end, end);
				}}
			/>
			<For each={GROUPS}>
				{(group, g) => (
					<>
						{g() > 0 && <div class="otp-separator" aria-hidden="true" />}
						<div class="otp-group" aria-hidden="true">
							<For each={group}>
								{(i) => (
									<div
										class={{
											"otp-slot": true,
											active:
												focused() &&
												i === Math.min(props.value.length, LENGTH - 1),
										}}
									>
										{props.value[i]}
										{focused() && i === props.value.length && (
											<div class="otp-caret" />
										)}
									</div>
								)}
							</For>
						</div>
					</>
				)}
			</For>
		</div>
	);
}
