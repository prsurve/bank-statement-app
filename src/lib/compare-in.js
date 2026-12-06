import { monthKey, parseMonthKey, prevMonthKey, dayDiff } from "./dates.js";
import { normalizeMerchant } from "./merchant.js";
import { detectSubscriptions } from "./subscriptions.js";
import { festivalsInMonth } from "./festivals-in.js";
import * as IN from "./india.js";
import { analyzeInvestments, sipEvents, largeBrokerWithdrawals } from "./invest-in.js";
import { analyzeCards, cardEvents } from "./cards-in.js";

/* Month-to-month comparison for Indian bank statements. Pure functions only.
   Amounts are rupees; periods are plain objects from groupByMonth / groupByQuarter / groupByFY. */

/* ================= formatting ================= */
const INR0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const INR2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function fmtINR(n, decimals = false) {
  return (n < 0 ? "-" : "") + "₹" + (decimals ? INR2 : INR0).format(Math.abs(n));
}
const trim = (x) => String(+x.toFixed(2));
/** ≥ 1 crore -> "₹2.3Cr", ≥ 1 lakh -> "₹1.25L", otherwise the full amount. */
export function fmtShort(n) {
  const a = Math.abs(n), sign = n < 0 ? "-" : "";
  if (a >= 1e7) return `${sign}₹${trim(a / 1e7)}Cr`;
  if (a >= 1e5) return `${sign}₹${trim(a / 1e5)}L`;
  return fmtINR(n);
}

/** a -> b. "new" (isNew, pct null) when the previous value is 0, never Infinity. */
export function change(a, b) {
  const delta = b - a;
  if (a === 0) return { a, b, delta, pct: b === 0 ? 0 : null, isNew: b !== 0 };
  return { a, b, delta, pct: (delta / Math.abs(a)) * 100, isNew: false };
}

/* ================= periods ================= */
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
const bounds = (txns) => {
  let min = txns[0].date, max = txns[0].date;
  for (const t of txns) { if (t.date < min) min = t.date; if (t.date > max) max = t.date; }
  return { min, max };
};

/** Calendar months, oldest first. A month is partial if the data starts after day 3 of it
    or ends before its third-last day; coveredDays is what to divide by for per-day averages. */
export function groupByMonth(txns) {
  if (!txns.length) return [];
  const { min, max } = bounds(txns);
  const by = new Map();
  for (const t of txns) {
    const k = monthKey(t.date);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(t);
  }
  return [...by.keys()].sort().map((key) => {
    const { y, m } = parseMonthKey(key);
    const dim = daysIn(y, m);
    let startDay = 1, endDay = dim, isPartial = false;
    if (key === monthKey(min) && min.getDate() > 3) { isPartial = true; startDay = min.getDate(); }
    if (key === monthKey(max) && max.getDate() < dim - 2) { isPartial = true; endDay = max.getDate(); }
    return { kind: "month", key, label: `${MON[m]} ${y}`, year: y, month: m, txns: by.get(key), monthKeys: [key], isPartial, startDay, endDay, coveredDays: endDay - startDay + 1 };
  });
}

/* Indian financial year: 1 April - 31 March. FY 2026-27 starts on 1 Apr 2026. */
export const fyStartYear = (date) => (date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1);
export const fyLabel = (startYear) => `FY ${startYear}-${String(startYear + 1).slice(2)}`;
const fyMonthIndex = (date) => (date.getMonth() + 9) % 12; // April = 0 ... March = 11
export const quarterOf = (date) => Math.floor(fyMonthIndex(date) / 3) + 1;
const fyMonthKeys = (startYear, from = 0, to = 12) =>
  Array.from({ length: to - from }, (_, i) => { const idx = from + i; const m = (idx + 3) % 12; return monthKey(new Date(m >= 3 ? startYear : startYear + 1, m, 1)); });

