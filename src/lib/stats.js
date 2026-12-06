import { investKind } from "./categories.js";
import { dateKey, monthKey } from "./dates.js";
import { detectSubscriptions } from "./subscriptions.js";

/** Categories that move money around rather than spend it (card bills are paid for the purchases already counted). */
export const NON_SPEND_CATS = ["Transfers", "Investments", "Credit Card Bill"];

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
export function computeStats(txns, dfmt, { excludeNonSpend = false, mfmt = (d) => monthKey(d) } = {}) {
  if (!txns || !txns.length) return null;
    const credits = txns.filter((t) => t.type === "credit");
    const debits = txns.filter((t) => t.type === "debit");
    const totalCr = credits.reduce((s, t) => s + t.amount, 0);
    const grossDr = debits.reduce((s, t) => s + t.amount, 0);
    // "spending" optionally leaves out transfers and investments, which aren't money spent
    const spendDebits = excludeNonSpend ? debits.filter((t) => !NON_SPEND_CATS.includes(t.category)) : debits;
    const totalDr = spendDebits.reduce((s, t) => s + t.amount, 0);

    const byCat = {};
    spendDebits.forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
    const catData = Object.entries(byCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

    const byCreditCat = {};
    credits.forEach((t) => { byCreditCat[t.category] = (byCreditCat[t.category] || 0) + t.amount; });
    const creditData = Object.entries(byCreditCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

    const balanceSeries = txns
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

    const investTxns = debits.filter((t) => t.category === "Investments");
    let invest = null;
    if (investTxns.length) {
      const byKind = {};
      const byName = {};
      investTxns.forEach((t) => {
        const kind = investKind(t.desc);
        byKind[kind] = (byKind[kind] || 0) + t.amount;
        const name = t.merchant;
        byName[name] = byName[name] || { name, total: 0, count: 0, kind };
        byName[name].total += t.amount; byName[name].count++;
      });
      invest = {
        total: investTxns.reduce((s, t) => s + t.amount, 0),
        count: investTxns.length,
        byKind: Object.entries(byKind).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
        byName: Object.values(byName).sort((a, b) => b.total - a.total),
      };
    }

    return { totalCr, totalDr, grossDr, excludedDr: grossDr - totalDr, net: totalCr - totalDr, monthData, subscriptions, catData, creditData, balanceSeries, repeatPayments, dayData, topMerch, biggest, avgDaily, from, to, count: txns.length, drCount: debits.length, crCount: credits.length, invest };
}
