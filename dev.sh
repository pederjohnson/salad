#!/bin/sh
# Runs the backend and the Vite dev server together. Ctrl-C stops both.
cd "$(dirname "$0")" || exit 1
cargo build || exit 1

# Start each server directly (not through `cargo run` or `bun run`), so the
# PIDs below are the servers' own and stopping them leaves nothing behind.
./target/debug/salad &
backend=$!
(cd frontend && exec bun --bun vite) &
frontend=$!

trap 'kill "$backend" "$frontend" 2>/dev/null; exit' INT TERM
trap 'kill "$backend" "$frontend" 2>/dev/null' EXIT
# Stop both as soon as either one exits, e.g. if the backend fails to start.
while kill -0 "$backend" 2>/dev/null && kill -0 "$frontend" 2>/dev/null; do
	sleep 1
done
