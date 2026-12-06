import { describe, it, expect } from "vitest";
import { detectCardPayment, classifyCardCredit, extractLast4, classifyCards, buildCardSchedule, summarizeCards, cardEvents, analyzeCards } from "../cards-in.js";
import { ISSUERS } from "../card-issuers-in.js";
import { categorize } from "../categories.js";
import { merchantOf } from "../parse.js";
import { computeStats } from "../stats.js";
import { compareMonths, groupByMonth } from "../compare-in.js";

let id = 5000;
const tx = (y, m, d, desc, amount, type = "debit", extra = {}) => ({
  id: id++, date: new Date(y, m - 1, d), desc, amount, type, merchant: merchantOf(desc), category: categorize(desc, type === "credit"), balance: null, ...extra,
});
const det = (desc) => detectCardPayment({ desc, type: "debit" });
const pay = (m, d, amount, desc = "BILLDESK HDFC BANK CREDIT CARD XX1234", extra) => tx(2026, m, d, desc, amount, "debit", extra);
const end = (m) => tx(2026, m, 28, "UPI/DR/9/SHOP/YBL", 1);

describe("issuer registry", () => {
  it("covers the issuers in the brief", () => {
    const ids = ISSUERS.map((i) => i.id).join(" ");
    for (const i of ["hdfc", "icici", "sbi_card", "axis", "kotak", "amex", "indusind", "yes", "rbl", "idfc_first", "au", "hsbc", "scb", "federal", "bob", "canara", "union", "pnb", "idbi", "onecard", "scapia", "jupiter", "uni", "slice", "kiwi"]) expect(ids, i).toContain(i);
  });
  it.each([
    ["BILLDESK HDFC BANK CREDIT CARD XX1234", "hdfc"], ["CC PAYMENT ICICI BANK 4321", "icici"], ["SBI CARD AUTOPAY", "sbi_card"], ["AXIS BANK CREDIT CARD PAYMENT", "axis"], ["CITI CREDIT CARD BILL PAYMENT", "axis"],
    ["KOTAK CREDIT CARD BILL", "kotak"], ["AMEX CARD PAYMENT", "amex"], ["INDUSIND BANK CREDIT CARD", "indusind"], ["YES BANK CREDIT CARD PAYMENT", "yes"], ["RBL BANK CREDIT CARD", "rbl"],
    ["IDFC FIRST BANK CREDIT CARD", "idfc_first"], ["AU SMALL FINANCE BANK CREDIT CARD", "au"], ["HSBC CREDIT CARD PAYMENT", "hsbc"], ["STANDARD CHARTERED CREDIT CARD", "scb"], ["FEDERAL BANK CREDIT CARD", "federal"],
    ["BOBCARD PAYMENT", "bob"], ["CANARA BANK CREDIT CARD", "canara"], ["UNION BANK CREDIT CARD", "union"], ["PNB CREDIT CARD BILL", "pnb"], ["IDBI BANK CREDIT CARD", "idbi"],
    ["ONECARD BILL PAYMENT", "onecard"], ["FPL TECHNOLOGIES CREDIT CARD BILL", "onecard"], ["SCAPIA CARD PAYMENT", "scapia"], ["JUPITER MONEY CREDIT CARD BILL", "jupiter"], ["UNI CARD BILL", "uni"], ["SLICE CARD BILL", "slice"], ["KIWI CARD PAYMENT", "kiwi"],
  ])("%s -> %s", (desc, issuer) => {
    const c = det(desc);
    expect(c.isCardPayment, desc).toBe(true);
    expect(c.issuer.id).toBe(issuer);
  });
  it("co-brands map to their issuer", () => {
    expect(det("CREDIT CARD BILL AMAZON PAY ICICI").issuer.id).toBe("icici");
    expect(det("FLIPKART AXIS CREDIT CARD PAYMENT").issuer.id).toBe("axis");
    expect(det("SWIGGY HDFC CREDIT CARD BILL").issuer.id).toBe("hdfc");
    expect(det("TATA NEU CREDIT CARD BILL").issuer.id).toBe("hdfc");
    expect(det("AIRTEL AXIS CREDIT CARD BILL").issuer.id).toBe("axis");
    expect(det("IRCTC SBI CREDIT CARD BILL").issuer.id).toBe("sbi_card");
    expect(det("FLIPKART AXIS CREDIT CARD PAYMENT").cobrand).toBe(true);
  });
});

