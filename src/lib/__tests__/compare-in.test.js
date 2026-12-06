import { describe, it, expect } from "vitest";
import {
  fmtINR, fmtShort, change, groupByMonth, groupByFY, groupByQuarter, comparableFY, defaultMonthPair,
  analyzeSalary, salaryChanges, salaryMonthKey, compareMonths, upiBreakdown, utilityBills, utilityComparison,
  detectRent, missingSips, nachChanges, taxSummary, formatTta, monthMatrix, festiveMonths,
} from "../compare-in.js";
import { categorize } from "../categories.js";
import { merchantOf } from "../parse.js";

let id = 0;
const tx = (y, m, d, desc, amount, type = "debit") => ({
  id: id++, date: new Date(y, m - 1, d), desc, amount, type,
  category: categorize(desc, type === "credit"), merchant: merchantOf(desc), balance: null,
});
const cr = (y, m, d, desc, amount) => tx(y, m, d, desc, amount, "credit");
const month = (txns, key) => groupByMonth(txns).find((m) => m.key === key);
const cmp = (txns, ka, kb, opts) => compareMonths(month(txns, ka), month(txns, kb), { all: txns, ...opts });
const kinds = (r) => r.insights.map((i) => i.kind);
const SAL = "NEFT CR-HDFC0000123-ACME TECHNOLOGIES PVT LTD-SALARY";

describe("formatting", () => {
  it("uses Indian grouping and the rupee sign", () => {
    expect(fmtINR(1234567)).toBe("₹12,34,567");
    expect(fmtINR(-1500.5, true)).toBe("-₹1,500.50");
  });
  it("fmtShort: crore, lakh, else full amount", () => {
    expect(fmtShort(23000000)).toBe("₹2.3Cr");
    expect(fmtShort(125000)).toBe("₹1.25L");
    expect(fmtShort(100000)).toBe("₹1L");
    expect(fmtShort(99999)).toBe("₹99,999");
    expect(fmtShort(4500)).toBe("₹4,500");
  });
  it("% change shows 'new' instead of infinity when the previous value is 0", () => {
    expect(change(0, 500)).toMatchObject({ isNew: true, pct: null, delta: 500 });
    expect(change(0, 0)).toMatchObject({ isNew: false, pct: 0 });
    expect(change(200, 250)).toMatchObject({ isNew: false, pct: 25 });
    expect(change(200, 100).pct).toBe(-50);
  });
});

describe("periods", () => {
  it("groups by Indian FY across March/April", () => {
    const fys = groupByFY([tx(2026, 3, 31, "A", 1), tx(2026, 4, 1, "B", 1), tx(2027, 3, 31, "C", 1)]);
    expect(fys.map((f) => f.label)).toEqual(["FY 2025-26", "FY 2026-27"]);
    expect(fys[0].txns).toHaveLength(1);
    expect(fys[1].txns).toHaveLength(2);
  });
  it("splits quarters by FY (Q1 = Apr-Jun)", () => {
    const q = groupByQuarter([tx(2026, 3, 31, "A", 1), tx(2026, 4, 1, "B", 1), tx(2026, 10, 5, "C", 1), tx(2027, 1, 5, "D", 1)]);
    expect(q.map((x) => x.label)).toEqual(["Q4 FY 2025-26", "Q1 FY 2026-27", "Q3 FY 2026-27", "Q4 FY 2026-27"]);
  });
  it("FY vs FY uses the same months so far", () => {
    const txns = [tx(2025, 4, 3, "A", 10), tx(2025, 8, 3, "A", 10), tx(2026, 1, 3, "A", 10), tx(2026, 4, 3, "A", 20), tx(2026, 6, 3, "A", 20)];
    const r = comparableFY(txns);
    expect(r.monthsSoFar).toBe(3);
    expect(r.a.txns).toHaveLength(1); // only Apr-Jun of FY 2025-26
    expect(r.a.label).toMatch(/first 3 months/);
    expect(r.b.txns).toHaveLength(2);
  });
  it("flags a partial first month and gives per-day coverage", () => {
    const txns = [tx(2026, 8, 12, "A", 100), tx(2026, 8, 31, "A", 100), tx(2026, 9, 1, "A", 1), tx(2026, 9, 30, "A", 1)];
    const [aug, sep] = groupByMonth(txns);
    expect(aug.isPartial).toBe(true);
    expect(aug.coveredDays).toBe(20); // 12..31
    expect(sep.isPartial).toBe(false);
  });
  it("flags a partial last month (ends before the third-last day)", () => {
    const [, sep] = groupByMonth([tx(2026, 8, 1, "A", 1), tx(2026, 9, 1, "A", 1), tx(2026, 9, 27, "A", 1)]);
    expect(sep.isPartial).toBe(true);
    expect(sep.coveredDays).toBe(27);
    const [, ok] = groupByMonth([tx(2026, 8, 1, "A", 1), tx(2026, 9, 1, "A", 1), tx(2026, 9, 28, "A", 1)]);
    expect(ok.isPartial).toBe(false);
  });
  it("default pair is the latest two FULL months", () => {
    const m = groupByMonth([tx(2026, 7, 20, "A", 1), tx(2026, 8, 1, "A", 1), tx(2026, 9, 1, "A", 1), tx(2026, 10, 1, "A", 1), tx(2026, 10, 9, "A", 1)]);
    expect(defaultMonthPair(m).map((x) => x.key)).toEqual(["2026-08", "2026-09"]);
  });
});

