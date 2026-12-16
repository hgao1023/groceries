# Architecture

Groceries is a single-user web app for planning store trips and eating food
before it expires. This document explains what it does, how the code is
organised, and how data moves through it. It matches the code as of
December 2026.

## The problem

Shopping for one person is a small daily optimisation problem:

- you forget what you meant to buy, and buy it again when you still have it;
- fresh food expires quietly at the back of the fridge;
- "how long does this keep?" is knowledge you keep re-learning the hard way.

Groceries answers all three with one short loop: keep a shopping list, tick
things off as you buy them, and track what is at home with use-by dates that
start as estimates and get corrected by the dates printed on packages.

## Users

Exactly one person — the app's owner. There is **no login and no accounts**;
everything in the database belongs to the one user, and every flow is kept
down to one or two clicks. The UI must work with touch on a phone in a shop
aisle and with a keyboard at a desk.

## The two workflows

1. **Plan a trip and buy.** Browse the catalogue and tap products onto the
   shopping list (the app warns before adding something you already have at
   home), type a name to add anything else, then press the tick circle on each
   row at the store. Ticking moves the item **At home** and gives it a use-by
   estimate: bought-today + the product's shelf life.
2. **Keep the pantry fresh.** The At home page groups what you have by date —
   past date (red), eat first within 3 days (amber), later (green) — or by
   category, or by the store each thing was bought at. The item
   detail page accepts the package's printed date (which replaces the estimate
   for that item), records something as Used up or Tossed (optionally buying it
   again and adjusting the product's shelf life from what was learned), and can
   put a mistaken purchase back on the list.

See the README for a step-by-step walkthrough.

## Code layout and responsibilities

```
src/
  app/                 pages (client components) + API route handlers
    api/               thin HTTP adapters — parse, delegate, serialise
  components/          shared UI (pictures, toasts, dialogs, page state)
  domain/              business rules — no HTTP, no React
    items/             add, edit, tick/untick, end, queries, warnings
    products/          catalogue service, validation, categories
    stores/            store service
    admin/             summary counts
    shared/            dates, naming, errors, validation helpers
  lib/                 api.ts (browser client), http.ts (route helpers), prisma.ts
  prisma/              schema, migrations, seed
  generated/prisma/    generated Prisma client (not edited by hand)
```

The dividing lines:

- **Pages** own user interaction only: form state, toasts, confirm dialogs,
  and the browser's "today". They call the API through `lib/api.ts` and never
  import Prisma.
- **Route handlers** own HTTP: they parse the request (JSON body, ids, query
  filters), delegate to one domain function, and return JSON. Errors are
  converted to a consistent `{ error: { code, message } }` shape by the
  `withErrors` wrapper in `lib/http.ts`.
- **The domain** owns every business rule and is the only place that talks to
  the database (via Prisma). Each rule exists in exactly one function — for
  example `editRecord` owns all date-edit rules, `tickItem`/`endItem` own the
  state machine, `atHomeWarning` owns the "you already have some" warning.
- **Shared code** (`domain/shared`, `components`) owns formats and pieces used
  in several places: YMD date handling, the state → tone mapping, name
  normalisation, product pictures.

## The data model

Three tables. A **Store** is a place to shop. A **Product** is a kind of food
with a category and (unless it doesn't go bad) a typical shelf life in days,
optionally with a usual store. An **Item** is one record of one product: on
the list (TO_BUY), at home, or finished (USED/TOSSED) — a purchase or an
intention, never a catalogue entry.

```mermaid
erDiagram
    STORE |o--o{ PRODUCT : "usual store of (optional; store deleted -> SetNull)"
    STORE |o--o{ ITEM : "bought at (optional; store deleted -> SetNull)"
    PRODUCT ||--o{ ITEM : "has records of (product with items -> delete Restricted)"

    STORE {
        int    id PK
        string name
        string nameKey UK "lowercased, whitespace-collapsed"
    }
    PRODUCT {
        int     id PK
        string  name
        string  nameKey UK "lowercased, whitespace-collapsed"
        enum    category "MEAT_AND_FISH | EGGS_AND_DAIRY | VEGETABLES | FRUIT | PANTRY | OTHER"
        int     shelfLifeDays "nullable — null when nonPerishable, else 1..999"
        boolean nonPerishable
        enum    shelfLifeSource "TYPICAL | ADJUSTED"
        int     usualStoreId FK "nullable — no usual store"
    }
    ITEM {
        int      id PK
        int      productId FK "required"
        int      storeId FK "nullable — bought at any store"
        enum     state "TO_BUY | AT_HOME | USED | TOSSED, default TO_BUY"
        string   note "nullable — e.g. quantity like '2 lb'"
        date     boughtOn "nullable — set when ticked"
        date     useBy "nullable — estimate or package date"
        enum     useBySource "nullable — ESTIMATE | PACKAGE"
        date     resolvedOn "nullable — set when USED / TOSSED"
        datetime createdAt
    }
```

Two database rules that are not visible in the Prisma schema but live in the
migration SQL:

- a **partial unique index** on `Item (productId) WHERE state = 'TO_BUY'` — a
  product can be on the shopping list at most once;
- a **CHECK constraint** on `Product` — `nonPerishable` must mean no shelf
  life, otherwise shelf life is between 1 and 999 days.

Item states are a small machine; each move is one domain function in
`domain/items/transitions.ts` whose conditional update only accepts that
move's allowed starting states:

```mermaid
stateDiagram-v2
    [*] --> TO_BUY : add to list
    TO_BUY --> AT_HOME : tick (got it)
    AT_HOME --> TO_BUY : untick / put back
    AT_HOME --> USED : mark used up
    AT_HOME --> TOSSED : toss
    USED --> AT_HOME : move back (still have it)
    TOSSED --> AT_HOME : move back (still have it)
    USED --> [*]
    TOSSED --> [*]
```

Every transition is applied with a conditional update (`UPDATE … WHERE id = …
AND state IN <allowed starting states>`), so racing requests (for example two
double-taps on the tick circle) cannot move an item twice — exactly one
request wins and the others get a 409.

## How data moves

Take "tick an item" as the example; every other action follows the same path
in both directions.

```mermaid
flowchart LR
    subgraph Browser["Browser (client components)"]
        P["Page: Shopping list / At home / Browse / Admin"]
        A["lib/api.ts — fetch wrapper + types"]
        P -->|"button click"| A
    end
    subgraph Server["Next.js server (Docker container 'app')"]
        R["API route handler<br/>PATCH /api/items/[id]"]
        W["lib/http.ts — withErrors"]
        D["domain/items — tickItem()<br/>state machine + date rules"]
        Q["Prisma client + pg adapter"]
        R --> D --> Q
        W -.->|"catches AppError"| R
    end
    subgraph Data["Docker container 'db'"]
        PG[("PostgreSQL 17<br/>volume groceries_pgdata")]
    end
    A -->|"PATCH /api/items/46<br/>{ tickToday: browser-today }"| R
    Q -->|"SQL"| PG
    PG -->|"rows"| Q
    Q --> D
    D -->|"ItemView (dates as YMD strings)"| R
    R -->|"200 { item, useBy, estimated }"| A
    A --> P
    P -->|"reload + success toast<br/>(error path: message from { error })"| P
```

Step by step:

1. **Page → API.** A click calls a function in `lib/api.ts`, which sends JSON
   to a route handler. Dated actions include the **browser's own today** (YYYY-
   MM-DD) in the body, so the app is correct around midnight and in any
   timezone; the server falls back to its own day only if the field is absent.
2. **Route → domain.** The handler parses the body and delegates. It contains
   no business rules.
3. **Domain → database.** The domain function validates (throwing `AppError`
   with a status, code and user-readable message), applies its rule with
   Prisma, and returns a plain **view** type (`ItemView`, `ProductListItem`,
   `StoreListItem`) with dates as YMD strings — never raw Prisma models.
4. **Back up the stack.** The route returns the view as JSON; the page updates
   its state, refetches the list, and shows a success toast. Failures bubble
   up as the `{ error }` shape, and the page shows the message next to
   whatever the user can fix (a field, a row, or a retry button).

The same request/response cycle applies to the other routes:

| Route | Domain function(s) |
|---|---|
| `GET/POST /api/items` | `listItems`, `addListItem` (warning → 409 with `{ warning }`, confirm flag retries) |
| `GET/PATCH/DELETE /api/items/[id]` | `getItemView`, `patchListItem` (tick / untick / end / edit), `removeListItem` or `deleteRecord?scope=record` |
| `GET/POST /api/products` | `listProducts` (with on-list and at-home counts), `createProduct` |
| `GET/PATCH/DELETE /api/products/[id]` | `getProduct`, `updateProduct`, `deleteProduct` (refuses when items exist) |
| `GET/POST /api/stores` | `listStores`, `createStore` |
| `GET/PATCH/DELETE /api/stores/[id]` | `getStore`, `renameStore`, `deleteStore` (products keep, lose the store) |
| `GET /api/admin/summary` | `getAdminSummary` |

## Running it

`docker compose up -d --build` builds the app image and starts both
containers. On start the app container runs `prisma migrate deploy`, seeds the
sample data only if the database is empty, and starts the Next.js server.
Details, environment variables and the dev-server alternative are in the
README.
