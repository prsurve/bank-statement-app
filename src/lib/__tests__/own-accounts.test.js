import { describe, it, expect } from "vitest";
import { parseHolder, sameName, isOwnMove, markOwnAccounts, MOVED_CAT } from "../own-accounts.js";
import { categorize } from "../categories.js";
import { merchantOf } from "../merchant.js";
import { computeStats } from "../stats.js";

const HOLDER = "Jane Q Testperson"; // invented
const tx = (desc, amount, type = "debit", day = 1) => ({ id: day, date: new Date(2030, 0, day), desc, amount, type, merchant: merchantOf(desc), category: categorize(desc, type === "credit"), balance: null });

describe("parseHolder", () => {
  it("takes the line above Customer ID", () => expect(parseHolder(["Page 2 of 9", "Jane Q Testperson", "Customer ID : 123", "Account Number : ****0000"])).toBe("Jane Q Testperson"));
  it("takes an explicit Name line", () => expect(parseHolder(["Account Holder Name : Jane Q Testperson", "x"])).toBe("Jane Q Testperson"));
  it("does not take a heading", () => expect(parseHolder(["Savings Account Statement", "Customer ID : 123"])).toBeNull());
  it("is null when the file has no header", () => expect(parseHolder(["Txn Date", "Narration"])).toBeNull());
});

describe("sameName", () => {
  it("matches in any order, with a truncated last word, ignoring titles", () => {
    expect(sameName("JANE Q TESTPERSON", HOLDER)).toBe(true);
    expect(sameName("TESTPERSON JANE", HOLDER)).toBe(true);
    expect(sameName("JANE Q TESTPER", HOLDER)).toBe(true);
  });
  it("does not match another person or a single shared word", () => {
    expect(sameName("JANE OTHERPERSON", HOLDER)).toBe(false);
    expect(sameName("RAVI TESTPERSON", HOLDER)).toBe(false);
    expect(sameName("JANE", HOLDER)).toBe(false);
  });
});

describe("own-account moves", () => {
  const toSelf = "UPI-JANE Q TESTPERSON-*****7777@axl-UBIN0000001-100000000001-Payment from Phone Value Dt 01/01/2030";
  const lite = "UPI-Lite-99999999999999-100000000002-AddMoney Value Dt 02/01/2030";
  const toFriend = "UPI-RAVI KUMAR TEST-*****5678@oksbi-SBIN0000471-100000000003-UPI Value Dt 03/01/2030";
  it("UPI Lite top-ups are moved money, with or without a holder name", () => {
    expect(categorize(lite, false)).toBe(MOVED_CAT);
    expect(isOwnMove(tx(lite, 4000))).toBe(true);
  });
  it("a UPI payment to a payee with the holder's name is moved money, both ways", () => {
    const out = tx(toSelf, 50000), back = tx(toSelf.replace("Payment from Phone", "UPI"), 18000, "credit");
    const rows = markOwnAccounts([out, back, tx(toFriend, 500)], HOLDER);
    expect(rows.map((t) => t.category)).toEqual([MOVED_CAT, MOVED_CAT, "Transfers"]);
  });
  it("without a holder name a self payment stays a transfer (nothing is guessed)", () => expect(markOwnAccounts([tx(toSelf, 50000)], null)[0].category).toBe("Transfers"));
  it("explicit own-account wording counts", () => {
    expect(isOwnMove(tx("NEFT TO SELF OWN ACCOUNT 1234", 1000))).toBe(true);
    expect(isOwnMove(tx("SELF CHQ CASH WITHDRAWAL", 1000))).toBe(false);
  });
  it("leaves a category the user or another detector chose", () => {
    const t = { ...tx(toSelf, 100), category: "Rent & Housing" };
    expect(markOwnAccounts([t], HOLDER)[0].category).toBe("Rent & Housing");
  });
  it("leaves spending and income, and is reported separately", () => {
    const rows = markOwnAccounts([tx(toSelf, 50000), tx(lite, 4000, "debit", 2), tx(toFriend, 500, "debit", 3), tx("UPI-ACME PAY-x", 1, "credit", 4)], HOLDER);
    const s = computeStats(rows, (d) => d.toISOString());
    expect(s.moved).toEqual({ out: 54000, in: 0 });
    expect(s.grossDr).toBe(500);
  });
});
