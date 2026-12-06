import { describe, it, expect } from "vitest";
import Papa from "papaparse";
import { buildTxns, toNumber, parseDate, detectDateOrder, classifyType } from "../parse.js";

const csv = (text) => Papa.parse(text.trim(), { skipEmptyLines: true }).data;
const ymd = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

describe("classifyType (bug 1)", () => {
  it.each([["Dr", "debit"], ["DEBIT", "debit"], ["D", "debit"], ["Withdrawal", "debit"], ["W", "debit"],
    ["Cr", "credit"], ["Credit", "credit"], ["C", "credit"], ["Deposit", "credit"]])("%s -> %s", (v, want) => {
    expect(classifyType(v)).toBe(want);
  });
  it("returns null for unknown values", () => {
    expect(classifyType("")).toBeNull();
    expect(classifyType("transfer")).toBeNull();
  });
});

describe("Type column", () => {
  it("does not treat Credit/Deposit as debit", () => {
    const rows = csv(`Date,Description,Amount,Type
2026-01-05,Salary,3000,Credit
2026-01-06,Cash in,50,Deposit
2026-01-07,Shop,20,Debit
2026-01-08,Mystery,-9,`);
    const { txns } = buildTxns(rows, { locale: "en-GB" });
    expect(txns.map((t) => t.type)).toEqual(["credit", "credit", "debit", "debit"]);
  });
});

describe("date order (bug 3)", () => {
  it("detects dmy when a first part > 12", () => {
    expect(detectDateOrder(["13/02/2026", "01/03/2026"], "en-US")).toBe("dmy");
  });
  it("detects mdy when a second part > 12", () => {
    expect(detectDateOrder(["02/13/2026", "01/03/2026"], "en-GB")).toBe("mdy");
  });
  it("falls back to locale when ambiguous", () => {
    expect(detectDateOrder(["01/02/2026"], "en-US")).toBe("mdy");
    expect(detectDateOrder(["01/02/2026"], "en-GB")).toBe("dmy");
    expect(detectDateOrder(["01/02/2026"], "en-IN")).toBe("dmy");
  });
  it("parseDate rejects invalid day/month instead of rolling over", () => {
    expect(parseDate("02/13/2026", "dmy")).toBeNull();
    expect(parseDate("31/02/2026", "dmy")).toBeNull();
    expect(parseDate("2026-13-01")).toBeNull();
  });
  it("parseDate honours the order", () => {
    expect(ymd(parseDate("02/03/2026", "dmy"))).toEqual([2026, 3, 2]);
    expect(ymd(parseDate("02/03/2026", "mdy"))).toEqual([2026, 2, 3]);
    expect(ymd(parseDate("02 Jan 2026"))).toEqual([2026, 1, 2]);
  });
  it("US mm/dd CSV", () => {
    const rows = csv(`Date,Description,Amount
02/13/2026,Grocery Store,-52.10
03/01/2026,Paycheck,2500.00`);
    const { txns } = buildTxns(rows, { locale: "en-US" });
    expect(txns).toHaveLength(2);
    expect(ymd(txns[0].date)).toEqual([2026, 2, 13]);
    expect(ymd(txns[1].date)).toEqual([2026, 3, 1]);
  });
});

describe("toNumber (bug 4)", () => {
  it.each([
    ["1.234,56", 1234.56], ["1,234.56", 1234.56], ["1.234.567,89", 1234567.89], ["12,50", 12.5],
    ["12,345", 12345], ["1,23,456.00", 123456], ["(123.45)", -123.45], ["123.45 Cr", 123.45],
    ["-1.234,56", -1234.56], ["₹1,00,000.00", 100000], ["A$ 12.30", 12.3], ["1.234.567", 1234567],
  ])("%s", (input, want) => {
    expect(toNumber(input)).toBeCloseTo(want, 2);
  });
  it("European CSV", () => {
    const rows = csv(`Date;Description;Amount
05.01.2026;REWE Markt;-1.234,56
06.01.2026;Gehalt;2.500,00`);
    const { txns } = buildTxns(rows, { locale: "de-DE" });
    expect(txns.map((t) => [t.type, t.amount])).toEqual([["debit", 1234.56], ["credit", 2500]]);
  });
});

describe("header mapping (bug 5)", () => {
  it.each(["Debit/Credit", "Dr/Cr", "Dr / Cr", "CR/DR"])("%s maps to type", (h) => {
    const rows = csv(`Date,Description,Amount,${h}
2026-01-05,Salary,3000,${/^c/i.test(h) ? "CR" : "Cr"}
2026-01-06,Shop,20,${/^c/i.test(h) ? "DR" : "Dr"}`);
    const { txns, error } = buildTxns(rows, { locale: "en-GB" });
    expect(error).toBeUndefined();
    expect(txns.map((t) => t.type)).toEqual(["credit", "debit"]);
  });
  it("short headers need exact match", () => {
    // "Draft ref" must not be read as the Dr column
    const rows = csv(`Date,Description,Draft ref,Debit,Credit
2026-01-05,Shop,77,20,
2026-01-06,Pay,78,,30`);
    const { txns } = buildTxns(rows, { locale: "en-GB" });
    expect(txns.map((t) => [t.type, t.amount])).toEqual([["debit", 20], ["credit", 30]]);
  });
});

describe("Excel serial dates (bug 6)", () => {
  it("builds local dates, no off-by-one west of UTC", () => {
    expect(ymd(parseDate(46023))).toEqual([2026, 1, 1]);
    expect(ymd(parseDate(25569))).toEqual([1970, 1, 1]);
    expect(ymd(parseDate(46023.75))).toEqual([2026, 1, 1]);
  });
});

describe("statement layouts", () => {
  it("HDFC-style CSV (Withdrawal Amt / Deposit Amt)", () => {
    const rows = csv(`Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
01/06/26,UPI-SWIGGY-SWIGGY@ICICI-123,0000001,01/06/26,412.00,,10000.00
13/06/26,NEFT CR-ACME-SALARY,0000002,13/06/26,,85000.00,95000.00`);
    const { txns, error } = buildTxns(rows, { locale: "en-IN" });
    expect(error).toBeUndefined();
    expect(txns).toHaveLength(2);
    expect(txns[0]).toMatchObject({ type: "debit", amount: 412, category: "Food & Dining", balance: 10000 });
    expect(txns[1]).toMatchObject({ type: "credit", amount: 85000, category: "Salary" });
    expect(ymd(txns[1].date)).toEqual([2026, 6, 13]);
  });
  it("single Amount column with negatives", () => {
    const rows = csv(`Date,Description,Amount
2026-01-05,Netflix,-15.99
2026-01-06,Payroll,3000.00`);
    const { txns } = buildTxns(rows, { locale: "en-US" });
    expect(txns.map((t) => [t.type, t.amount])).toEqual([["debit", 15.99], ["credit", 3000]]);
  });
  it("skips rows with invalid dates instead of rolling them over", () => {
    const rows = csv(`Date,Description,Amount
31/02/2026,Ghost,-1
03/02/2026,Real,-2
13/02/2026,Real2,-3`);
    const { txns } = buildTxns(rows, { locale: "en-GB" });
    expect(txns.map((t) => t.desc)).toEqual(["Real", "Real2"]);
  });
});
