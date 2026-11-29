# FindIt London

[![CI](https://github.com/alidev8/findit-london/actions/workflows/ci.yml/badge.svg)](https://github.com/alidev8/findit-london/actions/workflows/ci.yml) ![License](https://img.shields.io/badge/licence-MIT-blue)

A lost-and-found web app for London. People report what they lost or found, the API suggests likely matches, and a moderator puts the owner and the finder in touch to arrange a safe handover.

[![Watch the 90-second demo](docs/screenshots/home.png)](docs/demo.mp4)

**[▶ Watch the 90-second demo](docs/demo.mp4)**: a lost and a found report are matched at 100%, the moderator accepts, the owner gets the finder's contact details, confirms the handover, and the item is marked returned. Narrated.

**Stack:** React 19 · Node.js · Express 5 · Microsoft SQL Server · JWT authentication

## Features

- **Report lost or found items** with photos, category, colours, borough, optional UK postcode and an optional reward in pounds.
- **Browse and search** by keyword, borough or city, category and type (lost / found).
- **Automatic match suggestions.** Every new report is compared with the open reports of the opposite type. The score (0–100) combines category, colours, item name, description, brand, serial number, borough, postcode district and dates, and the reasons are shown to the moderator.
- **Claims.** Anyone who recognises a found item can claim it with proof of ownership. A moderator approves or rejects the claim, and other pending claims on the same item are closed automatically.
- **Privacy by default.** Contact details are shared only after a moderator confirms a match or approves a claim.
- **Handover tracking.** Both people see the match in *My Matches*, either of them can confirm the handover, and the moderator marks the item as returned.
- **Moderation dashboard** for users (suspend or reactivate), listings, abuse reports, matches, claims and contact messages.
- **In-app notifications** for matches, claims and handovers.
- **UK-specific validation:** postcodes (`w1b3ag` becomes `W1B 3AG`), UK phone numbers, `en-GB` dates and £ rewards.

## Screenshots

| Browse | Item detail |
|---|---|
| ![Browse](docs/screenshots/browse.png) | ![Item detail](docs/screenshots/item-detail.png) |
| **User dashboard** | **Match suggestions (moderator)** |
| ![User dashboard](docs/screenshots/dashboard.png) | ![Match suggestions](docs/screenshots/admin-matches.png) |
| **Report form** | **Moderator overview** |
| ![Report form](docs/screenshots/report-form.png) | ![Moderator overview](docs/screenshots/admin-overview.png) |

<p align="center"><img src="docs/screenshots/mobile-home.png" alt="Home page on a phone" width="300"></p>

## How an item gets home

```mermaid
flowchart LR
    L[Owner reports a lost item] --> S{Match scoring}
    F[Finder reports a found item] --> S
    S -->|likely pair| M[Suggested match]
    M -->|moderator accepts| C[Both people get each other's contact details]
    F -.->|someone claims it with proof| K[Claim]
    K -->|moderator approves| C
    C --> H[Handover confirmed in My Matches]
    H --> R[Marked as returned]
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19 (Create React App), hash-based routing, plain CSS with one shared theme (`frontend/src/theme.css`) |
| Backend | Node.js, Express 5, `mssql`, `bcryptjs`, `jsonwebtoken`, `multer` |
| Database | Microsoft SQL Server (Express, Developer or the Docker image) |
| Tests | Node's built-in test runner (`node:test`), ESLint |

### Implementation notes

- **Queries are parameterised throughout.** Operations that must not race (claims, match decisions, handovers) run in transactions, with `SERIALIZABLE` isolation where needed and an automatic retry on deadlock.
- **Duplicate claims are blocked by the database.** A filtered unique index allows one pending claim per user per item, so even two requests at the same moment cannot both succeed.
- **Schema changes are small, run-once migrations.** They are recorded in an `App_Migrations` table and applied when the API starts, so existing databases upgrade without losing data.
- **Match scoring is a pure function** (`backend/lib/matching.js`) with unit tests. Suggestions are regenerated in the background after each new report.
- **Auth:** passwords are hashed with bcrypt and sessions use JWTs (7 days). Suspended accounts are rejected on every request, and moderator routes check the admin role.
- **Uploads:** images only, up to 10 files of 5 MB each. Files are removed if saving the report fails and when a report is deleted.

## Project structure

```
backend/                 Express API
  routes/                auth, user, items, matches, admin, contact
  lib/                   auth middleware, validation, match scoring, notifications, migrations
  scripts/               database setup, admin password reset
  test/                  unit tests
database/
  schema.sql             tables, lookup data and the default admin account
  demo-data.sql          optional London demo data
  setup-findit.ps1       Windows setup (used by FindIt-Setup.bat)
  migrations/            SQL copy of the migrations the API applies automatically
frontend/                React app (dev server proxies /api to the backend)
docs/screenshots/        images used in this README
FindIt-Setup.bat         Windows: install SQL Server Express, create the database
FindIt-Start.bat         Windows: start the API and the website
FindIt-Stop.bat          Windows: stop both
```

## Getting started

You need **Node.js 18 or later** and **SQL Server 2019 or later**.

### Windows

1. Clone the repository.
2. Double-click **`FindIt-Setup.bat`** and allow administrator access. It installs SQL Server Express if needed, creates `backend/.env` with random secrets, creates the database and asks whether to add the demo data.
3. Double-click **`FindIt-Start.bat`**. It installs the npm packages on first run, then opens the API on port 5000 and the website at <http://localhost:3000>.

### macOS, Linux or Windows with Docker

```bash
# 1. Start SQL Server in Docker (on Apple silicon, turn on Rosetta in Docker Desktop)
docker run -d --name findit-sql -p 1433:1433 \
  -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD='FindIt_Dev_2026!' \
  mcr.microsoft.com/mssql/server:2022-latest

# 2. Configure and set up the API
cd backend
cp .env.example .env
# edit .env: DB_USER=sa, DB_PASSWORD=FindIt_Dev_2026!, and a random JWT_SECRET, e.g.
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm install
npm run db:setup -- --demo    # creates the database, tables and demo data
npm run dev                   # http://localhost:5000

# 3. In a second terminal, start the website
cd frontend
npm install
npm start                     # http://localhost:3000
```

`npm run db:setup` leaves an existing database alone. Use `npm run db:setup -- --reset` to recreate every table, which deletes all data.

## Demo accounts

These exist only if you added the demo data. They are for local testing, so change or remove them before any real deployment.

| Role | Email | Password |
|---|---|---|
| Moderator | `admin@findit.com` | `Admin@123` |
| User (lost a Kindle, got a wallet back) | `ali.owner@demo.test` | `DemoPass#2026` |
| User (found keys, a wallet and a backpack) | `sara.finder@demo.test` | `DemoPass#2026` |
| User (lost an Oyster card holder and a backpack) | `priya.shah@demo.test` | `DemoPass#2026` |

A quick tour:

1. Sign in as the moderator.
2. Open **Matches System** and accept the suggested backpack match.
3. Sign in as Priya. **My Matches** now shows Sara's contact details.

## API overview

All endpoints are under `/api` and return JSON. Signed-in requests send `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/signup`, `/auth/login` | Public | Create an account, sign in (returns a JWT) |
| GET | `/items` | Public | Browse open reports (`q`, `city`, `type`, `category`, `page`, `limit`) |
| GET | `/items/stats`, `/items/categories` | Public | Homepage numbers, category list |
| GET | `/items/detail/:type/:id` | Public | One report |
| POST | `/items/lost`, `/items/found` | User | New report (multipart form with up to 10 images) |
| GET | `/items/mine` | User | Your reports |
| PATCH, DELETE | `/items/:type/:id` | User | Update the status of, or delete, your own report |
| POST | `/items/detail/:type/:id/claim` | User | Claim a found item with proof |
| POST | `/items/detail/:type/:id/sighting` | User | Report a sighting of a lost item |
| POST | `/items/report` | User | Report a listing or user for abuse |
| GET, PATCH | `/user/me` | User | Profile |
| POST | `/user/password` | User | Change password |
| GET | `/user/stats`, `/user/notifications` | User | Dashboard numbers, notifications |
| GET | `/matches/mine` | User | Confirmed matches and approved claims |
| POST | `/matches/:id/handover` | User | Confirm the item was handed over |
| GET, PATCH | `/admin/matches`, `/admin/claims` | Moderator | Review suggestions and claims |
| GET, PATCH, DELETE | `/admin/users`, `/admin/listings`, `/admin/reports`, `/admin/messages` | Moderator | Moderation |
| POST | `/contact` | Public | Contact form |

## Tests

```bash
cd backend && npm test                                    # unit tests: validation and match scoring
cd frontend && npx eslint --max-warnings 0 --ext .js,.jsx src
```

## Possible next steps

- Deploy to Azure (App Service with Azure SQL, set `DB_ENCRYPT=true`) and store photos in Blob Storage.
- Email notifications alongside the in-app ones.
- End-to-end tests for the report → match → handover flow.

## Licence

[MIT](LICENSE) © alidev8
