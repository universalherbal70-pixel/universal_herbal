# Universal Herbal CRM

A calm, considered CRM for a modern Ayurvedic herbal brand — built as a single monorepo with a responsive **Next.js web app**, a **React Native / Expo mobile app**, a **NestJS API**, a **Python / FastAPI chatbot powered by Google Gemini**, shared TypeScript packages, a **Prisma / PostgreSQL** schema for relational CRM data, and **MongoDB / Mongoose** for document-shaped chart snapshots.

The experience is designed around warm paper, deep forest green, emerald and gold, organic shapes, generous typography and quiet motion. It looks like the brand it serves: herbal, grounded, and a little bit alive.

> **Fresh install** — both databases start completely empty. Create the first account with the web app's **Create account** form, then sign in with that same account in the web app and in the mobile app. There is no preconfigured login and no bundled dataset.

---

## What's inside

| Surface | Stack | Purpose |
| --- | --- | --- |
| **Web CRM** | Next.js 16.4.6 (App Router, Cache Components), React 19, Tailwind CSS v4, Motion | Full desktop/tablet/mobile CRM workspace |
| **Mobile CRM** | Expo SDK 58, Expo Router, React Native 0.88, Reanimated 4 | Field-friendly app for customers, orders, stock and settings |
| **API** | NestJS 11, Prisma 6, PostgreSQL, Mongoose 9, JWT + bcrypt | Typed REST backend for the domain |
| **AI assistant** | Python 3.11+, FastAPI, Google Gemini | Natural-language answers read live from the CRM database |
| **Shared packages** | TypeScript, Zod | Domain types, brand config, formatters, web validation schemas |

### Monorepo layout

```text
universal-herbal-web/
├─ apps/
│  ├─ web/                  Next.js CRM (all UI, animations, API BFF)
│  ├─ api/                  NestJS REST API
│  └─ mobile/               Expo / React Native app
├─ services/
│  └─ chatbot/              Python assistant, prompts and SQL tools
├─ packages/
│  ├─ config/               Brand, navigation, lead stages
│  ├─ shared/               Formatters, status styles, stock helpers, tax rules
│  ├─ types/                Shared domain TypeScript contracts
│  └─ validations/          Zod schemas used by web forms and flows
├─ prisma/
│  ├─ schema.prisma         PostgreSQL data model
│  └─ migrations/           Committed baseline SQL migration
├─ package.json             Root scripts (npm workspaces)
└─ pnpm-workspace.yaml      Equivalent workspace definition for pnpm
```

The web app is backed by the NestJS API through a small Next.js BFF: the browser calls same-origin `/api/*` routes, and bearer tokens stay in httpOnly cookies. The mobile app calls the same API using `EXPO_PUBLIC_API_URL`. The API stores relational CRM records in PostgreSQL via Prisma and document-shaped analytics values in MongoDB via Mongoose; both use the same shared domain contracts. No records ship with the project — customers, leads, products, orders and payments are added through the UI or the API. Chart metrics are stored as MongoDB snapshots and workspace settings are stored in PostgreSQL; both are edited in **Settings → Data & metrics**.

---

## Quick start

### Prerequisites

- **Node.js 20+** (verified with Node 26)
- **npm 10+** (verified with npm 11)
- **Docker** with Compose, or your own **PostgreSQL 14+** and **MongoDB 6+** services. The API and the web CRM require both databases; the mobile app requires the running API.

### 1. Install dependencies

```bash
npm install
```

Mobile dependencies are installed separately later (`npm run mobile:install`) so the native toolchain stays isolated.

### 2. Configure the environment

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

The checked-in defaults match `docker-compose.yml`. Replace `JWT_SECRET` with a long random string before using the API outside your own machine.

### 3. Start the databases and Redis

```bash
docker compose up -d db mongo redis
```

This starts PostgreSQL 16, MongoDB 8 and Redis 7. The Compose file publishes PostgreSQL on host port **5433** (container port 5432) so it does not collide with a locally installed PostgreSQL server on 5432; MongoDB is published on host port **27017** and Redis on **6379**. All `.env` files use `localhost:5433`, `localhost:27017` and `redis://localhost:6379`.

