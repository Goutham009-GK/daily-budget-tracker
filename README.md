# Daily Budget Tracker

A private, mobile-first Progressive Web App (PWA) dashboard that reads personal budget data from Notion through a Cloudflare Worker. A separate scheduled Gmail automation extracts transaction notifications, checks for duplicates and records transactions in Notion.

## Current status

- [x] Mobile-first dashboard and PWA shell.
- [x] Cloudflare Worker deployed and dashboard connection tested by the user.
- [x] Notion data-source IDs configured in the Worker.
- [x] Production secrets configured in Cloudflare (never store secret values in this repository).
- [x] Daily Gmail + Budget Sync automation configured for 10:00 AM Asia/Kolkata.
- [x] Source transaction emails are marked read only after a successful Notion save or verified duplicate match.
- [x] In-app transaction details, approval, ignore, edit and confirmed delete workflow.
- [ ] Manual transaction entry.
- [ ] Historical Gmail backfill.
- [ ] Dashboard-visible sync history and budget alerts.

For architecture, Notion schema, accounting rules, deployment, troubleshooting, security and roadmap, see [the Project Guide](docs/PROJECT_GUIDE.md).

## Connected Notion data sources

- Transactions: `43c62431-4fee-8144-9eb2-000b964efffe`
- Categories: `43c62431-4fee-81a1-9e56-000b4747c4bc`
- Monthly Budgets: `43c62431-4fee-814e-ba0f-000b72df3c18`

These are Notion data-source IDs, not parent database page IDs.

## Dashboard accounting rules

- Only `Approved` transactions contribute to totals.
- `Needs review`, `Duplicate` and `Ignored` do not affect totals.
- `Expense` increases spending; `Refund` reduces net spending.
- `Income` is shown separately.
- `Transfer` is excluded from income and expense totals.
- Monthly budgets are read from the Monthly Budgets data source.
- No sample transactions or budget figures are inserted.

## Deploy securely with Cloudflare Workers

Required production secrets:

- `NOTION_TOKEN`: Notion internal integration token.
- `DASHBOARD_PASSWORD`: private dashboard password.
- `SESSION_SECRET`: random secret used to sign session cookies.

Never commit secret values to GitHub or put them in frontend files. The Notion integration must be connected to all three databases in Notion.

From a computer with Node.js installed:

```bash
npm install
npx wrangler login
npx wrangler secret put NOTION_TOKEN
npx wrangler secret put DASHBOARD_PASSWORD
npx wrangler secret put SESSION_SECRET
npm run deploy
```

The Worker serves the PWA and calls Notion using API version `2025-09-03`. See the Project Guide for deployment details and troubleshooting.

## Privacy

- Notion credentials remain in Cloudflare Worker secrets.
- Dashboard access uses a signed, HttpOnly, Secure, SameSite=Strict cookie with a seven-day expiry.
- The dashboard does not store transaction data in browser local storage.
- Transaction write actions are authenticated and validated in the Worker; the Notion token remains server-side.
