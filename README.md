# Daily Budget Tracker

An installable, mobile-first PWA dashboard that reads the user's Notion budget databases. The frontend is static; a Cloudflare Worker securely calls Notion so the Notion integration token is never shipped to the browser.

## Connected Notion data sources

- Transactions: `43c62431-4fee-8144-9eb2-000b964efffe`
- Categories: `43c62431-4fee-81a1-9e56-000b4747c4bc`
- Monthly Budgets: `43c62431-4fee-814e-ba0f-000b72df3c18`

These IDs were read from the user's Notion database schemas. The API expects the Notion data-source IDs, not the parent database page IDs.

## Dashboard rules

- Only `Approved` transactions contribute to totals.
- `Needs review`, `Duplicate`, and `Ignored` stay visible in activity but do not affect totals.
- `Expense` increases spending; `Refund` reduces net spending; `Income` is shown separately.
- `Transfer` is shown in activity but excluded from income and expense totals.
- Monthly budget targets come from the Monthly Budgets database for the selected month.
- No sample transactions or budget figures are inserted.

## Deploy securely with Cloudflare Workers

1. Create a Notion internal integration at https://www.notion.so/profile/integrations and copy its secret. This is a separate integration from the ChatGPT Notion connection.
2. In Notion, open each of the three Budget Tracker databases, use **••• → Connections**, and add the new integration. Grant read access. Do not share the whole workspace unless you intend to.
3. Install Node.js, then in this folder run:
   ```bash
   npm install
   npx wrangler login
   npx wrangler secret put NOTION_TOKEN
   ```
   Paste the Notion integration secret when prompted. Never put it in `public/config.js`, source control, or a browser setting.
4. Set a private dashboard password and a long random session-signing secret:
   ```bash
   npx wrangler secret put DASHBOARD_PASSWORD
   npx wrangler secret put SESSION_SECRET
   ```
   Use a unique password and a randomly generated secret (at least 32 random bytes). The app uses an HttpOnly, Secure, SameSite=Strict session cookie that expires after 7 days; the password is not saved in the browser.
5. Deploy:
   ```bash
   npm run deploy
   ```
6. Wrangler prints a `https://daily-budget-tracker.<your-subdomain>.workers.dev` URL. Open it on your Android phone in Chrome.
7. In Chrome, use **⋮ → Add to Home screen** (or **Install app**, depending on Chrome version).

The Worker uses Notion API version `2025-09-03` and queries `/v1/data_sources/{id}/query`. It fetches all pages, including pagination, then filters to the selected month.

## Local preview

`npm install` then `npm run dev`. For a successful data connection, first add `NOTION_TOKEN` as a Worker secret or local Wrangler secret. `npm run dev` runs the same Worker locally.

## Privacy notes

- The Notion token exists only as a Cloudflare Worker secret.
- The dashboard requires a password. The Worker checks it and issues a signed, HttpOnly session cookie; the password is not stored in local storage.
- The dashboard does not store transaction data in local storage.
- The service worker caches only the app shell, not `/api/*` responses.
- The Worker endpoint is read-only and exposes only normalized budget dashboard fields. Restrict Worker access further (for example with Cloudflare Access) if you want this personal dashboard to require sign-in.
