import { matchIssuer, extractLast4, analyzeCards } from "./cards-in.js";
import { parseDate, detectDateOrder, toNumber, merchantOf } from "./parse.js";
import { categorize } from "./categories.js";
import { dayDiff, monthKey } from "./dates.js";

/* Optional credit card statement import. Pure functions over text lines, so the same code serves PDF text,
   CSV rows and tests. Formats: HDFC, ICICI, SBI Card and Axis style lines, with a tolerant generic fallback. */

const AMT = "(-?[\\d,]+\\.\\d{2})";
const SUFFIX = "(?:\\s*(Cr|CR|cr|Dr|DR|dr|C|D|CREDIT|DEBIT))?";
const DATE_NUM = "(\\d{1,2}[/\\-.]\\d{1,2}[/\\-.]\\d{2,4})";
const DATE_TXT = "(\\d{1,2}[\\s-][A-Za-z]{3}[A-Za-z]*[\\s-,]*\\d{2,4})";
const TIME = "(?:\\s*[|,]?\\s*\\d{1,2}:\\d{2}(?::\\d{2})?)?";
const LINE_RES = [
  new RegExp(`^\\s*${DATE_NUM}${TIME}\\s+(.+?)\\s+${AMT}${SUFFIX}\\s*(?:\\(?(Cr|CR)\\)?)?\\s*$`),   // 12/09/2026 | 10:15 SWIGGY 450.00 Dr
  new RegExp(`^\\s*${DATE_TXT}${TIME}\\s+(.+?)\\s+${AMT}${SUFFIX}\\s*(?:\\(?(Cr|CR)\\)?)?\\s*$`),   // 12 Sep 26 SWIGGY 450.00 D
];
const PAYMENT_RE = /(?:payments?\s*(?:received|recd|rcvd)|thank\s*you|neft\s*payment|bbps\s*payment|upi\s*payment|online\s*payment|net\s*banking\s*payment|autopay\s*payment|payment\s*-\s*thank|payment\s*credited)/i;

const num = (s) => toNumber(s);
function findAmountAfter(text, labels) {
  const re = new RegExp(`(?:${labels})[^\\d\\n-]{0,40}(?:Rs\\.?|INR|₹)?\\s*(-?[\\d,]+\\.\\d{2})`, "i");
  const m = text.match(re);
  return m ? num(m[1]) : null;
}
function findDateAfter(text, labels, order) {
  const re = new RegExp(`(?:${labels})[^\\d]{0,30}(\\d{1,2}[/\\-.]\\d{1,2}[/\\-.]\\d{2,4}|\\d{1,2}[\\s-][A-Za-z]{3}[A-Za-z]*[\\s-,]*\\d{2,4})`, "i");
  const m = text.match(re);
  return m ? parseDate(m[1], order) : null;
}

