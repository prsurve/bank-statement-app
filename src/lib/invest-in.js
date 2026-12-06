import { REGISTRY } from "./invest-platforms-in.js";
import { monthKey, dayDiff, parseMonthKey, prevMonthKey } from "./dates.js";
import { normalizeMerchant } from "./merchant.js";

/* Structured detector for Indian investments: brokers, MF platforms, fund houses, NPS/PPF/gold/FD...
   Pure functions. Platforms live in invest-platforms-in.js; this file holds the rules. */

/* ---------- narration markers (all word-boundary, no bare substrings) ---------- */
const w = (src) => new RegExp(`(?:^|[^a-z])(?:${src})(?![a-z])`);
const MARK = {
  nach: new RegExp("(?:^|[^a-z])(?:nach|ach|ecs|e-?mandate|enach|mandate|standing instruction|auto[\\s-]?debit)(?![a-z])|(?:^|[^a-z])si-"),
  mf: w("mf|mutual[\\s._-]*funds?|sip|folio"),
  sip: w("sip"),
  bounce: w("return(?:ed)?|rtn|rev|reversal|bounce[d]?|insuff\\w*|unpaid|dishonou?r(?:ed)?"),
  charge: w("chg|chgs|charges?|penalty|fees?"),
  ipo: w("ipo|asba"),
  ipoWeak: w("upi[\\s._-]*mandate|block(?:ed)?|appl"),
  exchange: w("nse|bse|nsccl|iccl"),
  refund: w("refund(?:ed)?|unblock(?:ed)?|un-block|release[d]?|reversal"),
  dividend: new RegExp("(?:^|[^a-z])(?:div|dividend|idcw)(?![a-z])|(?:^|[^a-z])n?ach[\\s._-]*c(?:r)?(?![a-z])"),
  // an ECS / NACH credit: how listed companies and AMCs pay dividends, with or without "Ltd" or "Div" in the narration
  achCredit: new RegExp("(?:^|[^a-z])(?:n?ach|ecs)[\\s._-]*c(?:r)?(?![a-z])"),
  divWord: new RegExp("(?:^|[^a-z])(?:div\\w*|dividend|idcw|\\d*int(?:erim)?)(?![a-z])|intdiv|int[\\s.]*div"),
  redeem: w("redemption|redeem(?:ed)?|payout|proceeds|withdrawal|withdraw"),
  interest: new RegExp("(?:^|[^a-z])(?:interest|int[\\s.]*cr|coupon)(?![a-z])"),
  maturity: w("maturity|matured|premat\\w*"),
  fundAdd: w("funds?|add|deposit|pay[\\s-]?in|top[\\s-]?up|wallet"),
  company: w("ltd|limited|corp|corporation|industries|bank|inc"),
  notDividend: w("pvt|private|salary|sal|payroll|wages|bonus|reimb\\w*|refund|cashback|emi|loan|dbt|subsid\\w*|pension|epfo|tax|itr|insurance|premium|claim|maturity|matured|lic|sbi\\s*life|hdfc\\s*life|settlement|reversal|returned?|rev"),
};
const flagsOf = (d) => Object.fromEntries(Object.entries(MARK).map(([k, re]) => [k, re.test(d)]));

/* ---------- platform matching ---------- */
const TIER = { amc: 0, mf_platform: 1, other_investment: 2, broker: 3, intermediary: 4 };
const MATCHERS = REGISTRY.map((entry, index) => ({ entry, index, strong: entry.patterns, weak: entry.weak || [] }));

const UNKNOWN_SIP = { id: "unknown_sip", name: "SIP (fund house not named)", kind: "mf_platform" };
const pub = (e) => ({ id: e.id, name: e.name, kind: e.kind });
function matchPlatforms(d) {
  const hits = [];
  for (const m of MATCHERS) {
    if (m.strong.some((re) => re.test(d))) hits.push({ ...m, isWeak: false });
    else if (m.weak.some((re) => re.test(d))) hits.push({ ...m, isWeak: true });
  }
  const order = (a, b) => (a.isWeak - b.isWeak) || (TIER[a.entry.kind] - TIER[b.entry.kind]) || (a.index - b.index);
  const gateway = hits.find((h) => h.entry.gateway);
  const markers = hits.filter((h) => h.entry.marker);
  const rest = hits.filter((h) => !h.entry.gateway && !h.entry.marker).sort(order);
  const primary = rest.find((h) => h.entry.kind !== "intermediary") || null;
  const intermediary = rest.find((h) => h.entry.kind === "intermediary") || null;
  return { primary, intermediary, gateway, nachMarker: markers.length > 0 };
}