describe("salary", () => {
  const txns = [cr(2026, 8, 30, SAL, 85000), cr(2026, 9, 1, SAL, 85000), cr(2026, 9, 30, SAL, 85000), cr(2026, 10, 30, SAL, 95000)];
  it("aligns a 30th credit to the next month, a 1st stays", () => {
    expect(salaryMonthKey(new Date(2026, 7, 30))).toBe("2026-09");
    expect(salaryMonthKey(new Date(2026, 8, 1))).toBe("2026-09");
    expect(salaryMonthKey(new Date(2026, 7, 24))).toBe("2026-08");
    expect(salaryMonthKey(new Date(2026, 7, 30), false)).toBe("2026-08");
  });
  it("detects salary and groups by aligned month; extra credits are bonus", () => {
    const a = analyzeSalary(txns);
    expect(a.months["2026-09"]).toMatchObject({ salary: 85000, bonus: 85000 }); // Aug-30 (aligned) + Sep-1: second one counts as variable
    const off = analyzeSalary(txns, { align: false });
    expect(off.months["2026-08"].salary).toBe(85000);
  });
  it("flags changes above 3% between consecutive months", () => {
    const a = analyzeSalary([cr(2026, 8, 30, SAL, 85000), cr(2026, 9, 30, SAL, 85000), cr(2026, 10, 30, SAL, 95000), cr(2026, 11, 30, SAL, 95500)]);
    const ch = salaryChanges(a);
    expect(ch).toHaveLength(1);
    expect(ch[0]).toMatchObject({ from: "2026-10", to: "2026-11", a: 85000, b: 95000 });
  });
  it("detects repeat NEFT credits from a company even without the word salary", () => {
    const a = analyzeSalary([cr(2026, 8, 5, "NEFT CR-HDFC0000123-ZETA TECHNOLOGIES PVT LTD-PAY", 60000), cr(2026, 9, 5, "NEFT CR-HDFC0000123-ZETA TECHNOLOGIES PVT LTD-PAY", 61000), cr(2026, 9, 9, "NEFT CR-FRIEND-RAVI KUMAR", 5000)]);
    expect(a.employers).toHaveLength(1);
    expect(a.months["2026-08"].salary).toBe(60000);
  });
  it("separates a same-employer extra credit as bonus/variable", () => {
    const a = analyzeSalary([cr(2026, 9, 1, SAL, 85000), cr(2026, 10, 1, SAL, 85000), cr(2026, 10, 15, "NEFT CR-HDFC0000123-ACME TECHNOLOGIES PVT LTD-VARIABLE PAY", 12000)]);
    expect(a.months["2026-10"]).toMatchObject({ salary: 85000, bonus: 12000 });
  });
  it("salary appears in the comparison insights", () => {
    const t = [cr(2026, 8, 30, SAL, 85000), cr(2026, 9, 30, SAL, 85000), cr(2026, 10, 30, SAL, 95000), tx(2026, 9, 3, "UPI/DR/1/SWIGGY/ICIC", 400), tx(2026, 10, 3, "UPI/DR/1/SWIGGY/ICIC", 400), tx(2026, 11, 3, "UPI/DR/1/SWIGGY/ICIC", 400)];
    const r = cmp(t, "2026-10", "2026-11");
    expect(r.insights.find((i) => i.kind === "salary").text).toMatch(/up 11\.8%/);
  });
});