/** Issuer and last four digits from the statement header. */
export function detectStatementCard(lines) {
  const head = lines.slice(0, 80).join("\n").toLowerCase();
  const m = matchIssuer(head);
  let last4 = null;
  const hit = head.match(/card\s*(?:no\.?|number)?\s*[:#-]?\s*(?:[\dx*]{4}[\sx*-]*){2,3}(\d{4})(?!\d)/) || head.match(/(?:[x*]{2,}[\sx*-]*|\d{4}\s[x*]{4}\s[x*]{4}\s)(\d{4})(?!\d)/);
  if (hit) last4 = hit[1]; else last4 = extractLast4(head);
  return { issuer: m.issuer ? { id: m.issuer.id, name: m.issuer.name } : null, last4 };
}

/** Parse text lines of a credit card statement. */
export function parseCardStatementLines(lines, { locale } = {}) {
  const text = lines.join("\n");
  const dates = [];
  const raw = [];
  for (const line of lines) {
    for (const re of LINE_RES) {
      const m = line.match(re);
      if (!m) continue;
      let desc = m[2].trim().replace(/^\d{9,12}\s+/, ""); // ICICI-style reference number after the date
      desc = desc.replace(/\s+(?:[A-Z]{3})$/, (s) => s); // keep currency codes in the text
      const suffix = (m[4] || m[5] || "").toLowerCase();
      raw.push({ date: m[1], desc, amount: num(m[3]), suffix });
      dates.push(m[1]);
      break;
    }
  }
  const order = detectDateOrder(dates, locale);
  const card = detectStatementCard(lines);
  const txns = [], paymentsReceived = [];
  for (const r of raw) {
    const date = parseDate(r.date, order);
    if (!date || !r.desc || r.amount === null) continue;
    const credit = /^(cr|c|credit)$/.test(r.suffix) || r.amount < 0 || PAYMENT_RE.test(r.desc);
    const amount = Math.abs(r.amount);
    const row = { date, desc: r.desc, amount, type: credit ? "credit" : "debit" };
    if (credit && PAYMENT_RE.test(r.desc)) paymentsReceived.push(row); else txns.push(row);
  }
  const all = [...txns, ...paymentsReceived].map((t) => t.date);
  return {
    ...card,
    totalDue: findAmountAfter(text, "total\\s*(?:amount\\s*)?(?:payment\\s*)?dues?|total\\s*payment\\s*due|total\\s*amount\\s*due|amount\\s*due|closing\\s*balance|new\\s*balance"),
    minDue: findAmountAfter(text, "min(?:imum)?\\s*(?:amount\\s*|payment\\s*)?due|min\\s*amt\\s*due"),
    dueDate: findDateAfter(text, "payment\\s*due\\s*date|due\\s*date|pay\\s*by", order),
    statementDate: findDateAfter(text, "statement\\s*date|statement\\s*generation\\s*date|bill\\s*date", order),
    from: all.length ? all.reduce((a, b) => (a < b ? a : b)) : null,
    to: all.length ? all.reduce((a, b) => (a > b ? a : b)) : null,
    txns, paymentsReceived,
  };
}

/** Turn parsed rows into the app's transaction shape, tagged with the card. */
export function statementToTxns(parsed, fileName, startId = 0) {
  const cardId = (parsed.issuer ? parsed.issuer.id : "unknown") + ":" + (parsed.last4 || "?");
  return parsed.txns.map((t, i) => ({
    id: startId + i, date: t.date, desc: t.desc, amount: t.amount, type: t.type,
    category: categorize(t.desc, t.type === "credit"), merchant: merchantOf(t.desc), balance: null, source: fileName, cardId, fromCardStatement: true,
  }));
}

/** CSV / Excel rows (already split into cells) to lines for the parser (used for header detection and the generic path). */
export const rowsToLines = (rows) => rows.map((r) => (r || []).map((c) => (c instanceof Date ? c.toLocaleDateString("en-GB") : String(c ?? ""))).join(" ").trim()).filter(Boolean);

/* ---------- matching the statement to bank-side payments ---------- */
const sameCard = (stmt, payCardId) => {
  const [iss, l4] = String(payCardId || "").split(":");
  const si = stmt.issuer ? stmt.issuer.id : null;
  if (si && iss !== si && iss !== "unknown") return false;
  if (stmt.last4 && /^\d{4}$/.test(l4) && l4 !== stmt.last4) return false;
  return true;
};

/** Does the bank show a payment for this statement? paid_full | partly_paid | not_found */
export function matchStatement(stmt, bankPayments, cardIdOf) {
  const from = stmt.statementDate || stmt.to || new Date(0);
  const until = new Date((stmt.dueDate || new Date(from.getTime() + 25 * 86400000)).getTime() + 7 * 86400000);
  const mine = bankPayments.filter((t) => sameCard(stmt, cardIdOf(t)) && dayDiff(from, t.date) >= -2 && t.date <= until);
  const paid = mine.reduce((s, t) => s + t.amount, 0);
  const lines = stmt.paymentsReceived.map((l) => ({ line: l, txn: bankPayments.find((t) => Math.abs(t.amount - l.amount) <= 1 && Math.abs(dayDiff(l.date, t.date)) <= 5) || null }));
  if (!mine.length) return { status: "not_found", paid: 0, remaining: stmt.totalDue ?? null, matches: mine, lines };
  if (stmt.totalDue === null || stmt.totalDue === undefined) return { status: "partly_paid", paid, remaining: null, matches: mine, lines };
  const remaining = Math.max(0, stmt.totalDue - paid);
  return { status: remaining <= 1 ? "paid_full" : "partly_paid", paid, remaining, matches: mine, lines };
}

/** Bank transactions plus card purchases, with the bank-side bills of loaded cards left out (no double counting). */
export function mergeCardSpending(bankTxns, statementTxns, loadedCardIds, cardIdOf) {
  const loaded = new Set(loadedCardIds);
  const issuerOnly = new Set([...loaded].filter((id) => id.endsWith(":?")).map((id) => id.split(":")[0]));
  const bank = bankTxns.filter((t) => {
    if (t.category !== "Credit Card Bill") return true;
    const id = cardIdOf(t);
    if (!id) return true;
    return !(loaded.has(id) || issuerOnly.has(id.split(":")[0]));
  });
  return [...bank, ...statementTxns].sort((a, b) => a.date - b.date).map((t, i) => ({ ...t, id: i }));
}

/** Helper used by the app: card ids of the bank side. */
export function bankCardIdOf(analysis) {
  const map = new Map();
  for (const c of analysis.cards) for (const t of c.payments) map.set(t, c.id);
  return (t) => map.get(t) || null;
}
export { analyzeCards, monthKey };