const OUT_TYPES = ["sip", "lumpsum_mf", "broker_deposit", "broker_mandate", "ipo", "nps", "ppf_ssy", "gold", "fd_rd", "bonds", "p2p", "us_stocks", "other"];
const IN_TYPES = ["mf_redemption", "broker_withdrawal", "dividend", "ipo_refund", "interest", "maturity", "other"];
export { OUT_TYPES, IN_TYPES };

/* ---------- single-narration classification ---------- */
/** Classify one narration (no history). Returns null when it isn't an investment. */
export function classifyNarration(desc, txnType = "debit") {
  const d = String(desc || "").toLowerCase();
  const m = matchPlatforms(d);
  const f = flagsOf(d);
  const credit = txnType === "credit";
  const direction = credit ? "in" : "out";
  const primary = m.primary, inter = m.intermediary;
  const entry = (primary || inter || {}).entry;

  const make = (platform, kind, type, confidence, reason, extra = {}) => ({
    platform, kind, type, direction, confidence, reason, via: m.gateway ? m.gateway.entry.name : null,
    intermediary: inter ? pub(inter.entry) : null, ...extra,
  });

  if (!entry) {
    // dividends from listed companies name no platform at all ("ACH C- SOME COMPANY LIMITED"); private
    // companies and salary / refund narrations are excluded so payroll isn't read as a dividend
    if (credit && !f.bounce && !MARK.notDividend.test(d) && ((f.dividend && f.company) || f.achCredit)) return make(null, "other_investment", "dividend", "medium", f.divWord || f.company ? "dividend credit from a listed company" : "ACH credit from a company or AMC (dividend candidate)");
    // an auto-debit that says SIP but names no fund house
    if (!credit && f.nach && f.sip && !f.bounce) return make(UNKNOWN_SIP, "mf_platform", "sip", "medium", "auto-debit SIP (fund house not named)");
    return null; // a payment gateway on its own is never an investment
  }
  const platform = pub(entry);
  const kind = entry.kind;
  const weak = !!(primary && primary.isWeak);
  const mfRoute = kind === "amc" || kind === "mf_platform" || kind === "intermediary" || !!inter || (kind === "broker" && f.mf);
  const nach = f.nach || m.nachMarker;

  if (credit) {
    if (f.bounce) return make(platform, kind, "other", "medium", "reversal of a failed debit", { bounced: true });
    if (f.refund && (f.ipo || kind === "broker" || f.exchange)) return make(platform, kind, "ipo_refund", f.ipo ? "high" : "medium", "IPO refund / unblock");
    if (f.dividend && (kind === "amc" || kind === "mf_platform" || mfRoute)) return make(platform, kind, "dividend", "high", "dividend / IDCW credit");
    if (kind === "other_investment") {
      if (f.maturity) return make(platform, kind, "maturity", "high", "maturity proceeds");
      if (f.interest) return make(platform, kind, "interest", "high", "interest credit");
      return make(platform, kind, "other", weak ? "low" : "medium", "credit from an investment product");
    }
    if (mfRoute) return make(platform, kind, "mf_redemption", f.redeem ? "high" : "medium", f.redeem ? "mutual fund redemption" : "credit from a mutual fund route");
    if (kind === "broker") return make(platform, kind, "broker_withdrawal", f.redeem ? "high" : "medium", f.redeem ? "broker payout / withdrawal" : "credit from a broker");
    return make(platform, kind, "other", "low", "credit from an investment intermediary");
  }

  // debits
  if (f.bounce) {
    if (f.charge) return make(platform, kind, "other", "medium", "return / bounce charge", { bounceCharge: true });
    return make(platform, kind, mfRoute ? "sip" : "other", "medium", "failed or returned debit", { bounced: true });
  }
  const ipoStrong = f.ipo && (kind === "broker" || kind === "intermediary" || f.exchange || /asba/.test(d));
  const ipoWeak = f.ipoWeak && (kind === "broker" || f.exchange) && (f.ipo || /asba/.test(d));
  if (ipoStrong || ipoWeak) return make(platform, kind, "ipo", "high", "IPO application (ASBA / UPI mandate)");

  if (kind === "other_investment") return make(platform, kind, entry.type || "other", weak ? "low" : "high", weak ? "ambiguous keyword only" : `${entry.name} payment`);
  if (mfRoute) {
    if (nach || f.sip) return make(platform, kind, "sip", "high", nach ? "auto-debit mandate to an MF route" : "SIP in the narration");
    return make(platform, kind, "lumpsum_mf", f.mf ? "high" : "medium", "payment to a mutual fund route");
  }
  // a mandate debit to a broker with no fund-add wording may be a Coin-style SIP, or just a recurring top-up: medium confidence, the user decides
  if (kind === "broker" && nach && !f.fundAdd) return make(platform, kind, "broker_mandate", "medium", "Broker mandate, possible SIP");
  if (kind === "broker") return make(platform, kind, "broker_deposit", f.fundAdd ? "high" : "medium", f.fundAdd ? "funds added to broker" : "payment to a broker");
  return make(platform, kind, "other", "low", "payment to an investment intermediary");
}

