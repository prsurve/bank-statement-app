import { describe, it, expect } from "vitest";
import { extractRawRows, isFooterLine } from "../pdf.js";

/* Synthetic page builder: every name, ref and amount below is made up. Lines are 9pt apart like a real statement. */
const T = (str, x, y, w) => ({ str, x, y, w: w ?? str.length * 4 });
const header = (y) => [T("Txn Date", 55, y), T("Narration", 111, y), T("Withdrawals", 330, y), T("Deposits", 410, y), T("Closing Balance", 490, y)];
function row(y, date, narr, wd, dep, bal, wraps = []) {
  const out = [T(date, 52, y), T(narr, 111, y), T(wd, 340, y), T(dep, 420, y), T(bal, 500, y)];
  wraps.forEach((w, i) => out.push(T(w, 111, y - 9 * (i + 1))));
  return out;
}

describe("extractRawRows: footer text never deletes or swallows rows", () => {
  it("keeps a row whose narration contains Bank ... Limited, Total, IFSC and Page 12", () => {
    const items = [
      ...header(700),
      ...row(680, "05/01/2030", "ACH C- SAMPLE BANK LIMITED-TOTAL", "0.00", "10.00", "1,010.00"),
      ...row(650, "06/01/2030", "NEFT-IFSC TEST0000001 PAGE 12", "5.00", "0.00", "1,005.00"),
      ...row(630, "07/01/2030", "UPI-Total Demo Store-1234", "5.00", "0.00", "1,000.00"),
    ];
    const { rows } = extractRawRows([items]);
    expect(rows.map((r) => r.dateStr)).toEqual(["05/01/2030", "06/01/2030", "07/01/2030"]);
    expect(rows.every((r) => r.nums.length === 3)).toBe(true);
  });

  it("keeps a wrapped narration line that contains footer words", () => {
    const items = [...header(700), ...row(680, "05/01/2030", "NEFT Cr-TEST0000001-ACME", "0.00", "10.00", "1,010.00", ["DEMO BANK LIMITED-Total Page 12 IFSC"])];
    const { rows } = extractRawRows([items]);
    expect(rows).toHaveLength(1);
    expect(rows[0].narration).toContain("DEMO BANK LIMITED-Total Page 12 IFSC");
  });

  it("a footer match does not eat the next page's rows", () => {
    const p1 = [...header(700), ...row(680, "05/01/2030", "UPI-ALPHA", "5.00", "0.00", "995.00"), T("Page 3 of 12", 250, 100), T("Registered Office: Demo House", 40, 60)];
    const p2 = [...header(700), ...row(680, "06/01/2030", "UPI-BETA", "5.00", "0.00", "990.00"), ...row(660, "07/01/2030", "UPI-GAMMA", "5.00", "0.00", "985.00")];
    const { rows } = extractRawRows([p1, p2]);
    expect(rows).toHaveLength(3);
    expect(rows[0].narration).toBe("UPI-ALPHA");
    expect(rows[2].narration).toBe("UPI-GAMMA");
  });

  it("does not glue legal text under the last row onto it", () => {
    const items = [...header(700), ...row(680, "05/01/2030", "UPI-ALPHA", "5.00", "0.00", "995.00"), T("This is a computer generated statement", 111, 640), T("Contents of this statement will be considered correct", 111, 631)];
    const { rows } = extractRawRows([items]);
    expect(rows[0].narration).toBe("UPI-ALPHA");
  });

  it("repeated page header blocks are not glued onto the previous row", () => {
    const p1 = [...header(700), ...row(680, "05/01/2030", "UPI-ALPHA", "5.00", "0.00", "995.00")];
    const p2 = [T("Customer ID : 000", 40, 780), T("Account Number : ****0000", 40, 765), ...header(700), ...row(680, "06/01/2030", "UPI-BETA", "5.00", "0.00", "990.00")];
    const { rows } = extractRawRows([p1, p2]);
    expect(rows[0].narration).toBe("UPI-ALPHA");
  });
});

describe("isFooterLine", () => {
  it("never flags a dated line", () => expect(isFooterLine("05/01/2030 NEFT Total Bank Limited Page 12", { dated: true })).toBe(false));
  it("flags real page furniture", () => {
    expect(isFooterLine("Page 3 of 12")).toBe(true);
    expect(isFooterLine("Registered Office: Demo House")).toBe(true);
    expect(isFooterLine("Total Withdrawal Balance*** : 1.00")).toBe(true);
  });
  it("ambiguous words inside a wrapped narration are kept", () => expect(isFooterLine("DEMO BANK LIMITED-Total", { contiguousWrap: true })).toBe(false));
});
