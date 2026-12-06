import { describe, it, expect } from "vitest";
import { buildLedger, upiSplit, personKey, displayName } from "../people-in.js";
import { parseUpi } from "../upi-in.js";
import { upiKind } from "../india.js";
import { categorize } from "../categories.js";
import { merchantOf } from "../merchant.js";

let id = 0;
const tx = (m, d, desc, amount, type = "debit", extra = {}) => ({ id: id++, date: new Date(2030, m - 1, d), desc, amount, type, merchant: merchantOf(desc), category: categorize(desc, type === "credit"), balance: null, ...extra });
// invented people: RAVI KUMAR TEST, SITA DEMO PERSON
const ravi = (suffix = "") => `UPI-RAVI KUMAR TEST${suffix}-*********12-1@okicici-SBIN0000471-100000000001-UPI Value Dt 01/01/2030`;
const ravi2 = "UPI-ravikumartest77-*********12-1@okicici-SBIN0000471-100000000002-UPI Value Dt 01/01/2030"; // same person, another spelling
const sita = "UPI-Mrs SITA DEMO PERSON-*********98@oksbi-CBIN0285017-100000000003-UPI Value Dt 01/01/2030";
const shop = "UPI-ALPHA STORES-*********1234@hdfcbank-HDFC0MERUPI-100000000004-Payment from Phone Value Dt 01/01/2030";
const web = "UPI-WEB UPI-********1536@ptybl-YESB0PTMUPI-100000000005-Payment from Phone Value Dt 01/01/2030";
const lite = "UPI-Lite-99999999999999-100000000006-AddMoney Value Dt 01/01/2030";

describe("personKey", () => {
  it("joins spellings of one person by branch and masked id tail", () => expect(personKey(parseUpi(ravi()))).toBe(personKey(parseUpi(ravi2))));
  it("keeps different people apart", () => expect(personKey(parseUpi(ravi()))).not.toBe(personKey(parseUpi(sita))));
});

describe("buildLedger", () => {
  const rows = [tx(1, 3, ravi(), 1000), tx(1, 9, ravi2, 400, "credit"), tx(2, 4, ravi(), 250), tx(1, 12, sita, 80000, "credit"), tx(1, 5, shop, 500), tx(1, 6, web, 700), tx(1, 7, lite, 4000)];
  const ledger = buildLedger(rows);
  it("lists only people, biggest volume first", () => expect(ledger.map((p) => p.sent + p.received)).toEqual([80000, 1650]));
  it("totals both directions per person across spellings", () => {
    const p = ledger.find((x) => x.sentCount === 2);
    expect(p).toMatchObject({ sent: 1250, received: 400, net: -850, twoWay: true, months: 2, receivedCount: 1 });
    expect(p.variants).toHaveLength(2);
  });
  it("skips reversed rows and own-account moves", () => {
    const r = buildLedger([tx(1, 3, ravi(), 1000, "debit", { category: "Reversed" }), tx(1, 3, ravi(), 1000, "debit", { category: "Moved between your accounts/wallets" })]);
    expect(r).toEqual([]);
  });
  it("display names can be hidden by rank", () => {
    expect(displayName(ledger[0], 1, true)).toBe("Person 1");
    expect(displayName(ledger[0], 1, false)).toBe(ledger[0].name);
    expect(JSON.stringify(ledger.map((p, i) => displayName(p, i + 1, true)))).not.toMatch(/RAVI|SITA/i);
  });
});

describe("upiSplit", () => {
  it("separates people, merchants and unnamed payees, and ignores wallet top-ups", () => {
    const s = upiSplit([tx(1, 3, ravi(), 1000), tx(1, 5, shop, 500), tx(1, 6, web, 700), tx(1, 7, lite, 4000), tx(1, 9, ravi2, 400, "credit")]);
    expect(s.out.p2p).toEqual({ amount: 1000, count: 1 });
    expect(s.out.p2m).toEqual({ amount: 500, count: 1 });
    expect(s.out.unnamed).toEqual({ amount: 700, count: 1 });
    expect(s.in.p2p).toEqual({ amount: 400, count: 1 });
    expect(s.p2pShare).toBeCloseTo(1000 / 2200);
  });
});

describe("upiKind (used by compare months) reads the payee shape", () => {
  it("person, merchant, and the old slash format still works", () => {
    expect(upiKind({ desc: ravi(), merchant: "RAVI KUMAR TEST", category: "Transfers" })).toBe("P2P");
    expect(upiKind({ desc: shop, merchant: "ALPHA STORES", category: "UPI – uncategorized" })).toBe("P2M");
    expect(upiKind({ desc: "UPI/DR/6004/RAHUL SHARMA/OKAXIS/rent share", merchant: "RAHUL SHARMA", category: "Rent & Housing" })).toBe("P2P"); // slash format: unchanged keyword guess
    expect(upiKind({ desc: "NEFT-RAVI", merchant: "RAVI", category: "Transfers" })).toBeNull();
  });
});

describe("a handle wrapped before the @ is still the same person", () => {
  it("joins the two spellings even with a stray space before the @", () => {
    const a = "UPI-JANE TEST ONE-*************17-2@okicici-SRCB0000165-100000000010-UPI Value Dt 01/01/2030";
    const b = "UPI-janetestone172okic-*************17-2 @okicici-SRCB0000165-100000000011-UPI Value Dt 02/01/2030";
    expect(personKey(parseUpi(a))).toBe(personKey(parseUpi(b)));
    expect(merchantOf(b)).toBe("janetestone172okic");
  });
});
