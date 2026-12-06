import { categorize } from "./categories.js";
import { detectCurrency } from "./currency.js";

/* ---------- merchant name guess (for UPI-style narrations) ---------- */
export function merchantOf(desc) {
  if (!desc) return "Unknown";
  const parts = desc.split(/[\/|@\-]+/).map((s) => s.trim()).filter(Boolean);
  const junk = /^(upi|imps|neft|rtgs|mmt|p2p|p2m|cr|dr|payment|pay|to|from|ref|txn|utr|okaxis|okhdfcbank|oksbi|okicici|ybl|paytm|apl|axl|ibl|ach|wire|swift|sepa|eft|zelle|venmo|paypal|cashapp)$/i;
  let best = "";
  for (const p of parts) {
    const clean = p.replace(/[0-9]/g, "").trim();
    if (clean.length > best.length && !junk.test(clean) && /[a-zA-Z]{3,}/.test(clean)) best = clean;
  }
  return (best || desc).slice(0, 28);
}

/* ---------- parsing helpers ---------- */
export const H = {
  date: ["date","txn date","transaction date","value date","tran date","post date","posting date","value dt","txn dt"],
  desc: ["description","narration","particulars","details","remarks","transaction details","transaction remarks","narrative","payee","memo"],
  debit: ["debit","withdrawal","withdrawal amt","withdrawal amount","debit amount","dr amount","dr","withdrawals","paid out","money out"],
  credit: ["credit","deposit","deposit amt","deposit amount","credit amount","cr amount","cr","deposits","paid in","money in"],
  amount: ["amount","transaction amount","amount (inr)","amt"],
  type: ["type","dr/cr","cr/dr","transaction type","dr / cr"],
  balance: ["balance","closing balance","available balance","running balance"],
};
export const norm = (s) => String(s || "").toLowerCase().replace(/[.\s_]+/g, " ").trim();
export const matchHeader = (cell, list) => { const n = norm(cell); return list.some((h) => n === h || n.startsWith(h)); };
export function toNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  let s = String(v).replace(/[₹$€£¥,\s]/g, "").replace(/(cr|dr)\.?$/i, "");
  if (/^\(.*\)$/.test(s)) s = "-" + s.slice(1, -1);
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

export const MONTHS = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
export function parseDate(v) {
  if (v instanceof Date && !isNaN(v)) return v;
  if (typeof v === "number") { // excel serial
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return isNaN(d) ? null : d;
  }
  const s = String(v || "").trim();
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/); // dd/mm/yyyy
  if (m) { let y = +m[3]; if (y < 100) y += 2000; const d = new Date(y, +m[2] - 1, +m[1]); return isNaN(d) ? null : d; }
  m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/); // yyyy-mm-dd
  if (m) { const d = new Date(+m[1], +m[2] - 1, +m[3]); return isNaN(d) ? null : d; }
  m = s.match(/^(\d{1,2})[\s\-]([a-zA-Z]{3})[a-zA-Z]*[\s\-,]+(\d{2,4})/); // 02 Jan 2026
  if (m) { let y = +m[3]; if (y < 100) y += 2000; const mo = MONTHS[m[2].toLowerCase()]; if (mo !== undefined) { const d = new Date(y, mo, +m[1]); return isNaN(d) ? null : d; } }
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

export function buildTxns(rows) {
  // find header row within first 30 rows
  let hi = -1, map = {};
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const r = rows[i] || [];
    const m = {};
    r.forEach((cell, ci) => {
      if (m.date === undefined && matchHeader(cell, H.date)) m.date = ci;
      else if (m.desc === undefined && matchHeader(cell, H.desc)) m.desc = ci;
      else if (m.debit === undefined && matchHeader(cell, H.debit)) m.debit = ci;
      else if (m.credit === undefined && matchHeader(cell, H.credit)) m.credit = ci;
      else if (m.amount === undefined && matchHeader(cell, H.amount)) m.amount = ci;
      else if (m.type === undefined && matchHeader(cell, H.type)) m.type = ci;
      else if (m.balance === undefined && matchHeader(cell, H.balance)) m.balance = ci;
    });
    const ok = m.date !== undefined && m.desc !== undefined && (m.debit !== undefined || m.credit !== undefined || m.amount !== undefined);
    if (ok) { hi = i; map = m; break; }
  }
  if (hi === -1) return { error: "Couldn't find the header row. Make sure the file has columns like Date, Description/Narration and Debit/Credit (or Amount)." };

  const txns = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const date = parseDate(r[map.date]);
    const desc = String(r[map.desc] ?? "").trim();
    if (!date || !desc) continue;
    let debit = null, credit = null;
    if (map.debit !== undefined || map.credit !== undefined) {
      debit = map.debit !== undefined ? toNumber(r[map.debit]) : null;
      credit = map.credit !== undefined ? toNumber(r[map.credit]) : null;
    } else if (map.amount !== undefined) {
      const amt = toNumber(r[map.amount]);
      if (amt === null) continue;
      let isDr;
      if (map.type !== undefined) isDr = /d/i.test(String(r[map.type]));
      else isDr = amt < 0;
      if (isDr) debit = Math.abs(amt); else credit = Math.abs(amt);
    }
    if (!debit && !credit) continue;
    const isCredit = !!credit && !debit;
    txns.push({
      id: txns.length,
      date, desc,
      amount: isCredit ? credit : debit,
      type: isCredit ? "credit" : "debit",
      category: categorize(desc, isCredit),
      merchant: merchantOf(desc),
      balance: map.balance !== undefined ? toNumber(r[map.balance]) : null,
    });
  }
  if (!txns.length) return { error: "Found the headers but no readable transaction rows. Check that the file isn't password-protected or empty." };
  txns.sort((a, b) => a.date - b.date);
  const sample = rows.slice(0, 25).map((r) => (r || []).join(" ")).join(" ");
  return { txns, currency: detectCurrency(sample) };
}