No Docker? Create a database named `universal_herbal` in any PostgreSQL instance, point `DATABASE_URL`, `MONGODB_URI` and `REDIS_URL` at your own services, and continue with step 4. If `MONGODB_URI` is unset, the API still starts and the chart endpoints return empty values until metrics are configured. Redis is required for notifications, imports and exports.

### 4. Apply the schema

```bash
npm run db:deploy
```

This applies the committed migration and creates empty tables. No records are preloaded, and no command populates any.

### 5. Start the API

```bash
npm run dev:api
```

NestJS listens on `http://localhost:4000/api`. Health check: `GET http://localhost:4000/api/health`.

### 6. Start the background worker

```bash
npm run dev:worker
```

The worker runs BullMQ processors for notification delivery, CSV/Excel imports and CSV/JSON exports. The API and worker must point at the same Redis instance and share `EXPORT_DIR` so downloaded files are visible to the HTTP process.

### 7. Start the AI chatbot

```bash
python -m venv services/chatbot/.venv
# Windows: services\chatbot\.venv\Scripts\activate
source services/chatbot/.venv/bin/activate
pip install -r services/chatbot/requirements.txt
cp services/chatbot/.env.example services/chatbot/.env
npm run dev:chatbot
```

Set `GOOGLE_API_KEY` in `services/chatbot/.env` to enable Gemini answers, and use
the same `CHATBOT_API_KEY` in that file and `apps/web/.env`. FastAPI listens on
`http://localhost:8000` (`/docs` for Swagger UI). Without a Google key the bot
still answers from the database using its built-in rules. See
`services/chatbot/README.md` for details and Docker usage.

### 8. Start the web app and create the first account

```bash
npm run dev
```

Open **http://localhost:3000**, choose **Create account** on the sign-in page and register. That account is the owner of your workspace: use the same email and password to sign in to the web CRM and the mobile app. The web app authenticates through the API and reads and writes customers, leads, products, inventory, orders and payments through the Next.js BFF.

> On PowerShell, copy files with `Copy-Item .env.example .env` and set secrets with `$env:DATABASE_URL="..."` rather than inline `VAR=value` syntax.

### 9. Run the mobile app (optional)

Create `apps/mobile/.env` with the API base URL:

```dotenv
EXPO_PUBLIC_API_URL="http://localhost:4000/api"
```

Use the URL above when running on a simulator or emulator. On a physical device, replace `localhost` with your computer's LAN IP (for example `http://192.168.1.20:4000/api`) and make sure the device is on the same network.

Then install dependencies and start Expo:

```bash
npm run mobile:install
npm run dev:mobile
```

Scan the QR code with Expo Go, or press `a` / `i` / `w` for Android, iOS or web. Sign in with the account you created in the web app. The mobile app has no local dataset; all records come from the API.

---

## Your first workspace

Both databases start empty, so the workspace fills up as you use it:

1. **Create your account** in the web app (step 8 above).
2. **Add customers, leads, products, inventory, orders and payments** through the web UI, the mobile app or the API. Dashboards, reports and KPIs update from those records.
3. **Add chart metrics and workspace settings** in web **Settings → Data & metrics**: weekly revenue, monthly targets and customer growth are written to MongoDB, while workspace settings are written to PostgreSQL through the insights endpoints. Both can be edited there at any time.

Nothing is preloaded. If you delete your Docker volumes, you start over with empty databases and create a new account again.

### Authentication flow

Web authentication is real API authentication: the sign-in form switches between sign-in and sign-up modes, validates input with Zod, and posts to the Next.js BFF. The BFF forwards credentials to `POST /api/auth/login` or `POST /api/auth/signup`. The API bcrypt-verifies or creates the user, returns JWTs, and the BFF stores them in httpOnly cookies (`uh_access`, `uh_refresh`) plus a `uh_session` presence cookie used by `apps/web/proxy.ts`. Sign-up signs the new user in immediately, so they land in the workspace without a second login. Protected requests refresh expired access tokens automatically.

---

## Feature tour

### Web CRM (`apps/web`)