/** Used by categorize(): does this narration count as an investment (not just a weak hint)? */
export function isInvestmentNarration(desc, txnType = "debit") {
  const c = classifyNarration(desc, txnType);
  return !!c && c.confidence !== "low" && !c.bounceCharge;
}
export const isSipNarration = (desc) => { const c = classifyNarration(desc, "debit"); return !!c && c.type === "sip" && !c.bounced; };
export const fundHouseName = (desc) => { const c = classifyNarration(desc, "debit"); return c && c.platform ? c.platform.name : null; };

/* ---------- history-aware classification ---------- */
const similar = (a, b) => Math.abs(a - b) <= 0.02 * Math.max(a, b);
/** A step-up is a round-number increase (e.g. 5,000 to 5,500). */
const stepUp = (prev, cur) => cur > prev && cur <= prev * 1.5 && Number.isInteger(prev) && Number.isInteger(cur) && (cur - prev) % 50 === 0;
const nextMonthDate = (d) => { const t = new Date(d.getFullYear(), d.getMonth() + 1, 1); return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())); };
const dayNear = (prev, cur) => Math.abs(dayDiff(nextMonthDate(prev), cur)) <= 4;

/** Chains of debits to one platform in consecutive months with a similar amount (or step-up) on a similar day. */
function recurrenceChains(items) {
  const chains = [];
  for (const it of items.slice().sort((a, b) => a.t.date - b.t.date)) {
    const mk = monthKey(it.t.date);
    const chain = chains.find((c) => {
      const last = c[c.length - 1];
      return monthKey(last.t.date) === prevMonthKey(mk) && (similar(last.t.amount, it.t.amount) || stepUp(last.t.amount, it.t.amount)) && dayNear(last.t.date, it.t.date);
    });
    if (chain) chain.push(it); else chains.push([it]);
  }
  return chains;
}

const CONFIRMED = new Set(["Investments", "Investment Returns"]);
const withinDays = (a, b, n) => Math.abs(dayDiff(a, b)) <= n;