describe("routes", () => {
  it.each([
    ["CC 400012XXXXXX1234 PAYMENT NETBANKING", "netbanking"], ["BILLDESK HDFC BANK CREDIT CARD", "netbanking"], ["ACH D- SBI CARD AUTOPAY", "autopay"], ["SI CC HDFC BANK", "autopay"],
    ["UPI/DR/1/CRED CLUB/OKAXIS/PAYMENT ON CRED", "cred"], ["DREAMPLUG TECHNOLOGIES CREDIT CARD", "cred"], ["BBPS HDFC BANK CREDIT CARD", "bbps"],
    ["PHONEPE CREDIT CARD BILL ICICI BANK", "upi_app"], ["PAYTM CREDIT CARD BILL AXIS BANK", "upi_app"], ["GPAY CREDIT CARD BILL HDFC BANK", "upi_app"], ["AMAZON PAY CREDIT CARD BILL SBI CARD", "upi_app"], ["MOBIKWIK CREDIT CARD PAYMENT", "upi_app"],
    ["NEFT-AXIS BANK CREDIT CARD PAYMENT", "neft_imps"], ["IMPS CREDIT CARD PAYMENT KOTAK", "neft_imps"], ["VISA MONEY TRANSFER HDFC CREDIT CARD", "visa_mc_direct"], ["MASTERCARD SEND CREDIT CARD PAYMENT", "visa_mc_direct"],
    ["CREDIT CARD PAYMENT", "unknown"],
  ])("%s -> %s", (desc, route) => {
    const c = det(desc);
    expect(c.isCardPayment, desc).toBe(true);
    expect(c.route).toBe(route);
  });
});

describe("last4 extraction", () => {
  it.each([["CC 400012XXXXXX1234 PAYMENT", "1234"], ["CREDIT CARD ****5678", "5678"], ["CARD ENDING 4321 PAYMENT", "4321"], ["HDFC CC XX9876 BILL", "9876"], ["CREDIT CARD NO 2468", "2468"], ["XXXXXXXXXXXX1357 CREDIT CARD", "1357"], ["CREDIT CARD BILL", null]])("%s", (d, want) => {
    expect(extractLast4(d)).toBe(want);
  });
  it("is part of the detection", () => {
    expect(det("BILLDESK HDFC BANK CREDIT CARD XX1234").last4).toBe("1234");
  });
});

describe("pay type and confidence", () => {
  it("payType: min_due, autopay, regular", () => {
    expect(det("HDFC BANK CREDIT CARD MIN DUE PAYMENT").payType).toBe("min_due");
    expect(det("HDFC CREDIT CARD MINIMUM AMOUNT DUE").payType).toBe("min_due");
    expect(det("ACH D- SBI CARD AUTOPAY").payType).toBe("autopay");
    expect(det("BILLDESK HDFC BANK CREDIT CARD").payType).toBe("regular");
  });
  it("high: card marker + issuer or last4; medium: card marker only; low: NEFT/IMPS to an issuer", () => {
    expect(det("HDFC BANK CREDIT CARD PAYMENT")).toMatchObject({ confidence: "high" });
    expect(det("CREDIT CARD BILL XX4321")).toMatchObject({ confidence: "high", issuer: null });
    expect(det("CREDIT CARD BILL")).toMatchObject({ confidence: "medium" });
    expect(det("BILLDESK ICICI BANK")).toMatchObject({ confidence: "medium" });
    expect(det("NEFT-HDFC BANK LTD-X")).toMatchObject({ confidence: "low", isCardPayment: true });
  });
  it("only debits qualify", () => {
    expect(detectCardPayment({ desc: "HDFC BANK CREDIT CARD PAYMENT", type: "credit" }).isCardPayment).toBe(false);
  });
  it("2+ payments in a 30-day window are marked multiple in the schedule step", () => {
    const t = [pay(8, 5, 20000), pay(8, 20, 5000), pay(10, 5, 15000), end(10)];
    const classes = classifyCards(t);
    buildCardSchedule(t, classes);
    expect(classes.payments.get(t[0]).payType).toBe("multiple");
    expect(classes.payments.get(t[2]).payType).toBe("regular");
    expect(buildCardSchedule(t, classes)[0].multipleKeys).toEqual(["2026-08"]);
  });
});