describe("UPI split", () => {
  it("separates P2P (people) from P2M (merchants)", () => {
    const u = upiBreakdown([
      tx(2026, 8, 1, "UPI/DR/1/SURESH KUMAR/OKSBI/", 1000), tx(2026, 8, 2, "UPI/DR/2/PRIYA VERMA/OKHDFC/dinner", 500),
      tx(2026, 8, 3, "UPI/DR/3/SWIGGY/ICIC/order", 400), tx(2026, 8, 4, "UPI/DR/4/BLUE TOKAI COFFEE/YBL", 300), tx(2026, 8, 5, "UPI/DR/5/PAYTM MERCHANT/YBL", 200),
      tx(2026, 8, 6, "POS AMAZON", 999),
    ]);
    expect(u.p2p).toMatchObject({ count: 2, total: 1500, avg: 750 });
    expect(u.p2p.top[0].name).toBe("SURESH KUMAR");
    expect(u.p2m).toMatchObject({ count: 3, total: 900 });
  });
  it("limits payees to the top 5", () => {
    const list = "ABCDEFG".split("").map((c, i) => tx(2026, 8, i + 1, `UPI/DR/${i}/RAJ ${c}KUMAR/OKSBI/`, 100 + i));
    expect(upiBreakdown(list).p2p.top).toHaveLength(5);
  });
});

describe("card bills", () => {
  const txns = [tx(2026, 9, 5, "UPI/DR/1/SWIGGY/ICIC", 1000), tx(2026, 9, 18, "UPI/DR/2/CRED CLUB/OKAXIS/credit card bill", 20000), tx(2026, 9, 19, "BILLDESK HDFC CARD", 5000),
    tx(2026, 10, 5, "UPI/DR/1/SWIGGY/ICIC", 1200), tx(2026, 10, 18, "UPI/DR/2/CRED CLUB/OKAXIS/credit card bill", 30000)];
  it("categorizes them as Credit Card Bill", () => {
    expect(txns[1].category).toBe("Credit Card Bill");
    expect(txns[2].category).toBe("Credit Card Bill");
  });
  it("excludes them from spending by default, includes them when asked", () => {
    expect(cmp(txns, "2026-09", "2026-10").totals.out).toMatchObject({ a: 1000, b: 1200 });
    expect(cmp(txns, "2026-09", "2026-10").categories.map((c) => c.name)).toEqual(["Food & Dining"]);
    expect(cmp(txns, "2026-09", "2026-10", { excludeCardBills: false }).totals.out).toMatchObject({ a: 26000, b: 31200 });
    const g = cmp(txns, "2026-09", "2026-10").groups.find((x) => x.id === "cards");
    expect(g).toMatchObject({ a: 25000, b: 30000 }); // the section itself still shows them
  });
});