/** Classify every transaction, using the whole list as history. Returns Map(txn -> classification). */
export function classifyAll(txns, { rules = [] } = {}) {
  // "confirm" chips create a Phase 5 rule (merchant -> Investments / Investment Returns)
  const ruleKeys = new Set(rules.filter((r) => CONFIRMED.has(r.category)).map((r) => r.type + "|" + r.match));
  const out = new Map();
  for (const t of txns) {
    let c = classifyNarration(t.desc, t.type);
    const ruled = ruleKeys.has(t.type + "|" + normalizeMerchant(t.merchant));
    if (ruled || (!c && CONFIRMED.has(t.category))) {
      // the user (or a rule) confirmed this row is an investment
      c = c ? { ...c, ...(c.type === "broker_mandate" ? { type: "sip" } : {}), confidence: "high", reason: c.reason + " (confirmed by you)", confirmed: true }
        : { platform: null, kind: "other_investment", type: t.type === "credit" ? "other" : "other", direction: t.type === "credit" ? "in" : "out", confidence: "high", reason: "confirmed by you", confirmed: true, via: null, intermediary: null };
    }
    if (c) out.set(t, { ...c });
  }

  // recurring: the same platform, similar amount and day, in 2+ consecutive months
  const byPlatform = new Map();
  for (const [t, c] of out) {
    if (t.type !== "debit" || !c.platform || c.bounced || c.bounceCharge || c.confirmed && !c.platform) continue;
    if (!byPlatform.has(c.platform.id)) byPlatform.set(c.platform.id, []);
    byPlatform.get(c.platform.id).push({ t, c });
  }
  for (const items of byPlatform.values()) {
    for (const chain of recurrenceChains(items)) {
      if (chain.length < 2) continue;
      for (const { c } of chain) {
        c.recurring = true;
        if (c.type === "lumpsum_mf") { c.type = "sip"; c.confidence = c.confirmed ? "high" : "low"; c.reason = "recurring: same platform, similar amount, same day each month"; }
        else if (c.type === "broker_deposit") c.reason += " (recurring, not a SIP: no mutual fund marker)";
        else if (c.type === "broker_mandate") c.reason = "Broker mandate, possible SIP (recurring: confirm to track it as a SIP)";
      }
    }
  }

  // bounces: a reversal / returned-debit event, the debit it undoes, and the return charge
  const events = [...out].filter(([t, c]) => c.bounced && c.platform).map(([t, c]) => ({ t, c }));
  for (const ev of events) {
    for (const [t, c] of out) {
      if (t === ev.t || t.type !== "debit" || c.type !== "sip" || c.bounced || !c.platform || c.platform.id !== ev.c.platform.id) continue;
      if (ev.t.type === "credit" && similar(t.amount, ev.t.amount) && dayDiff(t.date, ev.t.date) >= -1 && dayDiff(t.date, ev.t.date) <= 10) { c.bounced = true; c.reason += " (bounced)"; c.bounceEvent = ev.t.id; }
    }
  }
  for (const t of txns) {
    if (t.type !== "debit" || out.get(t)?.bounceCharge) continue;
    const d = String(t.desc).toLowerCase();
    if (!(MARK.bounce.test(d) && MARK.charge.test(d) && (MARK.nach.test(d) || MARK.mf.test(d) || MARK.bounce.test(d)))) continue;
    const ev = events.filter((e) => withinDays(e.t.date, t.date, 7)).sort((a, b) => Math.abs(dayDiff(a.t.date, t.date)) - Math.abs(dayDiff(b.t.date, t.date)))[0];
    if (!ev) continue;
    const base = out.get(t);
    out.set(t, { ...(base || {}), platform: ev.c.platform, kind: ev.c.kind, type: "other", direction: "out", confidence: "medium", reason: "return charge linked to a bounced debit", bounceCharge: true, linkedTo: ev.t.id, via: null, intermediary: null });
    ev.c.charge = (ev.c.charge || 0) + t.amount;
  }
  for (const [, c] of out) if (c.bounceEvent !== undefined) { const ev = events.find((e) => e.t.id === c.bounceEvent); if (ev && ev.c.charge) c.charge = ev.c.charge; }

  // IPO refunds: link to the application with the same amount
  const apps = [...out].filter(([t, c]) => c.type === "ipo" && t.type === "debit").sort((a, b) => a[0].date - b[0].date);
  for (const [t, c] of out) {
    if (c.type !== "ipo_refund") continue;
    const app = apps.find(([a, ac]) => !ac.refundedBy && Math.abs(a.amount - t.amount) < 0.01 && dayDiff(a.date, t.date) >= 0 && dayDiff(a.date, t.date) <= 30);
    if (app) { app[1].refundedBy = t.id; c.linkedTo = app[0].id; }
  }
  return out;
}

/** Classify one transaction against a history of others. */
export function classifyInvestment(txn, history = [], opts) {
  const all = history.includes(txn) ? history : [...history, txn];
  return classifyAll(all, opts).get(txn) || null;
}

/* ---------- SIP schedule ---------- */
const median = (a) => { const s = a.slice().sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const nextKey = (k) => { const { y, m } = parseMonthKey(k); return monthKey(new Date(y, m + 1, 1)); };
const clampDay = (k, day) => { const { y, m } = parseMonthKey(k); return new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate())); };
const MISS_GRACE_DAYS = 5;