describe("must NOT match", () => {
  it.each([
    "DC ANNUAL FEE", "DEBIT CARD ANNUAL FEE 4012XXXXXXXX1234", "ATM CARD CHARGES", "POS 401234XXXXXX1234 BIG BAZAAR", "ECOM PUR 401234XXXXXX1234 AMAZON", "RAZORPAY ACME STORE", "PAYU PAYMENTS FOOD SHOP",
    "UPI/DR/1/RAHUL SHARMA/PHONEPE/split", "UPI-PHONEPE-RAHUL@YBL", "UPI-CRED CLUB-RENT PAYMENT", "UPI/DR/1/CRED CLUB/OKAXIS/RENTPAY", "CRED STORE ORDER", "PAYTM WALLET ADD MONEY", "HDFC BANK LTD EMI HOME LOAN", "ACH D- BAJAJ FINANCE LTD-EMI",
    "UPI-AUTOPAY-NETFLIX-NETFLIX@HDFCBANK", "HDFC BANK CREDIT CARD ANNUAL FEE",
  ])("%s", (d) => {
    expect(det(d).isCardPayment, d).toBe(false);
  });
  it("a loan on card EMI is labelled separately", () => {
    expect(det("HDFC CREDIT CARD EMI LOAN")).toMatchObject({ isCardPayment: false, cardLoanEmi: true });
  });
  it("categorize() uses the detector", () => {
    expect(categorize("BILLDESK HDFC BANK CREDIT CARD XX1234", false)).toBe("Credit Card Bill");
    expect(categorize("UPI/DR/1/CRED CLUB/OKAXIS/PAYMENT ON CRED", false)).toBe("Credit Card Bill");
    expect(categorize("UPI-CRED CLUB-RENT", false)).not.toBe("Credit Card Bill");
    expect(categorize("NEFT-HDFC BANK LTD-X", false)).not.toBe("Credit Card Bill"); // low confidence needs a confirm
  });
});

describe("card credits", () => {
  it("CRED cashback, issuer refund, loan on card", () => {
    expect(classifyCardCredit({ desc: "CRED CASHBACK REWARD", type: "credit" })).toMatchObject({ kind: "cred_reward" });
    expect(classifyCardCredit({ desc: "HDFC BANK CREDIT CARD REFUND OF EXCESS PAYMENT", type: "credit" })).toMatchObject({ kind: "card_refund", issuer: { id: "hdfc" } });
    expect(classifyCardCredit({ desc: "ICICI BANK INSTA JUMBO LOAN CREDIT CARD DISBURSAL", type: "credit" })).toMatchObject({ kind: "card_loan" });
    expect(classifyCardCredit({ desc: "HDFC FLEXIPAY LOAN CREDIT", type: "credit" })).toMatchObject({ kind: "card_loan" });
  });
  it("ordinary refunds and cashback are not card credits", () => {
    expect(classifyCardCredit({ desc: "AMAZON REFUND", type: "credit" })).toBeNull();
    expect(classifyCardCredit({ desc: "SALARY", type: "credit" })).toBeNull();
    expect(classifyCardCredit({ desc: "HDFC BANK CREDIT CARD PAYMENT", type: "debit" })).toBeNull();
  });
  it("land in the Card Credits category and stay out of income by default", () => {
    const t = [tx(2026, 9, 3, "CRED CASHBACK REWARD", 200, "credit"), tx(2026, 9, 5, "NEFT CR SALARY ACME", 50000, "credit"), tx(2026, 9, 6, "UPI/DR/1/SHOP/YBL", 100)];
    expect(t[0].category).toBe("Card Credits");
    const s = computeStats(t, (d) => d.toDateString(), { excludeNonSpend: true });
    expect(s).toMatchObject({ totalCr: 50000, grossCr: 50200, cardCr: 200 });
  });
});

