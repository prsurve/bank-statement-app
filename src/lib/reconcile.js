import { toNumber } from "./parse.js";

/* Reconciliation: does what we parsed agree with what the statement itself says?
   Three independent checks, all pure:
   1. the running-balance chain (each row's balance = previous balance -/+ its amount)
   2. the printed summary (opening / closing balance, debit and credit totals and counts) vs the parsed rows
   3. the printed summary vs itself (opening + credits - debits = closing)
   Nothing here changes data; it only reports. */

const AMT_G = /-?[\d,]+\.\d{2}/g;
const hasAmt = (s) => /-?[\d,]+\.\d{2}/.test(s);
const INT = /^\d{1,7}$/;
const labelDefs = [
  ["opening", /opening\s*bal(?:ance)?/i],
  ["debitTotal", /(?:debit|withdrawal|dr)\s*(?:amount|amt|total)?s?(?!\s*count)/i],
  ["creditTotal", /(?:credit|deposit|cr)\s*(?:amount|amt|total)?s?(?!\s*count)/i],
  ["closing", /closing\s*bal(?:ance)?/i],
];
const orderedLabels = (line) => {
  const hits = [];
  for (const [key, re] of labelDefs) { const m = re.exec(line); if (m) hits.push({ key, at: m.index }); }
  return hits.sort((a, b) => a.at - b.at).map((h) => h.key);
};

/** Find the printed statement summary in the page-furniture lines. Returns only what it can read, or null. */
export function parseSummary(lines) {
  const out = {};
  for (let i = 0; i < lines.length; i++) {
    const line = String(lines[i]);
    const next = String(lines[i + 1] || "");
    // table form: "Opening Balance  Debit Amount  Credit Amount  Closing Balance" over a row of numbers
    const nums = next.match(AMT_G);
    if (nums && !hasAmt(line)) {
      const keys = orderedLabels(line);
      if (keys.length >= 2 && keys.length === nums.length) keys.forEach((k, j) => { out[k] = toNumber(nums[j]); });
    }
    // count form: "Debit Count  Credit Count" over two integers
    if (/debit\s*count/i.test(line) && /credit\s*count/i.test(line)) {
      const ints = next.trim().split(/\s+/).filter((x) => INT.test(x));
      if (ints.length >= 2) {
        const debitFirst = line.search(/debit\s*count/i) < line.search(/credit\s*count/i);
        out.debitCount = +ints[debitFirst ? 0 : 1];
        out.creditCount = +ints[debitFirst ? 1 : 0];
      }
    }
    // single-line forms ("Opening Balance : 1,000.00")
    const one = line.match(/^(opening|closing)\s*bal(?:ance)?\s*[:-]?\s*(-?[\d,]+\.\d{2})/i);
    if (one && out[one[1].toLowerCase()] === undefined) out[one[1].toLowerCase()] = toNumber(one[2]);
  }
  return Object.keys(out).length ? out : null;
}

const r2 = (n) => Math.round(n * 100) / 100;
const SAME = 0.01;

/** Running-balance chain. Same-day rows may be listed newest-first, so each day is tried in both orders. */
export function checkChain(txns, opening = null) {
  const withBal = txns.filter((t) => t.balance !== null && t.balance !== undefined);
  if (withBal.length < 2 && !(withBal.length && opening !== null)) return { checked: 0, bad: [], amount: 0 };
  const days = [];
  for (const t of withBal) {
    const k = +t.date;
    if (days.length && days[days.length - 1].k === k) days[days.length - 1].rows.push(t); else days.push({ k, rows: [t] });
  }
  const step = (prev, t) => r2(prev + (t.type === "credit" ? t.amount : -t.amount));
  const run = (prev, rows) => {
    const bad = [];
    let p = prev;
    for (const t of rows) {
      if (p !== null && Math.abs(step(p, t) - t.balance) > SAME) bad.push({ t, diff: r2(t.balance - step(p, t)) });
      p = t.balance;
    }
    return bad;
  };
  const bad = [];
  let prev = opening;
  let checked = 0;
  for (const d of days) {
    const fwd = run(prev, d.rows);
    const reversed = d.rows.slice().reverse();
    const rev = d.rows.length > 1 ? run(prev, reversed) : fwd;
    const use = rev.length < fwd.length ? { rows: reversed, bad: rev } : { rows: d.rows, bad: fwd };
    bad.push(...use.bad);
    checked += use.rows.length - (prev === null ? 1 : 0);
    prev = use.rows[use.rows.length - 1].balance;
  }
  return { checked, bad, amount: r2(bad.reduce((s, b) => s + Math.abs(b.diff), 0)) };
}

