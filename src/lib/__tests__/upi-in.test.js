import { describe, it, expect } from "vitest";
import { parseUpi, isUpiPerson } from "../upi-in.js";
import { categorize, UPI_UNCAT } from "../categories.js";
import { computeStats } from "../stats.js";
import { merchantOf } from "../merchant.js";

// all names, handles and numbers are invented
const shop = (name, ifsc = "HDFC0MERUPI", handle = "hdfcbank") => `UPI-${name}-*********1234@${handle}-${ifsc}-100000000001-Payment from Phone Value Dt 01/01/2030 Ref 100000000001`;
const person = (name, ifsc = "SBIN0000471", handle = "oksbi") => `UPI-${name}-*********5678@${handle}-${ifsc}-100000000002-UPI Value Dt 01/01/2030 Ref 100000000002`;

describe("parseUpi", () => {
  it("a pseudo IFSC (…UPI) is a business rail, a branch IFSC is a person's account", () => {
    expect(parseUpi(shop("QUICK BITES", "YESB0YBLUPI", "ybl")).kind).toBe("merchant");
    expect(parseUpi(person("RAVI KUMAR TEST")).kind).toBe("person");
  });
  it("business words make a merchant even on a branch IFSC", () => expect(parseUpi(person("GREEN VALLEY STORES", "ICIC0001234", "okicici")).kind).toBe("merchant"));
  it("a title makes a person", () => expect(parseUpi(`UPI-Mrs ASHA TEST-*****12-1@okicici-CBIN0285017-100000000003-UPI`).kind).toBe("person"));
  it("auto-pay is a merchant, UPI Lite is a wallet, an unnamed web payee is unknown", () => {
    expect(parseUpi("UPI-AUTOPAY-ACME MEDIA-*****bdsi@hdfcbank-HDFC0MERUPI-100000000004-Execution test").kind).toBe("merchant");
    expect(parseUpi("UPI-Lite-99999999999999-100000000005-AddMoney").kind).toBe("wallet");
    expect(parseUpi("UPI-WEB UPI-********1536@ptybl-YESB0PTMUPI-100000000006-Payment from Phone").kind).toBe("unknown");
  });
  it("is null for other narrations", () => { expect(parseUpi("NEFT Cr-TEST0000001-ACME")).toBeNull(); expect(parseUpi("UPI/DR/6002/SWIGGY/ICIC/order")).toBeNull(); });
  it("isUpiPerson", () => { expect(isUpiPerson(person("RAVI KUMAR TEST"))).toBe(true); expect(isUpiPerson(shop("QUICK BITES"))).toBe(false); });
});

describe("categorize: a clear merchant payment is never filed under Transfers", () => {
  it.each([
    [shop("SHREE GARMENTS"), "Shopping"],
    [shop("GOLDEN JEWELLERY HOUSE", "YESB0YBLUPI", "ybl"), "Shopping"],
    [shop("HILL KITCHEN", "YESB0YBLUPI", "ybl"), "Food & Dining"],
    [shop("STATE TOURISM CORP", "YESB0MGSUPI", "ypbiz"), "Transport & Fuel"],
    [shop("ATHER"), "Transport & Fuel"],
    ["UPI-AUTOPAY-ACME MEDIA SERVICES-**********bdsi@hdfcbank-HDFC0MERUPI-100000000004-Execution test", UPI_UNCAT],
    ["UPI-AUTOPAY-Apple Media Services-**********bdsi@hdfcbank-HDFC0MERUPI-100000000004-Execution test", "Entertainment"],
    ["UPI-AUTOPAY-Google-*******1.bd@axisbank-UTIB0000100-100000000004-MandateExecute", "Entertainment"],
    ["UPI-AUTOPAY-OpenAI LLC-*************enaiyesbankltd-YESB0YES-100000000004-remarks", "Bills & Utilities"],
  ])("%s", (d, c) => expect(categorize(d, false)).toBe(c));

  it("an unknown business and an unnamed payee are spending, labelled UPI – uncategorized", () => {
    expect(categorize(shop("QWERTY ZEBRA ENTERPRISES"), false)).toBe(UPI_UNCAT);
    expect(categorize("UPI-WEB UPI-********1536@ptybl-YESB0PTMUPI-100000000006-Payment from Phone", false)).toBe(UPI_UNCAT);
  });
  it("a person stays a P2P transfer, and bank boilerplate cannot trigger a keyword", () => {
    expect(categorize(person("RAVI KUMAR TEST"), false)).toBe("Transfers");
    expect(categorize(person("RAVI GAS KUMAR HERE", "SBIN0000471", "oksbi"), false)).not.toBe("Transfers"); // "gas" is a business word, so a merchant
  });
  it("UPI – uncategorized counts as spending even when transfers are excluded", () => {
    const tx = (desc, amount, day) => ({ date: new Date(2030, 0, day), desc, amount, type: "debit", merchant: merchantOf(desc), category: categorize(desc, false), balance: null });
    const t = [tx(shop("QWERTY ZEBRA ENTERPRISES"), 500, 1), tx(person("RAVI KUMAR TEST"), 700, 2)];
    const s = computeStats(t, (d) => d.toISOString(), { excludeNonSpend: true });
    expect(s.totalDr).toBe(500);
  });
});
