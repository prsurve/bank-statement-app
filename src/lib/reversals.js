import { dayDiff } from "./dates.js";
import { normalizeMerchant, UNKNOWN_MERCHANT } from "./merchant.js";
import { parseUpi } from "./upi-in.js";

/* Pairing a debit with the credit that undid it, so a failed payment and its refund cancel out
   instead of showing up as spending plus income. Pure functions.

   Evidence, strongest first:
     1. the same UPI / bank reference (RRN) on both rows (a return carries the original reference)
     2. the same amount, the credit within a few days after the debit, and either the same counterparty or a
        return word (reversal, refund, failed, returned...) in the credit
   Every pair is reported with the evidence ("ref" or "amount + date") so the UI can say why. Nothing is deleted. */

export const REVERSED = "Reversed";

const RRN = /\b(\d{9,16})\b/g;
const REVERSAL_WORD = /(?:^|[^a-z])(?:reversal|reversed|rev|refund(?:ed)?|returned?|rtn|failed|unsuccessful|declined|chargeback|credit back|auto[\s-]*reversal)(?![a-z])/i;
const SAME = 0.01;
const WINDOW_DAYS = 3; // amount + date fallback
const REF_WINDOW_DAYS = 30; // a shared reference can be matched further apart
const PASS_MIN = 1000; // smaller equal-amount coincidences are far too common to pair

// PDF parsing strips long reference numbers out of the narration but keeps them in t.refs; CSV rows still carry them in the text
const refsOf = (t) => new Set(t.refs && t.refs.length ? t.refs : [...String(t.desc || "").matchAll(RRN)].map((m) => m[1]));
// a "Ref 123" that every row prints for itself would pair unrelated rows, so only references seen on exactly one debit and one credit count
function refIndex(txns) {
  const idx = new Map();
  for (const t of txns) for (const r of refsOf(t)) { if (!idx.has(r)) idx.set(r, []); idx.get(r).push(t); }
  return idx;
}

/**
 * Find reversal pairs. `isCandidate(debit)` limits which debits are considered (default: all).
 * Returns [{ debit, credit, by: "ref" | "amount + date" }].
 */
export function pairReversals(txns, { isCandidate = () => true, passThrough = true } = {}) {
  const pairs = [];
  const used = new Set();
  const debits = txns.filter((t) => t.type === "debit" && isCandidate(t));
  const credits = txns.filter((t) => t.type === "credit");

  // 1. shared reference
  const idx = refIndex(txns);
  for (const d of debits) {
    for (const r of refsOf(d)) {
      const group = idx.get(r) || [];
      if (group.length !== 2) continue; // a number printed on many rows (an account number) is not evidence
      const c = group.find((x) => x.type === "credit" && !used.has(x) && Math.abs(x.amount - d.amount) <= SAME && dayDiff(d.date, x.date) >= 0 && dayDiff(d.date, x.date) <= REF_WINDOW_DAYS);
      if (c && !used.has(d)) { pairs.push({ debit: d, credit: c, by: "ref" }); used.add(d); used.add(c); }
    }
  }
  // 2. amount + date, only with a same-counterparty or return-word signal
  for (const d of debits) {
    if (used.has(d)) continue;
    const dm = d.merchant === UNKNOWN_MERCHANT ? "" : normalizeMerchant(d.merchant); // two unnamed payees are not the same counterparty
    const c = credits
      .filter((x) => !used.has(x) && Math.abs(x.amount - d.amount) <= SAME && dayDiff(d.date, x.date) >= 0 && dayDiff(d.date, x.date) <= WINDOW_DAYS && (REVERSAL_WORD.test(x.desc) || (dm && normalizeMerchant(x.merchant) === dm)))
      .sort((a, b) => dayDiff(d.date, a.date) - dayDiff(d.date, b.date))[0];
    if (c) { pairs.push({ debit: d, credit: c, by: "amount + date" }); used.add(d); used.add(c); }
  }
  // 3. pass-through: a person sends you money and the same amount goes to a business the same day (you paid on their behalf).
  //    Only when it is unambiguous: one candidate on each side, exact amount, UPI person in, UPI business out.
  if (passThrough) {
    const kindOf = (t) => (parseUpi(t.desc) || {}).kind;
    const ins = credits.filter((c) => !used.has(c) && c.amount >= PASS_MIN && kindOf(c) === "person");
    const outs = debits.filter((d) => !used.has(d) && d.amount >= PASS_MIN && kindOf(d) === "merchant");
    for (const c of ins) {
      const m = outs.filter((d) => !used.has(d) && Math.abs(d.amount - c.amount) <= SAME && d.date.getTime() === c.date.getTime());
      const rivals = ins.filter((x) => !used.has(x) && Math.abs(x.amount - c.amount) <= SAME && x.date.getTime() === c.date.getTime());
      if (m.length === 1 && rivals.length === 1) { pairs.push({ debit: m[0], credit: c, by: "pass-through" }); used.add(m[0]); used.add(c); }
    }
  }
  return pairs;
}

/** Mark every pair: both rows get category "Reversed" and point at each other. Returns new objects only where something changed. */
export function applyReversals(txns, opts) {
  const pairs = pairReversals(txns, opts);
  if (!pairs.length) return txns;
  const link = new Map();
  for (const p of pairs) { link.set(p.debit, { with: p.credit.id, by: p.by }); link.set(p.credit, { with: p.debit.id, by: p.by }); }
  return txns.map((t) => (link.has(t) ? { ...t, category: REVERSED, reversedWith: link.get(t).with, reversedBy: link.get(t).by } : t));
}