describe("SIPs", () => {
  const sip = (m, d = 5, amt = 5000, extra = "") => tx(2026, m, d, `ACH D- HDFC MUTUAL FUND-SIP${extra}`, amt);
  const other = (m) => tx(2026, m, 6, "ACH D- NIPPON INDIA MF-SIP", 3000);
  it("flags a SIP missing after 2+ months", () => {
    const txns = [sip(8), sip(9), sip(10), other(8), other(9), other(10), other(11), tx(2026, 11, 28, "UPI/DR/1/SWIGGY/ICIC", 100)];
    const r = cmp(txns, "2026-10", "2026-11");
    expect(missingSips(txns, "2026-11")).toEqual([{ fund: "HDFC Mutual Fund", amount: 5000 }]);
    expect(kinds(r)).toContain("missing-sip");
    expect(r.insights.find((i) => i.kind === "missing-sip").text).toMatch(/HDFC Mutual Fund SIP of ₹5,000/);
  });
  it("a SIP seen once is expected again the next month", () => {
    expect(missingSips([sip(10), tx(2026, 11, 29, "X", 1)], "2026-11")).toHaveLength(1);
    expect(missingSips([sip(10), sip(11), tx(2026, 11, 29, "X", 1)], "2026-11")).toHaveLength(0);
  });
  it("flags a returned/bounced SIP and does not call it missing", () => {
    const txns = [sip(8), sip(9), sip(10), sip(11), tx(2026, 11, 7, "ACH C- HDFC MUTUAL FUND-SIP REV INSUFF FUNDS", 5000), tx(2026, 10, 6, "X", 1), tx(2026, 11, 29, "X", 1)];
    const r = cmp(txns, "2026-10", "2026-11");
    expect(kinds(r)).toContain("bounced");
    expect(kinds(r)).not.toContain("missing-sip");
  });
  it("a bounced month is not counted as paid", () => {
    const txns = [sip(8), sip(9), sip(10), tx(2026, 11, 7, "ACH D- HDFC MUTUAL FUND-SIP RETURN INSUFF", 5000), tx(2026, 11, 29, "X", 1)];
    expect(missingSips(txns, "2026-11")).toHaveLength(0);
  });
});

describe("NACH mandates and recurring changes", () => {
  it("detects a new EMI mandate and a closed one", () => {
    const emi = (m) => tx(2026, m, 5, "ACH D- BAJAJ FINANCE LTD-EMI", 4500);
    const old = (m) => tx(2026, m, 9, "ACH D- HDFC BANK LTD-PERSONAL LOAN EMI", 3000);
    const txns = [old(8), old(9), emi(10), emi(11), tx(2026, 8, 3, "X", 1), tx(2026, 9, 3, "X", 1), tx(2026, 11, 29, "X", 1)];
    const ch = nachChanges(txns, month(txns, "2026-09"), month(txns, "2026-10"));
    expect(ch.started.map((m) => m.name)).toEqual(["BAJAJ FINANCE LTD"]);
    expect(ch.started[0].cls).toBe("EMI");
    expect(ch.stopped.map((m) => m.name)).toEqual(["PERSONAL LOAN EMI"]);
    const r = cmp(txns, "2026-09", "2026-10");
    expect(kinds(r)).toEqual(expect.arrayContaining(["nach-new", "nach-closed"]));
    // a mandate already running in the previous month is not new
    expect(nachChanges(txns, month(txns, "2026-10"), month(txns, "2026-11")).started).toHaveLength(0);
  });
  it("flags a recurring price change over 5% (Jio 349 -> 399)", () => {
    const jio = (m, amt) => tx(2026, m, 12, "UPI/DR/1/JIO PREPAID/OKAXIS", amt);
    const txns = [jio(8, 349), jio(9, 349), jio(10, 349), jio(11, 399), tx(2026, 11, 29, "X", 1), tx(2026, 8, 1, "X", 1)];
    const r = cmp(txns, "2026-10", "2026-11");
    const ins = r.insights.find((i) => i.kind === "price-change");
    expect(ins.text).toMatch(/Jio Prepaid changed ₹349 → ₹399 \(\+14%\)/);
    expect(ins.impact).toBe(50);
  });
  it("ignores small drift and one-off purchases", () => {
    const jio = (m, amt) => tx(2026, m, 12, "UPI/DR/1/JIO PREPAID/OKAXIS", amt);
    expect(kinds(cmp([jio(9, 349), jio(10, 349), jio(11, 360)], "2026-10", "2026-11"))).not.toContain("price-change");
    const shop = [tx(2026, 9, 1, "POS CROMA", 1000), tx(2026, 10, 1, "POS CROMA", 1000), tx(2026, 11, 1, "POS CROMA", 2000), tx(2026, 11, 30, "X", 1)];
    expect(kinds(cmp(shop, "2026-10", "2026-11"))).toContain("price-change"); // steady twice then changes: flagged by design
  });
  it("flags a stopped recurring merchant", () => {
    const nf = (m) => tx(2026, m, 5, "UPI/DR/1/NETFLIX/OKAXIS", 649);
    const txns = [nf(8), nf(9), nf(10), tx(2026, 11, 3, "X", 1), tx(2026, 11, 29, "X", 1)];
    expect(kinds(cmp(txns, "2026-10", "2026-11"))).toContain("stopped");
  });
});

