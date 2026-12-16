# YallaPMS audit build — change log (16 Dec 2026)

Branch: audit/2026-12-pms-staging (based on 02dbe22, the commit running on live). Not deployed to live.

| # | Change | Why | Verified by |
|---|--------|-----|-------------|
| 1 | drizzle/0032, 0033: statement breakpoints | A fresh install (new company / dev database) failed at migration 0032 ("cannot insert multiple commands into a prepared statement") | smoke-test and isolated suites start again |
| 2 | drizzle/0034 (new) + 0033: audit trigger compares rows as jsonb | Any UPDATE made outside the API (scripts, bots, psql) on properties and other tables with json columns failed: "could not identify an equality operator for type json" | psql UPDATE on staging copy of live: error before, OK after |
| 3 | app.ts: sign-in throttling | 12+ wrong passwords were accepted without any slowdown (staff login and owner code verify) | audit-staging: 429 after 8 failures; other accounts unaffected |
| 4 | app.ts: hide raw database errors | A duplicate booking returned the SQL statement text to the browser | duplicate confirmation code now 409 with a plain message |
| 5 | dashboard.ts + dashboard.tsx: finance totals only for admin/manager/accountant | Reservations and operations staff could read company revenue totals | role test: totalRevenue absent for reservations role |
| 6 | ai.ts: 503 with explanation when no AI key | Every AI call crashed with HTTP 500 | /ai/chat returns 503 aiOff |
| 7 | routes/attention.ts (new): /task-centre/today, /task-centre/owner-balances, /task-centre/brief, /reservations/:id/lifecycle | Agreed product goals: see what needs attention today with owner and deadline; owner balances and payout deadlines; follow each booking from confirmation to owner payout; rules-based daily brief (no paid AI) | audit-staging Today board / Owner balances / Lifecycle tests; screenshots desktop + 390px |
| 8 | pages/task-centre.tsx rewritten as "Today board"; components/BookingLifecycle.tsx on the booking page; nav label | UI for #7 | Playwright screenshots, no page errors, no horizontal scroll at 390px |
| 9 | scripts/test-*.mjs: read /audit-log rows | Tests were written before the activity log became paged, so 9 suites failed on test code, not product code | 6 of those suites pass again |

Assumptions used by the Today board (configurable in app_settings key "attention"): owners paid by day 15 of the following month; statements by day 6; repairs within 3 days (emergency same day, high next day); cleans older than 30 days grouped as "old cleans never closed".
