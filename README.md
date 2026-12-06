# Ledger Lens

![Ledger Lens: your bank statement, analyzed privately](docs/social-preview.png)

> **Private by design.** Your statement is parsed and analyzed entirely in your browser. Nothing is
> uploaded and nothing is stored on a server, so your transactions never leave your device. The site
> collects anonymous page-view analytics only (Vercel Analytics), never statement contents.
> **[Try it live](https://bank-statement-app.vercel.app)**, or drop in a statement, or click
> "try with sample data" to see it with fake numbers.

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
- **Investments (India):** a structured detector (`src/lib/invest-in.js`) replaces the old
  keyword lists. It knows brokers, MF platforms, intermediaries (ICCL / BSE StAR MF,
  NSCCL, MFU, CAMS, KFintech), every SEBI-registered AMC, and NPS / PPF / SSY / gold /
  FD-RD / bonds / P2P / US stocks. It tells SIPs (NACH mandate to an MF route, or the same
  platform with a similar amount on a similar day in 2+ consecutive months) from broker
  deposits, lumpsum purchases, IPO applications (with refunds linked), dividends,
  redemptions and bounces (with the return charge). The dashboard shows invested /
  returned / net, by type and platform, a SIP calendar (paid, missed, bounced, step-ups,
  stopped), broker cash flow and an IPO tracker. Low-confidence guesses show a "confirm"
  chip that creates a remembered rule. Investment money out is left out of spending and
  investment returns out of income (shown separately), controlled by the same toggles.
- **Credit card bills (India):** a detector (`src/lib/cards-in.js`) is the single source of truth
  for the "Credit Card Bill" category. It recognises payments by netbanking, autopay, CRED, UPI
  apps, BBPS, NEFT/IMPS and Visa/Mastercard direct, names the issuer (25 issuers and their
  co-brands) and the card's last four digits, and never treats a gateway or app name alone, a
  debit card fee, a card POS purchase, a CRED RentPay or a loan EMI as a card bill. Each card gets
  a schedule: monthly payments, usual pay day, missed months, late drift, minimum-due pattern,
  bounces with their return charge, and cards paid from several accounts. Card bills are kept
  out of spending by default (toggle "Count card bills as spending"), shown as their own segment
  of the money-flow bar, and compared with your salary. CRED cashback, issuer refunds and
  loan-on-card disbursals are "card credits", not income. Low-confidence guesses show an "Is this
  a card payment?" chip that creates a remembered rule.
- **Credit card statements (optional):** "+ add credit card statement" reads PDF / CSV / Excel
  card statements (HDFC, ICICI, SBI Card and Axis line formats, plus a generic fallback), tags
  them with the card, and checks each statement's total due against the bank-side payments
  (paid in full / partly paid / not found). "Bank + card spending (deduplicated)" then counts card
  purchases and leaves those cards' bills out.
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

## Adding an investment platform

Platforms are data. To teach the detector a new broker, fund house or product, add one
entry to `REGISTRY` in `src/lib/invest-platforms-in.js`:

```js
broker("acme_sec", "Acme Securities", ["acme securities", "acme broking"]),     // a broker
mfp("fundx", "FundX", ["fundx"]),                                              // an MF platform
amc("zeta_amc", "Zeta Mutual Fund", ["zeta"]),                                 // a fund house
other("acme_gold", "Acme Gold", "gold", ["acme gold"]),                        // NPS / PPF / gold / FD / bonds ...
```

- Aliases become word-boundary regexes (`acme` never matches inside another word, and
  spaces / dots / hyphens between words are allowed). Add custom RegExps through the
  `patterns` argument when a name needs context (for example "kite" or "coin" only count next
  to "zerodha").
- A fund-house brand only counts when followed by a fund-house word ("mutual fund", "mf",
  "amc", "asset management"). "HDFC" alone is a bank.
- Put more specific entries before generic ones (Zerodha Coin before Zerodha). Within the
  same kind the first match wins; AMC beats MF platform beats broker.
- Payment gateways (BillDesk, Razorpay, Cashfree, PayU, Digio) are listed with `gateway: true`
  and only count when a platform also appears in the narration.
- Add a test in `src/lib/__tests__/invest-in.test.js`, and a "must not match" case if the
  new name could appear in ordinary words.

## Adding a card issuer

Issuers are data. Add one line to `ISSUERS` in `src/lib/card-issuers-in.js`:

```js
issuer("acme", "Acme Bank", {
  brand: ["acme"],                       // the name as it appears in narrations
  bank: ["acme bank"],                   // full bank-name phrase (enables low-confidence NEFT/IMPS candidates)
  cardNames: ["acme card", "acme cc"],   // names that are themselves a card-payment marker
  cobrands: ["shopify acme"],            // co-brand cards that map to this issuer
}),
```

UPI handles (`name@acmebank`) and IFSC-like codes are stripped before matching, so they never read as
an issuer. Add a test in `src/lib/__tests__/cards-in.test.js`, including a "must not match" case if
the name is also an everyday word.
