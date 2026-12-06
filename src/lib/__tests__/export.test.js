import { describe, it, expect } from "vitest";
import { pdfMoney, buildPdfSummary } from "../export.js";
import { currencyByCode } from "../currency.js";
import { sampleTxns } from "../sample.js";

describe("pdfMoney", () => {
  it("uses the symbol when the PDF font has it", () => {
    expect(pdfMoney(1234.5, currencyByCode("USD"), 2)).toBe("$1,234.50");
    expect(pdfMoney(-10, currencyByCode("GBP"), 0)).toBe("-£10");
    expect(pdfMoney(5, currencyByCode("AUD"), 0)).toBe("A$5");
  });
  it("falls back to the ISO code when the font lacks the symbol", () => {
    expect(pdfMoney(1234567, currencyByCode("INR"), 0)).toBe("INR 12,34,567");
  });
});

describe("buildPdfSummary", () => {
  const inr = currencyByCode("INR");
  const s = buildPdfSummary(sampleTxns(), inr, { excludeNonSpend: true });
  it("has range, totals, categories and subscriptions in INR", () => {
    expect(s.range).toMatch(/INR/);
    expect(s.totals.map((t) => t.label)).toEqual(["Money in", "Spending (excl. transfers, investments & card bills)", "Net for period"]);
    expect(s.totals[0].value.startsWith("INR ")).toBe(true);
    expect(s.categories.length).toBeLessThanOrEqual(8);
    expect(s.subscriptions.some((r) => /NETFLIX/i.test(r[0]))).toBe(true);
    expect(s.note).toMatch(/Excludes INR/);
  });
  it("contains only characters the PDF font can print", () => {
    const all = JSON.stringify(s);
    expect(/[^\x20-\x7E]/.test(all)).toBe(false);
  });
});
