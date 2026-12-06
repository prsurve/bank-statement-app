import { describe, it, expect } from "vitest";
import { detectCurrency, mixedCurrencyWarning } from "../currency.js";

describe("detectCurrency (bug 7)", () => {
  it("checks A$ and C$ before $", () => {
    expect(detectCurrency("Balance A$1,234.00").symbol).toBe("A$");
    expect(detectCurrency("Balance C$ 99.00").symbol).toBe("C$");
    expect(detectCurrency("Balance $1,234.00").symbol).toBe("$");
    expect(detectCurrency("Opening balance AUD 5").symbol).toBe("A$");
  });
  it("detects others", () => {
    expect(detectCurrency("₹ 5,000").symbol).toBe("₹");
    expect(detectCurrency("£12").symbol).toBe("£");
  });
});

describe("mixedCurrencyWarning", () => {
  it("is empty when currencies agree", () => {
    expect(mixedCurrencyWarning([{ code: "INR" }, { code: "INR" }])).toBe("");
  });
  it("warns when they differ", () => {
    const w = mixedCurrencyWarning([{ code: "INR" }, { code: "USD" }]);
    expect(w).toMatch(/INR/);
    expect(w).toMatch(/USD/);
    expect(w).toMatch(/mix/i);
  });
});
