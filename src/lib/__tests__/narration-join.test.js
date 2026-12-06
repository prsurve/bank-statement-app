import { describe, it, expect } from "vitest";
import { joinWrapped, joinTokens, gluesWithoutSpace } from "../narration-join.js";
import { extractRawRows } from "../pdf.js";

// synthetic: a column that fits 36 characters at 4.4 per character, so a full line ends near x = 111 + 158
const CW = 4.4, X = 111, LIMIT = X + 36 * CW;
const tok = (str, x = X) => ({ str, x, w: str.length * CW });
const L = (...strs) => strs.map((s) => [tok(s)]);

describe("joinWrapped: mid-word wrap is glued, real word wrap keeps its space", () => {
  it("YouTub + e -> YouTube (line filled to the edge)", () => {
    expect(joinWrapped(L("UPI-ACME PAL-*****@ybl-PAYX-1234-YouTub", "e Premium Su"), LIMIT)).toBe("UPI-ACME PAL-*****@ybl-PAYX-1234-YouTube Premium Su");
  });
  it("E + xecution test -> Execution test", () => {
    expect(joinWrapped(L("hdfcbank-HDFC0MERUPI-100000000002-E", "xecution test"), LIMIT)).toBe("hdfcbank-HDFC0MERUPI-100000000002-Execution test");
  });
  it("Paym + ent and paymen + t", () => {
    expect(joinWrapped(L("UPI-WEB UPI-****1111@ptybl-YESB0PTMUPI-Paym", "ent from Phone"), LIMIT)).toContain("Payment from Phone");
    expect(joinWrapped(L("UPI-X-****@axl-UTIB0000114-100000000003-paymen", "t on CRED"), LIMIT)).toContain("payment on CRED");
  });
  it("A + ddMoney -> AddMoney", () => {
    expect(joinWrapped(L("UPI-Lite-99999999999999-100000000004-A", "ddMoney"), LIMIT)).toContain("-AddMoney");
  });
  it("keeps the space when a line filled the column but ended on a whole word", () => {
    expect(joinWrapped(L("axl-UTIB0AXLUPI-100000000009-Payment", "from Phone"), LIMIT)).toBe("axl-UTIB0AXLUPI-100000000009-Payment from Phone");
  });
  it("keeps the space when the line is short (the next word did not fit)", () => {
    expect(joinWrapped(L("UPI-JANE", "DOE-*****@oksbi"), LIMIT)).toBe("UPI-JANE DOE-*****@oksbi");
    expect(joinWrapped(L("UPI-ACME STORE", "ent-123"), LIMIT)).toBe("UPI-ACME STORE ent-123"); // short line: never glued
  });
  it("glues after @ and after a hyphen inside a token, and across a split reference number", () => {
    expect(joinWrapped(L("UPI-ACME-*****1111@", "axl-UTIB0000100"), LIMIT)).toBe("UPI-ACME-*****1111@axl-UTIB0000100");
    expect(joinWrapped(L("UPI-Lite-99999999999999-100000000005-", "AddMoney"), LIMIT)).toBe("UPI-Lite-99999999999999-100000000005-AddMoney");
    expect(joinWrapped(L("UPI-ACME-*****@ybl-YESB0YBLUPI-63475739", "3512-Payment"), LIMIT)).toContain("@ybl-YESB0YBLUPI-634757393512-Payment"); // digits continue
  });
  it("does not glue two complete words at the edge", () => expect(gluesWithoutSpace([tok("PAID TO ACME FOR THE MONTHLY PAYMENT")], [tok("FROM PHONE")], LIMIT)).toBe(false));
});

describe("joinTokens", () => {
  it("separate items with a real gap get a space, touching items do not", () => {
    expect(joinTokens([{ str: "Pay", x: 0, w: 12 }, { str: "ment", x: 12, w: 16 }])).toBe("Payment");
    expect(joinTokens([{ str: "Pay", x: 0, w: 12 }, { str: "ment", x: 18, w: 16 }])).toBe("Pay ment");
  });
});

describe("end to end through extractRawRows", () => {
  it("joins the wrapped lines of a row by geometry", () => {
    const T = (str, x, y) => ({ str, x, y, w: str.length * CW });
    const page = [
      T("Txn Date", 55, 700), T("Narration", 111, 700), T("Withdrawals", 330, 700), T("Deposits", 410, 700),
      T("05/01/2030", 52, 680), T("UPI-AUTOPAY-ACME MEDIA", 111, 680), T("5.00", 340, 680), T("0.00", 420, 680), T("95.00", 500, 680),
      T("hdfcbank-HDFC0MERUPI-100000000002-E", 111, 671), T("xecution test", 111, 662),
    ];
    expect(extractRawRows([page]).rows[0].narration).toBe("UPI-AUTOPAY-ACME MEDIA hdfcbank-HDFC0MERUPI-100000000002-Execution test");
  });
});

describe("truncated tokens", () => {
  it("CLEARI + NG at the edge of the column -> CLEARING", () => {
    expect(joinWrapped(L("YHDF" + "0".repeat(36 - 4 - 19) + "/BILLDKINDIANCLEARI", "NG Value Dt"), LIMIT)).toContain("CLEARING Value");
  });
});

describe("handles split right before the @", () => {
  it("glues a line that starts with @", () => expect(joinWrapped(L("UPI-JANE TEST-*************17-2", "@okicici-SRCB0000001-123"), LIMIT)).toBe("UPI-JANE TEST-*************17-2@okicici-SRCB0000001-123"));
});
