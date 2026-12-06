import { describe, it, expect } from "vitest";
import { classifyNarration, classifyInvestment, classifyAll, buildSipSchedule, summarizeInvestments, analyzeInvestments, sipEvents, isInvestmentNarration } from "../invest-in.js";
import { REGISTRY } from "../invest-platforms-in.js";
import { categorize } from "../categories.js";
import { merchantOf } from "../parse.js";

let id = 1000;
const tx = (y, m, d, desc, amount, type = "debit", category) => ({
  id: id++, date: new Date(y, m - 1, d), desc, amount, type, merchant: merchantOf(desc),
  category: category || categorize(desc, type === "credit"), balance: null,
});
const cls = (desc, type = "debit") => classifyNarration(desc, type);
const typeOf = (desc, type) => (cls(desc, type) || {}).type;

describe("platform registry", () => {
  const names = REGISTRY.map((e) => e.name.toLowerCase() + " " + e.aliases.join(" ").toLowerCase()).join(" | ");
  it("covers the platforms in the brief", () => {
    for (const n of ["zerodha", "groww", "upstox", "angel one", "raise securities", "5paisa", "fyers", "paytm money", "alice blue", "mstock", "samco", "finvasia", "indmoney", "icici direct", "hdfc securities", "kotak securities", "axis direct", "sbi securities", "motilal oswal", "sharekhan", "iifl", "nuvama", "geojit", "jm financial",
      "kuvera", "et money", "scripbox", "smallcase", "fundsindia", "phonepe wealth", "mf central", "zerodha coin", "bse star", "nse nmf", "mf utilities", "cams", "kfintech", "billdesk", "razorpay", "cashfree", "payu", "digio", "npci",
      "nps", "ppf", "sukanya", "fd / rd", "sovereign gold", "safegold", "rbi retail", "lendenclub", "wint wealth", "vested"]) expect(names, n).toContain(n);
  });
  it("has every fund house", () => {
    const ids = REGISTRY.filter((e) => e.kind === "amc").map((e) => e.id).join(" ");
    for (const a of ["sbi", "hdfc", "icici_pru", "nippon", "axis", "kotak", "absl", "uti", "mirae", "dsp", "tata", "ppfas", "quant", "motilal", "edelweiss", "bandhan", "canara", "franklin", "invesco", "hsbc", "sundaram", "lic", "baroda", "whiteoak", "navi", "zerodha", "union", "mahindra", "pgim", "boi", "jm", "groww", "helios", "old_bridge", "samco", "three60", "iti", "quantum", "shriram", "trust", "nj", "taurus"]) expect(ids, a).toContain(a);
  });
  it("every entry has a valid kind and patterns", () => {
    for (const e of REGISTRY) {
      expect(["broker", "mf_platform", "intermediary", "amc", "other_investment"]).toContain(e.kind);
      expect(e.patterns.length + (e.weak || []).length).toBeGreaterThan(0);
    }
  });
  it.each([
    ["UPI/DR/1/ZERODHA BROKING/OKAXIS/funds add", "Zerodha", "broker"], ["UPI-UPSTOX SECURITIES-RKSV", "Upstox", "broker"], ["NEFT-ANGEL BROKING LTD", "Angel One", "broker"],
    ["UPI/DR/1/RAISE SECURITIES/dhan", "Dhan", "broker"], ["UPI/DR/1/5PAISA CAPITAL", "5paisa", "broker"], ["ICICI SECURITIES LTD", "ICICI Direct", "broker"],
    ["NEFT HDFC SECURITIES LTD", "HDFC Securities", "broker"], ["HSL SECURITIES LTD", "HDFC Securities", "broker"], ["UPI/KOTAK SECURITIES", "Kotak Securities", "broker"], ["SHAREKHAN LTD", "Sharekhan", "broker"],
    ["UPI/DR/1/KUVERA/OKAXIS", "Kuvera", "mf_platform"], ["ETMONEY SIP", "ET Money", "mf_platform"], ["UPI/SCRIPBOX", "Scripbox", "mf_platform"], ["ZERODHA COIN", "Zerodha Coin", "mf_platform"], ["COIN BY ZERODHA", "Zerodha Coin", "mf_platform"],
    ["ACH D- INDIAN CLEARING CORP-SIP", "BSE StAR MF / ICCL", "intermediary"], ["NSE CLEARING LTD", "NSE NMF / NSCCL", "intermediary"], ["ACH D- CAMS-SIP", "CAMS", "intermediary"], ["KFINTECH PAYMENT", "KFintech / Karvy", "intermediary"],
    ["ACH D- SBI MUTUAL FUND-SIP", "SBI Mutual Fund", "amc"], ["ACH D- PARAG PARIKH FLEXI CAP MF", "PPFAS (Parag Parikh)", "amc"], ["MIRAE ASSET ELSS TAX SAVER FUND SIP", "Mirae Asset Mutual Fund", "amc"], ["ACH D- QUANT MF SIP", "Quant Mutual Fund", "amc"],
    ["NPS TRUST CONTRIBUTION", "NPS", "other_investment"], ["UPI/PPF SBI", "PPF", "other_investment"], ["SUKANYA SAMRIDDHI DEPOSIT", "Sukanya Samriddhi", "other_investment"], ["SAFEGOLD PURCHASE", "Digital gold", "other_investment"], ["UPI/LENDENCLUB", "P2P lending", "other_investment"], ["WINT WEALTH BONDS", "Bond platforms", "other_investment"],
  ])("%s -> %s (%s)", (desc, name, kind) => {
    const c = cls(desc);
    expect(c).not.toBeNull();
    expect(c.platform.name).toBe(name);
    expect(c.kind).toBe(kind);
  });
});

