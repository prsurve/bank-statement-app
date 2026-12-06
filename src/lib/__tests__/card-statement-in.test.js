import { describe, it, expect } from "vitest";
import { parseCardStatementLines, detectStatementCard, statementToTxns, matchStatement, mergeCardSpending, rowsToLines } from "../card-statement-in.js";
import { analyzeCards } from "../cards-in.js";
import { categorize } from "../categories.js";
import { merchantOf } from "../parse.js";
import { computeStats } from "../stats.js";

const ymd = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];
let id = 9000;
const bank = (y, m, d, desc, amount) => ({ id: id++, date: new Date(y, m - 1, d), desc, amount, type: "debit", merchant: merchantOf(desc), category: categorize(desc, false), balance: null });

const HDFC = [
  "HDFC Bank Credit Cards  Statement for Millennia Credit Card",
  "Card No: 5522 12XX XXXX 4321",
  "Statement Date: 15/09/2026   Payment Due Date: 05/10/2026",
  "Total Dues 12,345.67   Minimum Amount Due 617.00",
  "DOMESTIC TRANSACTIONS",
  "02/09/2026 | 10:15 SWIGGY BANGALORE 450.00",
  "03/09/2026 | 19:02 AMAZON PAY INDIA 1,999.00",
  "10/09/2026 | 00:00 PAYMENT RECEIVED - THANK YOU 10,000.00 Cr",
  "12/09/2026 | 08:40 REFUND AMAZON 299.00 Cr",
];
const ICICI = [
  "ICICI Bank Credit Card Statement",
  "Credit Card No. 4315XXXXXXXX9876",
  "STATEMENT DATE September 20, 2026",
  "Total Amount due 8,200.50   Minimum Amount due 410.00   Payment Due Date 10/10/2026",
  "05/09/2026 12345678901 ZOMATO MUMBAI IND 380.00",
  "08/09/2026 12345678902 BBPS PAYMENT RECEIVED 5,000.00 CR",
  "11/09/2026 12345678903 UBER INDIA 215.50",
];
const SBI = [
  "SBI Card Statement  ****  XXXX XXXX XXXX 1357",
  "Statement Date 18 Sep 2026   Payment Due Date 08 Oct 2026",
  "Total Amount Due 5,400.00",
  "02 Sep 26 BIGBASKET BENGALURU 1,250.00 D",
  "09 Sep 26 PAYMENT RECEIVED THANK YOU 4,000.00 C",
  "14 Sep 26 NETFLIX 649.00 D",
];
const AXIS = [
  "AXIS BANK CREDIT CARD STATEMENT   Card Number 4000 12XX XXXX 2468",
  "Statement Date 25/09/2026",
  "Total Payment Due 9,900.00   Min Payment Due 495.00   Payment Due Date 15/10/2026",
  "01/09/2026 FLIPKART 3,200.00 Dr",
  "20/09/2026 PAYMENT RECEIVED 7,000.00 Cr",
  "22/09/2026 SWIGGY 520.00 Dr",
];

describe("statement headers", () => {
  it.each([[HDFC, "hdfc", "4321"], [ICICI, "icici", "9876"], [SBI, "sbi_card", "1357"], [AXIS, "axis", "2468"]])("detects issuer and last4", (lines, issuer, last4) => {
    const c = detectStatementCard(lines);
    expect(c.issuer.id).toBe(issuer);
    expect(c.last4).toBe(last4);
  });
});

describe("statement lines", () => {
  it("HDFC style: time after the date, payment received and a refund as credits", () => {
    const p = parseCardStatementLines(HDFC, { locale: "en-IN" });
    expect(p).toMatchObject({ totalDue: 12345.67, minDue: 617 });
    expect(ymd(p.dueDate)).toEqual([2026, 10, 5]);
    expect(ymd(p.statementDate)).toEqual([2026, 9, 15]);
    expect(p.txns.map((t) => [t.desc, t.amount, t.type])).toEqual([["SWIGGY BANGALORE", 450, "debit"], ["AMAZON PAY INDIA", 1999, "debit"], ["REFUND AMAZON", 299, "credit"]]);
    expect(p.paymentsReceived).toHaveLength(1);
    expect(p.paymentsReceived[0]).toMatchObject({ amount: 10000, type: "credit" });
  });
  it("ICICI style: a reference number between date and description", () => {
    const p = parseCardStatementLines(ICICI, { locale: "en-IN" });
    expect(p.txns.map((t) => [t.desc, t.amount])).toEqual([["ZOMATO MUMBAI IND", 380], ["UBER INDIA", 215.5]]);
    expect(p.paymentsReceived.map((t) => t.amount)).toEqual([5000]);
    expect(p.totalDue).toBe(8200.5);
  });
  it("SBI style: dd Mon yy with a D / C marker", () => {
    const p = parseCardStatementLines(SBI);
    expect(p.txns.map((t) => [t.desc, t.amount, t.type])).toEqual([["BIGBASKET BENGALURU", 1250, "debit"], ["NETFLIX", 649, "debit"]]);
    expect(p.paymentsReceived[0].amount).toBe(4000);
    expect(ymd(p.dueDate)).toEqual([2026, 10, 8]);
  });
  it("Axis style: Dr / Cr suffixes", () => {
    const p = parseCardStatementLines(AXIS);
    expect(p.txns.map((t) => [t.desc, t.amount])).toEqual([["FLIPKART", 3200], ["SWIGGY", 520]]);
    expect(p.totalDue).toBe(9900);
    expect(p.minDue).toBe(495);
  });
  it("falls back to the generic row shape for other issuers", () => {
    const p = parseCardStatementLines(["Some Bank Card", "03/09/2026 COFFEE SHOP 120.00", "04/09/2026 PAYMENT RECEIVED 500.00 CR"]);
    expect(p.txns).toHaveLength(1);
    expect(p.paymentsReceived).toHaveLength(1);
  });
  it("tags rows with the card and categorizes them", () => {
    const p = parseCardStatementLines(HDFC, { locale: "en-IN" });
    const t = statementToTxns(p, "hdfc-sep.pdf");
    expect(t[0]).toMatchObject({ cardId: "hdfc:4321", source: "hdfc-sep.pdf", category: "Food & Dining", fromCardStatement: true });
  });
  it("CSV / Excel rows become lines", () => {
    expect(rowsToLines([["Date", "Description", "Amount"], ["03/09/2026", "COFFEE", "120.00"], []])).toEqual(["Date Description Amount", "03/09/2026 COFFEE 120.00"]);
  });
});

