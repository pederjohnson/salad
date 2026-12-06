import type { JSX } from "@solidjs/web";
import { createUniqueId, type ParentProps } from "solid-js";
import "./DropdownMenu.css";

/**
 * A button that opens a list of `MenuItem`s under it. It's a native popover,
 * so clicking outside it or pressing Escape closes it without any code here.
 *
 * ```tsx
 * <DropdownMenu label="Peder">
 *   <MenuItem onClick={signOut}>Sign Out</MenuItem>
 * </DropdownMenu>
 * ```
 */
export function DropdownMenu(
	props: ParentProps<{
		label: JSX.Element;
		/** Names the button for screen readers when `label` is only an icon. */
		ariaLabel?: string;
	}>,
) {
	const id = createUniqueId();
	// Ties the menu's position to its own button, so menus don't collide.
	const anchor = `--menu-${id.replace(/[^\w-]/g, "")}`;

	return (
		<>
			<button
				type="button"
				class="dropdown-button"
				popovertarget={id}
				aria-label={props.ariaLabel}
				style={{ "--anchor": anchor }}
			>
				{props.label}
			</button>
			<div id={id} class="dropdown-menu" popover style={{ "--anchor": anchor }}>
				{props.children}
			</div>
		</>
	);
}

/**
 * One row of a `DropdownMenu`: a button holding any content. Clicking it
 * closes the menu, then runs `onClick`.
 */
export function MenuItem(props: ParentProps<{ onClick?: () => void }>) {
	return (
		<button
			type="button"
			class="menu-item"
			onClick={(e) => {
				e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
				props.onClick?.();
			}}
		>
			{props.children}
		</button>
	);
}