/** SIPs grouped by (platform, approximate amount) with a month-by-month paid / missed / bounced timeline. */
export function buildSipSchedule(txns, classes = classifyAll(txns)) {
  if (!txns.length) return [];
  const dataEnd = txns.reduce((m, t) => (t.date > m ? t.date : m), txns[0].date);
  const endKey = monthKey(dataEnd);
  const sips = [...classes].filter(([t, c]) => c.type === "sip" && t.type === "debit" && c.platform && !c.bounceCharge).map(([t, c]) => ({ t, c }));
  const byPlatform = new Map();
  for (const s of sips) { if (!byPlatform.has(s.c.platform.id)) byPlatform.set(s.c.platform.id, []); byPlatform.get(s.c.platform.id).push(s); }

  const out = [];
  for (const items of byPlatform.values()) {
    const series = [];
    for (const it of items.slice().sort((a, b) => a.t.date - b.t.date)) {
      const mk = monthKey(it.t.date);
      const s = series.find((x) => { const last = x[x.length - 1]; return monthKey(last.t.date) !== mk && (similar(last.t.amount, it.t.amount) || stepUp(last.t.amount, it.t.amount)); });
      if (s) s.push(it); else series.push([it]);
    }
    for (const s of series) {
      const startKey = monthKey(s[0].t.date);
      const usualDay = Math.round(median(s.map((x) => x.t.date.getDate())));
      const byMonth = new Map(s.map((x) => [monthKey(x.t.date), x]));
      const months = [];
      for (let k = startKey; k <= endKey; k = nextKey(k)) {
        const hit = byMonth.get(k);
        if (hit) { months.push({ key: k, status: hit.c.bounced ? "bounced" : "paid", amount: hit.t.amount, txn: hit.t, charge: hit.c.charge || 0 }); continue; }
        const due = new Date(clampDay(k, usualDay).getTime() + MISS_GRACE_DAYS * 86400000);
        months.push({ key: k, status: due <= dataEnd ? "missed" : "pending", amount: null });
      }
      const covered = months.filter((m) => m.status !== "pending");
      let tail = 0;
      for (let i = covered.length - 1; i >= 0 && covered[i].status === "missed"; i--) tail++;
      const paid = s.filter((x) => !x.c.bounced);
      const changes = [];
      for (let i = 1; i < s.length; i++) if (s[i].t.amount !== s[i - 1].t.amount) changes.push({ key: monthKey(s[i].t.date), from: s[i - 1].t.amount, to: s[i].t.amount, kind: s[i].t.amount > s[i - 1].t.amount ? "step-up" : "step-down" });
      const lastPaidKey = paid.length ? monthKey(paid[paid.length - 1].t.date) : startKey;
      let next = clampDay(nextKey(lastPaidKey), usualDay);
      while (next <= dataEnd) next = clampDay(nextKey(monthKey(next)), usualDay);
      const bouncedKeys = months.filter((m) => m.status === "bounced").map((m) => m.key);
      out.push({
        id: `${s[0].c.platform.id}:${Math.round(s[s.length - 1].t.amount)}:${startKey}`,
        platform: s[0].c.platform,
        amount: s[s.length - 1].t.amount,
        usualDay, startKey, months, changes,
        missed: months.filter((m) => m.status === "missed").map((m) => m.key),
        bounced: bouncedKeys,
        stopped: tail >= 2,
        stoppedSince: tail >= 2 ? covered[covered.length - tail].key : null,
        nextExpected: next,
        confidence: s.some((x) => x.c.confidence === "low") ? "low" : s.some((x) => x.c.confidence === "medium") ? "medium" : "high",
        txns: s.map((x) => x.t),
      });
    }
  }
  return out.sort((a, b) => b.amount - a.amount);
}

/** Collapse identical SIPs (same platform, amount and day, e.g. fifteen Rs 1,000 SIPs) into one row with a count. */
export function groupSchedule(schedule) {
  const rank = { bounced: 3, missed: 2, paid: 1, pending: 0 };
  const by = new Map();
  for (const s of schedule) {
    const k = [s.platform.id, s.amount, s.usualDay, s.startKey].join("|");
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(s);
  }
  return [...by.values()].map((list) => {
    const first = list[0];
    const months = first.months.map((m, i) => {
      const worst = list.map((s) => s.months[i]).reduce((a, b) => (rank[b.status] > rank[a.status] ? b : a));
      return { key: m.key, status: worst.status, amount: list.reduce((sum, s) => sum + (s.months[i].amount || 0), 0) };
    });
    return { ...first, count: list.length, total: first.amount * list.length, months, members: list };
  }).sort((a, b) => b.total - a.total);
}

/** Raw SIP events for one month (compare-in turns these into insight text). */
export function sipEvents(schedule, key) {
  const ev = [];
  for (const s of schedule) {
    const m = s.months.find((x) => x.key === key);
    if (m && m.status === "missed") ev.push({ kind: "missed-sip", sip: s });
    if (m && m.status === "bounced") ev.push({ kind: "bounced-sip", sip: s, amount: m.amount, charge: m.charge });
    if (s.startKey === key && s.months.length >= 1 && s.txns.length >= 1 && key !== schedule.dataStart) ev.push({ kind: "new-sip", sip: s });
    for (const c of s.changes) if (c.key === key) ev.push({ kind: c.kind, sip: s, change: c });
    if (s.stopped && s.stoppedSince && s.months[s.months.length - 1].key === key) ev.push({ kind: "stopped-sip", sip: s });
  }
  return ev;
}
export const LARGE_BROKER_WITHDRAWAL = 50000;