describe("utilities", () => {
  const bills = [tx(2026, 8, 12, "BILLDESK MSEDCL ELECTRICITY BILL", 2140), tx(2026, 10, 11, "BILLDESK MSEDCL ELECTRICITY BILL", 2860), tx(2026, 12, 12, "BILLDESK MSEDCL ELECTRICITY BILL", 2500)];
  it("flags bi-monthly boards", () => {
    expect(utilityBills(bills)[0]).toMatchObject({ board: "MSEDCL", biMonthly: true });
    const monthly = [tx(2026, 8, 12, "BESCOM", 500), tx(2026, 9, 12, "BESCOM", 520), tx(2026, 10, 12, "BESCOM", 510)];
    expect(utilityBills(monthly)[0].biMonthly).toBe(false);
  });
  it("compares the latest bill with the previous bill, not the previous month", () => {
    const txns = [...bills, tx(2026, 9, 1, "X", 1)];
    const [u] = utilityComparison(txns, month(txns, "2026-10"));
    expect(u.latest.amount).toBe(2860);
    expect(u.previous.amount).toBe(2140);
    expect(u.delta).toBe(720);
    expect(utilityComparison(txns, month(txns, "2026-09"))).toHaveLength(0);
  });
});

describe("rent", () => {
  it("detects possible rent: the same person, similar amount, 3+ consecutive months", () => {
    const pay = (m, amt) => tx(2026, m, 3, "UPI/DR/1/SURESH KUMAR/OKSBI/", amt);
    const { possible } = detectRent([pay(8, 18000), pay(9, 18000), pay(10, 18500), pay(11, 18000)]);
    expect(possible).toHaveLength(1);
    expect(possible[0]).toMatchObject({ name: "SURESH KUMAR", amount: 18000 });
    expect(possible[0].months).toHaveLength(4);
  });
  it("needs consecutive months and a similar amount (±5%)", () => {
    const pay = (m, amt) => tx(2026, m, 3, "UPI/DR/1/SURESH KUMAR/OKSBI/", amt);
    expect(detectRent([pay(8, 18000), pay(10, 18000), pay(11, 18000)]).possible).toHaveLength(0);
    expect(detectRent([pay(8, 18000), pay(9, 22000), pay(10, 18000)]).possible).toHaveLength(0);
  });
  it("explicit rent needs 'rent' in the narration and ≥ ₹5,000", () => {
    const { confirmed } = detectRent([tx(2026, 8, 3, "UPI/DR/1/SURESH KUMAR/OKSBI/rent aug", 18000), tx(2026, 8, 4, "UPI/DR/1/X/OKSBI/rent", 800)]);
    expect(confirmed).toHaveLength(1);
  });
});

