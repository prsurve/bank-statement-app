# Ledger Lens

A browser-only bank statement analyzer. Drop in a CSV, Excel, or PDF (including
password-protected) bank statement and get spending/income categorization,
trends, and repeat-payment detection — no server, no upload, everything runs
client-side. Also supports multiple statements at once (merged into one report),
light/dark theme, and a feedback form.

## Features

- Parses CSV, `.xls`/`.xlsx`, and PDF (including password-protected) statements
  from most banks, auto-detecting currency
- Upload multiple statements at once (or add more later) — merged into one
  report, with an honest warning (not silent merging) if date ranges overlap
- Auto-categorizes transactions (spending categories + income sources) with
  manual override per row
- Money flow, spending breakdown, income breakdown, daily/monthly activity
  (monthly by default for ranges over 60 days), balance trend, top merchants,
  investment breakdown
- **Honest spending totals:** a persisted toggle (on by default) leaves
  transfers and investments out of total debited, net, average daily spend and
  the spending pie
- **Month over month:** top 5 categories for the latest full month vs the one
  before, with % change
- **Subscription detection:** recurring weekly/monthly/yearly charges (same
  merchant, amounts within ±10%, steady interval) with next-charge estimate and
  yearly cost; falls back to the repeat-payments list when none are found
- **Category budgets:** optional monthly budget per category, with progress bars
  for the latest month (stored in this browser)
- **Compare months (designed for Indian statements, amounts in ₹):** a tab that
  appears once the data spans 2+ calendar months. Month vs month (defaults to the
  latest two full months), quarter vs quarter and FY vs FY (Indian financial year,
  same months so far), plus an all-months chart and categories × months table with
  festive months (Diwali, Dussehra, Holi, Onam, Pongal) marked. It compares totals
  and savings rate, categories, and India-specific groups: UPI (P2P vs P2M),
  food delivery, SIPs (missing or bounced), NACH/EMI mandates (new or ended),
  credit card bills (left out of spending by default), utilities (bi-monthly bills
  compared with the previous bill), telecom, rent (with a one-click "this is rent"
  rule), bank charges and cash. Salary credited on the 25th or later counts toward
  the next month (toggle). A "what changed" card lists up to six insights by ₹
  impact. The tax view tracks 80C, 80D, rent and 80TTA for the financial year
  (organizer only, not tax advice, old regime). Export categories × months as CSV
  or Excel (Indian number format); the PDF gains a comparison page and an FY tax page.
  The festival dates (2024-2028) are approximate and only tag whole months.
- **Remembered category rules:** change a row's category and choose "Always" to
  apply it to every matching merchant now and on future uploads; manage them
  from the "rules" chip (stored in this browser)
- Search/filter/sort the transaction table
- Export to CSV, Excel, or PDF — either the full statement or just the
  currently filtered rows. The PDF starts with a summary page (range, in/out/net,
  top categories, subscriptions) in the detected currency (the ISO code is used
  where the PDF font lacks the symbol, e.g. "INR")
- Light/dark theme toggle (persisted locally)
- The month comparison is built for Indian bank statements; other countries' statements still work everywhere else in the app
- In-app feedback form that files a GitHub issue (see setup below)

## Development

```bash
npm install
npm run dev      # start dev server (frontend only — see below for /api)
npm run build    # production build to dist/
npm run preview  # preview the production build locally
npm run lint     # oxlint
npm test         # vitest
```

`npm run dev` only serves the frontend; the feedback form's `/api/feedback`
endpoint is a Vercel serverless function and won't respond under plain `vite
dev`. To test it locally, use `vercel dev` instead (needs a `.env.local` — see
below) or just verify the UI without submitting.

## Deploying (Vercel)

This is a Vite SPA with one serverless function (`api/feedback.js`).

- **Build command:** `npm run build`
- **Output directory:** `dist`
- Vercel auto-detects both the Vite frontend and the `/api` function.
  `vercel.json` only adds security headers.

### Feedback form setup (optional)

The feedback form posts to `api/feedback.js`, which creates a GitHub issue.
This needs a token and target repo, set as **environment variables in the
Vercel project settings** (Settings → Environment Variables) — never commit
real values:

- `GITHUB_TOKEN` — a GitHub personal access token (a fine-grained token scoped
  to just the target repo, with **Issues: Read & Write** permission, is
  enough — no broader access needed).
- `GITHUB_REPO` — the target repo as `owner/repo`.
- `FEEDBACK_REPO_PRIVATE` — set to `true` only if that repo is private. If it
  isn't, the submitter's email is never written into the issue body. Also:
  `@mentions` in feedback are neutralized, requests must be JSON, and each IP
  is limited to 5 submissions per hour (best-effort, in memory per instance).

See `.env.example` for the local-dev equivalent (copy to `.env.local`, used by
`vercel dev`). If these aren't set, the form fails gracefully with an error
message rather than crashing.

### Deploying to Netlify instead

Netlify uses a different serverless function convention
(`netlify/functions/*.js` with a different handler signature) — `api/feedback.js`
as written is Vercel-specific. The rest of the app (static Vite build) deploys
to Netlify without changes; only the feedback function would need porting.

## Notes

- PDF parsing uses the bundled `pdfjs-dist` package (the worker is served from
  this site's own origin, with `isEvalSupported: false`) and is lazy-loaded only
  when a PDF is opened. No third-party CDN is involved. Excel support uses the
  official SheetJS build from `cdn.sheetjs.com` (installed through npm, bundled,
  and also lazy-loaded). Fonts are self-hosted via `@fontsource`.
- **Privacy:** all statement parsing and exporting happens in the browser;
  statement files, transactions and PDF passwords are never sent anywhere.
  The site does collect anonymous **page-view analytics** through Vercel
  Analytics (page loads only, never statement contents). The feedback form,
  only when you explicitly submit it, sends your typed message to
  `api/feedback.js` to file a GitHub issue. Your optional email is added to the
  issue only when `FEEDBACK_REPO_PRIVATE=true`.
- `vercel.json` sets a strict Content-Security-Policy and other security
  headers. `npm run preview` applies the same headers locally.