/* ---------- dashboard summary ---------- */
export function summarizeInvestments(txns, classes = classifyAll(txns)) {
  const rows = [...classes].map(([t, c]) => ({ t, c })).filter(({ c }) => !c.bounceCharge && !c.bounced);
  const money = { out: 0, in: 0 };
  const perMonth = {}, byType = {}, byPlatform = {};
  const bump = (o, k, init) => (o[k] = o[k] || init());
  for (const { t, c } of rows) {
    const dir = c.direction;
    money[dir] += t.amount;
    const mk = monthKey(t.date);
    bump(perMonth, mk, () => ({ key: mk, out: 0, in: 0 }))[dir] += t.amount;
    const ty = bump(byType, dir + ":" + c.type, () => ({ type: c.type, direction: dir, total: 0, count: 0 }));
    ty.total += t.amount; ty.count++;
    const pid = c.platform ? c.platform.id : "unknown";
    const p = bump(byPlatform, pid, () => ({ id: pid, name: c.platform ? c.platform.name : "Other / unknown", kind: c.kind, out: 0, in: 0, count: 0 }));
    p[dir] += t.amount; p.count++;
  }
  const platforms = Object.values(byPlatform).map((p) => ({ ...p, net: p.out - p.in })).sort((a, b) => b.out + b.in - (a.out + a.in));
  const brokerFlow = platforms.filter((p) => rows.some(({ c }) => c.platform && c.platform.id === p.id && (c.type === "broker_deposit" || c.type === "broker_mandate" || c.type === "broker_withdrawal"))).map((p) => {
    const mine = rows.filter(({ c }) => c.platform && c.platform.id === p.id);
    const deposits = mine.filter(({ c }) => c.type === "broker_deposit" || c.type === "broker_mandate").reduce((s, { t }) => s + t.amount, 0);
    const withdrawals = mine.filter(({ c }) => c.type === "broker_withdrawal").reduce((s, { t }) => s + t.amount, 0);
    return { id: p.id, name: p.name, deposits, withdrawals, net: deposits - withdrawals };
  });
  const ipos = rows.filter(({ c, t }) => c.type === "ipo" && t.type === "debit").map(({ t, c }) => ({ txn: t, status: c.refundedBy !== undefined ? "refunded" : "pending" }));
  const ipo = {
    items: ipos,
    applied: ipos.reduce((s, i) => s + i.txn.amount, 0),
    refunded: ipos.filter((i) => i.status === "refunded").reduce((s, i) => s + i.txn.amount, 0),
    pending: ipos.filter((i) => i.status === "pending").reduce((s, i) => s + i.txn.amount, 0),
  };
  const low = [...classes].filter(([, c]) => c.confidence === "low").map(([t, c]) => ({ txn: t, cls: c }));
  // broker mandate debits that could be SIPs: tracked as SIPs (and missed-SIP alerts start) only after the user confirms
  const mandates = [...classes].filter(([, c]) => c.type === "broker_mandate" && !c.confirmed).map(([t, c]) => ({ txn: t, cls: c }));
  return {
    invested: money.out, returned: money.in, net: money.out - money.in,
    perMonth: Object.values(perMonth).sort((a, b) => (a.key < b.key ? -1 : 1)).map((m) => ({ ...m, net: m.out - m.in })),
    byType: Object.values(byType), platforms, brokerFlow, ipo, low, mandates,
  };
}

/** One call for the app: classes + SIP schedule + summary. */
export function analyzeInvestments(txns, opts) {
  const classes = classifyAll(txns, opts);
  const schedule = buildSipSchedule(txns, classes);
  return { classes, schedule, summary: summarizeInvestments(txns, classes), txns };
}

/** Large broker payouts in a month (alert candidates). */
export function largeBrokerWithdrawals(analysis, key, min = LARGE_BROKER_WITHDRAWAL) {
  return [...analysis.classes].filter(([t, c]) => c.type === "broker_withdrawal" && monthKey(t.date) === key && t.amount >= min).map(([t, c]) => ({ txn: t, platform: c.platform }));
}
export const investMerchantKey = (t) => normalizeMerchant(t.merchant);
