# SALAD

The all-in-one online portal for Comet Robotics

# Getting Started

The System for Attendance, Logistics, And Dues (SALAD) manages the web app for several things at CR, including:

- Tracking members and linking their Discord and UTD accounts
- Process membership payments
- Tracking membership status per-term
- Tracking events and attendance

All of this is managed by the Comet Robotics Office of Unified Technology, Operations, and Networking (CROUTON). Please reach out to them for suggestions, concerns, or interest in joining.

# Usage

Features of this app vary heavily with the category of user:

## General Members

Currently, unprivileged members can only make membership payments (only valid for members who have linked their Discord and NetID) or self-check-in for events (if a QR code is provided).

## Leads

Project managers and team leads (both referred to as "leads") are responsible for tracking the attendance of all members for their respective project. They are also obligated to ensure all members have paid their dues. Therefore, SALAD has features to help them:

- Create events associated with a project
- Manually check in members (by name, NetID, or card swipe)
- Produce and display a QR code for check-in
- View a list of all members checked in for an event associated with their respective project
- View a list of all members who have ever attended an event for their project
- Verify if the members listed above have paid dues for the relevant semester
- All features given to general members

They have permission to view view a member's name, NetID, major, paid status, and their attendance history for all events across all projects.

## Officers

All active officers have full admin permissions. Through the web app, they can:

- View all tables in the DB (members, payments, events, etc.)
- Elevate or demote members
- Define the membership fees per semester
- Officiate membership payments via cash transaction
- All features given to leaders as if they were associated with all projects
- All features given to general members

# Development

All active CR members are welcome and encouraged to maintain this project! They unfortunately cannot have access to the database, either through web or CLI, for security reasons. Instead, they must test everything locally and can only PR to main. Officers are responsible for deployment.

This codebase is written to run fully in the cloud (we've run into issues hosting it ourselves and Azure gives us a free nonprofit subscription). However, you can fully run a demo of this locally if you successfully install the build dependencies. TL;DR you only need the following:

- Rust (latest version, with cargo)
- PostgreSQL (local server)
- Solid + Typescript (with bun)

## Setup

These steps only need to be done once.

1. Install the tools above, plus the Diesel CLI, which runs the database migrations:

   ```sh
   cargo install diesel_cli --no-default-features --features postgres
   ```

2. Start a Postgres server. By default, SALAD expects a database named `comet`, owned by a user named `comet`, with no password. The easiest way is the official `postgres` container image, which creates both on first start when given these settings. With Docker:

   ```sh
   docker run -d --name salad-postgres -p 127.0.0.1:5432:5432 -e POSTGRES_USER=comet -e POSTGRES_HOST_AUTH_METHOD=trust postgres
   ```

   `POSTGRES_USER=comet` makes `comet` the superuser, and the database takes the same name. `POSTGRES_HOST_AUTH_METHOD=trust` turns off passwords, which is only safe because the port is bound to `127.0.0.1`, so nothing outside your machine can reach it.

   If you run Postgres directly on your machine instead, connect as a superuser (often `postgres`, or your own username if you installed it with Homebrew) and create the user and database yourself:

   ```sql
   CREATE ROLE comet WITH LOGIN PASSWORD 'pick-a-password';
   CREATE DATABASE comet OWNER comet;
   ```

   Then put that password in `DATABASE_URL` in the next step, as `postgres://comet:pick-a-password@localhost/comet`.

3. Tell SALAD where the database is. Copy the example settings, then edit `DATABASE_URL` in `.env` if your setup differs from the default above:

   ```sh
   cp .env.example .env
   ```

   `.env` is ignored by git, so your password stays on your machine.

4. Create the tables:

   ```sh
   diesel migration run
   ```

5. Fill in the starting data: majors, terms, projects, and a pool of fictional members with events, attendance and payments. This only works on a database with no members in it.

   ```sh
   cargo run --bin seed
   ```

6. Install the frontend's packages:

   ```sh
   cd frontend
   bun install
   ```

## Running locally

Once setup is done, `dev.sh` starts the backend and the frontend's dev server together:

```sh
./dev.sh
```

Open http://localhost:3000. The frontend's dev server forwards `/api` requests to the backend on port 8000, so both run from one address. Ctrl-C stops both servers.

The frontend reloads on its own when you save a file. After changing Rust code, stop the script and run it again.

Debug builds accept any 6-digit sign-in code, so you can sign in as any member in your local database without email.

The seed data includes a member for each role, which is useful for seeing the site as different people do:

| NetID       | Role                         |
| ----------- | ---------------------------- |
| `off000000` | Officer                      |
| `srp000000` | Lead for Solis Rover Project |
| `vex000000` | Lead for VEX U               |
| `mem000000` | General member               |