/** Compare parsed rows with the printed summary and the balance chain. */
export function reconcile(txns, summary = null) {
  const drRows = txns.filter((t) => t.type === "debit");
  const crRows = txns.filter((t) => t.type === "credit");
  const debit = r2(drRows.reduce((s, t) => s + t.amount, 0));
  const credit = r2(crRows.reduce((s, t) => s + t.amount, 0));
  const issues = []; // { what, rows, amount }
  let verified = false;

  const chain = checkChain(txns, summary && summary.opening !== undefined ? summary.opening : null);
  if (chain.checked > 0) {
    verified = true;
    if (chain.bad.length) issues.push({ what: "running balance does not follow the rows", rows: chain.bad.length, amount: chain.amount });
  }
  if (summary) {
    if (summary.debitTotal !== undefined) {
      verified = true;
      if (Math.abs(summary.debitTotal - debit) > SAME) issues.push({ what: "debit total differs from the statement summary", rows: summary.debitCount !== undefined ? Math.abs(summary.debitCount - drRows.length) : 0, amount: r2(Math.abs(summary.debitTotal - debit)) });
    }
    if (summary.creditTotal !== undefined) {
      verified = true;
      if (Math.abs(summary.creditTotal - credit) > SAME) issues.push({ what: "credit total differs from the statement summary", rows: summary.creditCount !== undefined ? Math.abs(summary.creditCount - crRows.length) : 0, amount: r2(Math.abs(summary.creditTotal - credit)) });
    }
    if (summary.debitCount !== undefined) {
      verified = true;
      if (summary.debitTotal === undefined && summary.debitCount !== drRows.length) issues.push({ what: "debit count differs from the statement summary", rows: Math.abs(summary.debitCount - drRows.length), amount: 0 });
    }
    if (summary.creditCount !== undefined) {
      verified = true;
      if (summary.creditTotal === undefined && summary.creditCount !== crRows.length) issues.push({ what: "credit count differs from the statement summary", rows: Math.abs(summary.creditCount - crRows.length), amount: 0 });
    }
    if ([summary.opening, summary.closing, summary.debitTotal, summary.creditTotal].every((v) => v !== undefined)) {
      const gap = r2(summary.opening + summary.creditTotal - summary.debitTotal - summary.closing);
      if (Math.abs(gap) > SAME) issues.push({ what: "the statement's own summary does not add up", rows: 0, amount: Math.abs(gap) });
    }
    const last = txns.filter((t) => t.balance !== null && t.balance !== undefined).pop();
    if (summary.closing !== undefined && last) {
      verified = true;
      if (Math.abs(last.balance - summary.closing) > SAME) issues.push({ what: "last balance differs from the printed closing balance", rows: 0, amount: r2(Math.abs(last.balance - summary.closing)) });
    }
  }
  if (!verified) return { status: "unverified", rows: 0, amount: 0, issues: [], debit, credit, message: "Couldn't verify: this file has no running balance or printed summary to check against." };
  if (!issues.length) return { status: "ok", rows: 0, amount: 0, issues, debit, credit, message: "Reconciled" };
  // the headline is the largest single gap, not a sum of overlapping symptoms of one missing row
  const rows = Math.max(...issues.map((i) => i.rows), 1);
  const amount = Math.max(...issues.map((i) => i.amount));
  return { status: "mismatch", rows, amount, issues, debit, credit, message: `${rows} row${rows === 1 ? "" : "s"} / amount ${amount.toFixed(2)} don't match` };
}
