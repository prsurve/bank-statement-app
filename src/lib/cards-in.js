import { ISSUERS } from "./card-issuers-in.js";
import { monthKey, dayDiff, parseMonthKey } from "./dates.js";
import { normalizeMerchant } from "./merchant.js";

/* Credit card bill payment detector for Indian bank statements. Pure functions.
   Issuers live in card-issuers-in.js. */

const S = "[\\s._-]*";
const w = (src) => new RegExp(`(?:^|[^a-z])(?:${src})(?![a-z])`);

const MARK = {
  strong: w(`credit${S}cards?|creditcard|cc${S}(?:payment|pay|bill|autopay|auto${S}pay|dues|online)|cc${S}[0-9x*]{8,}|cards?${S}(?:payment|pymt|bill|dues|autopay|auto${S}pay|repayment)|si${S}cc|auto${S}debit${S}card|min(?:imum)?${S}(?:amt${S}|amount${S})?due|total${S}(?:amt${S}|amount${S})?due|cred${S}club|dreamplug|visa${S}money${S}transfer|mastercard${S}send`),
  autopay: w(`auto${S}pay|si${S}dr|si${S}cc|standing${S}instruction|auto${S}debit|ecs|nach`),
  minDue: w(`min(?:imum)?${S}(?:amt${S}|amount${S})?due|min${S}due|minimum`),
  bbps: w("bbps|bharat[\\s._-]*bill|bharat[\\s._-]*connect"), // Bharat Connect is the current name of BBPS
  gateway: w("billdesk|bill[\\s._-]*desk|razorpay|payu|cashfree|paytm|phonepe|gpay|google[\\s._-]*pay|amazon[\\s._-]*pay|mobikwik"),
  app: w("phonepe|paytm|gpay|google[\\s._-]*pay|amazon[\\s._-]*pay|mobikwik"),
  cred: w(`cred${S}club|dreamplug|cred`),
  visaMc: w(`visa${S}money${S}transfer|mastercard${S}send`),
  netbanking: w(`net[\\s._-]*banking|netbanking|ib${S}bill${S}pay|ibl${S}billpay|ib${S}pay|bill${S}pay|billpay|billdesk|bill${S}desk`),
  transfer: w("neft|imps|rtgs"),
  upi: /^\s*upi[/\-\s]/,
  bounce: w("return(?:ed)?|rtn|rev|reversal|bounce[d]?|insuff\\w*|unpaid|dishonou?r(?:ed)?"),
  charge: w("chg|chgs|charges?|penalty|fees?"),
  emi: w("emi"),
  cardWord: w("card"),
  creditWord: w(`credit|cc|cred`),
  // exclusions
  purchase: /^\s*(?:pos|ecom|ecomm|pur|nfc|atm)(?![a-z])/,
  debitCard: w(`dc|debit${S}card|atm${S}card`),
  fee: w(`(?:annual|joining|renewal|membership|issuance|replacement|amc)${S}(?:fees?|charges?)|annual|joining`),
  wallet: w(`wallet|add${S}money|load${S}money|top${S}up|topup`),
  credNonBill: w(`rent${S}pay|rentpay|rent|mint|cred${S}store|garage|cred${S}cash|cred${S}protect`),
};
const LAST4 = [
  /(?:x{2,}|\*{2,})[\s-]?(\d{4})(?!\d)/,              // XXXXXXXXXXXX1234, ****1234, xx1234
  /\d{4}[\s-]?x{4,}[\s-]?x{0,4}(\d{4})(?!\d)/,         // 4012XXXXXXXX1234
  /(?:ending(?:\s+in|\s+with)?|card\s*(?:no\.?|number|num)|card)\s*[:#-]?\s*(?:x+|\*+)?\s*(\d{4})(?!\d)/, // card ending 1234, card no 1234
];
export const extractLast4 = (d) => { for (const re of LAST4) { const m = String(d).toLowerCase().match(re); if (m) return m[1]; } return null; };

/** { issuer, cobrand, bank } for a lower-cased narration (UPI handles are stripped first). */
export function matchIssuer(d) {
  // drop UPI handles (name@bank) and IFSC-like codes (hdfc0merupi) so they never read as an issuer
  const clean = String(d).replace(/[a-z0-9._*]*@\s*[a-z0-9]+/g, " ").replace(/(?:^|[^a-z0-9])[a-z]{4}0[a-z0-9]{5,6}(?![a-z0-9])/g, " ");
  for (const i of ISSUERS) if (i.cobrands.some((r) => r.test(clean))) return { issuer: i, cobrand: true, bank: false, clean };
  for (const i of ISSUERS) if (i.patterns.some((r) => r.test(clean))) return { issuer: i, cobrand: false, bank: i.bank.some((r) => r.test(clean)), cardName: i.cardNames.some((r) => r.test(clean)), clean };
  return { issuer: null, cobrand: false, bank: false, clean };
}
const pub = (i) => (i ? { id: i.id, name: i.name } : null);

const none = (reason, extra = {}) => ({ isCardPayment: false, issuer: null, last4: null, route: null, payType: null, confidence: null, reason, ...extra });

function routeOf(d, hasCardMarker) {
  if (MARK.visaMc.test(d)) return "visa_mc_direct";
  if (MARK.autopay.test(d)) return "autopay";
  if (MARK.cred.test(d)) return "cred";
  if (MARK.bbps.test(d)) return "bbps";
  if (MARK.app.test(d) || (MARK.upi.test(d) && hasCardMarker)) return "upi_app";
  if (MARK.netbanking.test(d)) return "netbanking";
  if (MARK.transfer.test(d)) return "neft_imps";
  return "unknown";
}

/** Is this debit a credit card bill payment? */
export function detectCardPayment(txn) {
  if (txn.type === "credit") return none("credits are handled by classifyCardCredit");
  const d = String(txn.desc || "").toLowerCase();
  const m = matchIssuer(d);
  const clean = m.clean;
  const cardLoan = MARK.emi.test(clean) && (MARK.cardWord.test(clean) || MARK.strong.test(clean));

  // exclusions first
  if (MARK.purchase.test(clean)) return none("card-based POS / e-commerce purchase");
  if (MARK.debitCard.test(clean) && !/credit|(^|[^a-z])cc(?![a-z])|cred/.test(clean)) return none("debit card fee or charge");
  if (MARK.fee.test(clean) && (MARK.cardWord.test(clean) || m.issuer)) return none("card fee, not a bill payment");
  if (MARK.wallet.test(clean)) return none("wallet load");
  if (MARK.cred.test(clean) && MARK.credNonBill.test(clean)) return none("CRED payment that is not a card bill (rent, store, ...)");
  if (cardLoan) return none("loan on card EMI (not a card bill)", { cardLoanEmi: true, issuer: pub(m.issuer) });
  if (MARK.emi.test(clean) && m.issuer) return none("loan EMI");

  // CRED pays card bills through BBPS / Bharat Connect: the biller is literally "Bharat Connect Cred"
  const credBill = MARK.cred.test(clean) && MARK.bbps.test(clean);
  const strong = MARK.strong.test(clean) || !!m.cardName || credBill;
  const weakWithIssuer = !!m.issuer && (m.bank || m.cardName || m.cobrand) && (MARK.autopay.test(clean) || MARK.bbps.test(clean) || MARK.gateway.test(clean) || MARK.cred.test(clean));
  const last4 = extractLast4(d);
  let confidence = null, reason = "";
  if (strong) {
    confidence = m.issuer || last4 ? "high" : "medium";
    reason = confidence === "high" ? "card marker with issuer or card number" : "card marker only";
  } else if (weakWithIssuer) {
    confidence = "medium"; reason = "bill-pay or autopay route to a card issuer";
  } else if (m.issuer && m.bank && MARK.transfer.test(clean)) {
    confidence = "low"; reason = "NEFT/IMPS to an issuer name with no card wording";
  }
  if (!confidence) return none(MARK.gateway.test(clean) ? "payment app or gateway alone is not enough" : "no card marker");

  const payType = MARK.minDue.test(clean) ? "min_due" : MARK.autopay.test(clean) || /(?:^|[^a-z])autopay(?![a-z])/.test(clean) ? "autopay" : "regular";
  const bounced = MARK.bounce.test(clean) && !MARK.charge.test(clean);
  return { isCardPayment: true, issuer: pub(m.issuer), cobrand: m.cobrand, last4, route: routeOf(clean, strong), payType, confidence, reason, ...(bounced ? { bounced: true } : {}), ...(MARK.bounce.test(clean) && MARK.charge.test(clean) ? { bounceCharge: true } : {}) };
}
export const isCardBillNarration = (desc) => { const c = detectCardPayment({ desc, type: "debit" }); return c.isCardPayment && c.confidence !== "low" && !c.bounceCharge; };

/* ---------- card credits ---------- */
/** cred_reward | card_refund | card_loan for credits that relate to a card. */
export function classifyCardCredit(txn) {
  if (txn.type !== "credit") return null;
  const d = String(txn.desc || "").toLowerCase();
  const m = matchIssuer(d);
  const cardCtx = MARK.strong.test(m.clean) || !!m.cardName || (!!m.issuer && MARK.cardWord.test(m.clean));
  if (MARK.cred.test(m.clean) && w("cashback|rewards?|coins|cred[\\s._-]*cash").test(m.clean)) return { kind: "cred_reward", issuer: null, confidence: "high", reason: "CRED cashback / rewards" };
  if (w(`loan${S}on${S}(?:credit${S})?card|flexipay|insta${S}(?:loan|jumbo|emi)|jumbo${S}loan|card${S}loan|cc${S}loan|cash${S}on${S}call|encash`).test(m.clean) && (m.issuer || cardCtx || /flexipay|insta/.test(m.clean))) return { kind: "card_loan", issuer: pub(m.issuer), confidence: "high", reason: "loan on card / Flexipay disbursal" };
  const refundWord = w("refund(?:ed)?|reimburse\\w*").test(m.clean), excessWord = w(`excess|credit${S}balance|cr${S}bal`).test(m.clean);
  if (((refundWord && cardCtx) || (excessWord && (m.issuer || cardCtx))) && !MARK.cred.test(m.clean)) return { kind: "card_refund", issuer: pub(m.issuer), confidence: m.issuer && cardCtx ? "high" : "medium", reason: "issuer refund of excess / credit balance" };
  return null;
}
export const isCardCreditNarration = (desc) => { const c = classifyCardCredit({ desc, type: "credit" }); return !!c && c.confidence !== "low"; };

/* ---------- identity, schedule, flags ---------- */
const median = (a) => { const s = a.slice().sort((x, y) => x - y); const i = Math.floor(s.length / 2); return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
const nextKey = (k) => { const { y, m } = parseMonthKey(k); return monthKey(new Date(y, m + 1, 1)); };
const clampDay = (k, day) => { const { y, m } = parseMonthKey(k); return new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate())); };
const GRACE = 5;
const CONFIRMED = "Credit Card Bill";