describe("matching statements to bank payments", () => {
  const stmt = () => parseCardStatementLines(HDFC, { locale: "en-IN" }); // total due 12,345.67, due 5 Oct
  const analysis = (bankTxns) => analyzeCards(bankTxns);
  const idOf = (a) => (t) => { for (const c of a.cards) if (c.payments.includes(t)) return c.id; return null; };
  it("paid in full", () => {
    const t = [bank(2026, 10, 3, "BILLDESK HDFC BANK CREDIT CARD XX4321", 12345.67)];
    const a = analysis(t);
    expect(matchStatement(stmt(), t, idOf(a))).toMatchObject({ status: "paid_full", paid: 12345.67, remaining: 0 });
  });
  it("partly paid, with the remaining amount", () => {
    const t = [bank(2026, 9, 28, "BILLDESK HDFC BANK CREDIT CARD XX4321", 5000), bank(2026, 10, 4, "BILLDESK HDFC BANK CREDIT CARD XX4321", 617)];
    const a = analysis(t);
    const m = matchStatement(stmt(), t, idOf(a));
    expect(m.status).toBe("partly_paid");
    expect(m.paid).toBe(5617);
    expect(m.remaining).toBeCloseTo(6728.67);
  });
  it("not found when the bank shows nothing for that card and window", () => {
    const t = [bank(2026, 10, 3, "BILLDESK ICICI BANK CREDIT CARD XX9999", 12345.67), bank(2026, 12, 3, "BILLDESK HDFC BANK CREDIT CARD XX4321", 12345.67)];
    const a = analysis(t);
    expect(matchStatement(stmt(), t, idOf(a)).status).toBe("not_found");
  });
  it("matches 'payment received' lines to bank debits by amount and date", () => {
    const t = [bank(2026, 9, 9, "BILLDESK HDFC BANK CREDIT CARD XX4321", 10000)];
    const a = analysis(t);
    const m = matchStatement(stmt(), t, idOf(a));
    expect(m.lines[0].txn).toBe(t[0]);
  });
});

describe("bank + card spending, deduplicated", () => {
  it("counts card purchases and drops the bank-side bills of loaded cards", () => {
    const bankTxns = [bank(2026, 9, 3, "UPI/DR/1/SHOP/YBL", 1000), bank(2026, 9, 25, "BILLDESK HDFC BANK CREDIT CARD XX4321", 12000), bank(2026, 9, 26, "BILLDESK ICICI BANK CREDIT CARD XX9999", 3000)];
    const a = analyzeCards(bankTxns);
    const idOf = (t) => { for (const c of a.cards) if (c.payments.includes(t)) return c.id; return null; };
    const p = parseCardStatementLines(HDFC, { locale: "en-IN" });
    const cardTxns = statementToTxns(p, "hdfc.pdf");
    const merged = mergeCardSpending(bankTxns, cardTxns, ["hdfc:4321"], idOf);
    expect(merged.some((t) => /HDFC BANK CREDIT CARD/.test(t.desc))).toBe(false);
    expect(merged.some((t) => /ICICI BANK CREDIT CARD/.test(t.desc))).toBe(true); // that card's statement isn't loaded
    expect(merged.some((t) => t.desc === "SWIGGY BANGALORE")).toBe(true);
    const s = computeStats(merged, (d) => d.toDateString(), { countCardBills: false });
    expect(s.totalDr).toBeCloseTo(1000 + 450 + 1999); // direct spend + card purchases; the ICICI bill is excluded as a card bill
    expect(merged.map((t) => t.id)).toEqual(merged.map((_, i) => i));
  });
});
