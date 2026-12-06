import { describe, it, expect } from "vitest";
import { detectAutoDebits, summarizeAutoDebits, railOf } from "../autodebit-in.js";
import { classifyAll } from "../invest-in.js";
import { categorize } from "../categories.js";
import { merchantOf } from "../merchant.js";

let id = 0;
const tx = (m, d, desc, amount, type = "debit") => ({ id: id++, date: new Date(2030, m - 1, d), desc, amount, type, merchant: merchantOf(desc), category: categorize(desc, type === "credit"), balance: null });
const autopay = (n, name) => `UPI-AUTOPAY-${name}-**********bdsi@hdfcbank-HDFC0MERUPI-10000000${n}-Execution test Value Dt 03/01/2030`;
const sip = (n) => `ACH D- TP ACH NIPPON IND MF-23879${n} Value Dt 05/01/2030 Ref 00371121${n}`;
const zerodha = (id2) => `ACH D- ZERODHA BROKING LTD-ZD${id2}ZZ Value Dt 01/01/2030`;

describe("railOf", () => {
  it.each([
    [autopay(1, "ACME MEDIA"), "UPI AutoPay"], [sip(11), "NACH / ACH"], ["ECS DR ACME LOAN 1234", "ECS"], ["SI-DR ACME INSURANCE 99", "Standing instruction"], ["UPI-ACME SHOP-*****@ybl-YESB0YBLUPI-100000000001-Pay", null], ["NEFT-JANE-1", null],
  ])("%s", (d, r) => expect(railOf({ desc: d })).toBe(r));
});

describe("detectAutoDebits", () => {
  const rows = [
    tx(1, 3, autopay(1, "ACME MEDIA SERVICES"), 749), tx(1, 4, autopay(2, "ACME MEDIA SERVICES"), 115), tx(1, 12, autopay(3, "ACME MEDIA SERVICES"), 1999),
    tx(1, 17, autopay(4, "Moogle"), 299),
    ...[11, 12, 13, 14].map((n) => tx(1, 5, sip(n), 1000)),
    tx(1, 1, zerodha("AAAA"), 2880), tx(1, 5, zerodha("BBBB"), 1000),
    tx(1, 9, "UPI-ACME SHOP-*****@ybl-YESB0YBLUPI-100000000001-Pay", 500), // not an auto-debit
    tx(1, 20, "ACH D- SAMPLE BANK LTD-LOAN EMI 1234", 8000),
  ];
  const list = detectAutoDebits(rows, classifyAll(rows));
  const by = (n) => list.find((g) => g.name === n);
  it("groups UPI AutoPay mandates by payee, with every amount", () => {
    expect(by("ACME MEDIA SERVICES")).toMatchObject({ rail: "UPI AutoPay", count: 3, total: 2863, amounts: [115, 749, 1999] });
    expect(by("Moogle")).toMatchObject({ count: 1 });
  });
  it("lists NACH SIPs and broker mandates with their own type", () => {
    expect(by("NIPPON IND MF")).toMatchObject({ kind: "SIP", count: 4, total: 4000, days: 1 });
    expect(by("ZERODHA BROKING LTD")).toMatchObject({ kind: "Broker mandate (possible SIP)", count: 2, total: 3880 });
  });
  it("types an EMI and leaves ordinary UPI payments out", () => {
    expect(by("SAMPLE BANK LTD") || by("LOAN EMI 1234") || list.find((g) => g.kind === "EMI")).toBeTruthy();
    expect(list.some((g) => g.name === "ACME SHOP")).toBe(false);
  });
  it("says when one month cannot show a cadence", () => expect(by("Moogle").cadence).toBe("seen in one month"));
  it("is biggest first and summarised", () => {
    expect(list.map((g) => g.total)).toEqual([...list.map((g) => g.total)].sort((a, b) => b - a));
    expect(summarizeAutoDebits(list)).toMatchObject({ payees: list.length, debits: 11 });
  });
  it("skips reversed rows and bounces", () => {
    const r = [{ ...tx(1, 3, autopay(1, "ACME MEDIA"), 749), category: "Reversed" }, tx(1, 4, "ACH D- ACME LOAN-1234 RETURN CHARGES", 295)];
    expect(detectAutoDebits(r)).toEqual([]);
  });
});
