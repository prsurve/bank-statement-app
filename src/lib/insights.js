import { monthKey, parseMonthKey, prevMonthKey } from "./dates.js";
import { NON_SPEND_CATS, REVERSED_CAT, MOVED_CATS } from "./stats.js";

const addPct = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

function spendByCategory(txns, key, exclude) {
  const out = {};
  for (const t of txns) {
    if (t.type !== "debit" || monthKey(t.date) !== key) continue;
    if (t.category === REVERSED_CAT || MOVED_CATS.includes(t.category) || (exclude && NON_SPEND_CATS.includes(t.category))) continue;
    out[t.category] = (out[t.category] || 0) + t.amount;
  }
  return out;
}

/** Latest fully-covered month vs the month before it (top 5 spending categories by the latest month). */
export function monthOverMonth(txns, { excludeNonSpend = false } = {}) {
  if (!txns.length) return null;
  let from = txns[0].date, to = txns[0].date;
  for (const t of txns) { if (t.date < from) from = t.date; if (t.date > to) to = t.date; }
  const covered = (key) => {
    const { y, m } = parseMonthKey(key);
    return from <= new Date(y, m, 1) && to >= new Date(y, m + 1, 0);
  };
  const keys = [...new Set(txns.map((t) => monthKey(t.date)))].sort();
  const current = [...keys].reverse().find(covered);
  if (!current) return null;
  const previous = prevMonthKey(current);
  if (!keys.includes(previous)) return null;
  const cur = spendByCategory(txns, current, excludeNonSpend);
  const prev = spendByCategory(txns, previous, excludeNonSpend);
  const rows = Object.entries(cur)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, amount]) => ({ category, current: amount, previous: prev[category] || 0, pct: addPct(amount, prev[category] || 0) }));
  const totalCur = Object.values(cur).reduce((s, v) => s + v, 0);
  const totalPrev = Object.values(prev).reduce((s, v) => s + v, 0);
  return { current, previous, previousPartial: !covered(previous), rows, totalCurrent: totalCur, totalPrevious: totalPrev, totalPct: addPct(totalCur, totalPrev) };
}