describe("SIP classification", () => {
  it("NACH SIP through ICCL / BSE StAR MF is a SIP (high confidence)", () => {
    for (const d of ["ACH D- INDIAN CLEARING CORP-SIP 4412", "NACH-DR-BSE STAR MF-ICCL", "ACH D- ICCL-HDFC MUTUAL FUND"]) {
      const c = cls(d);
      expect(c, d).toMatchObject({ type: "sip", direction: "out", confidence: "high" });
    }
  });
  it("a SIP debited directly by an AMC", () => {
    expect(cls("ACH D- NIPPON INDIA MF-SIP")).toMatchObject({ type: "sip", kind: "amc", confidence: "high" });
    expect(cls("ECS DR AXIS MUTUAL FUND")).toMatchObject({ type: "sip" });
  });
  it("a Groww SIP through a payment gateway", () => {
    const c = cls("RAZORPAY GROWW SIP");
    expect(c).toMatchObject({ type: "sip", via: "Razorpay" });
    expect(c.platform.name).toBe("Groww MF");
  });
  it("a Zerodha fund add via UPI is a broker deposit, never a SIP", () => {
    const c = cls("UPI/DR/6020/ZERODHA BROKING/YBL/funds add");
    expect(c).toMatchObject({ type: "broker_deposit", kind: "broker", confidence: "high" });
    expect(typeOf("BD-ZERODHA")).toBe("broker_deposit");
  });
  it("a Zerodha payout credit is a broker withdrawal", () => {
    expect(cls("NEFT CR-ZERODHA BROKING LTD-PAYOUT", "credit")).toMatchObject({ type: "broker_withdrawal", direction: "in", confidence: "high" });
  });
  it("a manual payment to an AMC is a lumpsum", () => {
    expect(cls("UPI/DR/1/HDFC MUTUAL FUND/OKHDFC")).toMatchObject({ type: "lumpsum_mf" });
  });
  it("recurrence alone makes a SIP, with low confidence", () => {
    const txns = [tx(2026, 8, 6, "UPI/DR/1/KUVERA/OKAXIS", 2000), tx(2026, 9, 7, "UPI/DR/2/KUVERA/OKAXIS", 2000), tx(2026, 10, 5, "UPI/DR/3/KUVERA/OKAXIS", 2020)];
    const c = classifyAll(txns);
    expect(c.get(txns[0])).toMatchObject({ type: "sip", confidence: "low", recurring: true });
    expect(c.get(txns[2]).type).toBe("sip");
    // one payment on its own is not a SIP
    expect(classifyInvestment(txns[0], [txns[0]]).type).toBe("lumpsum_mf");
    // a different day of the month breaks the pattern
    const odd = [tx(2026, 8, 6, "UPI/DR/1/KUVERA/OKAXIS", 2000), tx(2026, 9, 25, "UPI/DR/2/KUVERA/OKAXIS", 2000)];
    expect(classifyAll(odd).get(odd[0]).type).toBe("lumpsum_mf");
  });
  it("a recurring debit to a BROKER with no MF marker stays a broker deposit", () => {
    const txns = [8, 9, 10].map((m) => tx(2026, m, 4, `UPI/DR/${m}/ZERODHA BROKING/YBL`, 5000));
    const c = classifyAll(txns);
    expect(c.get(txns[1])).toMatchObject({ type: "broker_deposit", recurring: true });
    expect(c.get(txns[1]).reason).toMatch(/not a SIP/);
  });
});

