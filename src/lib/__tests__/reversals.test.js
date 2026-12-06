import { describe, it, expect } from "vitest";
import { pairReversals, applyReversals, REVERSED } from "../reversals.js";
import { detectCardPayment } from "../cards-in.js";
import { categorize } from "../categories.js";
import { merchantOf } from "../merchant.js";
import { computeStats } from "../stats.js";

let id = 0;
const tx = (day, desc, amount, type = "debit", extra = {}) => ({ id: id++, date: new Date(2030, 0, day), desc, amount, type, merchant: merchantOf(desc), category: categorize(desc, type === "credit"), balance: null, ...extra });

describe("Bharat Connect / BBPS CRED payments are card bills", () => {
  const cred = "UPI-Bharat Connect Cred-********1111@axl-UTIB0AXLUPI-100000000009-Payment from Phone Value Dt 02/01/2030 Ref 100000000009";
  it("is a card payment through the CRED route", () => {
    const c = detectCardPayment({ type: "debit", desc: cred });
    expect(c).toMatchObject({ isCardPayment: true, route: "cred" });
    expect(categorize(cred, false)).toBe("Credit Card Bill");
  });
  it("other BBPS / Bharat Connect billers are not card bills", () => {
    expect(categorize("UPI-Bharat Connect Electricity Demo-********1111@axl-UTIB0AXLUPI-100000000010-Payment from Phone", false)).not.toBe("Credit Card Bill");
    expect(detectCardPayment({ type: "debit", desc: "BBPS Demo Water Board 1234" }).isCardPayment).toBe(false);
  });
});

describe("pairReversals", () => {
  const out = (day, ref = "100000000010") => tx(day, "UPI-Bharat Connect Cred-*****1@axl-UTIB0AXLUPI-" + ref + "-Payment", 18000, "debit", { refs: [ref] });
  const back = (day, ref = "100000000010") => tx(day, "UPI-JANE TEST-*****1@axl-HDFC0000001-" + ref + "-Payment", 18000, "credit", { refs: [ref] });

  it("pairs a failed card payment with its return by the shared reference", () => {
    const d = out(2), c = back(2);
    const pairs = pairReversals([d, c]);
    expect(pairs).toEqual([{ debit: d, credit: c, by: "ref" }]);
  });
  it("applyReversals marks both rows and they leave spending and income", () => {
    const rows = applyReversals([out(2), back(2), tx(3, "UPI-SHOP-*****@ybl-YESB0YBLUPI-100000000020-x", 500)]);
    expect(rows.slice(0, 2).map((t) => t.category)).toEqual([REVERSED, REVERSED]);
    expect(rows[0].reversedWith).toBe(rows[1].id);
    const s = computeStats(rows, (d) => d.toISOString(), { countCardBills: true });
    expect(s.grossCr).toBe(0);
    expect(s.grossDr).toBe(500);
  });
  it("does not pair two different references of the same amount", () => expect(pairReversals([out(2, "100000000011"), back(2, "100000000012")])).toEqual([]));
  it("a number printed on many rows is not evidence", () => {
    const acct = "99999999999999";
    const a = tx(1, "x", 100, "debit", { refs: [acct] }), b = tx(2, "y", 100, "debit", { refs: [acct] }), c = tx(3, "z", 100, "credit", { refs: [acct] });
    expect(pairReversals([a, b, c])).toEqual([]);
  });
  it("falls back to amount + date only with a return word or the same counterparty", () => {
    const d = tx(5, "UPI-ACME SHOP-*****@ybl-YESB0YBLUPI-100000000030-Payment", 750);
    const r1 = tx(6, "UPI-OTHER PERSON-*****@oksbi-SBIN0000001-100000000031-refund", 750, "credit");
    const r2 = tx(6, "UPI-THIRD PERSON-*****@oksbi-SBIN0000001-100000000032-UPI", 750, "credit");
    expect(pairReversals([d, r2])).toEqual([]);
    expect(pairReversals([d, r1])).toMatchObject([{ by: "amount + date" }]);
  });
  it("respects the candidate filter and only pairs once", () => {
    const d = out(2), c = back(2);
    expect(pairReversals([d, c], { isCandidate: () => false })).toEqual([]);
    const other = out(2, "100000000099");
    expect(pairReversals([d, other, c])).toHaveLength(1);
  });
});
