# Ledger Lens

A browser-only bank statement analyzer. Drop in a CSV, Excel, or PDF (including
password-protected) bank statement and get spending/income categorization,
trends, and repeat-payment detection — no server, no upload, everything runs
client-side.

## Features

- Parses CSV, `.xls`/`.xlsx`, and PDF (including password-protected) statements
- Auto-categorizes transactions (spending categories + income sources) with
  manual override per row
- Money flow, spending breakdown, income breakdown, daily activity, balance
  trend, repeat-payment detection, top merchants, investment breakdown
- Search/filter/sort the transaction table
- Export to CSV, Excel, or PDF — either the full statement or just the
  currently filtered rows

## Development

```bash
npm install
npm run dev      # start dev server
npm run build    # production build to dist/
npm run preview  # preview the production build locally
npm run lint     # oxlint
```

## Deploying (Vercel / Netlify)

This is a static Vite SPA — no environment variables or backend needed.

- **Build command:** `npm run build`
- **Output directory:** `dist`

Both platforms auto-detect this via the Vite framework preset; no extra config
file is required.

## Notes

- PDF parsing loads `pdf.js` from a CDN (`cdnjs.cloudflare.com`) at runtime —
  the deployed site needs outbound access to that host for PDF uploads to
  work. CSV/Excel parsing has no such dependency.
- All parsing (CSV/Excel/PDF) and exporting happens in the browser; statement
  files and PDF passwords are never sent anywhere.