describe("festive spike", () => {
  const spend = (m, d, amt, desc = "POS AMAZON") => tx(2026, m, d, desc, amt);
  const base = [8, 9, 10].flatMap((m) => [spend(m, 3, 10000), spend(m, 20, 10000)]);
  it("adds an insight when a festive month is >25% above the trailing average", () => {
    const txns = [...base, spend(11, 3, 15000), spend(11, 6, 15000, "POS CROMA ELECTRONICS"), spend(11, 29, 1)];
    const r = cmp(txns, "2026-10", "2026-11");
    const f = r.insights.find((i) => i.kind === "festive");
    expect(f.text).toMatch(/Diwali month/);
    expect(f.text).toMatch(/50% above your 3-month average/);
    expect(festiveMonths(["2026-08", "2026-10", "2026-11"])).toEqual({ "2026-08": ["Onam"], "2026-10": ["Dussehra"], "2026-11": ["Diwali"] });
  });
  it("stays quiet for a festive month with normal spending", () => {
    const txns = [...base, spend(11, 3, 10000), spend(11, 20, 10000), spend(11, 29, 1)];
    expect(kinds(cmp(txns, "2026-10", "2026-11"))).not.toContain("festive");
  });
  it("explains a category jump caused by one outlier", () => {
    const txns = [spend(10, 3, 5000), spend(10, 9, 5000), spend(11, 3, 5000), spend(11, 9, 5000), spend(11, 12, 8400, "POS CROMA ELECTRONICS"), spend(11, 29, 1, "X")];
    const o = cmp(txns, "2026-10", "2026-11").insights.find((i) => i.kind === "outlier");
    expect(o.text).toBe("Excluding the ₹8,400 Croma Electronics purchase, Shopping was flat.");
  });
});

describe("compareMonths output", () => {
  const txns = [cr(2026, 9, 1, SAL, 50000), tx(2026, 9, 5, "UPI/DR/1/SWIGGY/ICIC", 1000), tx(2026, 9, 6, "POS AMAZON", 500),
    cr(2026, 10, 1, SAL, 50000), tx(2026, 10, 5, "UPI/DR/1/SWIGGY/ICIC", 3000), tx(2026, 10, 6, "POS AMAZON", 400), tx(2026, 10, 7, "SOME NEW STUFF", 90), tx(2026, 10, 29, "X", 1)];
  const r = cmp(txns, "2026-09", "2026-10");
  it("has totals with absolute and % change", () => {
    expect(r.totals.in).toMatchObject({ a: 50000, b: 50000, delta: 0 });
    expect(r.totals.out).toMatchObject({ a: 1500, b: 3491 });
    expect(r.totals.out.pct).toBeCloseTo(132.7, 1);
    expect(r.totals.savingsRate.a).toBeCloseTo(97, 5);
    expect(r.totals.count).toMatchObject({ a: 3, b: 5 });
  });
  it("sorts categories by absolute change and uses isNew for new ones", () => {
    expect(r.categories[0]).toMatchObject({ name: "Food & Dining", delta: 2000 });
    const other = r.categories.find((c) => c.name === "Other");
    expect(other).toMatchObject({ isNew: true, pct: null });
    const deltas = r.categories.map((c) => Math.abs(c.delta));
    expect(deltas).toEqual([...deltas].sort((a, b) => b - a));
  });
  it("sorts India groups by absolute change", () => {
    const deltas = r.groups.map((g) => Math.abs(g.delta));
    expect(deltas).toEqual([...deltas].sort((a, b) => b - a));
    expect(r.groups.find((g) => g.id === "food")).toMatchObject({ a: 1000, b: 3000 });
  });
  it("caps insights at 6", () => {
    expect(r.insights.length).toBeLessThanOrEqual(6);
  });
  it("shows a per-day basis for a partial month", () => {
    const t = [tx(2026, 8, 12, "A", 200), tx(2026, 8, 31, "A", 200), tx(2026, 9, 1, "A", 300), tx(2026, 9, 30, "A", 300)];
    const p = cmp(t, "2026-08", "2026-09");
    expect(p.a.isPartial).toBe(true);
    expect(p.totals.outPerDay.a).toBeCloseTo(400 / 20);
  });
});