/** Detect card payments and card credits for every transaction. Returns { payments: Map, credits: Map }. */
export function classifyCards(txns, { rules = [] } = {}) {
  const ruleKeys = new Set(rules.filter((r) => r.category === CONFIRMED || r.category === "Card Credits").map((r) => r.type + "|" + r.match));
  const payments = new Map(), credits = new Map();
  for (const t of txns) {
    if (t.type === "credit") { const c = classifyCardCredit(t); if (c) credits.set(t, c); continue; }
    let c = detectCardPayment(t);
    const ruled = ruleKeys.has("debit|" + normalizeMerchant(t.merchant)) || (!c.isCardPayment && t.category === CONFIRMED && !c.cardLoanEmi);
    if (c.isCardPayment && ruled) c = { ...c, confidence: "high", confirmed: true, reason: c.reason + " (confirmed by you)" };
    else if (!c.isCardPayment && ruled) c = { isCardPayment: true, issuer: null, last4: extractLast4(String(t.desc).toLowerCase()), route: "unknown", payType: "regular", confidence: "high", confirmed: true, reason: "confirmed by you" };
    if (c.isCardPayment || c.bounceCharge) payments.set(t, c);
  }
  // a return charge near a card marker row: link it to the nearest bounced payment
  return { payments, credits };
}

