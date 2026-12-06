import { describe, it, expect } from "vitest";
import { classifyNarration, classifyAll, analyzeInvestments, buildSipSchedule } from "../invest-in.js";
import { categorize } from "../categories.js";
import { merchantOf } from "../merchant.js";

let id = 9000;
const tx = (y, m, d, desc, amount, type = "debit") => ({ id: id++, date: new Date(y, m - 1, d), desc, amount, type, merchant: merchantOf(desc), category: categorize(desc, type === "credit"), balance: null });

describe("dividend credits without Ltd", () => {
  it.each([
    "ACH C- SAMPLE ASSET MANAGEMENT AS-1234567 Value Dt 01/01/2030 Ref 002000000001",
    "ACH C- BLUEHILL PAINTSINTDIV-654321",
    "ACH C- NORTHSTAR INFRASTRUCTURE-7654321",
    "ACH C- DEMO ALUMINIUM C-nAT0INT02027",
    "ACH C- SAMPLE RAIL-1INT 2627-RA0000000001",
    "NACH CR SAMPLE FLUORINE 4595618",
    "SAMPLE GLOBAL INDUSTRIES LTD DIV26 27 Value Dt 26/01/2030",
  ])("%s is an investment return", (d) => {
    expect(classifyNarration(d.toLowerCase(), "credit")).toMatchObject({ type: "dividend", direction: "in" });
    expect(categorize(d, true)).toBe("Investment Returns");
  });
  it.each([
    "ACH C- ACME PVT LTD SALARY JAN",
    "ACH C- DBT SUBSIDY 12345",
    "ACH C- INCOME TAX REFUND 2030",
    "ACH C- DEMO LIFE INSURANCE MATURITY 99",
    "ACH C- SAMPLE BANK EMI REVERSAL",
  ])("%s is not a dividend", (d) => expect(categorize(d, true)).not.toBe("Investment Returns"));
});

describe("BillDesk to Indian Clearing is a mutual fund purchase", () => {
  it("also when glued and truncated by the bank", () => {
    for (const d of ["YHDF00000000001/BILLDKINDIANCLEARING Value Dt 09/01/2030", "BILLDESK INDIAN CLEARING CORP 123", "yhdf0000/billdkindianclearing"]) {
      expect(classifyNarration(d.toLowerCase(), "debit")).toMatchObject({ type: "lumpsum_mf" });
      expect(categorize(d, false)).toBe("Investments");
    }
  });
  it("BillDesk alone is not an investment", () => expect(classifyNarration("billdesk electricity demo 1234", "debit")).toBeNull());
});

describe("broker mandates", () => {
  const m = (d, amt) => tx(2030, 1, d, `ACH D- ZERODHA BROKING LTD-AB12CD34EF${d}ZZ Value Dt 05/01/2030`, amt);
  it("a broker ACH debit is a medium-confidence Broker mandate, possible SIP", () => {
    const c = classifyNarration("ach d- zerodha broking ltd-ab12cd34ef56zz", "debit");
    expect(c).toMatchObject({ type: "broker_mandate", confidence: "medium", reason: "Broker mandate, possible SIP" });
  });
  it("does not become a SIP, so no missed-SIP alert, until the user confirms", () => {
    const rows = [m(5, 1000), tx(2030, 2, 5, "ACH D- ZERODHA BROKING LTD-AB12CD34EFZZ", 1000), tx(2030, 3, 5, "ACH D- ZERODHA BROKING LTD-AB12CD34EFYY", 1000)];
    // nothing in March 2030 after these: a SIP would be flagged missed in April; a mandate must not be
    const noRules = analyzeInvestments(rows);
    expect(noRules.schedule).toHaveLength(0);
    expect(noRules.summary.mandates.length).toBe(3);
    const confirmed = analyzeInvestments(rows, { rules: [{ match: "zerodha broking ltd", type: "debit", category: "Investments" }] });
    expect(confirmed.schedule.length).toBeGreaterThan(0);
    expect(confirmed.summary.mandates).toHaveLength(0);
  });
  it("funds added to a broker stay a broker deposit", () => expect(classifyNarration("upi-testbroker-add funds 1234", "debit")).not.toMatchObject({ type: "broker_mandate" }));
});
