import { describe, it, expect } from "vitest";
import { monthOverMonth } from "../insights.js";
import { budgetProgress, budgetLevel, loadBudgets, saveBudgets } from "../budgets.js";
import { computeStats } from "../stats.js";
import { sampleTxns } from "../sample.js";

const tx = (y, m, d, category, amount, type = "debit") => ({ date: new Date(y, m - 1, d), desc: category, merchant: category, amount, type, category, balance: null });
const fmt = (d) => d.toDateString();

describe("computeStats", () => {
  const txns = [tx(2026, 1, 2, "Food & Dining", 100), tx(2026, 1, 3, "Transfers", 400), tx(2026, 1, 4, "Investments", 500), tx(2026, 1, 5, "Salary", 2000, "credit")];
  it("excludes transfers and investments from spending when asked", () => {
    const all = computeStats(txns, fmt);
    const honest = computeStats(txns, fmt, { excludeNonSpend: true });
    expect(all.totalDr).toBe(1000);
    expect(honest.totalDr).toBe(100);
    expect(honest.grossDr).toBe(1000);
    expect(honest.excludedDr).toBe(900);
    expect(honest.net).toBe(1900);
    expect(honest.avgDaily).toBeCloseTo(100 / 4);
    expect(honest.catData.map((c) => c.name)).toEqual(["Food & Dining"]);
  });
  it("builds monthly in/out totals", () => {
    const s = computeStats([...txns, tx(2026, 2, 1, "Food & Dining", 50)], fmt);
    expect(s.monthData.map((m) => [m.key, m.debit, m.credit])).toEqual([["2026-01", 1000, 2000], ["2026-02", 50, 0]]);
  });
  it("sample data covers several months and detects subscriptions", () => {
    const s = computeStats(sampleTxns(), fmt);
    expect(s.monthData.length).toBe(6);
    expect(s.subscriptions.some((x) => /netflix/i.test(x.name) && x.cadence === "monthly")).toBe(true);
  });
});

describe("monthOverMonth", () => {
  const base = [
    tx(2026, 3, 1, "Food & Dining", 100), tx(2026, 3, 20, "Groceries", 300),
    tx(2026, 4, 1, "Food & Dining", 150), tx(2026, 4, 30, "Groceries", 200), tx(2026, 4, 15, "Transfers", 999),
    tx(2026, 5, 10, "Food & Dining", 10), // May is partial (data ends 10 May)
  ];
  it("uses the latest FULL month versus the one before", () => {
    const r = monthOverMonth(base);
    expect(r.current).toBe("2026-04");
    expect(r.previous).toBe("2026-03");
    expect(r.previousPartial).toBe(false);
    const food = r.rows.find((x) => x.category === "Food & Dining");
    expect(food).toMatchObject({ current: 150, previous: 100 });
    expect(food.pct).toBeCloseTo(50);
    expect(r.rows.find((x) => x.category === "Groceries").pct).toBeCloseTo(-33.33, 1);
  });
  it("can leave out transfers and investments", () => {
    expect(monthOverMonth(base).rows.some((x) => x.category === "Transfers")).toBe(true);
    expect(monthOverMonth(base, { excludeNonSpend: true }).rows.some((x) => x.category === "Transfers")).toBe(false);
  });
  it("is null without two months of data", () => {
    expect(monthOverMonth([tx(2026, 4, 1, "Food & Dining", 1), tx(2026, 4, 30, "Food & Dining", 1)])).toBeNull();
  });
  it("limits to the top 5 categories", () => {
    const many = ["A", "B", "C", "D", "E", "F", "G"].map((c, i) => tx(2026, 4, 1 + i, c, 10 + i));
    expect(monthOverMonth([tx(2026, 3, 1, "A", 5), ...many, tx(2026, 4, 30, "A", 1)]).rows).toHaveLength(5);
  });
});

describe("budgets", () => {
  it("levels: green < 80, amber 80-100, red > 100", () => {
    expect([79.9, 80, 100, 100.1].map(budgetLevel)).toEqual(["ok", "warn", "warn", "over"]);
  });
  it("tracks the latest month only", () => {
    const txns = [tx(2026, 5, 3, "Groceries", 9999), tx(2026, 6, 3, "Groceries", 450), tx(2026, 6, 9, "Groceries", 100), tx(2026, 6, 9, "Health", 50)];
    const r = budgetProgress(txns, { Groceries: 500, Health: 1000 });
    expect(r.monthKey).toBe("2026-06");
    expect(r.rows[0]).toMatchObject({ category: "Groceries", spent: 550, level: "over" });
    expect(r.rows[1]).toMatchObject({ category: "Health", level: "ok" });
  });
  it("persists safely", () => {
    const m = new Map();
    const s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    saveBudgets({ Groceries: 500, Bad: -3 }, s);
    expect(loadBudgets(s)).toEqual({ Groceries: 500 });
    expect(loadBudgets({ getItem() { throw new Error("x"); } })).toEqual({});
  });
});