describe("IPO, dividends, redemptions", () => {
  it("IPO ASBA debit and its refund are linked by amount", () => {
    const app = tx(2026, 10, 12, "UPI/DR/1/ZERODHA BROKING/IPO ASBA MANDATE", 15000);
    const ref = tx(2026, 10, 17, "UPI/CR/2/ZERODHA BROKING/IPO REFUND UNBLOCK", 15000, "credit");
    const other = tx(2026, 10, 12, "UPI/DR/3/UPSTOX/IPO ASBA", 30000);
    const c = classifyAll([app, ref, other]);
    expect(c.get(app)).toMatchObject({ type: "ipo", confidence: "high" });
    expect(c.get(ref)).toMatchObject({ type: "ipo_refund", direction: "in", linkedTo: app.id });
    expect(c.get(app).refundedBy).toBe(ref.id);
    expect(c.get(other).refundedBy).toBeUndefined();
    const s = summarizeInvestments([app, ref, other], c);
    expect(s.ipo).toMatchObject({ applied: 45000, refunded: 15000, pending: 30000 });
  });
  it("IPO needs a broker or exchange marker", () => {
    expect(cls("UPI/DR/1/CORNER SHOP/IPO")).toBeNull();
  });
  it("dividend credits name an AMC or a company", () => {
    expect(cls("ACH C- NIPPON INDIA MF-IDCW DIVIDEND", "credit")).toMatchObject({ type: "dividend", direction: "in" });
    expect(cls("NACH CR INFOSYS LIMITED DIVIDEND", "credit")).toMatchObject({ type: "dividend", platform: null });
  });
  it("MF redemption credit", () => {
    expect(cls("NEFT CR-HDFC MUTUAL FUND-REDEMPTION", "credit")).toMatchObject({ type: "mf_redemption", confidence: "high" });
    expect(cls("ZERODHA COIN PAYOUT", "credit").type).toBe("mf_redemption");
  });
  it("FD / gold / PPF credits", () => {
    expect(cls("FIXED DEPOSIT MATURITY PROCEEDS", "credit")).toMatchObject({ type: "maturity" });
    expect(cls("SGB INTEREST CREDIT", "credit")).toMatchObject({ type: "interest" });
  });
  it("other debit types", () => {
    expect(typeOf("NPS TRUST CONTRIBUTION")).toBe("nps");
    expect(typeOf("UPI/PPF SBI")).toBe("ppf_ssy");
    expect(typeOf("SAFEGOLD")).toBe("gold");
    expect(typeOf("FD BOOKING 4411")).toBe("fd_rd");
    expect(typeOf("WINT WEALTH")).toBe("bonds");
    expect(typeOf("LENDENCLUB")).toBe("p2p");
    expect(typeOf("VESTED FINANCE")).toBe("us_stocks");
  });
});

