import { dateKey, monthKey } from "./dates.js";
import { detectSubscriptions } from "./subscriptions.js";

/** Categories that move money around rather than spend it. Card bills are handled separately: they pay for
    purchases that are counted when they happen, so they are shown as their own segment and left out of spending by default. */
export const NON_SPEND_CATS = ["Transfers", "Investments", "Foreign remittance (LRS)", "TCS (claimable)"];
export const CARD_BILL_CAT = "Credit Card Bill";
export const MOVED_CATS = ["Moved between your accounts/wallets"]; // your own money between your accounts and wallets: neither spent nor earned
export const REVERSED_CAT = "Reversed"; // a debit and the credit that undid it: neither is spending or income

/* ---------- repeat-payment detection (same merchant, similar amount, 2+ times) ---------- */
export function findRepeatPayments(debits) {
  const groups = {};
  debits.forEach((t) => {
    const bucket = Math.round(t.amount / 10) * 10; // tolerate small fee/rounding drift
    const key = t.merchant.toLowerCase() + "|" + bucket;
    (groups[key] = groups[key] || []).push(t);
  });
  return Object.values(groups)
    .filter((g) => g.length >= 2)
    .map((g) => ({
      name: g[0].merchant,
      category: g[0].category,
      count: g.length,
      total: g.reduce((s, t) => s + t.amount, 0),
      avg: g.reduce((s, t) => s + t.amount, 0) / g.length,
      lastDate: g.reduce((a, t) => (t.date > a ? t.date : a), g[0].date),
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);
}

/* Pure aggregate computation for the dashboard. dfmt formats a Date for chart axes. */
export function computeStats(txns, dfmt, { excludeNonSpend = false, countCardBills = false, mfmt = (d) => monthKey(d) } = {}) {
  if (!txns || !txns.length) return null;
  const everyRow = txns;
  const moved = { out: 0, in: 0 };
  for (const t of txns) if (MOVED_CATS.includes(t.category)) moved[t.type === "debit" ? "out" : "in"] += t.amount;
  txns = txns.filter((t) => t.category !== REVERSED_CAT && !MOVED_CATS.includes(t.category));
  if (!txns.length) return null;
    const credits = txns.filter((t) => t.type === "credit");
    const debits = txns.filter((t) => t.type === "debit");
    const grossCr = credits.reduce((s, t) => s + t.amount, 0);
    // investment returns (redemptions, broker payouts, dividends, refunds) are your own money coming back, not income
    const returnsCr = credits.filter((t) => t.category === "Investment Returns").reduce((s, t) => s + t.amount, 0);
    // CRED cashback, issuer refunds and loan-on-card disbursals are card money, not income
    const cardCr = credits.filter((t) => t.category === "Card Credits").reduce((s, t) => s + t.amount, 0);
    const totalCr = excludeNonSpend ? grossCr - returnsCr - cardCr : grossCr;
    const grossDr = debits.reduce((s, t) => s + t.amount, 0);
    // "spending" optionally leaves out transfers and investments, which aren't money spent
    const cardBills = debits.filter((t) => t.category === CARD_BILL_CAT).reduce((s, t) => s + t.amount, 0);
    const spendDebits = debits.filter((t) => !(excludeNonSpend && NON_SPEND_CATS.includes(t.category)) && (countCardBills || t.category !== CARD_BILL_CAT));
    const totalDr = spendDebits.reduce((s, t) => s + t.amount, 0);

    const byCat = {};
    spendDebits.forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
    const catData = Object.entries(byCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

    const byCreditCat = {};
    (excludeNonSpend ? credits.filter((t) => t.category !== "Investment Returns" && t.category !== "Card Credits") : credits).forEach((t) => { byCreditCat[t.category] = (byCreditCat[t.category] || 0) + t.amount; });
    const creditData = Object.entries(byCreditCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

    const balanceSeries = everyRow
      .filter((t) => t.balance !== null && t.balance !== undefined)
      .map((t) => ({ day: dfmt(t.date), key: dateKey(t.date), balance: t.balance }));

    const repeatPayments = findRepeatPayments(debits);
    const subscriptions = detectSubscriptions(txns);

    const byDay = {};
    txns.forEach((t) => {
      const k = dateKey(t.date);
      byDay[k] = byDay[k] || { day: dfmt(t.date), key: k, debit: 0, credit: 0 };
      byDay[k][t.type] += t.amount;
    });
    const dayData = Object.values(byDay).sort((a, b) => (a.key < b.key ? -1 : 1));

    const byMonth = {};
    txns.forEach((t) => {
      const k = monthKey(t.date);
      byMonth[k] = byMonth[k] || { key: k, label: mfmt(t.date), debit: 0, credit: 0 };
      byMonth[k][t.type] += t.amount;
    });
    const monthData = Object.values(byMonth).sort((a, b) => (a.key < b.key ? -1 : 1));

    const byMerch = {};
    debits.forEach((t) => {
      byMerch[t.merchant] = byMerch[t.merchant] || { name: t.merchant, total: 0, count: 0, category: t.category };
      byMerch[t.merchant].total += t.amount; byMerch[t.merchant].count++;
    });
    const topMerch = Object.values(byMerch).sort((a, b) => b.total - a.total).slice(0, 8);

    const biggest = debits.slice().sort((a, b) => b.amount - a.amount)[0];
    const avgDaily = totalDr / Math.max(dayData.length, 1);
    const from = txns[0].date, to = txns[txns.length - 1].date;

    return { moved, totalCr, grossCr, returnsCr, cardCr, cardBills, directDr: grossDr - cardBills, totalDr, grossDr, excludedDr: grossDr - totalDr, net: totalCr - totalDr, monthData, subscriptions, catData, creditData, balanceSeries, repeatPayments, dayData, topMerch, biggest, avgDaily, from, to, count: txns.length, drCount: debits.length, crCount: credits.length };
}