describe("card identity and schedule", () => {
  const hdfc = (m, d, a) => pay(m, d, a, "BILLDESK HDFC BANK CREDIT CARD XX1234");
  const icici = (m, d, a) => pay(m, d, a, "BILLDESK ICICI BANK CREDIT CARD XX9999");
  it("separates cards by issuer and last 4", () => {
    const t = [hdfc(8, 5, 10000), hdfc(9, 5, 12000), icici(8, 20, 3000), icici(9, 20, 3500), pay(9, 8, 500, "BILLDESK HDFC BANK CREDIT CARD XX5678"), end(9)];
    const cards = buildCardSchedule(t);
    expect(cards.map((c) => c.id).sort()).toEqual(["hdfc:1234", "hdfc:5678", "icici:9999"]);
    const h = cards.find((c) => c.id === "hdfc:1234");
    expect(h).toMatchObject({ total: 22000, max: 12000, usualDay: 5, name: "HDFC Bank ••1234" });
    expect(h.average).toBe(11000);
  });
  it("without last4: attaches to the only known card of that issuer, else clusters by route and payday", () => {
    const t = [hdfc(8, 5, 10000), pay(9, 6, 11000, "HDFC BANK CREDIT CARD PAYMENT"), end(9)];
    expect(buildCardSchedule(t).map((c) => [c.id, c.payments.length])).toEqual([["hdfc:1234", 2]]);
    const loose = [pay(8, 5, 4000, "CC PAYMENT AXIS BANK"), pay(9, 6, 4100, "CC PAYMENT AXIS BANK"), pay(8, 25, 900, "NEFT AXIS BANK CREDIT CARD"), pay(9, 25, 950, "NEFT AXIS BANK CREDIT CARD"), end(9)];
    expect(buildCardSchedule(loose)).toHaveLength(2);
  });
  it("users can rename and merge cards", () => {
    const t = [hdfc(8, 5, 10000), hdfc(9, 5, 12000), pay(8, 9, 500, "BILLDESK HDFC BANK CREDIT CARD XX5678"), pay(9, 9, 500, "BILLDESK HDFC BANK CREDIT CARD XX5678"), end(9)];
    const cards = buildCardSchedule(t, classifyCards(t), { names: { "hdfc:1234": "HDFC Regalia" }, merges: { "hdfc:5678": "hdfc:1234" } });
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ name: "HDFC Regalia", total: 23000 });
    expect(cards[0].payments).toHaveLength(4);
  });
  it("months paid / missing, usual day, average and max", () => {
    const t = [hdfc(8, 5, 10000), hdfc(9, 5, 12000), hdfc(11, 6, 14000), end(11)];
    const [c] = buildCardSchedule(t);
    expect(c.months.map((m) => m.status)).toEqual(["paid", "paid", "missed", "paid"]);
    expect(c.missedKeys).toEqual(["2026-10"]);
  });
  it("flags a missing payment: paid every month before, none this month, data covers it", () => {
    const t = [hdfc(8, 5, 10000), hdfc(9, 5, 12000), hdfc(10, 5, 11000), end(11)];
    const [c] = buildCardSchedule(t);
    expect(c.flags.missingPayment).toBe(true);
    // not before the usual day + 5
    const early = [hdfc(8, 20, 1), hdfc(9, 20, 1), hdfc(10, 20, 1), tx(2026, 11, 22, "X", 1)];
    expect(buildCardSchedule(early)[0].flags.missingPayment).toBe(false);
  });
  it("flags late drift: payment day 5+ days later for 2+ months", () => {
    const t = [hdfc(5, 5, 10000), hdfc(6, 5, 10000), hdfc(7, 6, 10000), hdfc(8, 12, 10000), hdfc(9, 13, 10000), end(9)];
    expect(buildCardSchedule(t)[0].flags.lateDrift).toBe(true);
    const steady = [hdfc(5, 5, 1), hdfc(6, 5, 1), hdfc(7, 6, 1), hdfc(8, 7, 1), hdfc(9, 5, 1), end(9)];
    expect(buildCardSchedule(steady)[0].flags.lateDrift).toBe(false);
  });
  it("flags a min-due pattern: a min-due marker, or 2+ small payments in a cycle", () => {
    const marked = [hdfc(8, 5, 10000), pay(9, 5, 600, "HDFC BANK CREDIT CARD MIN DUE XX1234"), end(9)];
    expect(buildCardSchedule(marked)[0].flags.minDuePattern).toBe(true);
    const split = [hdfc(8, 5, 20000), pay(9, 5, 3000), pay(9, 18, 3000), end(9)];
    expect(buildCardSchedule(split)[0].flags.minDuePattern).toBe(true);
    expect(buildCardSchedule([hdfc(8, 5, 20000), hdfc(9, 5, 21000), end(9)])[0].flags.minDuePattern).toBe(false);
  });
  it("a bounced autopay and its return charge", () => {
    const auto = (m, d) => pay(m, d, 8000, "ACH D- SBI CARD AUTOPAY XX7777");
    const bad = pay(10, 5, 8000, "ACH D- SBI CARD AUTOPAY XX7777 RETURN INSUFF FUNDS");
    const charge = pay(10, 5, 295, "NACH RETURN CHARGES SBI CARD INSUFF");
    const t = [auto(8, 5), auto(9, 5), bad, charge, end(10)];
    const classes = classifyCards(t);
    expect(classes.payments.get(bad)).toMatchObject({ bounced: true, payType: "autopay" });
    expect(classes.payments.get(charge).bounceCharge).toBe(true);
    const [c] = buildCardSchedule(t, classes);
    expect(c.flags.bounced).toBe(true);
    expect(c.bounces[0]).toMatchObject({ key: "2026-10", amount: 8000, charge: 295 });
    expect(c.total).toBe(16000); // the bounced debit isn't a payment
  });
  it("the same card paid from two accounts", () => {
    const t = [hdfc(8, 5, 10000, ), pay(9, 5, 12000, "BILLDESK HDFC BANK CREDIT CARD XX1234", { source: "savings.csv" }), pay(9, 20, 3000, "BILLDESK HDFC BANK CREDIT CARD XX1234", { source: "salary-account.csv" }), end(9)];
    t[0].source = "savings.csv";
    const [c] = buildCardSchedule(t);
    expect(c.flags.fromMultipleAccounts).toBe(true);
    expect(c.sources.sort()).toEqual(["salary-account.csv", "savings.csv"]);
    expect(buildCardSchedule([t[0], t[1], end(9)])[0].flags.fromMultipleAccounts).toBe(false);
  });
  it("a low-confidence payment is confirmed by a Phase 5 rule", () => {
    const t = [8, 9, 10].map((m) => tx(2026, m, 5, "NEFT-HDFC BANK LTD-JOHN", 5000));
    expect(classifyCards(t).payments.get(t[0]).confidence).toBe("low");
    const rules = [{ match: "hdfc bank ltd", type: "debit", category: "Credit Card Bill" }];
    expect(classifyCards(t, { rules }).payments.get(t[0])).toMatchObject({ confidence: "high", confirmed: true });
  });
});