/** Group payments into cards by (issuer, last4); without last4, by issuer + route + similar payment day. */
function assignCards(items, prefs) {
  const keyed = new Map();
  for (const it of items) if (it.c.last4) { const k = (it.c.issuer ? it.c.issuer.id : "unknown") + ":" + it.c.last4; it.id = k; }
  const keyedIds = [...new Set(items.filter((x) => x.id).map((x) => x.id))]; // cards identified by last 4 digits
  const issuersWithKey = (iss) => keyedIds.filter((id) => id.startsWith(iss + ":"));
  const loose = items.filter((x) => !x.id).sort((a, b) => a.t.date - b.t.date);
  const clusters = [];
  for (const it of loose) {
    const iss = it.c.issuer ? it.c.issuer.id : "unknown";
    const onlyKey = issuersWithKey(iss);
    if (onlyKey.length === 1) { it.id = onlyKey[0]; continue; } // one known card for this issuer
    const day = it.t.date.getDate();
    let cl = clusters.find((c) => c.iss === iss && c.route === it.c.route && (Math.abs(c.day - day) <= 5 || (iss === "unknown" && it.c.route === "cred")));
    if (!cl) { cl = { iss, route: it.c.route, day, n: clusters.filter((c) => c.iss === iss).length }; clusters.push(cl); }
    it.id = `${iss}:~${cl.n}`;
  }
  const merges = (prefs && prefs.merges) || {};
  for (const it of items) { let id = it.id; for (let i = 0; i < 5 && merges[id]; i++) id = merges[id]; it.id = id; }
  keyed.clear();
  return items;
}