- **Overview** — greeting, KPI cards with animated counters, revenue area chart, category donut, sales funnel, activity feed, low-stock nudges, recent orders and lead pulse.
- **Customers** — searchable/filterable directory, customer detail pages with lifetime value, order history, notes and reorder rhythm.
- **Leads** — drag-style kanban pipeline across New → Won, stage filtering, deal values, owner avatars and add-lead flow.
- **Products** — catalogue with categories, price/tax data, stock health, product artwork and add-product modal.
- **Inventory** — stockroom health views, movement ledger and restock flow with animated modal.
- **Orders** — order ledger, status filters, new-order builder with line items and live totals, detail pages with status journey and timeline.
- **Payments** — collection summary, payment status filters, pay/record actions and refunds.
- **Reports** — revenue trends, category mix, regional performance, top customers and business KPIs.
- **Settings** — profile, business details, notification preferences, team, and **Data & metrics** for editing chart values (MongoDB) and workspace settings (PostgreSQL).
- **Ask your CRM** — a floating assistant that answers "Where is my order?", customer, payment and stock questions with live database values.
- **Polish** — glass topbar, command palette, responsive sidebar + floating mobile nav, keyboard-friendly modals, empty states, loading skeleton and custom 404.

State lives in a React context (`lib/crm-store.tsx`) and is hydrated from the API through the BFF at `/api/crm/*`. Mutations call the corresponding NestJS routes. Chart metrics are read and written through the insights endpoints and persisted in MongoDB; workspace settings are persisted in PostgreSQL. No dataset is bundled in the web app; all reads go through the BFF/API fetchers in `lib/api.ts`. The store starts with empty collections and shows loading/empty states until the API responds.

### AI assistant (`services/chatbot`)

The floating **Ask your CRM** button opens a chat panel mounted in the app shell. Messages go to `POST /api/crm/chat`, which checks the CRM session with the NestJS API and forwards them to the Python service with a server-side shared key. Gemini receives a small set of read-only tools (`find_orders`, `get_order_details`, `find_customer`, `order_summary`, `low_stock_products`, `workspace_details`) and calls them against the same PostgreSQL tables Prisma uses. Replies therefore contain real order numbers, statuses, expected delivery dates, line items and payment state — never invented values.

"Where is my order?" without a number returns the five most recent orders from the database and asks which one to open; adding a number (for example `UH-2611-101`) returns the full order details. If no `GOOGLE_API_KEY` is configured, or Gemini is temporarily unavailable, the same queries run through a deterministic rules engine so the feature keeps working.

### Mobile app (`apps/mobile`)

- Animated login with organic background and persisted session.
- **Dashboard** — greeting, revenue sparkline, KPI tiles, pipeline snapshot, low-stock list and recent orders.
- **Customers** — searchable list, detail screen with contact actions, rhythm/reorder insight and recent orders, plus add-customer sheet.
- **Leads** — searchable pipeline with stage chips, weighted forecast, win probability and one-tap stage progression through to Won.
- **Orders** — status-filtered ledger, detail screen with journey timeline, basket, payment action and next-status action.
- **Inventory** — health-aware stock list with restock flow and animated feedback.
- **Alerts** — notification inbox with unread count, mark-read/delete actions and refresh from the dashboard bell.
- **Settings** — profile, workspace details, in-app/email delivery preferences and sign out.
- Custom floating glass tab bar, Reanimated transitions, haptics, Manrope + Fraunces fonts and safe-area handling.

Mobile reads and writes CRM records through the API configured by `EXPO_PUBLIC_API_URL`; it ships with no offline dataset. AsyncStorage keeps only the access token (`universal-herbal-mobile:access-token`) and lightweight workspace preferences. Queue management (imports/exports) is available in the web Settings workspace; the mobile app consumes notifications from the same queues.

### NestJS API (`apps/api`)

- Global JWT guard with a `@Public()` escape hatch; access tokens expire in 12 hours and refresh tokens are supported.
- Request validation via `class-validator` + global `ValidationPipe` (whitelist, transform, implicit conversion).
- Prisma-backed services for users, customers, leads, products, inventory, orders, payments, workspace settings and insights, plus a Mongoose-backed store for chart metrics.
- Order creation/status transitions update stock and payment state in a transaction; inventory movements are recorded.
- CORS configured for the web app (`http://localhost:3000` by default).

Key route groups (all prefixed with `/api`):

