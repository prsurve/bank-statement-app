import { parseUpi } from "./upi-in.js";
import { normalizeMerchant } from "./merchant.js";
import { monthKey, dateKey } from "./dates.js";
import { INSURANCE_RE, isBounce } from "./india.js";

/* The list of things that leave your account without you acting: UPI AutoPay mandates, NACH / ACH debits (SIPs,
   EMIs, insurance, broker mandates), ECS and standing instructions. One row per payee, because a statement
   shows the debit but not the mandate. Pure functions. */

const RAILS = [
  ["UPI AutoPay", (d, u) => !!u && u.autopay],
  ["NACH / ACH", (d) => /(?:^|[^a-z])(?:nach|ach)[\s._-]*d(?![a-z])|(?:^|[^a-z])(?:nach|ach)[\s._-]*(?:dr|debit)|(?:^|[^a-z])ach(?![a-z])/i.test(d)],
  ["ECS", (d) => /(?:^|[^a-z])ecs(?![a-z])/i.test(d)],
  ["Standing instruction", (d) => /(?:^|[^a-z])si[\s._-]*(?:dr|debit)?-|standing\s*instruction|(?:^|[^a-z])si(?![a-z])\s*\d/i.test(d)],
  ["Mandate", (d) => /(?:^|[^a-z])(?:e-?mandate|enach|mandate)(?![a-z])/i.test(d)],
];
export const railOf = (t) => {
  const d = String(t.desc || "");
  const u = parseUpi(d);
  for (const [name, test] of RAILS) if (test(d, u)) return name;
  return null;
};

function kindOf(t, cls) {
  if (cls && cls.type === "sip") return "SIP";
  if (cls && cls.type === "broker_mandate") return "Broker mandate (possible SIP)";
  if (t.category === "Credit Card Bill") return "Card bill";
  if (t.category === "EMI & Loans") return "EMI";
  if (INSURANCE_RE.test(String(t.desc || "").toLowerCase())) return "Insurance";
  if (t.category === "Entertainment" || t.category === "Bills & Utilities") return "Subscription / bill";
  return "Other auto-debit";
}

/** classes: the Map from classifyAll (optional); returns the auto-debits grouped by payee, biggest first. */
export function detectAutoDebits(txns, classes = new Map()) {
  const groups = new Map();
  for (const t of txns) {
    if (t.type !== "debit" || t.category === "Reversed" || isBounce(t.desc)) continue;
    const rail = railOf(t);
    if (!rail) continue;
    const key = normalizeMerchant(t.merchant) || "unknown";
    if (!groups.has(key)) groups.set(key, { key, name: t.merchant, rails: new Set(), kinds: new Map(), rows: [] });
    const g = groups.get(key);
    g.rails.add(rail);
    const k = kindOf(t, classes.get(t));
    g.kinds.set(k, (g.kinds.get(k) || 0) + 1);
    g.rows.push(t);
  }
  const out = [];
  for (const g of groups.values()) {
    const dates = [...new Set(g.rows.map((t) => dateKey(t.date)))].sort();
    const months = new Set(g.rows.map((t) => monthKey(t.date)));
    const total = g.rows.reduce((s, t) => s + t.amount, 0);
    const amounts = [...new Set(g.rows.map((t) => t.amount))].sort((a, b) => a - b);
    out.push({
      key: g.key, name: g.name, rail: [...g.rails].join(" · "),
      kind: [...g.kinds.entries()].sort((a, b) => b[1] - a[1])[0][0],
      count: g.rows.length, days: dates.length, months: months.size, total, amounts,
      perMonth: total / months.size,
      firstDate: g.rows[0].date, lastDate: g.rows[g.rows.length - 1].date,
      // one month of data can show that a mandate fired, not how often
      cadence: months.size >= 2 ? "recurring" : "seen in one month",
      txns: g.rows,
    });
  }
  return out.sort((a, b) => b.total - a.total);
}

export function summarizeAutoDebits(list) {
  return { payees: list.length, debits: list.reduce((s, g) => s + g.count, 0), total: list.reduce((s, g) => s + g.total, 0) };
}
