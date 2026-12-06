import { describe, it, expect } from "vitest";
import { merchantOf, stripBoilerplate, UNKNOWN_MERCHANT } from "../merchant.js";
import { findRepeatPayments } from "../stats.js";

// every narration is invented, in the shape of a UPI / ACH / NEFT narration from an Indian bank
describe("merchantOf: the payee, not the bank's boilerplate", () => {
  it.each([
    ["UPI-SHREE GARMENTS-*********1234@hdfcbank-HDFC0MERUPI-100000000001-Payment from Phone Value Dt 01/01/2030 Ref 100000000001", "SHREE GARMENTS"],
    ["UPI-AUTOPAY-ACME MEDIA SERVICES-**********bdsi@hdfcbank-HDFC0MERUPI-100000000002-Execution test Value Dt 02/01/2030 Ref 100000000002", "ACME MEDIA SERVICES"],
    ["UPI-Lite-99999999999999-100000000003-AddMoney Value Dt 03/01/2030 Ref 100000000003", "UPI Lite top-up"],
    ["ACH D- TESTBROKER LTD-AB12CD34EF56GHValue Dt 04/01/2030 Ref 003000000004", "TESTBROKER LTD"],
    ["UPI-Isopurex-***************payu@mairtel-AIRP0000001-100000000005-UPIIntent Value Dt 05/01/2030 Ref 100000000005", "Isopurex"],
    ["UPI-AUTOPAY-Moogle-*******1.bd@axisbank-UTIB0000100-100000000006-MandateExecute Value Dt 06/01/2030 Ref 100000000006", "Moogle"],
    ["ACH C- SAMPLE ENERGY LIMITED-1234567 Value Dt 07/01/2030 Ref 002000000007", "SAMPLE ENERGY LIMITED"],
    ["NEFT Cr-TEST0000001-ACME WIDGETS PRIVATE LIMITED-Jane Doe-TESTH000000A SALARY JAN Value Dt 30/01/2030", "ACME WIDGETS PRIVATE LIMITED"],
    ["Net PI to HSL Sec A/c 1234567-00602340029392 Value Dt 08/01/2030 Ref 000800000008", "HDFC Securities"],
    ["ACH D- HDFC BANK LTD-PERSONAL LOAN EMI", "PERSONAL LOAN EMI"],
    ["ACH D- ZERODHA BROKING LTD-ABCDEFGHJK Value Dt 01/01/2030", "ZERODHA BROKING LTD"], // an all-letter mandate id is not a product name
    ["UPI/DR/6002/SWIGGY/ICIC/order", "SWIGGY"],
  ])("%s", (d, m) => expect(merchantOf(d)).toBe(m));

  it("never returns a handle, a reference or boilerplate: falls back to Unknown merchant", () => {
    for (const d of ["UPI-WEB UPI-********1536@ptybl-YESB0PTMUPI-100000000009-Payment from Phone Value Dt 09/01/2030 Ref 100000000009", "", "Payment from Phone Value Dt 01/01/2030 Ref 1", "***************payu"]) {
      expect(merchantOf(d)).toBe(UNKNOWN_MERCHANT);
    }
  });
  it("stripBoilerplate removes the trailer even when glued to the last token", () => {
    expect(stripBoilerplate("ACH D- X LTD-ABCDEFGValue Dt 01/01/2030 Ref 123")).not.toMatch(/value dt/i);
  });
});

describe("repeat-payment grouping uses the real payee", () => {
  const tx = (desc, amount, day) => ({ desc, amount, type: "debit", date: new Date(2030, 0, day), category: "Transfers", merchant: merchantOf(desc) });
  it("groups repeated top-ups and keeps different shops apart", () => {
    const list = [
      tx("UPI-Lite-99999999999999-100000000011-AddMoney Value Dt 01/01/2030 Ref 100000000011", 4000, 1),
      tx("UPI-Lite-99999999999999-100000000012-AddMoney Value Dt 05/01/2030 Ref 100000000012", 4000, 5),
      tx("UPI-Lite-99999999999999-100000000013-AddMoney Value Dt 09/01/2030 Ref 100000000013", 4000, 9),
      tx("UPI-ALPHA CAFE-*****1111@ybl-YESB0YBLUPI-100000000014-Payment from Phone Value Dt 02/01/2030 Ref 100000000014", 300, 2),
      tx("UPI-BETA STORE-*****2222@ybl-YESB0YBLUPI-100000000015-Payment from Phone Value Dt 03/01/2030 Ref 100000000015", 300, 3),
    ];
    const r = findRepeatPayments(list);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ name: "UPI Lite top-up", count: 3 });
  });
});
