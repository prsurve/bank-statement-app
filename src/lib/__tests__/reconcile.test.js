import { describe, it, expect } from "vitest";
import { parseSummary, checkChain, reconcile } from "../reconcile.js";
import { extractRawRows } from "../pdf.js";

// every figure is invented
const d = (day) => new Date(2030, 0, day);
const t = (day, type, amount, balance) => ({ date: d(day), type, amount, balance, desc: "x" });
const chainOk = [t(1, "debit", 100, 900), t(2, "credit", 50, 950), t(3, "debit", 25, 925)];

describe("parseSummary", () => {
  it("reads the table form, the count form and the single-line opening balance", () => {
    const s = parseSummary(["Opening Balance : 1,000.00 Limit : 0.00", "SUMMARY", "Opening Balance Debit Amount Credit Amount Closing Balance", "1,000.00 125.00 50.00 925.00", "Debit Count Credit Count", "2 1"]);
    expect(s).toEqual({ opening: 1000, debitTotal: 125, creditTotal: 50, closing: 925, debitCount: 2, creditCount: 1 });
  });
  it("returns null when the file prints no summary", () => expect(parseSummary(["Customer ID : 1", "Thank you"])).toBeNull());
  it("is found by extractRawRows on a summary page", () => {
    const T = (str, x, y) => ({ str, x, y, w: str.length * 4 });
    const page = [T("SUMMARY", 40, 700), T("Opening Balance", 40, 680), T("Debit Amount", 150, 680), T("Credit Amount", 250, 680), T("Closing Balance", 350, 680),
      T("1,000.00", 40, 670), T("125.00", 150, 670), T("50.00", 250, 670), T("925.00", 350, 670), T("Debit Count", 40, 650), T("Credit Count", 150, 650), T("2", 40, 640), T("1", 150, 640)];
    expect(extractRawRows([page]).summary).toMatchObject({ opening: 1000, closing: 925, debitCount: 2, creditCount: 1 });
  });
});

describe("checkChain", () => {
  it("passes a clean chain", () => expect(checkChain(chainOk, 1000).bad).toHaveLength(0));
  it("finds a missing row as one break", () => {
    const r = checkChain([chainOk[0], chainOk[2]], 1000);
    expect(r.bad).toHaveLength(1);
    expect(r.amount).toBe(50);
  });
  it("accepts same-day rows listed newest first", () => {
    const sameDay = [t(5, "credit", 20, 1020), t(5, "debit", 100, 1000)]; // opening 1100, newest first
    expect(checkChain(sameDay, 1100).bad).toHaveLength(0);
  });
});

describe("reconcile", () => {
  const sum = { opening: 1000, debitTotal: 125, creditTotal: 50, closing: 925, debitCount: 2, creditCount: 1 };
  it("is ok when rows, chain and summary agree", () => expect(reconcile(chainOk, sum)).toMatchObject({ status: "ok", message: "Reconciled" }));
  it("flags a dropped row with its count and amount", () => {
    const r = reconcile([chainOk[0], chainOk[1]], sum);
    expect(r.status).toBe("mismatch");
    expect(r.rows).toBe(1);
    expect(r.amount).toBe(25);
    expect(r.message).toMatch(/1 row \/ amount 25\.00/);
  });
  it("flags a summary that does not add up", () => expect(reconcile(chainOk, { ...sum, closing: 999 }).status).toBe("mismatch"));
  it("uses the balance chain alone when there is no summary", () => expect(reconcile(chainOk, null).status).toBe("ok"));
  it("says so when there is nothing to check against", () => {
    const r = reconcile([{ date: d(1), type: "debit", amount: 5, balance: null, desc: "x" }], null);
    expect(r.status).toBe("unverified");
    expect(r.message).toMatch(/Couldn't verify/);
  });
});
