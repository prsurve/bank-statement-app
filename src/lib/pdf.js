import { categorize } from "./categories.js";
import { detectCurrency } from "./currency.js";
import { parseDate, toNumber, merchantOf, detectDateOrder } from "./parse.js";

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

  const rawRows = [];
  let colX = null; // x positions of Withdrawal / Deposit column headers
  let sawAnyText = false;
  let textSample = ""; // first chunk of extracted text, used only for currency detection

  // Footer/legal boilerplate varies by bank and country, but these phrases are
  // common across most bank statement templates worldwide (not just HDFC/India).
  const FOOTER_RE = /statement summary|opening balance|closing bal(ance)?\b|generated (on|by)|registered office|regd\.?\s*office|corporate office|customer care|toll[- ]free|ombudsman|page \d+|\bbank\b.*(limited|ltd\.?|n\.a\.?|plc|corporation|house)\b|contents of this statement|the address on this statement|state account branch|account branch\s*:|gstn\s*:|\bifsc\b|\bswift\s*code\b|member fdic|copyright|all rights reserved|address\s*:|total\s|dr count|cr count/i;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const lines = {};
    for (const it of tc.items) {
      const str = String(it.str || "").trim();
      if (!str) continue;
      sawAnyText = true;
      if (textSample.length < 4000) textSample += " " + str;
      const y = Math.round(it.transform[5] / 3) * 3;
      (lines[y] = lines[y] || []).push({ str, x: it.transform[4] });
    }
    const sorted = Object.keys(lines)
      .map(Number)
      .sort((a, b) => b - a)
      .map((y) => lines[y].sort((a, b) => a.x - b.x));

    let inFooter = false; // once a page's trailing disclaimer/legal block starts, stop gluing lines onto the last txn
    for (const toks of sorted) {
      const joined = toks.map((t) => t.str).join(" ");
      const low = joined.toLowerCase();
      if ((low.includes("withdrawal") && low.includes("deposit")) || (/\bdebit\b/.test(low) && /\bcredit\b/.test(low) && /date|narration|particulars|description/.test(low))) {
        const wd = toks.find((t) => /withdrawal|debit/i.test(t.str));
        const dep = toks.find((t) => /deposit|credit/i.test(t.str) && t !== wd);
        if (wd && dep) colX = { wd: wd.x, dep: dep.x };
        continue;
      }
      if (RE_DATE.test(toks[0].str)) inFooter = false;
      if (FOOTER_RE.test(low)) { inFooter = true; continue; }
      if (inFooter) continue;

      if (RE_DATE.test(toks[0].str)) {
        const nums = toks.filter((t) => RE_AMT.test(t.str));
        const textToks = toks
          .slice(1)
          .filter((t) => !RE_AMT.test(t.str) && !RE_DATE.test(t.str));
        rawRows.push({ dateStr: toks[0].str, narration: textToks.map((t) => t.str).join(" "), nums });
      } else if (rawRows.length && toks.every((t) => !RE_AMT.test(t.str)) && !/^\d+$/.test(joined.replace(/\s/g, "")) && toks[0].x < 220 && joined.length > 1) {
        // wrapped narration line
        rawRows[rawRows.length - 1].narration += " " + joined;
      }
    }
  }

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
    const desc = r.narration.replace(/\b\d{10,}\b/g, "").replace(/\s+/g, " ").trim();
    const isCredit = !!credit && !debit;
    txns.push({
      id: txns.length,
      date,
      desc: desc || "(no narration)",
      amount: isCredit ? credit : debit,
      type: isCredit ? "credit" : "debit",
      category: categorize(desc, isCredit),
      merchant: merchantOf(desc),
      balance: bal,
    });
  }

  if (!txns.length) return { error: "Opened the PDF but couldn't find transaction rows in it. Try downloading the statement from NetBanking as Delimited (CSV) or Excel instead — those always work." };
  txns.sort((a, b) => a.date - b.date);
  return { txns, currency: detectCurrency(textSample) };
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