/** Per-card schedule: payments by month, usual day, missing months, drift and flags. */
export function buildCardSchedule(txns, classes = classifyCards(txns), prefs = {}) {
  if (!txns.length) return [];
  const dataEnd = txns.reduce((m, t) => (t.date > m ? t.date : m), txns[0].date);
  const endKey = monthKey(dataEnd);
  const all = [...classes.payments].map(([t, c]) => ({ t, c })).filter(({ c }) => c.isCardPayment && !c.bounceCharge);
  assignCards(all, prefs);
  const events = all.filter(({ c }) => c.bounced);
  const charges = [...classes.payments].filter(([, c]) => c.bounceCharge).map(([t, c]) => ({ t, c }));
  const byCard = new Map();
  for (const it of all) { if (!byCard.has(it.id)) byCard.set(it.id, []); byCard.get(it.id).push(it); }

  const cards = [];
  for (const [id, list] of byCard) {
    list.sort((a, b) => a.t.date - b.t.date);
    const good = list.filter((x) => !x.c.bounced);
    // 2+ payments to the same card within a 30-day window
    good.forEach((x, i) => { const near = good.some((y, j) => j !== i && Math.abs(dayDiff(x.t.date, y.t.date)) <= 30); x.c.multiple = near; if (near && x.c.payType !== "min_due") x.c.payType = "multiple"; });
    const months = new Map();
    for (const x of good) { const k = monthKey(x.t.date); const e = months.get(k) || { key: k, total: 0, count: 0, payments: [] }; e.total += x.t.amount; e.count++; e.payments.push(x); months.set(k, e); }
    const keys = [...months.keys()].sort();
    const startKey = keys[0] || monthKey(list[0].t.date);
    const mainDays = keys.map((k) => { const p = months.get(k).payments.slice().sort((a, b) => b.t.amount - a.t.amount)[0]; return p.t.date.getDate(); });
    const usualDay = mainDays.length ? Math.round(median(mainDays)) : list[0].t.date.getDate();
    const timeline = [];
    for (let k = startKey; k <= endKey; k = nextKey(k)) {
      const e = months.get(k);
      if (e) timeline.push({ key: k, status: "paid", total: e.total, count: e.count });
      else timeline.push({ key: k, status: new Date(clampDay(k, usualDay).getTime() + GRACE * 86400000) <= dataEnd ? "missed" : "pending", total: 0, count: 0 });
    }
    const covered = timeline.filter((m) => m.status !== "pending");
    const missedKeys = timeline.filter((m) => m.status === "missed").map((m) => m.key);
    const totals = keys.map((k) => months.get(k).total);
    const total = good.reduce((s, x) => s + x.t.amount, 0);
    const maxMonth = totals.length ? Math.max(...totals) : 0;
    // flags
    const prior = covered.slice(0, -1);
    const missingPayment = covered.length >= 3 && covered[covered.length - 1].status === "missed" && prior.length >= 2 && prior.every((m) => m.status === "paid");
    let lateDrift = false;
    if (mainDays.length >= 4) { const base = median(mainDays.slice(0, -2)); lateDrift = mainDays.slice(-2).every((d) => d >= base + 5); }
    const minDuePattern = good.some((x) => x.c.payType === "min_due") || keys.some((k) => { const e = months.get(k); return e.count >= 2 && maxMonth > 0 && Math.max(...e.payments.map((p) => p.t.amount)) < 0.4 * maxMonth; });
    const bounced = events.filter((e) => e.id === id).map((e) => {
      const ch = charges.filter((c) => Math.abs(dayDiff(e.t.date, c.t.date)) <= 7).reduce((s, c) => s + c.t.amount, 0);
      return { key: monthKey(e.t.date), txn: e.t, amount: e.t.amount, charge: ch };
    });
    const sources = new Set(good.map((x) => x.t.source).filter(Boolean));
    const issuer = list.find((x) => x.c.issuer)?.c.issuer || null;
    const last4 = id.includes(":") && /^\d{4}$/.test(id.split(":")[1]) ? id.split(":")[1] : null;
    cards.push({
      id, issuer, last4,
      name: (prefs.names && prefs.names[id]) || (issuer ? `${issuer.name}${last4 ? " ••" + last4 : ""}` : list[0].c.route === "cred" ? "Cards paid via CRED" : `Card${last4 ? " ••" + last4 : ""}`),
      payments: good.map((x) => x.t), months: timeline, startKey, usualDay,
      total, average: totals.length ? total / totals.length : 0, max: good.length ? Math.max(...good.map((x) => x.t.amount)) : 0,
      paidKeys: keys, missedKeys, multipleKeys: keys.filter((k) => months.get(k).count >= 2),
      flags: { missingPayment, lateDrift, minDuePattern, bounced: bounced.length > 0, fromMultipleAccounts: sources.size > 1 },
      bounces: bounced, sources: [...sources], confidence: list.some((x) => x.c.confidence === "low") ? "low" : list.some((x) => x.c.confidence === "medium") ? "medium" : "high",
      route: list[0].c.route,
    });
  }
  return cards.sort((a, b) => b.total - a.total);
}