describe("false positives that must not match", () => {
  it.each(["Kite flying club", "UPI/DR/1/KITE FLYING CLUB/OKAXIS", "Coin laundry", "Premium store", "Snps tech", "Dhan Laxmi Stores", "SBI ATM WDL", "HDFC BANK CARD", "Tata Power electricity bill", "Union Bank loan EMI", "Axis Bank charges", "INTRUST FOODS", "HSL CAFE"])("%s", (d) => {
    expect(cls(d)).toBeNull();
    expect(isInvestmentNarration(d, "debit")).toBe(false);
  });
  it("a plain Razorpay / BillDesk / PayU payment to a non-investment merchant", () => {
    for (const d of ["RAZORPAY SOFTWARE PVT LTD ACME STORE", "BILLDESK ACME ELECTRONICS", "BD-AIRTEL POSTPAID", "PAYU PAYMENTS ZOMATO", "CASHFREE DIGIO"]) expect(cls(d), d).toBeNull();
  });
  it("a gateway only counts together with a platform marker", () => {
    expect(cls("RAZORPAY ... GROWW")).toMatchObject({ via: "Razorpay" });
    expect(cls("BD-ZERODHA")).toMatchObject({ via: "BillDesk" });
    expect(cls("PAYU ZERODHA FUND ADD")).toMatchObject({ via: "PayU", type: "broker_deposit" });
  });
  it("a plain 'NPS' word is only a low-confidence hint", () => {
    const c = cls("NPS");
    expect(c).toMatchObject({ confidence: "low" });
    expect(isInvestmentNarration("NPS", "debit")).toBe(false);
  });
  it("categorize() uses the detector", () => {
    expect(categorize("ACH D- HDFC MUTUAL FUND-SIP", false)).toBe("Investments");
    expect(categorize("UPI/DR/1/ZERODHA BROKING/funds add", false)).toBe("Investments");
    expect(categorize("NEFT CR-ZERODHA BROKING LTD-PAYOUT", true)).toBe("Investment Returns");
    expect(categorize("Kite flying club", false)).not.toBe("Investments");
    expect(categorize("Coin laundry", false)).not.toBe("Investments");
  });
});

describe("bounces", () => {
  const sip = (m, d = 5, amt = 5000) => tx(2026, m, d, "ACH D- HDFC MUTUAL FUND-SIP", amt);
  it("a reversal credit marks the original SIP month bounced and the return charge is linked", () => {
    const debit = sip(10), rev = tx(2026, 10, 7, "ACH C- HDFC MUTUAL FUND-SIP REV INSUFF FUNDS", 5000, "credit"), charge = tx(2026, 10, 7, "NACH RETURN CHARGES INSUFF FUNDS", 295);
    const c = classifyAll([sip(8), sip(9), debit, rev, charge]);
    expect(c.get(debit)).toMatchObject({ bounced: true });
    expect(c.get(rev)).toMatchObject({ bounced: true, direction: "in" });
    expect(c.get(charge)).toMatchObject({ bounceCharge: true, linkedTo: rev.id });
    const sched = buildSipSchedule([sip(8), sip(9), debit, rev, charge, tx(2026, 10, 28, "X", 1)], c);
    expect(sched[0].months.map((m) => m.status)).toEqual(["paid", "paid", "bounced"]);
    expect(sched[0].months[2].charge).toBe(295);
    expect(sipEvents(sched, "2026-10").some((e) => e.kind === "bounced-sip" && e.charge === 295)).toBe(true);
  });
  it("a returned debit with no matching credit is still a bounced SIP", () => {
    const bad = tx(2026, 10, 5, "ACH D- HDFC MUTUAL FUND-SIP RETURN INSUFF", 5000);
    expect(cls(bad.desc)).toMatchObject({ type: "sip", bounced: true });
  });
  it("bounced debits and charges are not counted as invested", () => {
    const debit = sip(10), rev = tx(2026, 10, 7, "ACH C- HDFC MUTUAL FUND-SIP REV", 5000, "credit"), charge = tx(2026, 10, 7, "NACH RETURN CHARGES", 295);
    const s = summarizeInvestments([debit, rev, charge]);
    expect(s.invested).toBe(0);
    expect(s.returned).toBe(0);
  });
});