| Area | Routes |
| --- | --- |
| Health | `GET /health` |
| Auth | `POST /auth/login`, `POST /auth/signup`, `POST /auth/refresh`, `GET /auth/me` |
| Users | `GET /users`, `GET /users/me`, `PATCH /users/me`, `POST /users`, `GET /users/:id` |
| Customers | `GET /customers`, `GET /customers/:id`, `GET /customers/:id/orders`, `POST /customers`, `PATCH /customers/:id`, `DELETE /customers/:id` |
| Leads | `GET /leads`, `GET /leads/pipeline`, `GET /leads/:id`, `POST /leads`, `PATCH /leads/:id`, `DELETE /leads/:id` |
| Products | `GET /products`, `GET /products/:id`, `POST /products`, `PATCH /products/:id`, `DELETE /products/:id` |
| Inventory | `GET /inventory`, `GET /inventory/movements`, `POST /inventory/restock`, `POST /inventory/adjust` |
| Orders | `GET /orders`, `GET /orders/summary`, `GET /orders/:id`, `GET /orders/:id/timeline`, `POST /orders`, `PATCH /orders/:id`, `PATCH /orders/:id/status`, `DELETE /orders/:id` |
| Payments | `GET /payments`, `GET /payments/summary`, `GET /payments/order/:orderId`, `GET /payments/:id`, `PATCH /payments/:id/pay`, `POST /payments/:id/record`, `PATCH /payments/:id/refund` |
| Insights | `GET /insights/summary`, `/kpis`, `/revenue`, `/categories`, `/regions`, `/activity`, `/dashboard`, `/charts`, `/charts/weekly` (public); `GET /insights/metrics`, `PUT /insights/metrics/:key`, `DELETE /insights/metrics/:key`; `GET /insights/settings`, `PUT /insights/settings` |

The metrics keys used by **Settings → Data & metrics** are `weeklyRevenue`, `monthlyTargets` and `customerGrowth`. `GET /insights/metrics` returns all metrics; `PUT /insights/metrics/:key` creates or replaces one; `DELETE /insights/metrics/:key` removes it. Workspace settings are read with `GET /insights/settings` and written with `PUT /insights/settings`.

A ready-to-run manual collection lives in `apps/api/requests.http` for the VS Code REST Client or IntelliJ HTTP Client: log in, capture the token, then explore every route group.

---

## Design system

| Token | Value | Use |
| --- | --- | --- |
| `paper` | `#f6f2e8` | Warm page canvas |
| `surface` | `#fffdf7` | Cards and panels |
| `forest` | `#0e3527` | Primary brand / dark panels |
| `forest-deep` | `#08271d` | Depth and overlays |
| `emerald` | `#3f7d5b` | Positive actions and charts |
| `gold` | `#c58a2c` | Highlights and warnings |
| `clay` | `#d97757` | Attention and warm accents |

- **Type** — Fraunces for display headings, Manrope for UI text.
- **Texture** — subtle grain, soft organic blobs, hand-drawn leaf marks and custom leaf favicon.
- **Motion** — shared easing `cubic-bezier(0.22, 1, 0.36, 1)`, staggered reveals, animated numbers, path-drawn charts, spring modals and page transitions.
- **Charts** — custom SVG + Motion components for area, bar, donut, funnel and sparkline; no chart library.
- **Responsiveness** — full sidebar on desktop, collapsible rail on tablet, glass floating navigation on mobile.

Most design tokens and utility classes live in `apps/web/app/globals.css`; shared formatters and status colors live in `packages/shared`.

---

## Queued work, notifications and data transfer

The API stores notifications, import jobs and export jobs in PostgreSQL and hands work to BullMQ through Redis. A separate worker process (`apps/api/src/worker/main.ts`) consumes the `uh-notifications`, `uh-imports` and `uh-exports` queues.

- **Web** — the bell menu and **Settings → Notifications** show the real inbox, unread badge and per-user in-app/email delivery preferences. Workspace toggles still control which event types are generated.
- **Mobile** — the **Alerts** tab shows the same inbox with unread count and mark-read/delete actions; Settings fetches and updates the same delivery preferences. The dashboard bell opens the inbox.
- **Imports** — **Settings → Data & metrics → Import records** accepts `.csv`, `.xlsx` or `.xls` (max 10 MB) for customers, leads and products. Common spreadsheet headers such as `Full Name`, `Email Address` and `Mobile Number` are accepted, as are display values like `Active` or `Cold Call`. Rows are matched by email for customers/leads and SKU for products, so re-importing updates existing records. Row-level errors are kept on the job record. JSON uploads are no longer accepted.
- **Exports** — queue a CSV or JSON snapshot of customers, leads, products, orders, payments, inventory or notifications, then download it from job history. The worker writes files to `EXPORT_DIR`; the API and worker must share that directory.
- **Email** — set `NOTIFICATION_EMAIL_WEBHOOK_URL` on the worker to mirror in-app notifications to your mail provider/webhook. Without it, events stay in-app.

