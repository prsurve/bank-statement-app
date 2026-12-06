import { groupByMonth, groupByFY, defaultMonthPair, compareMonths, monthMatrix, taxSummary, formatTta, analyzeSalary, TAX_NOTE, LIMIT_80C } from "./compare-in.js";

/* Export helpers for the India month comparison. Pure data builders; the file writing lives in App/export. */

const INR_GROUPED = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
/** Excel number format with Indian lakh/crore grouping. */
export const INDIAN_EXCEL_FORMAT = "[>=10000000]##\\,##\\,##\\,##0;[>=100000]##\\,##\\,##0;##,##0";

/** Categories as rows, months as columns, plus in / spending / net rows. */
export function matrixRows(txns, { excludeCardBills = true, excludeInvestments = true, alignSalary = true, numeric = false } = {}) {
  const m = monthMatrix(txns, { excludeCardBills, excludeInvestments, alignSalary });
  const cell = (n) => (numeric ? Math.round(n) : (n < 0 ? "-" : "") + INR_GROUPED.format(Math.abs(Math.round(n))));
  const head = ["Category", ...m.months.map((x) => x.label + (x.festive.length ? ` (${x.festive.join("/")})` : "") + (x.isPartial ? " (partial)" : "")), "Total"];
  const rows = m.rows.map((r) => [r.category, ...r.values.map(cell), cell(r.total)]);
  const tot = (arr) => arr.reduce((s, v) => s + v, 0);
  rows.push(
    ["Money in", ...m.in.map(cell), cell(tot(m.in))],
    [excludeCardBills ? "Spending (excl. card bills)" : "Spending", ...m.out.map(cell), cell(tot(m.out))],
    ["Net", ...m.net.map(cell), cell(tot(m.net))],
  );
  return [head, ...rows];
}

/** An .xlsx workbook (XLSX = the lazily imported SheetJS module) with Indian number formatting on the numbers. */
export function matrixWorkbook(XLSX, txns, opts) {
  const aoa = matrixRows(txns, { ...opts, numeric: true });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = 1; r < aoa.length; r++) for (let c = 1; c < aoa[r].length; c++) {
    const ref = XLSX.utils.encode_cell({ r, c });
    if (ws[ref]) ws[ref].z = INDIAN_EXCEL_FORMAT;
  }
  ws["!cols"] = [{ wch: 28 }, ...aoa[0].slice(1).map(() => ({ wch: 16 }))];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Months");
  return wb;
}

/* ---------- PDF pages (the PDF font can't print the rupee sign, so amounts use the "INR" code) ---------- */
const inr = (n) => (n < 0 ? "-" : "") + "INR " + INR_GROUPED.format(Math.abs(Math.round(n)));
const pct = (c) => (c.isNew ? "new" : `${c.pct >= 0 ? "+" : ""}${c.pct.toFixed(0)}%`);
// the PDF font only prints plain ASCII; arrows and the rupee sign in insight text need translating
const ascii = (s) => s.replace(/•/g, "x").replace(/₹/g, "INR ").replace(/→/g, "->").replace(/−/g, "-").replace(/INR\s+INR/g, "INR");

export function buildIndiaPdfData(txns, { excludeCardBills = true, excludeInvestments = true, alignSalary = true, homeLoanPrincipal = 0 } = {}) {
  const months = groupByMonth(txns);
  if (months.length < 2) return null;
  const [a, b] = defaultMonthPair(months);
  const salary = analyzeSalary(txns, { align: alignSalary });
  const r = compareMonths(a, b, { all: txns, excludeCardBills, excludeInvestments, alignSalary, salary });
  const t = r.totals;
  const fy = groupByFY(txns).pop();
  const tax = taxSummary(txns, fy.startYear, { homeLoanPrincipal });
  return {
    comparison: {
      title: `Month comparison: ${a.label} vs ${b.label}`,
      note: [excludeCardBills && "Credit card bill payments", excludeInvestments && "Investments (and investment returns)"].filter(Boolean).join(" and ") + (excludeCardBills || excludeInvestments ? " are left out of spending and income." : ""),
      headline: [
        ["Money in", inr(t.in.a), inr(t.in.b), pct(t.in)],
        ["Spending", inr(t.out.a), inr(t.out.b), pct(t.out)],
        ["Net", inr(t.net.a), inr(t.net.b), inr(t.net.delta)],
        ["Savings rate", t.savingsRate.a === null ? "-" : t.savingsRate.a.toFixed(0) + "%", t.savingsRate.b === null ? "-" : t.savingsRate.b.toFixed(0) + "%", t.savingsRate.delta === null ? "-" : `${t.savingsRate.delta >= 0 ? "+" : ""}${t.savingsRate.delta.toFixed(0)} pts`],
        ["Transactions", String(t.count.a), String(t.count.b), pct(t.count)],
      ],
      categories: r.categories.slice(0, 8).map((c) => [c.name, inr(c.a), inr(c.b), pct(c)]),
      insights: r.insights.map((i) => ascii(i.text)),
      columns: [a.label, b.label],
    },
    tax: {
      title: `Tax summary: ${tax.fy} (old regime)`,
      rows: [
        ["80C so far", inr(tax.c80.total), `of ${inr(LIMIT_80C)} (${tax.c80.pct.toFixed(0)}%): ELSS ${inr(tax.c80.elss.total)}, PPF ${inr(tax.c80.ppf.total)}, life insurance ${inr(tax.c80.life.total)}, home loan principal ${inr(tax.c80.homeLoan.total)}`],
        ["80D health insurance", inr(tax.d80.total), ""],
        ["Rent paid (HRA)", inr(tax.rent.total), ""],
        ["Savings interest (80TTA)", inr(tax.tta.earned), ascii(formatTta(tax.tta))],
      ],
      note: TAX_NOTE,
    },
  };
}
