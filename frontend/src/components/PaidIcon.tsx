import BadgeCheck from "@lucide/solid/icons/badge-check";
import TriangleExclamationPoint from "@lucide/solid/icons/triangle-exclamation-point";
import { Show } from "solid-js";
import "./PaidIcon.css";

/** Whether a member paid dues, as an icon. */
export default function PaidIcon(props: { paid: boolean }) {
	const label = () => (props.paid ? "Paid" : "Not paid");

	return (
		<span
			class={["paid-icon", props.paid ? "paid" : "unpaid"]}
			role="img"
			aria-label={label()}
			title={label()}
		>
			<Show when={props.paid} fallback={<TriangleExclamationPoint />}>
				<BadgeCheck />
			</Show>
		</span>
	);
}
