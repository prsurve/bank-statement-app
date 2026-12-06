import { describe, it, expect } from "vitest";
import { classifyForex, FX_CAT, TCS_CAT } from "../forex-in.js";
import { categorize } from "../categories.js";
import { computeStats } from "../stats.js";
import { merchantOf } from "../merchant.js";

describe("LRS remittance", () => {
  it.each([
    "RFX 010130BTT00001 USD100.00@83.25 Value Dt 01/01/2030 Ref 010130100001",
    "OUTWARD REMITTANCE EUR 250.00@90.10 TEST CO",
    "LRS DEMO REMITTANCE 123",
    "FOREIGN OUTWARD REMITTANCE 5000",
  ])("%s is a Foreign remittance (LRS)", (d) => {
    expect(classifyForex(d)).toMatchObject({ kind: "remittance" });
    expect(categorize(d, false)).toBe(FX_CAT);
  });
  it("reads currency, amount and rate", () => expect(classifyForex("rfx 010130btt00001 usd209.44@95.57")).toEqual({ kind: "remittance", currency: "USD", foreignAmount: 209.44, rate: 95.57 }));
  it("GST on the remittance stays a fee, not a remittance", () => {
    expect(classifyForex("010130btt00001 dpo0000000000001 cgst")).toBeNull();
    expect(categorize("010130BTT00001 DPO0000000000001 CGST Value Dt 01/01/2030", false)).toBe("Fees & Charges");
  });
  it("credits are never LRS remittances", () => expect(classifyForex("rfx usd100.00@83.25", "credit")).toBeNull());
});

describe("TCS on remittance", () => {
  it.each(["TCS ON LRS REMITTANCE 010130", "TAX COLLECTED AT SOURCE 0001", "BTT TCS 5%"])("%s is claimable TCS", (d) => {
    expect(classifyForex(d)).toEqual({ kind: "tcs" });
    expect(categorize(d, false)).toBe(TCS_CAT);
  });
  it("is separate from the remittance itself", () => expect(categorize("TCS ON RFX USD100.00@83.25", false)).toBe(TCS_CAT));
});

describe("kept out of spending by default", () => {
  const tx = (desc, amount, day) => ({ date: new Date(2030, 0, day), desc, amount, type: "debit", merchant: merchantOf(desc), category: categorize(desc, false), balance: null });
  const rows = [tx("RFX 010130BTT00001 USD100.00@83.25", 8325, 1), tx("TCS ON LRS REMITTANCE", 416, 1), tx("UPI/DR/6002/SWIGGY/ICIC/order", 300, 2)];
  it("excluded when non-spend is excluded, included when it is not", () => {
    expect(computeStats(rows, (d) => d.toISOString(), { excludeNonSpend: true }).totalDr).toBe(300);
    expect(computeStats(rows, (d) => d.toISOString(), { excludeNonSpend: false }).totalDr).toBe(9041);
  });
});
