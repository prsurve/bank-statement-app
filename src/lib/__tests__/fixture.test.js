import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
import { buildTxns } from "../parse.js";
import { computeStats } from "../stats.js";

describe("synthetic 5,000-row fixture", () => {
  it("parses and aggregates quickly", () => {
    const text = readFileSync(new URL("../../../fixtures/synthetic-5000.csv", import.meta.url), "utf8");
    const rows = Papa.parse(text, { skipEmptyLines: true }).data;
    const t0 = performance.now();
    const { txns, error } = buildTxns(rows, { locale: "en-IN" });
    const stats = computeStats(txns, (d) => d.toDateString());
    const ms = performance.now() - t0;
    expect(error).toBeUndefined();
    expect(txns).toHaveLength(5000);
    expect(stats.count).toBe(5000);
    expect(ms).toBeLessThan(3000);
  });
});