function groupBy(txns, keyOf, make) {
  const by = new Map();
  for (const t of txns) { const k = keyOf(t.date); if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
  return [...by.keys()].sort().map((k) => make(k, by.get(k)));
}
export function groupByFY(txns) {
  return groupBy(txns, (d) => fyStartYear(d), (y, list) => ({
    kind: "fy", key: String(y), startYear: y, label: fyLabel(y), txns: list, monthKeys: fyMonthKeys(y),
    monthsPresent: new Set(list.map((t) => monthKey(t.date))).size, isPartial: false,
  }));
}
export function groupByQuarter(txns) {
  return groupBy(txns, (d) => `${fyStartYear(d)}-Q${quarterOf(d)}`, (k, list) => {
    const y = +k.slice(0, 4), q = +k.slice(-1);
    return { kind: "quarter", key: k, startYear: y, quarter: q, label: `Q${q} ${fyLabel(y)}`, txns: list, monthKeys: fyMonthKeys(y, (q - 1) * 3, q * 3), isPartial: false };
  });
}

/** FY vs previous FY over the same months so far (e.g. Apr-Nov vs Apr-Nov). */
export function comparableFY(txns) {
  const fys = groupByFY(txns);
  if (fys.length < 2) return null;
  const b = fys[fys.length - 1], a = fys.find((f) => f.startYear === b.startYear - 1);
  if (!a) return null;
  const soFar = Math.max(...b.txns.map((t) => fyMonthIndex(t.date))) + 1;
  const aTxns = a.txns.filter((t) => fyMonthIndex(t.date) < soFar);
  const suffix = soFar < 12 ? ` (first ${soFar} months)` : "";
  return {
    monthsSoFar: soFar,
    a: { ...a, txns: aTxns, label: a.label + suffix, monthKeys: fyMonthKeys(a.startYear, 0, soFar) },
    b: { ...b, label: b.label + suffix, monthKeys: fyMonthKeys(b.startYear, 0, soFar) },
  };
}

/** Latest two FULL months (falls back to the latest two when fewer are complete). */
export function defaultMonthPair(months) {
  const full = months.filter((m) => !m.isPartial);
  const pool = full.length >= 2 ? full : months;
  return pool.length >= 2 ? [pool[pool.length - 2], pool[pool.length - 1]] : null;
}

/* ================= salary ================= */
const SALARY_RE = /\b(sal|salary|payroll)\b/i;
const COMPANY_RE = /\b(pvt ltd|ltd|llp|technologies)\b/i;
const median = (arr) => { const s = arr.slice().sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const nextMonthKey = (k) => { const { y, m } = parseMonthKey(k); return monthKey(new Date(y, m + 1, 1)); };

/* With alignment on, a credit dated the 25th or later counts toward the next month
   (salary usually lands at month end for that month's work). */
export const salaryMonthKey = (date, align = true) => (align && date.getDate() >= 25 ? nextMonthKey(monthKey(date)) : monthKey(date));

/** Salary credits grouped by month. Other credits from the same employer in a month are bonus/variable. */
export function analyzeSalary(txns, { align = true } = {}) {
  const credits = txns.filter((t) => t.type === "credit");
  const employers = new Set();
  for (const t of credits) if (t.category === "Salary" || SALARY_RE.test(t.desc)) employers.add(normalizeMerchant(t.merchant));
  // repeat monthly NEFT/IMPS credits from the same company-looking sender, amounts within ±15%
  const cand = new Map();
  for (const t of credits) {
    if (!/\b(neft|imps)\b/i.test(t.desc) || !COMPANY_RE.test(t.desc)) continue;
    const k = normalizeMerchant(t.merchant);
    if (!cand.has(k)) cand.set(k, []);
    cand.get(k).push(t);
  }
  for (const [k, list] of cand) {
    const med = median(list.map((t) => t.amount));
    const months = new Set(list.filter((t) => Math.abs(t.amount - med) <= 0.15 * med).map((t) => monthKey(t.date)));
    if (months.size >= 2) employers.add(k);
  }
  const months = {};
  const salaryTxns = new Set(); // the primary salary credits (not bonus), for re-timing income
  const byEmployer = new Map();
  for (const t of credits) {
    const k = normalizeMerchant(t.merchant);
    if (!employers.has(k)) continue;
    if (!byEmployer.has(k)) byEmployer.set(k, []);
    byEmployer.get(k).push(t);
  }
  for (const [employer, list] of byEmployer) {
    const med = median(list.map((t) => t.amount));
    const perMonth = new Map();
    for (const t of list) {
      const mk = salaryMonthKey(t.date, align);
      if (!perMonth.has(mk)) perMonth.set(mk, []);
      perMonth.get(mk).push(t);
    }
    for (const [mk, group] of perMonth) {
      // the credit closest to the employer's usual amount is the salary; the rest are bonus/variable
      const sorted = group.slice().sort((x, y) => Math.abs(x.amount - med) - Math.abs(y.amount - med));
      const row = (months[mk] = months[mk] || { salary: 0, bonus: 0, employer, bonuses: [] });
      row.salary += sorted[0].amount;
      salaryTxns.add(sorted[0]);
      for (const extra of sorted.slice(1)) { row.bonus += extra.amount; row.bonuses.push(extra); }
    }
  }
  return { months, employers: [...employers], salaryTxns };
}

/** Month-to-month salary changes above `threshold` percent. */
export function salaryChanges(analysis, threshold = 3) {
  const keys = Object.keys(analysis.months).sort();
  const out = [];
  for (let i = 1; i < keys.length; i++) {
    const a = analysis.months[keys[i - 1]].salary, b = analysis.months[keys[i]].salary;
    if (a > 0 && b > 0 && Math.abs(((b - a) / a) * 100) > threshold) out.push({ from: keys[i - 1], to: keys[i], a, b, pct: ((b - a) / a) * 100 });
  }
  return out;
}

const salaryForPeriod = (analysis, period) => period.monthKeys.reduce((s, k) => s + (analysis.months[k]?.salary || 0), 0);
const bonusForPeriod = (analysis, period) => period.monthKeys.reduce((s, k) => s + (analysis.months[k]?.bonus || 0), 0);

/* ================= UPI, SIPs, utilities, rent ================= */
function topPayees(list, n = 5) {
  const by = new Map();
  for (const t of list) {
    const k = normalizeMerchant(t.merchant) || "unknown";
    const e = by.get(k) || { name: t.merchant, total: 0, count: 0 };
    e.total += t.amount; e.count++; by.set(k, e);
  }
  return [...by.values()].sort((x, y) => y.total - x.total).slice(0, n);
}
export function upiBreakdown(txns) {
  const debits = txns.filter((t) => t.type === "debit" && t.category !== "Reversed" && t.category !== "Moved between your accounts/wallets");
  const pack = (kind) => {
    const list = debits.filter((t) => IN.upiKind(t) === kind);
    const total = list.reduce((s, t) => s + t.amount, 0);
    return { count: list.length, total, avg: list.length ? total / list.length : 0, top: topPayees(list) };
  };
  return { p2p: pack("P2P"), p2m: pack("P2M") };
}

/** Utility bills per board with the bi-monthly flag. Compare against the previous bill of the same board, not the previous month. */
export function utilityBills(txns) {
  const by = new Map();
  for (const t of txns) {
    if (t.type !== "debit") continue;
    const board = IN.boardOf(t.desc);
    if (!board) continue;
    if (!by.has(board)) by.set(board, []);
    by.get(board).push(t);
  }
  return [...by.entries()].map(([board, list]) => {
    const bills = list.slice().sort((x, y) => x.date - y.date);
    const gaps = bills.slice(1).map((t, i) => dayDiff(bills[i].date, t.date));
    return { board, bills, biMonthly: gaps.length > 0 && median(gaps) >= 45 && median(gaps) <= 75 };
  });
}
/** For each board with a bill in `period`: its latest bill there vs the bill before it. */
export function utilityComparison(allTxns, period) {
  const inPeriod = new Set(period.monthKeys);
  const out = [];
  for (const u of utilityBills(allTxns)) {
    const idx = u.bills.map((t, i) => (inPeriod.has(monthKey(t.date)) ? i : -1)).filter((i) => i >= 0).pop();
    if (idx === undefined) continue;
    const latest = u.bills[idx], prev = u.bills[idx - 1] || null;
    out.push({ board: u.board, biMonthly: u.biMonthly, latest, previous: prev, ...(prev ? change(prev.amount, latest.amount) : {}) });
  }
  return out;
}

/** Rent: explicit ("rent" in the narration, ≥ ₹5,000 by UPI/NEFT/IMPS) plus "possible rent":
    the same person paid a similar amount (±5%) in 3+ consecutive months. */
export function detectRent(txns) {
  const debits = txns.filter((t) => t.type === "debit" && /\b(upi|neft|imps)\b/i.test(t.desc));
  const confirmed = debits.filter((t) => t.amount >= 5000 && /\brent\b/i.test(t.desc));
  const by = new Map();
  for (const t of debits) {
    if (t.category === "Rent & Housing") continue; // already rent
    const person = IN.upiKind(t) === "P2P" || (!IN.isUpi(t.desc) && /^[A-Za-z]+(?: [A-Za-z]+){0,2}$/.test(String(t.merchant).trim()));
    if (!person) continue;
    const k = normalizeMerchant(t.merchant);
    if (!by.has(k)) by.set(k, { key: k, name: t.merchant, months: new Map() });
    const e = by.get(k), mk = monthKey(t.date);
    if (!e.months.has(mk)) e.months.set(mk, []);
    e.months.get(mk).push(t.amount);
  }
  const possible = [];
  for (const e of by.values()) {
    const keys = [...e.months.keys()].sort();
    let run = [];
    const flush = () => {
      if (run.length >= 3) { possible.push({ key: e.key, name: e.name, months: run.slice(), amount: median(run.map((k) => e.months.get(k)[0])) }); }
      run = [];
    };
    for (const k of keys) {
      const amounts = e.months.get(k);
      const ok = amounts.length === 1 && (!run.length || (prevMonthKey(k) === run[run.length - 1] && Math.abs(amounts[0] - e.months.get(run[0])[0]) <= 0.05 * e.months.get(run[0])[0]));
      if (ok) run.push(k); else { flush(); if (amounts.length === 1) run = [k]; }
    }
    flush();
  }
  return { confirmed, possible: possible.sort((x, y) => y.amount - x.amount) };
}

/* ================= SIPs / NACH ================= */
const isDebit = (t) => t.type === "debit";
/** SIP events from the structured detector (see invest-in.js buildSipSchedule). */
export function missingSips(allTxns, monthKeyB, invest = analyzeInvestments(allTxns)) {
  return sipEvents(invest.schedule, monthKeyB).filter((e) => e.kind === "missed-sip").map((e) => ({ fund: e.sip.platform.name, amount: e.sip.amount }));
}
export function bouncedDebits(txns, invest = analyzeInvestments(txns)) {
  return txns.filter((t) => { const c = invest.classes.get(t); return c && (c.bounced || c.bounceCharge); });
}
function nachMap(txns) {
  const out = new Map();
  for (const t of txns) {
    if (!isDebit(t) || !IN.isNach(t.desc) || IN.isBounce(t.desc)) continue;
    const cls = IN.classifyNach(t.desc);
    out.set(normalizeMerchant(t.merchant) + "|" + cls, { name: t.merchant, cls, amount: t.amount });
  }
  return out;
}
/** Auto-debit mandates first seen in `period` (not before) and ones that ran in `prev` but not in `period`. */
export function nachChanges(allTxns, prev, period) {
  const startOf = (p) => { const { y, m } = parseMonthKey(p.monthKeys[0]); return new Date(y, m, 1); };
  const before = nachMap(allTxns.filter((t) => t.date < startOf(period)));
  const now = nachMap(period.txns), was = nachMap(prev.txns);
  const hasHistory = allTxns.some((t) => t.date < startOf(period));
  // "stopped" needs a mandate that ran in 2+ months, so a one-off or annual debit isn't called ended
  const monthsSeen = new Map();
  for (const mk of new Set(allTxns.map((x) => monthKey(x.date)))) {
    for (const k of nachMap(allTxns.filter((x) => monthKey(x.date) === mk)).keys()) monthsSeen.set(k, (monthsSeen.get(k) || 0) + 1);
  }
  return {
    started: hasHistory ? [...now].filter(([k]) => !before.has(k)).map(([, v]) => v) : [],
    stopped: [...was].filter(([k]) => !now.has(k) && (monthsSeen.get(k) || 0) >= 2).map(([, v]) => v),
  };
}

/* ================= spending helpers ================= */
/** x = { cards, invest }: leave credit card bills / investments out of spending. */
const NEUTRAL = new Set(["Reversed", "Moved between your accounts/wallets"]); // neither spent nor earned
const countsAsSpend = (t, x) => t.type === "debit" && !NEUTRAL.has(t.category) && !(x.cards && IN.isCardBill(t)) && !(x.invest && t.category === "Investments");
const countsAsIncome = (t, x) => t.type === "credit" && !NEUTRAL.has(t.category) && !(x.invest && t.category === "Investment Returns");
const spendX = (o) => ({ cards: o.excludeCardBills, invest: o.excludeInvestments });
const sum = (list) => list.reduce((s, t) => s + t.amount, 0);

export function festiveMonths(monthKeys) {
  const out = {};
  for (const k of monthKeys) { const f = festivalsInMonth(k); if (f.length) out[k] = f; }
  return out;
}

function totalsOf(period, x, salary) {
  // money in: other credits by date, plus salary counted in the month it is for (when alignment is on)
  const inn = sum(period.txns.filter((t) => countsAsIncome(t, x) && !(salary && salary.salaryTxns.has(t)))) + (salary ? salaryForPeriod(salary, period) : 0);
  const out = sum(period.txns.filter((t) => countsAsSpend(t, x)));
  const days = period.coveredDays || null;
  return { in: inn, out, net: inn - out, savingsRate: inn > 0 ? ((inn - out) / inn) * 100 : null, count: period.txns.length, outPerDay: days ? out / days : null };
}
function byCategory(period, x) {
  const m = {};
  for (const t of period.txns) if (countsAsSpend(t, x)) m[t.category] = (m[t.category] || 0) + t.amount;
  return m;
}
const byAbsDelta = (x, y) => Math.abs(y.delta) - Math.abs(x.delta);
const shortName = (t) => String(t.merchant || t.desc).replace(/^POS\s+/i, "").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/* ================= insights ================= */
function buildInsights({ a, b, all, opts, cats, totalsB }) {
  const out = [];
  const add = (kind, text, impact) => out.push({ kind, text, impact: Math.abs(impact) });
  const isMonth = a.kind === "month" && b.kind === "month";
  const endsEarly = b.kind === "month" && b.isPartial && b.endDay < new Date(b.year, b.month + 1, 0).getDate() - 2;
  const bStart = (() => { const { y, m } = parseMonthKey(b.monthKeys[0]); return new Date(y, m, 1); })();
  const history = all.filter((t) => t.date < bStart);
  const nach = isMonth ? nachChanges(all, a, b) : { started: [], stopped: [] };
  const nachKeys = new Set([...nach.started, ...nach.stopped].map((m) => normalizeMerchant(m.name)));

  if (history.length) {
    // new merchants (people, cash, charges and card bills are not "merchants")
    const seen = new Set(history.filter(isDebit).map((t) => normalizeMerchant(t.merchant)));
    const fresh = new Map();
    for (const t of b.txns) {
      if (!countsAsSpend(t, spendX(opts)) || IN.upiKind(t) === "P2P" || IN.isCash(t) || IN.isBankCharge(t) || IN.isNach(t.desc)) continue;
      const k = normalizeMerchant(t.merchant);
      if (!k || seen.has(k) || nachKeys.has(k)) continue;
      const e = fresh.get(k) || { name: t.merchant, total: 0 };
      e.total += t.amount; fresh.set(k, e);
    }
    const floor = Math.max(500, 0.02 * totalsB.out);
    const top = [...fresh.values()].filter((m) => m.total >= floor).sort((x, y) => y.total - x.total).slice(0, 3);
    if (top.length) add("new-merchants", `New merchants: ${top.map((m) => `${shortName({ merchant: m.name })} (${fmtINR(m.total)})`).join(", ")}.`, sum(top.map((m) => ({ amount: m.total }))));
  }

  if (isMonth) {
    // stopped recurring merchants
    if (!endsEarly) {
      const aEnd = new Date(a.year, a.month + 1, 0);
      const bKeys = new Set(b.txns.filter(isDebit).map((t) => normalizeMerchant(t.merchant)));
      for (const s of detectSubscriptions(all.filter((t) => t.date <= aEnd))) {
        if (s.cadence !== "monthly" || monthKey(s.last) !== a.key || bKeys.has(s.key) || nachKeys.has(s.key) || s.category === "Credit Card Bill") continue; // card bills have their own insights
        if (IN.isSip(s.name)) continue;
        add("stopped", `${shortName({ merchant: s.name })} stopped: no ${fmtINR(s.typical)} charge in ${b.label} (it ran ${s.count} months).`, s.typical);
      }
    }
    // recurring price changes (> 5%): one charge a month, steady for the two months before
    const amounts = new Map();
    for (const t of all) {
      if (!isDebit(t) || IN.boardOf(t.desc) || IN.isCardBill(t) || IN.isCash(t) || IN.isBankCharge(t) || IN.isSip(t.desc) || IN.isFoodDelivery(t.desc)) continue;
      if (IN.upiKind(t) === "P2P" && t.category !== "Rent & Housing") continue;
      const k = normalizeMerchant(t.merchant), mk = monthKey(t.date);
      if (!amounts.has(k)) amounts.set(k, { name: t.merchant, months: new Map() });
      const e = amounts.get(k);
      if (!e.months.has(mk)) e.months.set(mk, []);
      e.months.get(mk).push(t.amount);
    }
    const prior = prevMonthKey(a.key);
    for (const e of amounts.values()) {
      const [ma, mb, mp] = [e.months.get(a.key), e.months.get(b.key), e.months.get(prior)];
      if (!ma || !mb || !mp || ma.length !== 1 || mb.length !== 1 || mp.length !== 1) continue;
      if (Math.abs(ma[0] - mp[0]) > 0.02 * mp[0]) continue; // wasn't a steady charge before
      const pct = ((mb[0] - ma[0]) / ma[0]) * 100;
      if (Math.abs(pct) > 5) add("price-change", `${shortName({ merchant: e.name })} changed ${fmtINR(ma[0])} → ${fmtINR(mb[0])} (${pct > 0 ? "+" : ""}${pct.toFixed(0)}%) per month.`, mb[0] - ma[0]);
    }
    // SIPs and broker money, from the structured investment detector
    for (const e of sipEvents(opts.invest.schedule, b.key)) {
      const nm = e.sip.platform.name, amt = fmtINR(e.sip.amount);
      if (e.kind === "missed-sip" && !endsEarly) add("missing-sip", `${nm} SIP of ${amt} is missing in ${b.label} (expected around the ${e.sip.usualDay}th).`, e.sip.amount);
      else if (e.kind === "bounced-sip") add("bounced", `${nm} SIP of ${fmtINR(e.amount)} bounced in ${b.label}${e.charge ? ` (return charge ${fmtINR(e.charge)})` : ""}.`, e.amount + (e.charge || 0));
      else if (e.kind === "new-sip") add("new-sip", `New SIP: ${nm}, ${amt} a month, first seen in ${b.label}.`, e.sip.amount);
      else if (e.kind === "step-up") add("sip-step-up", `${nm} SIP stepped up ${fmtINR(e.change.from)} → ${fmtINR(e.change.to)}.`, e.change.to - e.change.from);
      else if (e.kind === "step-down") add("sip-step-down", `${nm} SIP reduced ${fmtINR(e.change.from)} → ${fmtINR(e.change.to)}.`, e.change.from - e.change.to);
      else if (e.kind === "stopped-sip") add("stopped-sip", `${nm} SIP of ${amt} looks stopped (missed since ${e.sip.stoppedSince}).`, e.sip.amount);
    }
    for (const w of largeBrokerWithdrawals(opts.invest, b.key)) add("broker-withdrawal", `Large broker withdrawal: ${fmtINR(w.txn.amount)} from ${w.platform ? w.platform.name : "a broker"}.`, w.txn.amount);
    // credit cards: bill jumps, missed or bounced payments, minimum-due payments, new cards
    for (const e of cardEvents(opts.cards.cards, b.key)) {
      if (e.kind === "card-jump") add("card-jump", `Card bills of ${fmtINR(e.total)} in ${b.label} are ${(((e.total - e.avg) / e.avg) * 100).toFixed(0)}% above your ${e.months}-month average (${fmtINR(e.avg)}).`, e.total - e.avg);
      else if (e.kind === "card-missed" && !endsEarly) add("card-missed", `No payment found for ${e.card.name} in ${b.label} (usually paid around the ${e.card.usualDay}th).`, e.card.average);
      else if (e.kind === "card-bounced") add("card-bounced", `${e.card.name} payment of ${fmtINR(e.bounce.amount)} bounced${e.bounce.charge ? ` (return charge ${fmtINR(e.bounce.charge)})` : ""}.`, e.bounce.amount + e.bounce.charge);
      else if (e.kind === "card-min-due") add("card-min-due", `${e.card.name}: minimum-due style payments, so interest may be building up.`, e.card.average);
      else if (e.kind === "card-new") add("card-new", `New card detected: ${e.card.name}, first bill payment in ${b.label}.`, e.card.average || 1);
    }
    // NACH mandates (SIP mandates are reported by the SIP insights above)
    for (const m of nach.started.filter((x) => x.cls !== "SIP")) add("nach-new", `New ${m.cls === "EMI" ? "EMI" : m.cls + " auto-debit"} mandate: ${shortName({ merchant: m.name })}, ${fmtINR(m.amount)} a month, first seen in ${b.label}.`, m.amount);
    for (const m of nach.stopped.filter((x) => x.cls !== "SIP")) add("nach-closed", `${m.cls === "EMI" ? "EMI" : m.cls + " auto-debit"} mandate ended: ${shortName({ merchant: m.name })} (${fmtINR(m.amount)} a month).`, m.amount);
  }

  // salary
  const sal = opts.salary;
  const sA = salaryForPeriod(sal, a), sB = salaryForPeriod(sal, b);
  if (sA > 0 && sB > 0) {
    const pct = ((sB - sA) / sA) * 100;
    if (Math.abs(pct) > 3) add("salary", `Salary ${pct > 0 ? "up" : "down"} ${Math.abs(pct).toFixed(1)}% (${fmtINR(sA)} → ${fmtINR(sB)}).`, sB - sA);
  } else if (sA > 0 && sB === 0 && !endsEarly) add("salary", `No salary credit counted in ${b.label} (${a.label}: ${fmtINR(sA)}).`, sA);
  const bonus = bonusForPeriod(sal, b);
  if (bonus > 0) add("bonus", `Bonus / variable credit of ${fmtINR(bonus)} from your employer in ${b.label}.`, bonus);

  // single outliers behind a category jump
  const aMerchants = new Set(a.txns.filter(isDebit).map((x) => normalizeMerchant(x.merchant)));
  for (const c of cats.filter((x) => x.delta > 0).slice(0, 3)) {
    const biggest = b.txns.filter((t) => countsAsSpend(t, spendX(opts)) && t.category === c.name).sort((x, y) => y.amount - x.amount)[0];
    if (!biggest || biggest.amount <= 0.5 * c.delta || c.a === 0 || aMerchants.has(normalizeMerchant(biggest.merchant))) continue; // a recurring charge isn't an outlier
    const adj = ((c.b - biggest.amount - c.a) / c.a) * 100;
    const word = Math.abs(adj) <= 10 ? "flat" : adj > 0 ? `up ${adj.toFixed(0)}%` : `down ${Math.abs(adj).toFixed(0)}%`;
    add("outlier", `Excluding the ${fmtINR(biggest.amount)} ${shortName(biggest)} purchase, ${c.name} was ${word}.`, biggest.amount);
  }

  // festive month well above the trailing average
  if (b.kind === "month") {
    const fest = festivalsInMonth(b.key);
    const trailing = groupByMonth(all).filter((m) => m.key < b.key && !m.isPartial).slice(-6); // partial-ness judged against the whole dataset
    if (fest.length && trailing.length >= 2 && !endsEarly) {
      const avg = trailing.reduce((s, m) => s + sum(m.txns.filter((t) => countsAsSpend(t, spendX(opts)))), 0) / trailing.length;
      if (avg > 0 && totalsB.out > avg * 1.25) add("festive", `${fest.join(" / ")} month: spending of ${fmtINR(totalsB.out)} is ${(((totalsB.out - avg) / avg) * 100).toFixed(0)}% above your ${trailing.length}-month average (${fmtINR(avg)}).`, totalsB.out - avg);
    }
  }
  // best insight of each kind first (so a small ₹50 price change isn't crowded out by big one-offs), then fill by impact
  const byImpact = out.slice().sort((x, y) => y.impact - x.impact);
  const picked = [];
  for (const i of byImpact) if (!picked.some((p) => p.kind === i.kind) && picked.length < 6) picked.push(i);
  for (const i of byImpact) if (!picked.includes(i) && picked.length < 6) picked.push(i);
  return picked.sort((x, y) => y.impact - x.impact);
}

/* ================= the comparison ================= */
export function compareMonths(a, b, opts = {}) {
  const o = { excludeCardBills: true, excludeInvestments: true, alignSalary: true, ...opts };
  const all = o.all || [...a.txns, ...b.txns];
  o.invest = o.invest || analyzeInvestments(all);
  o.cards = o.cards || analyzeCards(all);
  o.salary = o.salary || analyzeSalary(all, { align: o.alignSalary });
  const ta = totalsOf(a, spendX(o), o.salary), tb = totalsOf(b, spendX(o), o.salary);
  const totals = {
    in: change(ta.in, tb.in), out: change(ta.out, tb.out), net: change(ta.net, tb.net), count: change(ta.count, tb.count),
    savingsRate: { a: ta.savingsRate, b: tb.savingsRate, delta: ta.savingsRate !== null && tb.savingsRate !== null ? tb.savingsRate - ta.savingsRate : null },
    outPerDay: ta.outPerDay !== null || tb.outPerDay !== null ? change(ta.outPerDay ?? ta.out / 30, tb.outPerDay ?? tb.out / 30) : null,
  };
  const ca = byCategory(a, spendX(o)), cb = byCategory(b, spendX(o));
  const categories = [...new Set([...Object.keys(ca), ...Object.keys(cb)])].map((name) => ({ name, ...change(ca[name] || 0, cb[name] || 0) })).sort(byAbsDelta);

  const debitsA = a.txns.filter(isDebit), debitsB = b.txns.filter(isDebit);
  const upi = { a: upiBreakdown(a.txns), b: upiBreakdown(b.txns) };
  const groups = [];
  for (const s of IN.SECTIONS) {
    if (s.id === "upi") {
      for (const [id, label] of [["p2p", "UPI to people (P2P)"], ["p2m", "UPI to merchants (P2M)"]]) {
        groups.push({ id: "upi-" + id, section: "upi", label, ...change(upi.a[id].total, upi.b[id].total), countA: upi.a[id].count, countB: upi.b[id].count });
      }
      continue;
    }
    const test = s.id === "sips" ? (x) => o.invest.classes.get(x)?.type === "sip" && !o.invest.classes.get(x).bounced : s.test;
    const la = debitsA.filter(test), lb = debitsB.filter(test);
    groups.push({ id: s.id, section: s.id, label: s.label, ...change(sum(la), sum(lb)), countA: la.length, countB: lb.length });
  }
  groups.sort(byAbsDelta);

  const details = {
    upi,
    sips: { a: sipSummary(a.txns, o.invest), b: sipSummary(b.txns, o.invest), missing: b.kind === "month" ? missingSips(all, b.key, o.invest) : [], bounced: bouncedDebits(b.txns, o.invest), schedule: o.invest.schedule },
    nach: a.kind === "month" && b.kind === "month" ? nachChanges(all, a, b) : { started: [], stopped: [] },
    utilities: utilityComparison(all, b),
    rent: detectRent(all),
    cards: o.cards.cards.map((c) => {
      const inP = (p) => c.payments.filter((t) => p.monthKeys.includes(monthKey(t.date))).reduce((s, t) => s + t.amount, 0);
      return { id: c.id, name: c.name, a: inP(a), b: inP(b), flags: c.flags };
    }).filter((c) => c.a || c.b),
    salary: { a: salaryForPeriod(o.salary, a), b: salaryForPeriod(o.salary, b), bonusB: bonusForPeriod(o.salary, b), aligned: o.alignSalary },
  };
  return {
    a: { label: a.label, isPartial: !!a.isPartial, coveredDays: a.coveredDays || null },
    b: { label: b.label, isPartial: !!b.isPartial, coveredDays: b.coveredDays || null },
    totals, categories, groups, details,
    insights: buildInsights({ a, b, all, opts: o, cats: categories, totalsB: tb }),
  };
}
function sipSummary(txns, invest) {
  const by = new Map();
  for (const t of txns) {
    const c = invest.classes.get(t);
    if (!c || c.type !== "sip" || c.bounced || t.type !== "debit") continue;
    by.set(c.platform.name, (by.get(c.platform.name) || 0) + t.amount);
  }
  return [...by].map(([fund, amount]) => ({ fund, amount })).sort((x, y) => y.amount - x.amount);
}

/* ================= all-months view ================= */
export function monthMatrix(txns, { excludeCardBills = true, excludeInvestments = true, alignSalary = true } = {}) {
  const x = { cards: excludeCardBills, invest: excludeInvestments };
  const months = groupByMonth(txns);
  const salary = analyzeSalary(txns, { align: alignSalary });
  const festive = festiveMonths(months.map((m) => m.key));
  const totals = {};
  months.forEach((m) => { for (const [c, v] of Object.entries(byCategory(m, x))) (totals[c] = totals[c] || {})[m.key] = v; });
  const rows = Object.entries(totals).map(([category, perMonth]) => ({ category, values: months.map((m) => perMonth[m.key] || 0), total: Object.values(perMonth).reduce((s, v) => s + v, 0) })).sort((x, y) => y.total - x.total);
  const stats = months.map((m) => totalsOf(m, x, salary));
  return { months: months.map((m) => ({ key: m.key, label: m.label, isPartial: m.isPartial, festive: festive[m.key] || [] })), rows, in: stats.map((s) => s.in), out: stats.map((s) => s.out), net: stats.map((s) => s.net) };
}

/* ================= tax view (old regime, organizer only) ================= */
export const LIMIT_80C = 150000, LIMIT_80TTA = 10000;
export const TAX_NOTE = "Organizer only, not tax advice. These deductions apply under the old tax regime.";
export function taxSummary(txns, startYear, { homeLoanPrincipal = 0 } = {}) {
  const from = new Date(startYear, 3, 1), to = new Date(startYear + 1, 3, 1);
  const fy = txns.filter((t) => t.date >= from && t.date < to);
  const debits = fy.filter(isDebit);
  const pick = (pred) => { const list = debits.filter(pred); return { total: sum(list), count: list.length }; };
  const elss = pick((t) => IN.ELSS_RE.test(t.desc.toLowerCase())), ppf = pick((t) => IN.PPF_RE.test(t.desc.toLowerCase())), life = pick((t) => IN.isLifeInsurance(t.desc));
  const c80 = { elss, ppf, life, homeLoan: { total: Math.max(0, homeLoanPrincipal), count: 0 } };
  const total80C = elss.total + ppf.total + life.total + c80.homeLoan.total;
  const health = pick((t) => IN.isHealthInsurance(t.desc));
  const interest = sum(fy.filter((t) => t.type === "credit" && t.category === "Interest"));
  return {
    fy: fyLabel(startYear),
    c80: { ...c80, total: total80C, limit: LIMIT_80C, deductible: Math.min(total80C, LIMIT_80C), pct: Math.min(100, (total80C / LIMIT_80C) * 100) },
    d80: health,
    rent: pick((t) => t.category === "Rent & Housing"),
    tta: { earned: interest, limit: LIMIT_80TTA, deductible: Math.min(interest, LIMIT_80TTA), capped: interest > LIMIT_80TTA },
  };
}
export function formatTta(tta) {
  return tta.capped
    ? `${fmtINR(tta.deductible)} of ${fmtINR(tta.limit)} limit (${fmtINR(tta.earned)} earned, ${fmtINR(tta.earned - tta.limit)} above the limit)`
    : `${fmtINR(tta.deductible)} of ${fmtINR(tta.limit)} limit`;
}
