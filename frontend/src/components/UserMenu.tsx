import CircleUserRound from "@lucide/solid/icons/circle-user-round";
import LogOut from "@lucide/solid/icons/log-out";
import { useContext } from "solid-js";
import { SessionContext } from "../lib/session";
import { DropdownMenu, MenuItem } from "./DropdownMenu";
import RoleBadge from "./RoleBadge";

/**
 * The right-most nav button: who's signed in and their role, and Sign Out,
 * which ends the session on this device only.
 */
export default function UserMenu() {
	const session = useContext(SessionContext);

	return (
		<DropdownMenu label={<CircleUserRound />} ariaLabel="Account">
			{/* TO DO: open the user's own member page once it exists. */}
			<MenuItem>
				{session.me().first_name} {session.me().last_name}
				<RoleBadge role={session.me()} />
			</MenuItem>
			<MenuItem onClick={() => void session.signOut()}>
				<LogOut />
				Sign Out
			</MenuItem>
		</DropdownMenu>
	);
}