describe("SIP schedule", () => {
  const sip = (m, d = 5, amt = 5000) => tx(2026, m, d, "ACH D- HDFC MUTUAL FUND-SIP", amt);
  const end = (m, d = 28) => tx(2026, m, d, "UPI/DR/9/SHOP/YBL", 1);
  it("tracks amount, usual day, start month and next expected date", () => {
    const [s] = buildSipSchedule([sip(8, 5), sip(9, 6), sip(10, 5), end(10)]);
    expect(s).toMatchObject({ amount: 5000, usualDay: 5, startKey: "2026-08", stopped: false });
    expect(s.months.map((m) => m.status)).toEqual(["paid", "paid", "paid"]);
    expect(s.nextExpected).toEqual(new Date(2026, 10, 5));
  });
  it("detects a step-up (5,000 to 5,500) as one SIP with an amount change", () => {
    const sched = buildSipSchedule([sip(8), sip(9), sip(10, 5, 5500), sip(11, 5, 5500), end(11)]);
    expect(sched).toHaveLength(1);
    expect(sched[0].changes).toEqual([{ key: "2026-10", from: 5000, to: 5500, kind: "step-up" }]);
    expect(sched[0].amount).toBe(5500);
    expect(sipEvents(sched, "2026-10").some((e) => e.kind === "step-up")).toBe(true);
  });
  it("flags a missed month once usual day + 5 has passed", () => {
    const sched = buildSipSchedule([sip(8), sip(9), sip(11), end(11)]);
    expect(sched[0].months.map((m) => m.status)).toEqual(["paid", "paid", "missed", "paid"]);
    expect(sched[0].missed).toEqual(["2026-10"]);
    expect(sipEvents(sched, "2026-10").some((e) => e.kind === "missed-sip")).toBe(true);
  });
  it("does not call the current month missed before usual day + 5", () => {
    const sched = buildSipSchedule([sip(8, 20), sip(9, 20), tx(2026, 10, 22, "X", 1)]);
    expect(sched[0].months.at(-1).status).toBe("pending");
    expect(sched[0].missed).toEqual([]);
  });
  it("is stopped after 2+ consecutive misses at the end of the data", () => {
    const sched = buildSipSchedule([sip(7), sip(8), tx(2026, 10, 28, "X", 1)]);
    expect(sched[0].months.map((m) => m.status)).toEqual(["paid", "paid", "missed", "missed"]);
    expect(sched[0]).toMatchObject({ stopped: true, stoppedSince: "2026-09" });
    // one miss is not "stopped"
    expect(buildSipSchedule([sip(7), sip(8), sip(9), tx(2026, 10, 28, "X", 1)])[0].stopped).toBe(false);
  });
  it("keeps separate SIPs separate (different platforms, or two amounts on the same fund)", () => {
    const nippon = (m) => tx(2026, m, 6, "ACH D- NIPPON INDIA MF-SIP", 3000);
    const sched = buildSipSchedule([sip(8), sip(9), nippon(8), nippon(9), tx(2026, 8, 9, "ACH D- HDFC MUTUAL FUND-SIP", 1000), tx(2026, 9, 9, "ACH D- HDFC MUTUAL FUND-SIP", 1000)]);
    expect(sched.map((s) => [s.platform.name, s.amount])).toEqual([["HDFC Mutual Fund", 5000], ["Nippon India Mutual Fund", 3000], ["HDFC Mutual Fund", 1000]]);
  });
  it("a new SIP is reported in its first month", () => {
    const sched = buildSipSchedule([tx(2026, 8, 3, "X", 1), sip(9), sip(10), end(10)]);
    expect(sipEvents(sched, "2026-09").some((e) => e.kind === "new-sip")).toBe(true);
  });
});