API endpoints are grouped under `/api/notifications` and `/api/data` (imports/exports). The Next.js BFF forwards multipart uploads and binary downloads through `/api/crm/*` while keeping bearer tokens in httpOnly cookies.

---

## Commands

Run from the repository root.

| Command | What it does |
| --- | --- |
| `npm run dev` / `npm run dev:web` | Start the Next.js web app on `:3000` |
| `npm run dev:api` | Start NestJS in watch mode on `:4000` |
| `npm run dev:worker` | Start the BullMQ worker in watch mode |
| `npm run dev:chatbot` | Start the Python chatbot service on `:8000` |
| `npm run start:chatbot` | Start the chatbot service from the installed Python environment |
| `npm run test:chatbot` | Run the chatbot's database-free unit tests |
| `npm run dev:mobile` | Start the Expo dev server |
| `npm run build` / `npm run build:web` | Production build of the web app |
| `npm run build:api` | Compile the NestJS API to `apps/api/dist` |
| `npm run start` | Serve the built web app |
| `npm run start:worker` | Run the compiled BullMQ worker |
| `npm run lint` | ESLint for the web app |
| `npm run typecheck` / `npm run typecheck:web` | TypeScript check for web |
| `npm run typecheck:api` | TypeScript check for the API |
| `npm run typecheck:mobile` | TypeScript check for mobile |
| `npm test` | Run the shared-package unit tests |
| `npm run check` | Web + API typecheck, shared tests, then web production build |
| `npm run mobile:install` | Install mobile dependencies inside `apps/mobile` |
| `npm run mobile:export` | Export the Expo web build |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:push` | Push the schema without migration history |
| `npm run db:migrate` | Create/apply Prisma migrations locally |
| `npm run db:deploy` | Apply committed migrations in production |
| `npm run db:studio` | Open Prisma Studio |

All database commands are non-destructive with respect to workspace records; none of them populate data.

---

## Environment variables

Root `.env` (Prisma CLI):

```dotenv
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/universal_herbal?schema=public"
MONGODB_URI="mongodb://localhost:27017/universal_herbal"
```

`apps/api/.env`:

```dotenv
PORT=4000
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/universal_herbal?schema=public"
MONGODB_URI="mongodb://localhost:27017/universal_herbal"
JWT_SECRET="replace-me-with-a-long-random-string"
CORS_ORIGIN="http://localhost:3000"
```

`apps/web/.env` sets `API_BASE_URL` (default `http://localhost:4000/api`) for the server-side BFF, plus `CHATBOT_SERVICE_URL` (default `http://localhost:8000`) and `CHATBOT_API_KEY` (must match the Python service). None of these are exposed to the browser. `apps/mobile/.env` sets `EXPO_PUBLIC_API_URL` (see step 9); the mobile app needs the running API to display any data.

`services/chatbot/.env`:

```dotenv
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/universal_herbal?schema=public"
GOOGLE_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-2.5-flash"
CHATBOT_API_KEY="same-shared-secret-as-apps/web/.env"
CORS_ORIGIN="http://localhost:3000"
```

The root `.env` can also hold `GOOGLE_API_KEY` and `CHATBOT_API_KEY` so Docker Compose can inject them into the chatbot container.

Checked-in `*.env.example` files document each variable with placeholder values; real `.env` files are ignored. The API accepts `JWT_SECRET` directly or `JWT_SECRET_FILE` pointing at a mounted secret file; production refuses to start without one of them.

### Docker and Kubernetes secrets

The images intentionally exclude `.env` files, so secrets must be supplied at runtime. For a manually run API container, `apps/api/.env.docker` supplies every API variable including `JWT_SECRET`:

```bash
docker run -d --name crm-backend --restart unless-stopped \
  -p 127.0.0.1:4000:4000 \
  --env-file apps/api/.env.docker \
  crm-backend:local
```

