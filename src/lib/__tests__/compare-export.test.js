import { describe, it, expect } from "vitest";
import { matrixRows, matrixWorkbook, buildIndiaPdfData, INDIAN_EXCEL_FORMAT } from "../compare-export.js";
import { sampleTxns } from "../sample.js";
import * as XLSX from "xlsx";

describe("matrix export", () => {
  const txns = sampleTxns();
  it("has categories as rows and months as columns with Indian grouping", () => {
    const rows = matrixRows(txns);
    expect(rows[0].slice(0, 2)).toEqual(["Category", "Aug 2026 (Onam)"]);
    expect(rows[0]).toContain("Nov 2026 (Diwali)");
    expect(rows[0][rows[0].length - 1]).toBe("Total");
    const rent = rows.find((r) => r[0] === "Other" || r[0] === "Transfers");
    expect(rent).toBeTruthy();
    const all = rows.flat().filter((c) => typeof c === "string" && /,/.test(c));
    expect(all.some((c) => /^\d{1,2},\d{2},\d{3}$/.test(c))).toBe(true); // lakh grouping like 1,04,593
    expect(rows.at(-1)[0]).toBe("Net");
  });
  it("leaves card bills out of spending by default", () => {
    expect(matrixRows(txns).some((r) => r[0] === "Credit Card Bill")).toBe(false);
    expect(matrixRows(txns, { excludeCardBills: false }).some((r) => r[0] === "Credit Card Bill")).toBe(true);
  });
  it("writes numeric cells with an Indian Excel number format", () => {
    const wb = matrixWorkbook(XLSX, txns);
    const ws = wb.Sheets.Months;
    expect(ws.B2.t).toBe("n");
    expect(ws.B2.z).toBe(INDIAN_EXCEL_FORMAT);
  });
});

describe("India PDF data", () => {
  const d = buildIndiaPdfData(sampleTxns());
  it("builds a comparison of the latest two full months plus the FY tax summary", () => {
    expect(d.comparison.title).toBe("Month comparison: Oct 2026 vs Nov 2026");
    expect(d.comparison.headline[0][0]).toBe("Money in");
    expect(d.comparison.insights.length).toBeGreaterThan(0);
    expect(d.tax.title).toBe("Tax summary: FY 2026-27 (old regime)");
    expect(d.tax.note).toMatch(/not tax advice/);
  });
  it("only contains characters the PDF font can print", () => {
    expect(/[^\x20-\x7E]/.test(JSON.stringify(d))).toBe(false);
  });
  it("is null with a single month", () => {
    expect(buildIndiaPdfData(sampleTxns().filter((t) => t.date.getMonth() === 7))).toBeNull();
  });
});