describe("summary, salary share and events", () => {
  const hdfc = (m, d, a) => pay(m, d, a);
  it("totals, cards, % of salary and share of outflow", () => {
    const t = [hdfc(8, 5, 10000), hdfc(9, 5, 20000), tx(2026, 9, 9, "UPI/DR/1/SHOP/YBL", 70000), end(9)];
    const a = analyzeCards(t, { salaryTotal: 150000 });
    expect(a.summary).toMatchObject({ total: 30000, cardCount: 1 });
    expect(a.summary.pctOfSalary).toBeCloseTo(20);
    expect(a.summary.shareOfOutflow).toBeCloseTo((30000 / 100001) * 100, 3);
    expect(a.summary.perMonth.map((m) => m.total)).toEqual([10000, 20000]);
    expect(summarizeCards(t, a.cards).pctOfSalary).toBeNull();
  });
  it("spending: card bills are excluded by default, counted on request, and shown as their own segment", () => {
    const t = [hdfc(9, 5, 30000), tx(2026, 9, 6, "UPI/DR/1/SHOP/YBL", 1000)];
    const f = (d) => d.toDateString();
    expect(computeStats(t, f)).toMatchObject({ totalDr: 1000, cardBills: 30000, directDr: 1000, grossDr: 31000 });
    expect(computeStats(t, f, { countCardBills: true }).totalDr).toBe(31000);
    expect(computeStats(t, f).catData.map((c) => c.name)).not.toContain("Credit Card Bill");
    expect(computeStats(t, f).avgDaily).toBeCloseTo(1000 / 2);
  });
  it("events: a bill jump over 30% vs the 3-month average, missed, bounced, min-due and a new card", () => {
    const base = [8, 9, 10].map((m) => hdfc(m, 5, 10000));
    const jump = [...base, hdfc(11, 5, 16000), end(11)];
    const ev = cardEvents(buildCardSchedule(jump), "2026-11");
    expect(ev.find((e) => e.kind === "card-jump")).toMatchObject({ total: 16000, avg: 10000 });
    expect(cardEvents(buildCardSchedule([...base, end(11)]), "2026-11").some((e) => e.kind === "card-missed")).toBe(true);
    expect(cardEvents(buildCardSchedule([...base, hdfc(11, 5, 12000), end(11)]), "2026-11").some((e) => e.kind === "card-jump")).toBe(false);
    const newCard = [...base, pay(11, 9, 2000, "BILLDESK ICICI BANK CREDIT CARD XX0001"), hdfc(11, 5, 10000), end(11)];
    expect(cardEvents(buildCardSchedule(newCard), "2026-11").some((e) => e.kind === "card-new")).toBe(true);
  });
  it("the comparison reports card events and per-card rows", () => {
    const base = [8, 9, 10].map((m) => hdfc(m, 5, 10000));
    const t = [...base, hdfc(11, 5, 16000), end(11)];
    const m = groupByMonth(t);
    const r = compareMonths(m[2], m[3], { all: t });
    expect(r.insights.some((i) => i.kind === "card-jump")).toBe(true);
    expect(r.details.cards[0]).toMatchObject({ a: 10000, b: 16000 });
    expect(r.groups.find((g) => g.id === "cards")).toMatchObject({ a: 10000, b: 16000 });
  });
});