For Kubernetes, the backend secret must contain exactly these keys: `PORT`, `CORS_ORIGIN`, `DATABASE_URL`, `JWT_SECRET` and `MONGODB_URI`. Do not leave `YOUR_NEW_PASSWORD` in `DATABASE_URL`, or Prisma fails with `P1000` and the backend pod enters `CrashLoopBackOff`.

```bash
kubectl -n default create secret generic crm-backend-env \
  --from-literal=PORT=4000 \
  --from-literal=CORS_ORIGIN=http://localhost:3000 \
  --from-literal=DATABASE_URL='postgresql://postgres:postgres@host.docker.internal:5433/universal_herbal?schema=public' \
  --from-literal=MONGODB_URI='mongodb://host.docker.internal:27017/universal_herbal' \
  --from-literal=JWT_SECRET='replace-with-a-long-random-string' \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl -n default set env deployment/crm-frontend API_BASE_URL=http://crm-backend:4000/api
kubectl -n default rollout restart deployment/crm-backend
```

The web BFF runs inside the cluster, so its `API_BASE_URL` must use the backend service DNS name rather than `localhost`.

---

## Data model notes

- PostgreSQL via Prisma is the source of truth for users, customers, leads, products, inventory movements, orders, order items, payments and activities.
- MongoDB via Mongoose stores the document-shaped `metric_snapshots` documents (`weeklyRevenue`, `monthlyTargets`, `customerGrowth`) consumed by the dashboard and reports. They are created and edited in web **Settings → Data & metrics** and stored through the insights API; the collection starts empty. The sign-in page shows no CRM data.
- Money is stored as **whole-rupee `Int`** values; the shared formatters render INR with `en-IN` conventions.
- Domain enumerations (customer type/status, lead stage, order status, payment status, etc.) are **plain strings** validated by shared TypeScript/Zod contracts rather than Prisma enums, keeping the API, web and mobile values identical.
- `prisma/migrations/20261116000000_init` contains the baseline SQL for the whole schema, so `db:migrate` / `db:deploy` work without generating a migration first.
- The API supplies a stable `now` timestamp with `insights/dashboard`; the web app uses it for “time ago” labels instead of a hard-coded date.
- Empty collections are expected after setup. The UI renders empty states until you add records.

### Next.js notes

- `apps/web/next.config.ts` keeps `cacheComponents: true` and `partialPrefetching: true`.
- Detail routes (`/customers/[id]`, `/orders/[id]`) use `export const instant = false` with an empty `generateStaticParams()` so records are resolved at request time from the API, not from a bundled id list.
- Route protection uses the Next 16 `proxy.ts` convention (not `middleware.ts`).
- Dates are resolved from the API-provided `now` timestamp, never from a live clock, to keep Cache Components deterministic.

---

## Verification

The repository has been validated with:

```bash
npm run lint
npm run typecheck:web
npm test
npm run test:chatbot
npm run build:web
npm run typecheck:api
npm run build:api
npm run typecheck:mobile
npm run mobile:export
npx prisma validate --schema prisma/schema.prisma   # with DATABASE_URL set
```

The web build prerenders 13 routes (with partial prerendering for the two detail routes); the six BFF route handlers are dynamic. Detail routes resolve ids from the API at request time, so no id list is bundled. Mobile exports 16 static routes.

---

## Known limitations

- The web app and the mobile app both require a running API; neither ships with an offline dataset.
- The **Ask your CRM** widget needs the Python service on `CHATBOT_SERVICE_URL`. Without a `GOOGLE_API_KEY` it still answers from the database using rules; with a key it needs outbound access to Google's Gemini API.
- The mobile app needs `EXPO_PUBLIC_API_URL` to point at a reachable API; on a physical device, use your computer's LAN IP.
- Database commands require a running PostgreSQL instance.
- Mobile dependencies are installed separately from the npm workspace to keep React Native / Expo resolution predictable; run `npm run mobile:install` after cloning.
- Redis and a running worker are required for notifications, imports and exports; queue endpoints return `503` when Redis is unavailable.
- Email delivery requires `NOTIFICATION_EMAIL_WEBHOOK_URL`; otherwise notifications remain in-app only.
- Exports are written to the local `EXPORT_DIR`, so the API and worker containers must share that volume.

---

Made with care for **Universal Herbal** — *Goodness, grown & given.*
