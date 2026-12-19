# InboundFlow – Smart Material Tracking & Production Readiness

Code Variant National Level Hackathon · Protocol 03 · Problem CV-P03-043.
Tracks material through **PO → Dispatch → Gate Arrival → Stores Receipt → Stock Ledger → Production Readiness**.
Demo build with synthetic data only. Not a production system.

## Run on Windows (VS Code + PowerShell)

Requires Node.js 18+ (20/22 LTS or 24/25 supported). If PowerShell blocks `npm.ps1`, use `npm.cmd` instead.

```powershell
cd inboundflow
npm.cmd run install:all     # installs root, server and client dependencies
npm.cmd run seed            # (re)creates the SQLite DB with demo data
npm.cmd run dev             # API on :5000 and web app on :5173
```

Open **http://localhost:5173**. The API is at http://localhost:5000/api (health: `/api/health`).
If the database is empty, the server seeds itself on first start. Run `npm run seed` any time to reset to demo data.

Run separately if you prefer: `npm run server` and `npm run client` in two terminals.

## Demo accounts (password `Demo@123`)

| Role | Email |
|---|---|
| Supply Chain Manager | manager@inboundflow.demo |
| Gate & Stores Staff | gate@inboundflow.demo (also gate2@) |
| Production Supervisor | production@inboundflow.demo |
| Plant Leader | leader@inboundflow.demo |

## Business rules (enforced on the server, inside SQLite transactions)

- Gate arrival only logs an event. Stock is unchanged.
- `Accepted = Physical − Damaged − Rejected`. Only accepted units increase stock, and each creates one immutable ledger row (previous → updated).
- A receipt needs a gate arrival, cannot repeat for the same dispatch/lot (unique constraints), cannot exceed the dispatched quantity or the outstanding PO balance, and cannot use negative numbers.
- Rejected attempts (duplicate, invalid quantity, no gate arrival) raise alerts and are audited.
- Receipts, the stock ledger and the audit log are append-only (database triggers block UPDATE/DELETE).
- Production readiness uses live accepted stock: **READY** = every material covered; **PARTIALLY READY** = at least one material covered, others short; **NOT READY** = no material fully covered. Stock is not reserved between production orders. Suggested procurement = shortage quantity.
- Real-time: Socket.IO with role-based rooms. If the socket drops, the UI polls every 10 seconds.

## Tests

```powershell
npm test
```
Runs 26 end-to-end API checks against a temporary database: the full 100-unit / 95-accepted workflow, duplicate rejection, READY (90) vs NOT READY (120), role restrictions, invalid input, CSV export and audit immutability.
To check persistence manually: log in, stop the server (Ctrl+C), start it again with `npm run server`, and refresh. Data is still there.

## Structure

```
client/  React + TS + Vite + Tailwind (pages, components, layouts, context, services, hooks, types, utils)
server/  Express + SQLite (routes, controllers, services, middleware, sockets, database/schema+seed)
```

## Troubleshooting

- **`better-sqlite3` native binary mismatch (e.g., Node.js 24/25):** InboundFlow automatically falls back to Node's built-in `node:sqlite` (`DatabaseSync`), so it runs with zero C++ build tools required.
- **Port in use:** change `PORT` in `server/.env` (and the proxy target in `client/vite.config.ts`).
- **PowerShell blocks `npm` scripts:** use `npm.cmd` (or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`).
- **Blank data / want a fresh start:** stop the server, run `npm.cmd run seed`.
- **Login & dashboard visuals:** photorealistic factory and warehouse images are bundled locally under `client/public/images/` and work offline.
- **Seeded alerts:** some alerts (overdue POs, delayed dispatch) appear by design in the demo data.

## Notes

Only the JWT is stored in the browser; all business data lives in `server/data/inboundflow.db`. Change `JWT_SECRET` in `server/.env` for anything beyond a demo.
