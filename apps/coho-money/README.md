# Co Host money app (The Co-Host finance page)

Source of the live money page served at https://145-241-118-107.sslip.io/money/ from `/opt/coho-money` on the Oracle VM
(Node 24, no build step, `node server.mjs`). It reads YallaPMS read-only (Postgres role `coho_ro`) and keeps comments,
bank balances and sign-in links in SQLite (`/var/lib/coho-money/coho.db`).

This is a separate service from the YallaPMS app in `artifacts/`. Until 15 Dec 2026 it was not version controlled.

## Not in git (private)
- `config.json` (property share rules, owners, manual bookings): lives only on the server.
- `test/compute.test.mjs`, `test/draw.test.mjs`: use real booking data, kept on the server.
- `public/media/` (listing photos), `users.json`, `session.key`, `auto-links.json`, env files.

The repository is public, so never commit financial records, guest names, tokens or passwords.

## Business Command Centre (feature/business-command-centre)
`command.mjs` + `public/cc.js` add the Finance tabs (Overview / Cash Flow / Income / Expenses / Outstanding /
Owner Statements / Reports) and Operations > Business Progress (departments, projects, weighted milestones, tasks,
targets, AI agents, timeline, today's attention, rule-based briefing). Existing calculations in `compute.mjs` are unchanged.

Preview env (separate service `coho-command`, port 3070): `DATA_DIR=/var/lib/coho-command`, `CONFIG=/opt/coho-money/config.json`,
`BANK_DB_RO=/var/lib/coho-money/coho.db` (read-only), `PGMAX=1`, `PREVIEW_LABEL=1`.

Tests: `node test/command.test.mjs` (no data needed), `node test/compute.test.mjs` (server only, needs config.json).
