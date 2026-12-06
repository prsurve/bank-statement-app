import { describe, it, expect } from "vitest";
import { sampleTxns } from "../sample.js";
import { computeStats } from "../stats.js";

describe("computeStats (sample data)", () => {
  const txns = sampleTxns();
  const s = computeStats(txns, (d) => d.toISOString().slice(0, 10));
  it("totals add up", () => {
    expect(s.count).toBe(txns.length);
    expect(s.net).toBeCloseTo(s.totalCr - s.totalDr);
    expect(s.drCount + s.crCount).toBe(s.count);
  });
  it("returns null for empty input", () => {
    expect(computeStats([], String)).toBeNull();
  });
  it("detects investments", () => {
    expect(s.invest.count).toBeGreaterThan(0);
  });
});
