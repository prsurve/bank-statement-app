import { categorize } from "./categories.js";
import { detectCurrency } from "./currency.js";
import { parseDate, toNumber, merchantOf, detectDateOrder } from "./parse.js";
import { parseSummary } from "./reconcile.js";
import { parseHolder } from "./own-accounts.js";
import { joinWrapped, columnLimit } from "./narration-join.js";

/* ---------- PDF support (pdfjs-dist, bundled and lazy-loaded only when a PDF is opened) ---------- */
let pdfjsPromise = null;
export function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import("pdfjs-dist"),
      import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
    ]).then(([pdfjs, worker]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    }).catch((e) => { pdfjsPromise = null; throw e; });
  }
  return pdfjsPromise;
}

export const RE_DATE = /^(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}|\d{1,2}[-\s][A-Za-z]{3}[A-Za-z]*[-\s,]*\d{2,4})$/;
export const RE_AMT = /^-?[\d,]+\.\d{2}(\s?(Cr|Dr))?$/i;


/* Footer / legal boilerplate. Two groups:
   STRICT phrases only ever appear in page furniture, so they win everywhere.
   AMBIGUOUS ones ("Bank ... Limited", "Total ...", "IFSC") also occur inside real narrations, so they only count
   when they start the line, and never on a transaction row or a wrapped narration line. */
const FOOTER_STRICT = /statement summary|generated (on|by)|registered office|regd\.?\s*office|corporate office|customer care|toll[- ]free|ombudsman|^page \d+(\s*(of|\/)\s*\d+)?\s*$|^page \d+ of \d+|contents of this statement|the address on this statement|state account branch|member fdic|copyright|all rights reserved/i;
const FOOTER_AMBIGUOUS = /^(opening balance|closing bal(ance)?\b|total\b|dr count|cr count|gstn\s*:|address\s*:|account branch\s*:|\bifsc\b|\bswift\s*code\b)|^.{0,40}\bbank\b.*(limited|ltd\.?|n\.a\.?|plc|corporation|house)\s*$/i;

/** Is this text line page furniture? `contiguousWrap` = it sits right under a transaction row, in the narration column. */
export function isFooterLine(line, { dated = false, contiguousWrap = false } = {}) {
  if (dated) return false; // a line that starts with a date is a transaction row, whatever its narration says
  const low = String(line).toLowerCase().trim();
  if (FOOTER_STRICT.test(low)) return true;
  return !contiguousWrap && FOOTER_AMBIGUOUS.test(low);
}

const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const NARR_HEADER = /narration|description|particulars|details|remarks/i;

/** Group the text items of one page into lines (top to bottom, left to right within a line). */
export function groupLines(items) {
  const lines = {};
  for (const it of items) {
    const y = Math.round(it.y / 3) * 3;
    (lines[y] = lines[y] || []).push(it);
  }
  return Object.keys(lines).map(Number).sort((a, b) => b - a).map((y) => ({ y, toks: lines[y].sort((a, b) => a.x - b.x) }));
}

/**
 * Turn the text items of every page ({ str, x, y, w }) into raw transaction rows.
 * Footer text can never delete a transaction row or swallow the lines after it:
 * a dated line is always a row, and gluing wrapped lines stops (without skipping anything) at page furniture.
 */
export function extractRawRows(pages) {
  const rows = [];
  let colX = null; // x positions of Withdrawal / Deposit column headers
  let narrX = null; // x of the narration column
  const summaryLines = [];
  for (const items of pages) {
    const lines = groupLines(items);
    const pitch = median(lines.slice(1).map((l, i) => lines[i].y - l.y).filter((d) => d > 0.5)) || 9;
    let cur = null; // the row wrapped lines are glued onto
    let prevY = null;
    for (const { y, toks } of lines) {
      const joined = toks.map((t) => t.str).join(" ");
      const low = joined.toLowerCase();
      const gap = prevY === null ? Infinity : prevY - y;
      prevY = y;
      if ((low.includes("withdrawal") && low.includes("deposit")) || (/\bdebit\b/.test(low) && /\bcredit\b/.test(low) && /date|narration|particulars|description/.test(low))) {
        const wd = toks.find((t) => /withdrawal|debit/i.test(t.str));
        const dep = toks.find((t) => /deposit|credit/i.test(t.str) && t !== wd);
        if (wd && dep) colX = { wd: wd.x, dep: dep.x };
        const nh = toks.find((t) => NARR_HEADER.test(t.str));
        if (nh) narrX = nh.x;
        cur = null;
        continue;
      }
      const dated = RE_DATE.test(toks[0].str);
      if (dated) {
        const nums = toks.filter((t) => RE_AMT.test(t.str));
        const textToks = toks.slice(1).filter((t) => !RE_AMT.test(t.str) && !RE_DATE.test(t.str));
        if (narrX === null && textToks.length) narrX = textToks[0].x;
        cur = { dateStr: toks[0].str, lines: [textToks], nums };
        rows.push(cur);
        continue;
      }
      const inNarrCol = !!cur && (toks[0].x < 220 || (narrX !== null && Math.abs(toks[0].x - narrX) <= 12));
      const contiguousWrap = !!cur && inNarrCol && gap <= pitch * 1.6;
      if (isFooterLine(joined, { contiguousWrap })) { cur = null; summaryLines.push(joined); continue; }
      if (cur && contiguousWrap && toks.every((t) => !RE_AMT.test(t.str)) && !/^\d+$/.test(joined.replace(/\s/g, "")) && joined.length > 1) {
        cur.lines.push(toks); // wrapped narration line
      } else {
        if (!cur || !contiguousWrap) cur = null;
        summaryLines.push(joined);
      }
    }
  }
  const limit = columnLimit(rows);
  for (const r of rows) r.narration = joinWrapped(r.lines, limit);
  return { rows, summary: parseSummary(summaryLines), holder: parseHolder(summaryLines), colX };
}

