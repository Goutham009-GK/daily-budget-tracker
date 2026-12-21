# Daily Budget Tracker — Project Guide

## 1. Purpose

A private, mobile-first personal finance dashboard that reads transaction, category and monthly-budget data from Notion. A scheduled Gmail automation extracts transaction notifications and records confirmed transactions in Notion. The dashboard reads that data through a Cloudflare Worker.

## 2. System overview

```text
Gmail transaction notifications
          |
          v
Daily Gmail + Budget Sync automation (10:00 AM Asia/Kolkata)
          |
          | extract, classify, deduplicate and validate
          v
Notion — Transactions / Categories / Monthly Budgets
          |
          | read-only Notion API calls
          v
Cloudflare Worker (authentication + Notion API proxy)
          |
          v
Mobile-first PWA dashboard
```

The Gmail automation and the dashboard are separate parts of the workflow:
- The automation writes transaction records to Notion and handles source-email read status.
- The Cloudflare Worker reads Notion data for the dashboard.
- The PWA does not directly access Gmail and does not contain the Notion integration secret.

## 3. Current implementation

### Dashboard

- Mobile-first responsive PWA, designed for Android.
- Monthly selector.
- Summary cards for net available, spending, income and transactions needing review.
- Spending-by-category chart and monthly budget progress.
- Transaction history with type/status filters.
- INR formatting using Indian number grouping.
- Refresh action and Notion connection status.
- Password-based access through the Worker.
- Installable on Android through Chrome's **Add to Home screen** / **Install app**.

### Cloudflare Worker API

- `GET /api/health`: basic service health check; does not prove Notion credentials or database permissions are valid.
- `POST /api/auth`: checks the dashboard password and issues a signed session cookie.
- `POST /api/logout`: clears the session cookie.
- `GET /api/dashboard?month=YYYY-MM`: validates the session, queries all three Notion data sources and returns the selected month's data.
- Notion pagination is handled by the Worker.
- The dashboard API reads Notion and supports authenticated transaction review actions: approve, ignore, edit supported transaction properties, and move a transaction to Notion trash.

### Gmail automation

The active **Daily Gmail + Budget Sync** automation is scheduled daily at **10:00 AM Asia/Kolkata**.

It is configured to:
- Review new emails since the previous run and summarize important messages.
- Extract identifiable completed UPI, bank, credit-card, wallet and other payment notifications, including income and refunds.
- Ignore failed, declined, cancelled and pending payments unless completion is confirmed.
- Avoid double-counting duplicate alerts for the same transaction.
- Treat credit-card purchases as expenses; credit-card bill payments and own-account transfers as transfers; refunds as refunds.
- Save uncertain classifications with **Needs review**, rather than guessing.
- Check for duplicates before creating Notion records.
- Mark a transaction source email as read only after its transaction is successfully recorded or an existing matching Notion record is verified.
- Leave the source email unread if Notion saving or duplicate verification fails.
- Continue marking clearly promotional-only messages as read while leaving unrelated important messages untouched.

The automation is configured; this documentation does not claim that a historical backfill has been completed or that every future sync will succeed. Review the automation's run report for actual counts and errors.

## 4. Notion data model

The Worker uses these Notion data-source IDs:

| Data source | ID |
|---|---|
| Budget Tracker — Transactions | `43c62431-4fee-8144-9eb2-000b964efffe` |
| Budget Tracker — Categories | `43c62431-4fee-81a1-9e56-000b4747c4bc` |
| Budget Tracker — Monthly Budgets | `43c62431-4fee-814e-ba0f-000b72df3c18` |

These are data-source IDs, not the parent database page IDs.

### Transactions

Expected properties include transaction title, date, amount, direction, category, payment method, merchant, reference ID, email ID, review status, source email URL, notes and created timestamp.

Directions: `Income`, `Expense`, `Transfer`, `Refund`.

Review statuses: `Needs review`, `Approved`, `Duplicate`, `Ignored`.

### Categories

Stores category name, type, default monthly budget, active flag and notes.

### Monthly Budgets

Stores a month, category, budget amount and notes. The dashboard reads monthly budget entries for the selected month.

## 5. Dashboard accounting rules

- Only transactions with status **Approved** affect financial totals.
- Expense increases spending.
- Refund reduces net spending.
- Income is shown separately.
- Transfer is visible in activity but excluded from income and expense totals.
- Needs review, Duplicate and Ignored records do not affect totals.
- Monthly budget figures come from the Monthly Budgets data source.
- No sample transactions or budget values are inserted automatically.

## 6. Deployment and configuration

The app is deployed as a Cloudflare Worker with static assets from `public/`.

