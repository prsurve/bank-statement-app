import { describe, it, expect } from "vitest";
import { detectSubscriptions, nextCharge } from "../subscriptions.js";

const tx = (y, m, d, merchant, amount, extra = {}) => ({
  date: new Date(y, m - 1, d), desc: merchant, merchant, amount, type: "debit", category: "Other", ...extra,
});

describe("detectSubscriptions", () => {
  const netflix = [[2026, 1, 5], [2026, 2, 5], [2026, 3, 5], [2026, 4, 6], [2026, 5, 5], [2026, 6, 5]].map(([y, m, d]) => tx(y, m, d, "NETFLIX", 649));
  const prime = [tx(2024, 3, 10, "AMAZON PRIME", 1499), tx(2025, 3, 12, "AMAZON PRIME", 1499)];
  const swiggy = [[1, 3, 365], [1, 4, 640], [1, 19, 230], [2, 2, 470], [2, 3, 1020], [2, 27, 790], [3, 14, 290]].map(([m, d, a]) => tx(2026, m, d, "SWIGGY", a));

  it("flags monthly Netflix", () => {
    const [n] = detectSubscriptions(netflix);
    expect(n).toMatchObject({ cadence: "monthly", count: 6, typical: 649, yearlyCost: 649 * 12 });
    expect(n.last).toEqual(new Date(2026, 5, 5));
    expect(n.next).toEqual(new Date(2026, 6, 5));
  });
  it("flags yearly Prime", () => {
    const [p] = detectSubscriptions(prime);
    expect(p).toMatchObject({ cadence: "yearly", count: 2, yearlyCost: 1499 });
    expect(p.next).toEqual(new Date(2026, 2, 12));
  });
  it("does not flag irregular Swiggy orders", () => {
    expect(detectSubscriptions(swiggy)).toEqual([]);
  });
  it("flags weekly charges and ignores credits", () => {
    const weekly = [1, 8, 15, 22].map((d) => tx(2026, 3, d, "GYM", 500));
    const credit = tx(2026, 3, 29, "GYM", 500, { type: "credit" });
    const [g] = detectSubscriptions([...weekly, credit]);
    expect(g).toMatchObject({ cadence: "weekly", count: 4, yearlyCost: 500 * 52 });
  });
  it("tolerates ±10% amount drift and splits clusters beyond it", () => {
    const drift = [tx(2026, 1, 3, "CLOUD", 100), tx(2026, 2, 3, "CLOUD", 106), tx(2026, 3, 3, "CLOUD", 95)];
    expect(detectSubscriptions(drift)[0].count).toBe(3);
    // a plan upgrade: three months at 100, then three at 160
    const twoPlans = [1, 2, 3].map((m) => tx(2026, m, 3, "CLOUD", 100)).concat([4, 5, 6].map((m) => tx(2026, m, 3, "CLOUD", 160)));
    const found = detectSubscriptions(twoPlans);
    expect(found.map((f) => f.typical).sort()).toEqual([100, 160]);
  });
  it("sorts by yearly cost and needs 2+ charges", () => {
    const list = detectSubscriptions([...netflix, ...prime, tx(2026, 1, 1, "ONCE", 99999)]);
    expect(list.map((x) => x.name)).toEqual(["NETFLIX", "AMAZON PRIME"]);
    expect(list[0].yearlyCost).toBeGreaterThanOrEqual(list[1].yearlyCost);
    expect(list.find((x) => x.name === "ONCE")).toBeUndefined();
  });
  it("nextCharge clamps month ends", () => {
    expect(nextCharge(new Date(2026, 0, 31), "monthly")).toEqual(new Date(2026, 1, 28));
    expect(nextCharge(new Date(2024, 1, 29), "yearly")).toEqual(new Date(2025, 1, 28));
  });
});
