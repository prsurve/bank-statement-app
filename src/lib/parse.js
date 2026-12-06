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
  type: ["type","dr/cr","cr/dr","dr / cr","cr / dr","debit/credit","credit/debit","debit / credit","credit / debit","dr cr","cr dr","transaction type","txn type"],
  balance: ["balance","closing balance","available balance","running balance"],
};
export const norm = (s) => String(s || "").toLowerCase().replace(/[.\s_]+/g, " ").trim();
// Short headers ("dr", "cr", "amt") must match exactly; longer ones may have a suffix ("Withdrawal Amt (INR)").
export const matchHeader = (cell, list) => {
  const n = norm(cell);
  return list.some((h) => n === h || (h.length > 3 && n.startsWith(h)));
};

/* ---------- Dr/Cr column values ---------- */
export function classifyType(v) {
  const s = String(v ?? "");
  if (/^\s*(dr|debit|d|withdrawal|w)\b/i.test(s)) return "debit";
  if (/^\s*(cr|credit|c|deposit)\b/i.test(s)) return "credit";
  return null;
}

/* ---------- numbers ---------- */
export function toNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  let s = String(v).replace(/(?:US|A|C|AU|CA|NZ|HK|S)?\$|[₹€£¥\s'’]/g, "").replace(/(cr|dr)\.?$/i, "");
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith("-")) { neg = true; s = s.slice(1); }
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  if (lastDot !== -1 && lastComma !== -1) {
    // both present: whichever comes last is the decimal separator
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    s = s.split(thou).join("");
    if (dec === ",") s = s.replace(",", ".");
  } else if (lastComma !== -1) {
    const commas = s.split(",").length - 1;
    // a lone comma followed by exactly two digits is a decimal comma ("12,50")
    if (commas === 1 && /,\d{2}$/.test(s)) s = s.replace(",", ".");
    else s = s.split(",").join("");
  } else if (s.split(".").length > 2) {
    s = s.split(".").join(""); // "1.234.567" -> thousands separators
  }
  const n = parseFloat(s);
  if (isNaN(n)) return null;
  return neg ? -n : n;
}

/* ---------- dates ---------- */
export const MONTHS = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
const NUMERIC_DATE = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/;

const browserLocale = () => (typeof navigator !== "undefined" && navigator.language) || "en-US";

/* Scan the whole date column: a first part > 12 proves dd/mm, a second part > 12
   proves mm/dd. If nothing proves it, fall back to the locale (en-US -> mdy). */
export function detectDateOrder(values, locale = browserLocale()) {
  let dmy = 0, mdy = 0;
  for (const v of values) {
    if (typeof v !== "string") continue;
    const m = v.trim().match(NUMERIC_DATE);
    if (!m) continue;
    if (+m[1] > 12) dmy++;
    if (+m[2] > 12) mdy++;
  }
  if (dmy && !mdy) return "dmy";
  if (mdy && !dmy) return "mdy";
  return /^en-us\b/i.test(locale) ? "mdy" : "dmy";
}

// Build a local date and reject values JS would silently roll over (31 Feb, month 13).
function makeDate(y, mo, d) {
  const date = new Date(y, mo, d);
  return date.getFullYear() === y && date.getMonth() === mo && date.getDate() === d ? date : null;
}

export function parseDate(v, order = "dmy") {
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (typeof v === "number") { // excel serial day; local constructor so it can't shift across timezones
    if (!isFinite(v)) return null;
    const d = new Date(1899, 11, 30 + Math.floor(v));
    return isNaN(d) ? null : d;
  }
  const s = String(v || "").trim();
  let m = s.match(NUMERIC_DATE);
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    const [a, b] = [+m[1], +m[2]];
    return order === "mdy" ? makeDate(y, a - 1, b) : makeDate(y, b - 1, a);
  }
  m = s.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})/); // yyyy-mm-dd
  if (m) return makeDate(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[\s-]([a-zA-Z]{3})[a-zA-Z]*[\s\-,]+(\d{2,4})/); // 02 Jan 2026
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    const mo = MONTHS[m[2].toLowerCase()];
    if (mo !== undefined) return makeDate(y, mo, +m[1]);
  }
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

export function buildTxns(rows, { locale } = {}) {
  // find header row within first 30 rows
  let hi = -1, map = {};
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const r = rows[i] || [];
    const m = {};
    r.forEach((cell, ci) => {
      if (m.type === undefined && matchHeader(cell, H.type)) m.type = ci; // before debit/credit so "Dr/Cr" isn't read as a debit column
      else if (m.date === undefined && matchHeader(cell, H.date)) m.date = ci;
      else if (m.desc === undefined && matchHeader(cell, H.desc)) m.desc = ci;
      else if (m.debit === undefined && matchHeader(cell, H.debit)) m.debit = ci;
      else if (m.credit === undefined && matchHeader(cell, H.credit)) m.credit = ci;
      else if (m.amount === undefined && matchHeader(cell, H.amount)) m.amount = ci;
      else if (m.balance === undefined && matchHeader(cell, H.balance)) m.balance = ci;
    });
    const ok = m.date !== undefined && m.desc !== undefined && (m.debit !== undefined || m.credit !== undefined || m.amount !== undefined);
    if (ok) { hi = i; map = m; break; }
  }
  if (hi === -1) return { error: "Couldn't find the header row. Make sure the file has columns like Date, Description/Narration and Debit/Credit (or Amount)." };

  const order = detectDateOrder(rows.slice(hi + 1).map((r) => (r || [])[map.date]), locale);
  const txns = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const date = parseDate(r[map.date], order);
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
      const kind = map.type !== undefined ? classifyType(r[map.type]) : null;
      isDr = kind ? kind === "debit" : amt < 0; // unknown/missing type falls back to the sign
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
