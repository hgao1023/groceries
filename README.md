# Groceries

A single-user web app for planning store trips and eating food before it
expires: keep a shopping list, tick items off as you buy them, and track what
is at home with use-by dates.

It is designed for one person (no login, no accounts — everything in the
database is yours), which keeps every flow down to one or two clicks.

## Who it's for and use cases

One person who cooks at home and shops at a few different stores. Typical uses:

- **Before a trip:** build the shopping list, filtered by store, without
  re-buying what is already at home.
- **In the store:** tick items off as they go into the cart; they move to
  "At home" with a use-by date.
- **At home:** see what to eat first, record the date printed on the package,
  and mark things used up or tossed, putting them back on the list in one click.

The problem and the users are described in more detail in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Stack

- [Next.js](https://nextjs.org) 16 (App Router) + TypeScript + Tailwind CSS
- API route handlers — pages never touch the database directly; business rules
  live in `src/domain`, one rule in one place
- [Prisma](https://prisma.io) 7 with PostgreSQL (in Docker)

## Requirements

- Docker (via Docker Desktop or Colima) — the main way to run
- Node.js 20.19 or newer (Prisma 7 requires at least 20.19; Next.js 16 itself
  would be fine with 20.9) — only needed for the dev-server option

## Quick start (Docker)

```bash
cp .env.example .env   # optional: every variable has a safe default
docker compose up -d --build
```

That single command builds the app image and starts both containers:

1. `db` — PostgreSQL 17 with a named volume (`groceries_pgdata`)
2. `app` — Next.js in production mode; on start it applies migrations, seeds
   the sample data **only if the database is empty**, and starts the server

Open **http://localhost:3000** — you are redirected to the shopping list.
The database is reachable from the host on `127.0.0.1:5434` only.

## Environment variables

Copy `.env.example` to `.env` to override any of these (docker compose reads
it automatically; all values are optional):

| Variable | Default | Used for |
|---|---|---|
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `groceries` / `example-password` / `groceries` | Provisioning the database container |
| `POSTGRES_PORT` | `5434` | Host port for the database |
| `APP_PORT` | `3000` | Host port for the web app |
| `TZ` | `America/Los_Angeles` | Container timezone — only anchors the sample data to your day |
| `DATABASE_URL` | `postgresql://groceries:…@localhost:5434/groceries` | App ↔ database connection. Inside Docker, compose builds its own URL, so this matters only for host runs |
| `SHADOW_DATABASE_URL` | — | Optional; only for `prisma migrate dev` / `migrate diff` on the host |

## Migrations and seed

You don't run these by hand in Docker — on every container start the entrypoint
runs `prisma migrate deploy` (applies pending migrations, no-op otherwise) and
then the seed, which fills an empty database with 4 stores, 20 products and 31
items (shopping list + pantry history) and **skips itself** when data exists.
So restarts never duplicate or wipe anything, and a fresh clone gets a working
sample dataset on first `up`.

To run the same two steps on the host against the Dockerized database:

```bash
npx prisma migrate deploy
npm run db:seed
```

The seed skips itself when data exists, so running it twice never creates
duplicates.

## Reset to sample data

Data lives in the `groceries_pgdata` volume and survives restarts and
`docker compose down`. To wipe everything and start from the sample data:

```bash
docker compose down -v
docker compose up -d
```

On the next start the database is empty again, so the entrypoint re-applies
migrations and reseeds. There is no way to undo this — `down -v` really
deletes the data.

## Where "today" comes from

Every dated action (adding to the list, ticking, marking used/tossed, editing
dates) uses **your browser's date**, which the page sends with the request —
so the app behaves correctly around midnight and across timezones. The
container's `TZ` only decides which day the seeded sample data is anchored to.

## Running the dev server locally (option 2)

For hot-reload development, stop the Docker app first (it owns port 3000),
then run Next.js on the host against the Dockerized database. Copying
`.env.example` to `.env` is a **required** first step here (unlike the Docker
quick start, where it's optional): `npm install` runs `prisma generate` as a
postinstall step, and the Prisma config reads `DATABASE_URL` from `.env` —
without the file the install fails.

```bash
cp .env.example .env
docker compose stop app
npm install
npm run dev
```

The dev server reads `DATABASE_URL` from `.env` (see the table above). Use
`npm run build` / `npm start` for a production build on the host, and
`docker compose start app` (or `up -d`) to go back to Docker.

## Walkthrough

**Workflow 1 — plan a trip and buy:**

1. Open **Browse** — the whole product catalogue, grouped by category.
2. Tap a product to put it on the shopping list. If you already have some at
   home, the app warns you — naming the product, how many you have and the
   soonest use-by date — with **Add anyway** or **Cancel**; **Add anyway** uses
   whatever is in the name and note fields at that moment, and changing the
   name closes the warning (changing only the note keeps it). The warning
   scrolls into view if it appears off-screen.
3. In **Shopping list**, add a new item by typing a name: existing products
   appear as one-tap suggestions; a truly new name opens a small form for
   category, shelf life and usual store (the first letter you type is
   capitalised automatically). Within each group the items sit alphabetically.
   Adding something that is already on the list
   tells you so and points you to edit its note there instead, and the message
   clears as soon as you change any field.
4. At the store, tap the round **✓** circle on the left of each bought row
   (it fills in green; "Got it" is its accessible label). The item moves to
   **At home** with a use-by estimate (bought today + shelf life). A toast
   offers **Undo** in case of a mis-tick. Success toasts without a button stay
   up for about five seconds, and no toast disappears while the pointer rests
   on it.
5. **Edit** on a row fixes a note or the store; **Remove** takes a not-yet-
   bought item off the list.

**Workflow 2 — keep the pantry fresh:**

1. Open **At home** — everything you have, grouped by date: **Past date**
   (red), **Eat first** — 3 days or fewer (amber), **Later** (green), plus
   **No date** for things that don't go bad; or group by category, or by the
   store each thing was bought at (things with no store sit under
   **Any store**). Inside each group, the soonest use-by date comes first
   (same date, alphabetical) and things with no date come last. The colours
   always sit next to words, never alone.
2. Click an item for details: where/when you bought it, the use-by date and
   where it came from (package vs estimate).
3. The date on the package is the truth — or any date you think is right:
   enter it under **Date on the package (or any date you choose)** and press
   **Use this date** — that replaces the use-by date for
   this item only, and the page then shows the date as "Set by you".
4. If you know better than the estimate, set **How many days it keeps** and
   press **Save** — that changes the product's shelf life and is remembered
   for next time (the detail page then shows it as "adjusted").
5. Done with it? Tick **Buy it again — adds it back to the list when you press
   Used up or Tossed** first to put a new item straight back on the shopping
   list (if the product is already on the list, the checkbox is disabled and
   the end still goes through), then press **Used up** or **Tossed**. Without
   the checkbox, the toast offers **Add to list** for about six seconds —
   pressing it puts the product back on the shopping list, the same way
   **Buy it again** would. Tossing something early asks whether to shorten the
   shelf life to what you learned (keep the suggested days with
   **Keep N days**, or **Just toss**) — Escape, outside click or **Cancel**
   tosses nothing. Bought it by mistake? **Put back on the list**, on its own
   line underneath, returns it to the shopping list. Pressed **Used up** or
   **Tossed** by mistake? Open the item — **Still have it? Move back to At
   home** returns it there with its bought and use-by dates (a list re-add or
   a shortened shelf life stays as it is).
6. Full history (including old records) lives in **Admin → Items**, where you
   can filter the records by state — **All, To buy, At home, Used up,
   Tossed**, each with its count, working together with the name search — and
   fix dates or delete a record entirely; **Admin → Stores / Products** manage
   the catalogue, and Products can be filtered by usual store (including
   **No usual store**) as well as by category and name. If an action on a row
   fails, the message shows on that row, next to its buttons.

## History

The work with the coding agent took two conversations, both exported in
full: [`docs/history/viber-conversation.json`](docs/history/viber-conversation.json)
(building the app) and
[`docs/history/viber-conversation-2.json`](docs/history/viber-conversation-2.json)
(fixes from a final round of hand testing).
[`docs/PROMPTS.md`](docs/PROMPTS.md) is a record of every prompt sent, quoted
exactly, with one line on what it decided.

## Attribution

Built with the Viber Coding Agent (ISBA2438, AI-assisted software development).