export async function parsePdf(arrayBuffer, password) {
  const pdfjsLib = await loadPdfJs();
  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer), password, isEvalSupported: false }).promise;
  } catch (e) {
    if (e && (e.name === "PasswordException" || /password/i.test(String(e.message || "")))) {
      return { needPassword: true, wrong: !!password };
    }
    throw e;
  }

  const pages = [];
  let sawAnyText = false;
  let textSample = ""; // first chunk of extracted text, used only for currency detection
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const items = [];
    for (const it of tc.items) {
      const str = String(it.str || "").trim();
      if (!str) continue;
      sawAnyText = true;
      if (textSample.length < 4000) textSample += " " + str;
      items.push({ str, x: it.transform[4], y: it.transform[5], w: it.width || 0 });
    }
    pages.push(items);
  }
  const { rows: rawRows, summary, holder, colX } = extractRawRows(pages);

  if (!sawAnyText) return { error: "This PDF has no selectable text (it's likely a scanned image). Download the statement again from NetBanking as Delimited/Excel instead." };

  const dateOrder = detectDateOrder(rawRows.map((r) => r.dateStr)); // once per file
  const txns = [];
  let prevBal = null;
  for (const r of rawRows) {
    if (!r.nums.length) continue;
    const nums = r.nums.slice().sort((a, b) => a.x - b.x);
    const bal = toNumber(nums[nums.length - 1].str);
    const rest = nums.slice(0, -1);
    let debit = null, credit = null;
    if (rest.length === 1) {
      const a = toNumber(rest[0].str);
      const suf = rest[0].str.match(/(cr|dr)\.?\s*$/i);
      let decided = false;
      // Balance delta is ground truth: a debit strictly lowers the running
      // balance, a credit strictly raises it. Trust this over x-position,
      // since right-aligned amounts of different digit-lengths can shift
      // near a column boundary and fool the "closest header" guess.
      if (!decided && prevBal !== null && bal !== null && bal !== prevBal) {
        if (bal < prevBal) debit = a; else credit = a;
        decided = true;
      }
      if (!decided && suf) {
        if (/dr/i.test(suf[1])) debit = a; else credit = a;
        decided = true;
      }
      if (!decided && colX) {
        if (Math.abs(rest[0].x - colX.wd) <= Math.abs(rest[0].x - colX.dep)) debit = a; else credit = a;
        decided = true;
      }
      if (!decided) debit = a;
    } else if (rest.length >= 2) {
      const a1 = toNumber(rest[0].str), a2 = toNumber(rest[1].str);
      if (a1) debit = a1;
      if (a2) credit = a2;
      if (debit && credit) { // both present is unusual; trust balance delta
        if (prevBal !== null && bal !== null) {
          if (bal < prevBal) credit = null; else debit = null;
        }
      }
    } else continue;
    if (bal !== null) prevBal = bal;

    const date = parseDate(r.dateStr, dateOrder);
    if (!date || (!debit && !credit)) continue;
    const desc = r.narration.replace(/\b\d{10,}\b/g, "").replace(/-{2,}/g, "-").replace(/\s+/g, " ").trim();
    const isCredit = !!credit && !debit;
    const refs = [...new Set(r.narration.match(/\b\d{9,16}\b/g) || [])]; // kept for reversal pairing; the narration itself drops them
    txns.push({
      id: txns.length,
      date,
      desc: desc || "(no narration)",
      amount: isCredit ? credit : debit,
      type: isCredit ? "credit" : "debit",
      category: categorize(desc, isCredit),
      merchant: merchantOf(desc),
      balance: bal,
      refs,
    });
  }

  if (!txns.length) return { error: "Opened the PDF but couldn't find transaction rows in it. Try downloading the statement from NetBanking as Delimited (CSV) or Excel instead — those always work." };
  txns.sort((a, b) => a.date - b.date);
  return { txns, currency: detectCurrency(textSample), summary, holder };
}

/** Plain text lines of a PDF (grouped by baseline), for credit card statements. Same password handling as parsePdf. */
export async function extractPdfLines(arrayBuffer, password) {
  const pdfjsLib = await loadPdfJs();
  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer), password, isEvalSupported: false }).promise;
  } catch (e) {
    if (e && (e.name === "PasswordException" || /password/i.test(String(e.message || "")))) return { needPassword: true, wrong: !!password };
    throw e;
  }
  const lines = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent();
    const rows = {};
    for (const it of tc.items) {
      const str = String(it.str || "").trim();
      if (!str) continue;
      const y = Math.round(it.transform[5] / 3) * 3;
      (rows[y] = rows[y] || []).push({ str, x: it.transform[4] });
    }
    for (const y of Object.keys(rows).map(Number).sort((a, b) => b - a)) lines.push(rows[y].sort((a, b) => a.x - b.x).map((t) => t.str).join(" "));
  }
  if (!lines.length) return { error: "This PDF has no selectable text (it's likely a scanned image)." };
  return { lines };
}