/** Totals for the dashboard card. salaryTotal comes from the Phase 6 salary detection. */
export function summarizeCards(txns, cards, { salaryTotal = 0 } = {}) {
  const total = cards.reduce((s, c) => s + c.total, 0);
  const out = txns.filter((t) => t.type === "debit").reduce((s, t) => s + t.amount, 0);
  const perMonth = {};
  for (const c of cards) for (const m of c.months) if (m.status === "paid") perMonth[m.key] = (perMonth[m.key] || 0) + m.total;
  return {
    total, cardCount: cards.length, shareOfOutflow: out ? (total / out) * 100 : 0,
    pctOfSalary: salaryTotal > 0 ? (total / salaryTotal) * 100 : null,
    perMonth: Object.entries(perMonth).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, v]) => ({ key, total: v })),
  };
}

/** Raw events for one month (compare-in turns them into insight text). */
export function cardEvents(cards, key) {
  const ev = [];
  const totals = {};
  for (const c of cards) for (const m of c.months) if (m.status === "paid") totals[m.key] = (totals[m.key] || 0) + m.total;
  const prev = Object.keys(totals).filter((k) => k < key).sort().slice(-3);
  if (prev.length >= 2 && totals[key] !== undefined) {
    const avg = prev.reduce((s, k) => s + totals[k], 0) / prev.length;
    if (avg > 0 && totals[key] > avg * 1.3) ev.push({ kind: "card-jump", total: totals[key], avg, months: prev.length });
  }
  const firstKey = cards.length ? cards.map((c) => c.startKey).sort()[0] : null;
  for (const c of cards) {
    const m = c.months.find((x) => x.key === key);
    if (m && m.status === "missed") ev.push({ kind: "card-missed", card: c });
    for (const b of c.bounces) if (b.key === key) ev.push({ kind: "card-bounced", card: c, bounce: b });
    if (c.flags.minDuePattern && m && m.status === "paid" && c.payments.some((p) => monthKey(p.date) === key && classesMinDue(c, p))) ev.push({ kind: "card-min-due", card: c });
    if (c.startKey === key && key !== firstKey) ev.push({ kind: "card-new", card: c });
  }
  return ev;
}
const classesMinDue = (c, p) => !!p;

/** One call for the app. */
export function analyzeCards(txns, { rules = [], prefs = {}, salaryTotal = 0 } = {}) {
  const classes = classifyCards(txns, { rules });
  const cards = buildCardSchedule(txns, classes, prefs);
  return { classes, cards, summary: summarizeCards(txns, cards, { salaryTotal }), txns };
}
export const cardIdOf = (analysis, txn) => { for (const c of analysis.cards) if (c.payments.includes(txn)) return c.id; return null; };