describe("tax view", () => {
  it("80TTA: caps the displayed deduction at ₹10,000", () => {
    const t = taxSummary([cr(2026, 6, 30, "INT.CR SAVINGS INTEREST", 6000), cr(2026, 9, 30, "INT.CR SAVINGS INTEREST", 8000)], 2026);
    expect(t.tta).toMatchObject({ earned: 14000, deductible: 10000, capped: true });
    expect(formatTta(t.tta)).toBe("₹10,000 of ₹10,000 limit (₹14,000 earned, ₹4,000 above the limit)");
    const small = taxSummary([cr(2026, 6, 30, "INT.CR SAVINGS INTEREST", 3000)], 2026);
    expect(formatTta(small.tta)).toBe("₹3,000 of ₹10,000 limit");
  });
  it("groups 80C, 80D and rent by FY", () => {
    const t = taxSummary([
      tx(2026, 5, 5, "ACH D- MIRAE ASSET ELSS TAX SAVER FUND-SIP", 2500), tx(2026, 6, 5, "ACH D- MIRAE ASSET ELSS TAX SAVER FUND-SIP", 2500),
      tx(2026, 7, 5, "UPI/DR/1/PPF SBI/OKSBI/", 5000), tx(2026, 8, 1, "ACH D- LIC OF INDIA PREMIUM", 24000),
      tx(2026, 9, 15, "ACH D- STAR HEALTH INSURANCE", 18200), tx(2026, 8, 3, "UPI/DR/1/SURESH KUMAR/OKSBI/rent aug", 18000),
      tx(2026, 3, 5, "ACH D- MIRAE ASSET ELSS TAX SAVER FUND-SIP", 9999), // previous FY
    ], 2026, { homeLoanPrincipal: 10000 });
    expect(t.fy).toBe("FY 2026-27");
    expect(t.c80.elss.total).toBe(5000);
    expect(t.c80.ppf.total).toBe(5000);
    expect(t.c80.life.total).toBe(24000);
    expect(t.c80.total).toBe(5000 + 5000 + 24000 + 10000);
    expect(t.c80.pct).toBeCloseTo((44000 / 150000) * 100);
    expect(t.d80.total).toBe(18200);
    expect(t.rent.total).toBe(18000);
  });
});

describe("month matrix", () => {
  it("builds categories x months with net and festive tags", () => {
    const m = monthMatrix([cr(2026, 10, 1, SAL, 1000), tx(2026, 10, 5, "UPI/DR/1/SWIGGY/ICIC", 200), tx(2026, 11, 5, "UPI/DR/1/SWIGGY/ICIC", 300)]);
    expect(m.months.map((x) => [x.key, x.festive])).toEqual([["2026-10", ["Dussehra"]], ["2026-11", ["Diwali"]]]);
    expect(m.rows[0]).toMatchObject({ category: "Food & Dining", values: [200, 300], total: 500 });
    expect(m.net).toEqual([800, -300]);
  });
});

describe("money in follows salary alignment", () => {
  const t = [cr(2026, 8, 30, SAL, 85000), cr(2026, 9, 30, SAL, 85000), cr(2026, 10, 30, SAL, 95000), tx(2026, 9, 3, "UPI/DR/1/SWIGGY/ICIC", 400), tx(2026, 10, 3, "UPI/DR/1/SWIGGY/ICIC", 400), tx(2026, 11, 3, "UPI/DR/1/SWIGGY/ICIC", 400)];
  it("counts a 30th salary in the next month's money in", () => {
    const on = cmp(t, "2026-10", "2026-11");
    expect(on.totals.in).toMatchObject({ a: 85000, b: 95000 });
    const off = cmp(t, "2026-10", "2026-11", { alignSalary: false });
    expect(off.totals.in).toMatchObject({ a: 95000, b: 0 });
  });
});

describe("month matrix follows salary alignment", () => {
  it("net per month uses aligned salary", () => {
    const t = [cr(2026, 8, 30, SAL, 85000), cr(2026, 9, 30, SAL, 85000), tx(2026, 9, 5, "UPI/DR/1/SWIGGY/ICIC", 1000), tx(2026, 10, 5, "UPI/DR/1/SWIGGY/ICIC", 1000)];
    expect(monthMatrix(t).in).toEqual([0, 85000, 85000]);
    expect(monthMatrix(t, { alignSalary: false }).in).toEqual([85000, 85000, 0]);
  });
});