describe("dashboard summary", () => {
  it("totals out / in / net, by type and by platform, with broker cash flow", () => {
    const txns = [
      tx(2026, 9, 5, "ACH D- HDFC MUTUAL FUND-SIP", 5000), tx(2026, 9, 8, "UPI/DR/1/ZERODHA BROKING/YBL/funds add", 10000),
      tx(2026, 10, 20, "NEFT CR-ZERODHA BROKING LTD-PAYOUT", 6000, "credit"), tx(2026, 10, 14, "ACH C- NIPPON INDIA MF-IDCW DIVIDEND", 420, "credit"),
      tx(2026, 10, 15, "UPI/DR/2/SHOP/YBL", 99),
    ];
    const a = analyzeInvestments(txns);
    expect(a.summary).toMatchObject({ invested: 15000, returned: 6420, net: 8580 });
    expect(a.summary.perMonth.map((m) => [m.key, m.out, m.in])).toEqual([["2026-09", 15000, 0], ["2026-10", 0, 6420]]);
    expect(a.summary.byType.find((t) => t.type === "sip")).toMatchObject({ total: 5000, count: 1 });
    expect(a.summary.platforms[0]).toMatchObject({ name: "Zerodha", out: 10000, in: 6000, net: 4000 });
    expect(a.summary.brokerFlow).toEqual([{ id: "zerodha", name: "Zerodha", deposits: 10000, withdrawals: 6000, net: 4000 }]);
  });
  it("a confirm chip (a Phase 5 rule) turns a low-confidence recurring SIP into a high-confidence one", () => {
    const txns = [8, 9, 10].map((m) => tx(2026, m, 6, `UPI/DR/${m}/KUVERA/OKAXIS`, 2000));
    expect(classifyAll(txns).get(txns[0]).confidence).toBe("low");
    const rules = [{ match: "kuvera", type: "debit", category: "Investments" }];
    expect(classifyAll(txns, { rules }).get(txns[0])).toMatchObject({ confidence: "high", confirmed: true, type: "sip" });
    expect(analyzeInvestments(txns, { rules }).summary.low).toHaveLength(0);
  });
  it("a row the user confirmed becomes an investment with high confidence", () => {
    const t = tx(2026, 9, 5, "UPI/DR/1/SOME UNLISTED FUND/YBL", 7000, "debit", "Investments");
    expect(classifyAll([t]).get(t)).toMatchObject({ confidence: "high", confirmed: true });
  });
});

describe("groupSchedule", () => {
  it("collapses identical SIPs into one counted row", async () => {
    const { groupSchedule } = await import("../invest-in.js");
    const sips = [1, 2, 3].flatMap(() => [8, 9].map((m) => tx(2026, m, 4, "ACH D- NIPPON IND MF-SIP", 1000)));
    const sched = buildSipSchedule([...sips, tx(2026, 9, 28, "X", 1)]);
    expect(sched).toHaveLength(3);
    const g = groupSchedule(sched);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ count: 3, total: 3000, amount: 1000 });
    expect(g[0].months.map((m) => [m.status, m.amount])).toEqual([["paid", 3000], ["paid", 3000]]);
  });
  it("recognises the abbreviated Nippon India name and a truncated fund-house name", () => {
    expect(cls("ACH D- TP ACH NIPPON IND MF-12345")).toMatchObject({ type: "sip", platform: { name: "Nippon India Mutual Fund" } });
    expect(cls("12345 HDFC ASSET MANAGEMEN DIV23 24", "credit")).toMatchObject({ type: "dividend", platform: { name: "HDFC Mutual Fund" } });
  });
  it("an auto-debit SIP with no fund house named, and company dividends vs salary", () => {
    expect(cls("ACH D- SIP-ABC123")).toMatchObject({ type: "sip", confidence: "medium" });
    expect(cls("ACH C- POLYCAB INDIA LTD-99", "credit")).toMatchObject({ type: "dividend" });
    expect(cls("ACH C- ACME PVT LTD SALARY", "credit")).toBeNull();
    expect(cls("ACH C- BIG CORP LIMITED SALARY", "credit")).toBeNull();
  });
});