describe("narration shapes seen in real UPI statements (rewritten synthetic)", () => {
  it("CRED bill payment with a VPA handle and IFSC-like code is a card payment", () => {
    expect(det("UPI-CRED CLUB-CRED.CLUB@AXISB-UTIB0000001-123456789012-PAYMENT ON CRED")).toMatchObject({ isCardPayment: true, route: "cred", confidence: "medium" });
  });
  it("UPI autopay mandates and gateway payments to merchants are not card bills", () => {
    expect(det("UPI-AUTOPAY-APPLE MEDIA SERVICES-APPLESERVICES.BDSI@HDFCBANK-HDFC0MERUPI-123456789012-EXECUTION").isCardPayment).toBe(false);
    expect(det("UPI-UBER INDIA SYSTEMS P-UBER.RZP@HDFCBANK-HDFC0MERUPI-123456789012-PAY VIA RAZORPAY").isCardPayment).toBe(false);
    expect(det("UPI-JIMIS BURGER LLP-JIMISBURGER.1234@HDFCBANK-HDFC0MERUPI-123456789012-PAYMENT").isCardPayment).toBe(false);
  });
  it("a merchant refund by UPI is not a card credit", () => {
    expect(classifyCardCredit({ desc: "UPI-UBER INDIA SYSTEMS P-UBER.RZP@HDFCBANK-HDFC0000001-123456789012-REFUND FOR UBER", type: "credit" })).toBeNull();
  });
  it("all CRED payments from unknown cards group into one entry", () => {
    const t = [tx(2026, 6, 2, "UPI-CRED CLUB-CRED.CLUB@AXISB-UTIB0000001-123-PAYMENT ON CRED", 4245), tx(2026, 6, 8, "UPI-CRED CLUB-CRED.CLUB@AXISB-UTIB0000001-124-PAYMENT ON CRED", 7500), tx(2026, 6, 28, "UPI-CRED CLUB-CRED.CLUB@AXISB-UTIB0000001-125-PAYMENT ON CRED", 900)];
    const cards = buildCardSchedule(t);
    expect(cards).toHaveLength(1);
    expect(cards[0].name).toBe("Cards paid via CRED");
  });
});

describe("PDF text quirks: masked VPAs and a space after the @", () => {
  it("a wrapped handle ('@ hdfcbank') is still stripped", () => {
    expect(det("UPI-AUTOPAY-APPLE MEDIA SERVICES-**************bdsi@ hdfcbank-HDFC0MERUPI-123456789012-EXECUTION").isCardPayment).toBe(false);
    expect(det("UPI-AUTOPAY-Google-*******1.bd@ axisbank-UTIB0000001--MandateExecute").isCardPayment).toBe(false);
    expect(det("UPI-CRED Club-*****club@ axisb-UTIB0000001--paymen t on CRED").isCardPayment).toBe(true);
  });
});
