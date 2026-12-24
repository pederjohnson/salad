import { Title } from "@solidjs/meta";
import { createMemo, createSignal, Errored, Loading, Show } from "solid-js";
import BadgeDollarSign from "@lucide/solid/icons/badge-dollar-sign";
import BookUser from "@lucide/solid/icons/book-user";
import CalendarDays from "@lucide/solid/icons/calendar-days";
import SignInModal from "./components/SignInModal";
import Toasts from "./components/Toasts";
import UserMenu from "./components/UserMenu";
import {
	api,
	ApiError,
	onUnauthorized,
	storedToken,
	storeToken,
} from "./lib/api";
import { type Me, SessionContext } from "./lib/session";
import { describeError } from "./lib/toasts";
import { paths, Router } from "./router";
import "./App.css";

export default function App() {
	const [token, setToken] = createSignal(storedToken());
	// Any 401 means the session is gone, so show the Sign-In Screen.
	onUnauthorized(() => setToken(null));

	// The signed-in user, or null to show the Sign-In Screen. Asked again
	// whenever the token changes.
	const me = createMemo(async () => {
		if (!token()) return null;
		try {
			return await api<Me>("/auth/me");
		} catch (e) {
			if (e instanceof ApiError && e.status === 401) return null;
			throw e;
		}
	});

	const signIn = (newToken: string) => {
		storeToken(newToken);
		setToken(newToken);
	};

	// Ends the session on this device. Signed out locally even if the request
	// fails, since the user asked to leave.
	const signOut = async () => {
		try {
			await api("/auth/signout", { method: "POST" });
		} finally {
			storeToken(null);
			setToken(null);
		}
	};

	return (
		<>
			<Toasts />
			<Router>
				{(props) => (
					<Errored
						fallback={(err, reset) => (
							<main>
								<h1>Something went wrong</h1>
								<p class="muted">{describeError(err())}</p>
								<button type="button" onClick={reset}>
									Try again
								</button>
							</main>
						)}
					>
						<Loading fallback={<main class="muted">Loading…</main>}>
							<Show when={me()} fallback={<SignInModal onSignedIn={signIn} />}>
								{(user) => (
									<SessionContext value={{ me: user, signOut }}>
										<Title>Comet Robotics</Title>
										<header class="topbar">
											<a class="brand" href={paths()}>
												<img src="/logo_square.svg" alt="Comet Robotics" />
												Comet Robotics Club Portal
											</a>
											<nav>
												<Show when={user().role === "officer"}>
													<a href={paths.members()}>
														<BookUser />
														Members
													</a>
													<a href={paths.events()}>
														<CalendarDays />
														Events
													</a>
												</Show>
												<a href={paths["my-payments"]()}>
													<BadgeDollarSign />
													Pay Dues
												</a>
												<UserMenu />
											</nav>
										</header>
										{props.children}
									</SessionContext>
								)}
							</Show>
						</Loading>
					</Errored>
				)}
			</Router>
		</>
	);
}