Required Cloudflare production secrets:

| Secret | Purpose |
|---|---|
| `NOTION_TOKEN` | Notion internal integration secret used by the Worker to read the databases |
| `DASHBOARD_PASSWORD` | Password required to unlock the dashboard |
| `SESSION_SECRET` | Secret used to sign and verify session cookies |

Do not put these values in GitHub, source files, screenshots, chat messages or browser-side configuration. The Notion integration must be explicitly connected to each of the three databases in Notion and granted the required content access.

Typical deployment from a computer with Node.js:

```bash
npm install
npx wrangler login
npx wrangler secret put NOTION_TOKEN
npx wrangler secret put DASHBOARD_PASSWORD
npx wrangler secret put SESSION_SECRET
npm run deploy
```

For an existing deployment, after changing Worker source code, deploy the updated Worker again. Updating a secret in Cloudflare does not require putting the secret in GitHub. Use Cloudflare's production runtime variables/secrets page to verify that all three names exist in the **Production** environment.

## 7. Troubleshooting

### Dashboard says “Missing NOTION_TOKEN secret”

- Check the Worker project's **Settings → Variables and Secrets**.
- Confirm `NOTION_TOKEN` is a **Secret**, not a plain variable.
- Confirm it exists under **Production**, not only Preview.
- Confirm the value is the Notion internal integration token, not the Client ID or Client Secret.
- Save the secret and redeploy if the Cloudflare UI indicates a deployment is required.
- Check that the integration has access to all three Notion databases.

### Health endpoint works but dashboard does not connect

A successful health response only confirms that the Worker is responding. It does not test Notion API access. Check the dashboard error, Worker logs, secret configuration, integration permissions and data-source IDs.

### Dashboard is empty but connected

- Confirm the selected month contains records.
- Confirm transactions have dates in the expected format.
- Confirm monthly budget rows exist for that month.
- Remember that only Approved transactions affect summary totals.
- Check the Transactions database directly in Notion.

## 8. Security and privacy

- Keep the Notion integration token in Cloudflare Worker secrets only.
- Keep dashboard password and session-signing secret private and unique.
- Session cookies are HttpOnly, Secure and SameSite=Strict, with a seven-day expiry.
- Do not commit real transaction exports, email contents, account/card numbers, OTPs or credentials.
- The Worker currently exposes a read-only dashboard API; it does not expose Notion write operations to the browser.
- Review Cloudflare access controls and logs before sharing the Worker URL with anyone else.

## 9. Phase 1 — transaction management

Implemented in the Phase 1 branch:
- Open a transaction detail view from the activity table.
- Approve or ignore transactions whose status is `Needs review`.
- Edit transaction name, amount, date, direction, category, payment method, merchant and notes.
- Delete a transaction after an explicit browser confirmation; deletion moves the Notion page to trash (`in_trash: true`).
- All write routes validate the signed session, verify the page belongs to the configured Transactions data source, and validate editable values server-side. The Notion token remains in the Worker.
- The dashboard refreshes from Notion after a successful action; summary calculations continue to count only `Approved` transactions.

The Worker exposes `POST /api/transactions/:id/approve`, `POST /api/transactions/:id/ignore`, `PATCH /api/transactions/:id` and `DELETE /api/transactions/:id`. Only `Needs review` records can be approved or ignored. The Gmail automation is unchanged.

## 10. Known gaps / next development work

1. **Manual transaction entry:** add cash and transactions that have no email notification.
2. **Manual transaction entry:** add cash and transactions that have no email notification.
3. **Historical backfill:** safely import older transaction emails with duplicate checks. Do not assume this has been completed.
4. **Sync report visibility:** show the last successful Gmail sync, added count, review count, duplicates skipped and failures in a dedicated status area.
5. **Budget alerts:** warn when a category or monthly budget approaches or exceeds its limit.
6. **Security hardening:** tighten the Worker response CORS policy for the same-origin deployment and review rate limiting / access restrictions.
7. **Automated tests:** cover transaction deduplication, refunds, transfers, month boundaries and dashboard calculations.

## 11. Repository layout

- `worker/index.js`: Cloudflare Worker, authentication and Notion read API.
- `public/index.html`: dashboard structure.
- `public/app.js`: dashboard data loading and rendering.
- `public/styles.css`: responsive interface styling.
- `public/config.js`: frontend API configuration; no secrets belong here.
- `public/manifest.webmanifest`: PWA metadata.
- `public/sw.js`: app-shell service worker.
- `wrangler.toml`: Worker and static asset configuration.
- `package.json`: Wrangler scripts and dependency.
