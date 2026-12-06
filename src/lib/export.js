import { computeStats } from "./stats.js";
import { monthKey } from "./dates.js";

export function exportRows(txns, locale) {
  return txns.map((t) => ({
    Date: t.date.toLocaleDateString(locale), Description: t.desc, Type: t.type,
    Amount: t.amount, Category: t.category, Merchant: t.merchant,
  }));
}

/* The PDF's built-in Helvetica only covers Latin-1 plus the euro sign, so a symbol like
   the rupee sign would print as garbage. Fall back to the ISO code (e.g. "INR 1,234"). */
const PDF_SAFE_SYMBOL = /^[\x20-\x7E£¥€]+$/;
export function pdfMoney(n, currency, decimals = 0) {
  const body = new Intl.NumberFormat(currency.locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    .format(Math.abs(n)).replace(/[\u00a0\u202f]/g, " ").replace(/\u2212/g, "-");
  const prefix = PDF_SAFE_SYMBOL.test(currency.symbol) ? currency.symbol : currency.code + " ";
  return (n < 0 ? "-" : "") + prefix + body;
}

const CADENCE_LABEL = { weekly: "weekly", monthly: "monthly", yearly: "yearly" };

/** Plain data for the PDF summary page (all strings already formatted). */
export function buildPdfSummary(txns, currency, { excludeNonSpend = false } = {}) {
  const mfmt = (d) => monthKey(d);
  const s = computeStats(txns, (d) => d.toLocaleDateString(currency.locale, { day: "2-digit", month: "short" }), { excludeNonSpend, mfmt });
  if (!s) return null;
  const money = (n, dec = 0) => pdfMoney(n, currency, dec);
  const dateFmt = (d) => d.toLocaleDateString(currency.locale, { day: "2-digit", month: "short", year: "numeric" });
  const spendTotal = s.catData.reduce((sum, c) => sum + c.value, 0) || 1;
  return {
    range: `${dateFmt(s.from)} - ${dateFmt(s.to)}  |  ${s.count} transactions  |  currency: ${currency.code}`,
    totals: [
      { label: "Money in", value: money(s.totalCr, 2) },
      { label: excludeNonSpend ? "Spending (excl. transfers, investments & card bills)" : s.cardBills > 0 ? "Money out (excl. card bills)" : "Money out", value: money(s.totalDr, 2) },
      { label: "Net for period", value: (s.net < 0 ? "-" : "+") + money(Math.abs(s.net), 2) },
    ],
    note: s.excludedDr > 0 ? `Excludes ${money(s.excludedDr, 2)} of ${[excludeNonSpend && "transfers and investments", s.cardBills > 0 && "card bills"].filter(Boolean).join(" and ")} from spending.` : "",
    categories: s.catData.slice(0, 8).map((c) => [c.name, money(c.value, 2), `${((c.value / spendTotal) * 100).toFixed(1)}%`]),
    subscriptions: s.subscriptions.slice(0, 12).map((x) => [
      x.name, CADENCE_LABEL[x.cadence], money(x.typical, 2), dateFmt(x.last), money(x.yearlyCost, 0),
    ]),
  };
}

export async function exportPdf(txns, currency, { excludeNonSpend, filename, india = null }) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape" });
  const summary = buildPdfSummary(txns, currency, { excludeNonSpend });
  const head = { fillColor: [30, 42, 38] };
  let y = 16;
  if (summary) {
    doc.setFontSize(16);
    doc.text("Statement report - summary", 14, y);
    doc.setFontSize(9);
    y += 7;
    doc.text(summary.range, 14, y);
    y += 10;
    doc.setFontSize(9);
    summary.totals.forEach((t, i) => {
      const x = 14 + i * 90;
      doc.setTextColor(110);
      doc.text(t.label, x, y);
      doc.setTextColor(0);
      doc.setFontSize(14);
      doc.text(t.value, x, y + 7);
      doc.setFontSize(9);
    });
    y += 14;
    if (summary.note) { doc.setTextColor(110); doc.text(summary.note, 14, y); doc.setTextColor(0); y += 4; }
    autoTable(doc, {
      startY: y + 2,
      head: [["Top categories", "Amount", "Share"]],
      body: summary.categories,
      styles: { fontSize: 9 }, headStyles: head, columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
      tableWidth: 150, margin: { left: 14 },
    });
    y = doc.lastAutoTable.finalY + 8;
    if (summary.subscriptions.length) {
      autoTable(doc, {
        startY: y,
        head: [["Detected subscriptions", "Cadence", "Typical", "Last charge", "Per year"]],
        body: summary.subscriptions,
        styles: { fontSize: 9 }, headStyles: head, columnStyles: { 2: { halign: "right" }, 4: { halign: "right" } },
        margin: { left: 14 },
      });
    } else {
      doc.setFontSize(9); doc.setTextColor(110);
      doc.text("No recurring subscriptions detected.", 14, y + 2);
      doc.setTextColor(0);
    }
    doc.addPage();
  }
  if (india) {
    // month comparison page, then the FY tax summary (rupee amounts printed with the INR code)
    const c = india.comparison;
    doc.setFontSize(16); doc.text(c.title, 14, 16);
    doc.setFontSize(9); doc.setTextColor(110); if (c.note) doc.text(c.note, 14, 22); doc.setTextColor(0);
    autoTable(doc, { startY: 26, head: [["", ...c.columns, "Change"]], body: c.headline, styles: { fontSize: 9 }, headStyles: head, columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } }, margin: { left: 14 } });
    autoTable(doc, { startY: doc.lastAutoTable.finalY + 6, head: [["Category", ...c.columns, "Change"]], body: c.categories, styles: { fontSize: 9 }, headStyles: head, columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } }, margin: { left: 14 } });
    if (c.insights.length) {
      let y = doc.lastAutoTable.finalY + 10;
      doc.setFontSize(11); doc.text("What changed", 14, y);
      doc.setFontSize(9);
      for (const line of c.insights) { y += 6; doc.text(doc.splitTextToSize("- " + line, 260), 14, y); }
    }
    doc.addPage();
    const x = india.tax;
    doc.setFontSize(16); doc.text(x.title, 14, 16);
    autoTable(doc, { startY: 22, head: [["Head", "Amount", "Detail"]], body: x.rows, styles: { fontSize: 9 }, headStyles: head, columnStyles: { 1: { halign: "right" } }, margin: { left: 14 } });
    doc.setFontSize(9); doc.setTextColor(110); doc.text(x.note, 14, doc.lastAutoTable.finalY + 8); doc.setTextColor(0);
    doc.addPage();
  }
  doc.setFontSize(14);
  doc.text("Transactions", 14, 14);
  const rows = exportRows(txns, currency.locale);
  autoTable(doc, {
    startY: 20,
    head: [["Date", "Description", "Type", `Amount (${currency.code})`, "Category", "Merchant"]],
    body: rows.map((r) => [r.Date, r.Description, r.Type, r.Amount.toFixed(2), r.Category, r.Merchant]),
    styles: { fontSize: 8 },
    headStyles: head,
  });
  doc.save(filename);
}
