import { describe, it, expect } from "vitest";
import { loadRules, saveRules, upsertRule, deleteRule, applyRules, ruleFor, RULES_KEY } from "../rules.js";

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), _m: m }; };
const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
const t = (merchant, type = "debit", category = "Other") => ({ merchant, type, category });

describe("rules", () => {
  it("round-trips through storage", () => {
    const s = mem();
    const rules = upsertRule([], { match: "blue tokai coffee", type: "debit", category: "Food & Dining" });
    expect(saveRules(rules, s)).toBe(true);
    expect(JSON.parse(s._m.get(RULES_KEY))).toEqual(rules);
    expect(loadRules(s)).toEqual(rules);
  });
  it("never throws on blocked storage or garbage", () => {
    expect(loadRules(broken)).toEqual([]);
    expect(saveRules([], broken)).toBe(false);
    const s = mem(); s.setItem(RULES_KEY, "{not json");
    expect(loadRules(s)).toEqual([]);
    s.setItem(RULES_KEY, JSON.stringify([{ match: "x", type: "debit", category: "Nonsense" }, { match: "ok", type: "debit", category: "Health" }, 5]));
    expect(loadRules(s)).toEqual([{ match: "ok", type: "debit", category: "Health" }]);
  });
  it("upsert replaces the rule for the same merchant and type; delete removes by index", () => {
    let r = upsertRule([], { match: "a", type: "debit", category: "Health" });
    r = upsertRule(r, { match: "a", type: "debit", category: "Shopping" });
    r = upsertRule(r, { match: "a", type: "credit", category: "Salary" });
    expect(r).toHaveLength(2);
    expect(r[0].category).toBe("Shopping");
    expect(deleteRule(r, 0)).toEqual([{ match: "a", type: "credit", category: "Salary" }]);
  });
  it("ignores rules with a category from the wrong list", () => {
    expect(upsertRule([], { match: "a", type: "debit", category: "Salary" })).toEqual([]);
  });
  it("applies to every matching row of the same type, case/number-insensitively", () => {
    const rules = [{ match: "blue tokai coffee", type: "debit", category: "Food & Dining" }];
    const out = applyRules([t("Blue Tokai Coffee"), t("BLUE TOKAI COFFEE 123"), t("Blue Tokai Coffee", "credit", "Money Received"), t("Other shop")], rules);
    expect(out.map((x) => x.category)).toEqual(["Food & Dining", "Food & Dining", "Money Received", "Other"]);
  });
  it("ruleFor builds the match key from a row", () => {
    expect(ruleFor(t("Blue Tokai 22"))).toEqual({ match: "blue tokai", type: "debit" });
  });
});
