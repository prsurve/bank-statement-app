import { readJSON, writeJSON } from "./storage.js";
import { monthKey } from "./dates.js";

export const BUDGETS_KEY = "ledgerlens-budgets";

/* { [category]: monthlyAmount } */
export function loadBudgets(storage) {
  const raw = readJSON(BUDGETS_KEY, {}, storage);
  const out = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw)) if (typeof v === "number" && v > 0 && isFinite(v)) out[k] = v;
  }
  return out;
}
export const saveBudgets = (budgets, storage) => writeJSON(BUDGETS_KEY, budgets, storage);

export function budgetLevel(pct) {
  if (pct > 100) return "over";
  if (pct >= 80) return "warn";
  return "ok";
}

/** Progress against monthly budgets for the latest month present in the data. */
export function budgetProgress(txns, budgets) {
  if (!txns.length) return null;
  let last = txns[0].date;
  for (const t of txns) if (t.date > last) last = t.date;
  const key = monthKey(last);
  const spent = {};
  for (const t of txns) if (t.type === "debit" && monthKey(t.date) === key) spent[t.category] = (spent[t.category] || 0) + t.amount;
  const rows = Object.entries(budgets)
    .map(([category, budget]) => {
      const s = spent[category] || 0;
      const pct = (s / budget) * 100;
      return { category, budget, spent: s, pct, level: budgetLevel(pct) };
    })
    .sort((a, b) => b.pct - a.pct);
  return { monthKey: key, lastDate: last, rows };
}
