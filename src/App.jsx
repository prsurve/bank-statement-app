import React, { createContext, useContext, useState, useMemo, useRef, useEffect } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  LineChart, Line,
} from "recharts";

/* ---------- palette ---------- */
const DARK = {
  bg: "#0F1614",
  panel: "#18211E",
  panel2: "#1E2A26",
  line: "#2C3B35",
  ink: "#EDF3F0",
  sub: "#8FA39B",
  credit: "#3ECF8E",
  debit: "#FF6B5E",
  accent: "#F5C451",
};
const LIGHT = {
  bg: "#F5F7F6",
  panel: "#FFFFFF",
  panel2: "#EEF2F0",
  line: "#DCE3DF",
  ink: "#13201B",
  sub: "#5B6E66",
  credit: "#1B8F5A",
  debit: "#D14438",
  accent: "#B9860B",
};
const ThemeCtx = createContext(DARK);

/* ---------- categories (keyword lists mix Indian and global brands/terms so the
   app works for statements from any country, not just HDFC/India) ---------- */
const CATS = [
  { name: "Food & Dining", color: "#FF8A5C", keys: ["swiggy","zomato","dominos","domino","mcdonald","kfc","pizza","restaurant","cafe","biryani","hotel","eatfit","dhaba","food","starbucks","subway","burger king","wendy","chipotle","taco bell","doordash","uber eats","ubereats","grubhub","just eat","deliveroo","costa coffee","dunkin","panera","pizza hut","five guys"] },
  { name: "Groceries", color: "#9CCC65", keys: ["bigbasket","blinkit","zepto","instamart","dmart","d-mart","grofers","grocery","supermarket","kirana","reliance fresh","more retail","walmart","target","costco","whole foods","trader joe","kroger","safeway","tesco","sainsbury","asda","aldi","lidl","morrisons","waitrose"] },
  { name: "Shopping", color: "#CE93D8", keys: ["amazon","flipkart","myntra","ajio","meesho","nykaa","snapdeal","tatacliq","croma","decathlon","ikea","mall","store","ebay","best buy","etsy","shein","h&m","zara","asos","alibaba","aliexpress","costco wholesale"] },
  { name: "Transport & Fuel", color: "#4FC3F7", keys: ["uber","ola","olacabs","rapido","irctc","redbus","makemytrip","goibibo","indigo","air india","metro","fastag","petrol","fuel","hpcl","iocl","bpcl","shell","lyft","grab","bolt","gasoline","gas station","exxon","chevron","bp ","delta air","united air","american air","southwest air","ryanair","easyjet","trainline","amtrak","parking"] },
  { name: "Bills & Utilities", color: "#FFD54F", keys: ["electricity","msedcl","mseb","bescom","tneb","airtel","jio","vodafone","vi recharge","bsnl","broadband","wifi","dth","tatasky","recharge","billdesk","bbps","gas","water bill","postpaid","comcast","xfinity","verizon","t-mobile","tmobile","at&t","spectrum","internet bill","insurance","utility co"] },
  { name: "Entertainment", color: "#F06292", keys: ["netflix","spotify","hotstar","prime video","bookmyshow","youtube","sonyliv","zee5","gaana","pvr","inox","game","disney+","disney plus","hbo max","hulu","apple music","apple tv","steam","playstation","xbox","cinema","ticketmaster"] },
  { name: "Rent & Housing", color: "#A1887F", keys: ["rent","maintenance","society","nobroker","housing","landlord","apartments","property mgmt"] },
  { name: "Health", color: "#4DB6AC", keys: ["pharmacy","apollo","medplus","1mg","pharmeasy","netmeds","hospital","clinic","diagnostic","lab ","practo","medical","cvs pharmacy","walgreens","boots","dental","doctor","urgent care","optometry"] },
  { name: "Investments", color: "#7986CB", keys: [
      "zerodha","groww","upstox","angel one","angelone","angel broking","icici direct","icicidirect","hdfc sec","hdfc securities",
      "kotak securities","motilal oswal","sharekhan","5paisa","paytm money","indmoney","kite","upstox sec",
      "mutual fund","mf ","amc ","sip ","sip-","systematic invest","nps","ppf","fd booking","rd booking",
      "smallcase","etmoney","kuvera","coin ","bse star","camsonline","cams","kfintech","karvy",
      "nippon india mf","nippon ind mf","icici pru mf","icici prudential mf","hdfc mf","hdfc mutual","sbi mf","sbi mutual",
      "axis mf","axis mutual","aditya birla mf","uti mf","uti mutual","franklin templeton","dsp mutual",
      "tata mutual","kotak mutual","invesco mutual","mirae asset","quant mutual","edelweiss mutual",
      "bandhan mutual","canara robeco","ppfas","parag parikh","nse clearing","bse clearing","clearing corp",
      "demat","cdsl","nsdl","stock broker","equity invest","bonds","govt securities","gsec",
      "hsl sec","hsl securities"," hsl ","net pi to",
      "vanguard","fidelity","schwab","etrade","e*trade","robinhood","coinbase","binance","401k","ira contribution","brokerage"
  ] },
  { name: "EMI & Loans", color: "#E57373", keys: ["emi","loan","bajaj fin","hdfc loan","repayment","lending","mortgage","installment"] },
  { name: "ATM / Cash", color: "#B0BEC5", keys: ["atm","cash wdl","cwd","cash withdrawal","self chq","cheque","check dep"] },
  { name: "Fees & Charges", color: "#FF7043", keys: ["charges","chrg","fee","gst","penalty","amc","sms chg","min bal","service charge","overdraft","nsf fee","late fee","maintenance fee","atm fee","foreign transaction fee","annual fee"] },
  { name: "Transfers", color: "#90A4AE", keys: [] },
  { name: "Other", color: "#78909C", keys: [] },
];
const CREDIT_CATS = [
  { name: "Salary", color: "#3ECF8E", keys: ["salary","sal cr","payroll","wages","direct deposit","direct dep"] },
  { name: "Interest", color: "#7986CB", keys: ["interest","int.cr","int cr"] },
  { name: "Refund / Cashback", color: "#F5C451", keys: ["refund","cashback","reversal","rev-","chargeback"] },
  { name: "Money Received", color: "#4FC3F7", keys: [] },
];
const catColor = (n) => (CATS.find((c) => c.name === n) || {}).color || "#78909C";
const creditCatColor = (n) => (CREDIT_CATS.find((c) => c.name === n) || {}).color || "#78909C";

const MF_KEYS = ["mutual fund","mf ","sip ","sip-","systematic invest","smallcase","etmoney","kuvera","camsonline","cams ","cams,","kfintech","karvy","bse star","nippon india mf","nippon ind mf","icici pru mf","icici prudential mf","hdfc mf","hdfc mutual","sbi mf","sbi mutual","axis mf","axis mutual","aditya birla mf","uti mf","uti mutual","franklin templeton","dsp mutual","tata mutual","kotak mutual","invesco mutual","mirae asset","quant mutual","edelweiss mutual","bandhan mutual","canara robeco","ppfas","parag parikh"];
const BROKER_KEYS = ["zerodha","groww","upstox","angel one","angelone","angel broking","icici direct","icicidirect","hdfc sec","hdfc securities","hsl sec","hsl securities"," hsl ","kotak securities","motilal oswal","sharekhan","5paisa","paytm money","indmoney","kite","nse clearing","bse clearing","clearing corp","demat","cdsl","nsdl","stock broker","equity invest"];
function investKind(desc) {
  const d = (desc || "").toLowerCase();
  if (/\bcams\b/.test(d) || MF_KEYS.some((k) => d.includes(k))) return "Mutual Fund";
  if (/net pi to/.test(d) || BROKER_KEYS.some((k) => d.includes(k))) return "Stock Broker";
  return "Other Investment";
}

/* ---------- repeat-payment detection (same merchant, similar amount, 2+ times) ---------- */
function findRepeatPayments(debits) {
  const groups = {};
  debits.forEach((t) => {
    const bucket = Math.round(t.amount / 10) * 10; // tolerate small fee/rounding drift
    const key = t.merchant.toLowerCase() + "|" + bucket;
    (groups[key] = groups[key] || []).push(t);
  });
  return Object.values(groups)
    .filter((g) => g.length >= 2)
    .map((g) => ({
      name: g[0].merchant,
      category: g[0].category,
      count: g.length,
      total: g.reduce((s, t) => s + t.amount, 0),
      avg: g.reduce((s, t) => s + t.amount, 0) / g.length,
      lastDate: g.reduce((a, t) => (t.date > a ? t.date : a), g[0].date),
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);
}

function categorize(desc, isCredit) {
  const d = (desc || "").toLowerCase();
  if (isCredit) {
    for (const c of CREDIT_CATS) if (c.keys.some((k) => d.includes(k))) return c.name;
    return "Money Received";
  }
  for (const c of CATS) if (c.keys.length && c.keys.some((k) => d.includes(k))) return c.name;
  if (/upi|imps|neft|rtgs|paytm|phonepe|gpay|google pay|to transfer|trf|wire transfer|\bach\b|swift|sepa|\beft\b|zelle|venmo|cash app|cashapp|paypal|e-transfer|etransfer/.test(d)) return "Transfers";
  return "Other";
}

/* ---------- merchant name guess (for UPI-style narrations) ---------- */
function merchantOf(desc) {
  if (!desc) return "Unknown";
  const parts = desc.split(/[\/|@\-]+/).map((s) => s.trim()).filter(Boolean);
  const junk = /^(upi|imps|neft|rtgs|mmt|p2p|p2m|cr|dr|payment|pay|to|from|ref|txn|utr|okaxis|okhdfcbank|oksbi|okicici|ybl|paytm|apl|axl|ibl|ach|wire|swift|sepa|eft|zelle|venmo|paypal|cashapp)$/i;
  let best = "";
  for (const p of parts) {
    const clean = p.replace(/[0-9]/g, "").trim();
    if (clean.length > best.length && !junk.test(clean) && /[a-zA-Z]{3,}/.test(clean)) best = clean;
  }
  return (best || desc).slice(0, 28);
}

/* ---------- parsing helpers ---------- */
const H = {
  date: ["date","txn date","transaction date","value date","tran date","post date","posting date","value dt","txn dt"],
  desc: ["description","narration","particulars","details","remarks","transaction details","transaction remarks","narrative","payee","memo"],
  debit: ["debit","withdrawal","withdrawal amt","withdrawal amount","debit amount","dr amount","dr","withdrawals","paid out","money out"],
  credit: ["credit","deposit","deposit amt","deposit amount","credit amount","cr amount","cr","deposits","paid in","money in"],
  amount: ["amount","transaction amount","amount (inr)","amt"],
  type: ["type","dr/cr","cr/dr","transaction type","dr / cr"],
  balance: ["balance","closing balance","available balance","running balance"],
};
const norm = (s) => String(s || "").toLowerCase().replace(/[.\s_]+/g, " ").trim();
const matchHeader = (cell, list) => { const n = norm(cell); return list.some((h) => n === h || n.startsWith(h)); };

/* ---------- currency detection (statement content wins; otherwise guess from browser locale) ---------- */
const CURRENCIES = [
  { symbol: "₹", locale: "en-IN", re: /₹|\brs\.?\b|\binr\b/i },
  { symbol: "$", locale: "en-US", re: /\$|\busd\b/ },
  { symbol: "€", locale: "de-DE", re: /€|\beur\b/i },
  { symbol: "£", locale: "en-GB", re: /£|\bgbp\b/i },
  { symbol: "¥", locale: "ja-JP", re: /¥|\bjpy\b/i },
  { symbol: "A$", locale: "en-AU", re: /\baud\b/i },
  { symbol: "C$", locale: "en-CA", re: /\bcad\b/i },
];
function defaultCurrency() {
  const loc = (typeof navigator !== "undefined" && navigator.language || "en-US").toLowerCase();
  if (loc.includes("-in")) return CURRENCIES[0];
  if (loc.includes("-gb") || loc.includes("-uk")) return CURRENCIES[3];
  if (loc.includes("-jp")) return CURRENCIES[4];
  if (loc.includes("-au")) return CURRENCIES[5];
  if (loc.includes("-ca")) return CURRENCIES[6];
  if (/^(de|fr|es|it|nl|pt|ie|fi|gr|be|at)\b/.test(loc)) return CURRENCIES[2];
  return CURRENCIES[1];
}
function detectCurrency(sampleText) {
  for (const c of CURRENCIES) if (c.re.test(sampleText)) return c;
  return defaultCurrency();
}

function toNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  let s = String(v).replace(/[₹$€£¥,\s]/g, "").replace(/(cr|dr)\.?$/i, "");
  if (/^\(.*\)$/.test(s)) s = "-" + s.slice(1, -1);
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

const MONTHS = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
function parseDate(v) {
  if (v instanceof Date && !isNaN(v)) return v;
  if (typeof v === "number") { // excel serial
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return isNaN(d) ? null : d;
  }
  const s = String(v || "").trim();
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/); // dd/mm/yyyy
  if (m) { let y = +m[3]; if (y < 100) y += 2000; const d = new Date(y, +m[2] - 1, +m[1]); return isNaN(d) ? null : d; }
  m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/); // yyyy-mm-dd
  if (m) { const d = new Date(+m[1], +m[2] - 1, +m[3]); return isNaN(d) ? null : d; }
  m = s.match(/^(\d{1,2})[\s\-]([a-zA-Z]{3})[a-zA-Z]*[\s\-,]+(\d{2,4})/); // 02 Jan 2026
  if (m) { let y = +m[3]; if (y < 100) y += 2000; const mo = MONTHS[m[2].toLowerCase()]; if (mo !== undefined) { const d = new Date(y, mo, +m[1]); return isNaN(d) ? null : d; } }
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

function buildTxns(rows) {
  // find header row within first 30 rows
  let hi = -1, map = {};
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const r = rows[i] || [];
    const m = {};
    r.forEach((cell, ci) => {
      if (m.date === undefined && matchHeader(cell, H.date)) m.date = ci;
      else if (m.desc === undefined && matchHeader(cell, H.desc)) m.desc = ci;
      else if (m.debit === undefined && matchHeader(cell, H.debit)) m.debit = ci;
      else if (m.credit === undefined && matchHeader(cell, H.credit)) m.credit = ci;
      else if (m.amount === undefined && matchHeader(cell, H.amount)) m.amount = ci;
      else if (m.type === undefined && matchHeader(cell, H.type)) m.type = ci;
      else if (m.balance === undefined && matchHeader(cell, H.balance)) m.balance = ci;
    });
    const ok = m.date !== undefined && m.desc !== undefined && (m.debit !== undefined || m.credit !== undefined || m.amount !== undefined);
    if (ok) { hi = i; map = m; break; }
  }
  if (hi === -1) return { error: "Couldn't find the header row. Make sure the file has columns like Date, Description/Narration and Debit/Credit (or Amount)." };

  const txns = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const date = parseDate(r[map.date]);
    const desc = String(r[map.desc] ?? "").trim();
    if (!date || !desc) continue;
    let debit = null, credit = null;
    if (map.debit !== undefined || map.credit !== undefined) {
      debit = map.debit !== undefined ? toNumber(r[map.debit]) : null;
      credit = map.credit !== undefined ? toNumber(r[map.credit]) : null;
    } else if (map.amount !== undefined) {
      const amt = toNumber(r[map.amount]);
      if (amt === null) continue;
      let isDr;
      if (map.type !== undefined) isDr = /d/i.test(String(r[map.type]));
      else isDr = amt < 0;
      if (isDr) debit = Math.abs(amt); else credit = Math.abs(amt);
    }
    if (!debit && !credit) continue;
    const isCredit = !!credit && !debit;
    txns.push({
      id: txns.length,
      date, desc,
      amount: isCredit ? credit : debit,
      type: isCredit ? "credit" : "debit",
      category: categorize(desc, isCredit),
      merchant: merchantOf(desc),
      balance: map.balance !== undefined ? toNumber(r[map.balance]) : null,
    });
  }
  if (!txns.length) return { error: "Found the headers but no readable transaction rows. Check that the file isn't password-protected or empty." };
  txns.sort((a, b) => a.date - b.date);
  const sample = rows.slice(0, 25).map((r) => (r || []).join(" ")).join(" ");
  return { txns, currency: detectCurrency(sample) };
}

/* ---------- PDF support (pdf.js from CDN) ---------- */
async function loadPdfJs() {
  if (window.pdfjsLib) return window.pdfjsLib;
  await new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    s.onload = res;
    s.onerror = () => rej(new Error("cdn"));
    document.head.appendChild(s);
  });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  return window.pdfjsLib;
}

const RE_DATE = /^(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}|\d{1,2}[-\s][A-Za-z]{3}[A-Za-z]*[-\s,]*\d{2,4})$/;
const RE_AMT = /^-?[\d,]+\.\d{2}(\s?(Cr|Dr))?$/i;

async function parsePdf(arrayBuffer, password) {
  const pdfjsLib = await loadPdfJs();
  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ data: arrayBuffer, password }).promise;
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

    const date = parseDate(r.dateStr);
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

/* ---------- sample data ---------- */
function sampleTxns() {
  const raw = [
    ["01","NEFT CR SALARY ACME TECH PVT LTD", 0, 85000],
    ["02","UPI/DR/6001/ZEPTO/YBL/groceries", 842, 0],
    ["02","UPI/DR/6002/SWIGGY/ICIC/order", 412, 0],
    ["03","POS AMAZON PAY INDIA", 2599, 0],
    ["04","UPI/DR/6003/RAHUL SHARMA/OKAXIS/rent share", 12000, 0],
    ["05","ACH DR NETFLIX ENTERTAINMENT", 649, 0],
    ["05","UPI/DR/6004/BLINKIT/YBL", 1230, 0],
    ["06","UPI/DR/6005/UBER INDIA/HDFC", 314, 0],
    ["07","ATM WDL MG ROAD", 5000, 0],
    ["08","UPI/DR/6006/ZOMATO/PAYTM", 386, 0],
    ["09","BILLDESK AIRTEL POSTPAID", 599, 0],
    ["10","UPI/DR/6007/DMART/ICIC", 2140, 0],
    ["11","SIP ZERODHA MUTUAL FUND", 10000, 0],
    ["17","UPI/DR/6020/ZERODHA BROKING/YBL/funds add", 5000, 0],
    ["12","UPI/DR/6008/APOLLO PHARMACY/SBI", 468, 0],
    ["13","UPI/CR/7001/PRIYA VERMA/OKHDFC/dinner split", 0, 650],
    ["14","POS MYNTRA DESIGNS", 1899, 0],
    ["15","UPI/DR/6009/HPCL PETROL PUMP/YBL", 2000, 0],
    ["16","UPI/DR/6010/SWIGGY INSTAMART/ICIC", 765, 0],
    ["18","IMPS DR EMI BAJAJ FINSERV", 4500, 0],
    ["19","UPI/DR/6011/BOOKMYSHOW/PAYTM", 780, 0],
    ["20","UPI/DR/6012/ZOMATO/PAYTM", 512, 0],
    ["21","INT.CR SAVINGS INTEREST", 0, 214],
    ["22","UPI/DR/6013/BIGBASKET/HDFC", 1670, 0],
    ["24","UPI/DR/6014/OLA CABS/YBL", 268, 0],
    ["25","POS FLIPKART INTERNET", 3450, 0],
    ["26","UPI/DR/6015/KFC RESTAURANT/ICIC", 540, 0],
    ["27","SMS CHRG QUARTERLY GST", 29.5, 0],
    ["28","UPI/DR/6016/JIO RECHARGE/YBL", 349, 0],
    ["28","UPI/CR/7002/AMAZON REFUND", 0, 899],
    ["29","UPI/DR/6017/RAPIDO/PAYTM", 96, 0],
  ];
  return raw.map(([d, desc, dr, cr], i) => {
    const isCredit = cr > 0;
    return {
      id: i,
      date: new Date(2026, 5, +d),
      desc,
      amount: isCredit ? cr : dr,
      type: isCredit ? "credit" : "debit",
      category: categorize(desc, isCredit),
      merchant: merchantOf(desc),
      balance: null,
    };
  });
}

/* ---------- formatting ---------- */

/* ---------- small UI atoms ---------- */
const Card = ({ children, style }) => {
  const P = useContext(ThemeCtx);
  const b = `1px solid ${P.line}`;
  return <div style={{ background: P.panel, borderTop: b, borderRight: b, borderBottom: b, borderLeft: b, borderRadius: 14, padding: 18, ...style }}>{children}</div>;
};
const Label = ({ children }) => {
  const P = useContext(ThemeCtx);
  return <div style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: P.sub, fontFamily: "'IBM Plex Mono', monospace" }}>{children}</div>;
};

/* ================================================================ */
export default function BankStatementAnalyzer() {
  const [themeMode, setThemeMode] = useState(() => {
    try {
      const saved = localStorage.getItem("ledgerlens-theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch { /* localStorage unavailable — fall back to system preference */ }
    return typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  });
  useEffect(() => {
    try { localStorage.setItem("ledgerlens-theme", themeMode); } catch { /* ignore */ }
  }, [themeMode]);
  const P = themeMode === "light" ? LIGHT : DARK;

  const [txns, setTxns] = useState(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [catFilter, setCatFilter] = useState(null);
  const [sortBy, setSortBy] = useState("date-desc");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportScope, setExportScope] = useState("filtered");
  const [aboutOpen, setAboutOpen] = useState(false);
  const [fbOpen, setFbOpen] = useState(false);
  const [fbMsg, setFbMsg] = useState("");
  const [fbEmail, setFbEmail] = useState("");
  const [fbHoneypot, setFbHoneypot] = useState("");
  const [fbStatus, setFbStatus] = useState(""); // "" | "sending" | "sent" | "error"
  const [fbError, setFbError] = useState("");
  const [drag, setDrag] = useState(false);
  const [pwdNeeded, setPwdNeeded] = useState(false);
  const [pwdWrong, setPwdWrong] = useState(false);
  const [pwd, setPwd] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency());
  const inputRef = useRef(null);
  const addMoreRef = useRef(null);

  const numFmt0 = useMemo(() => new Intl.NumberFormat(currency.locale, { maximumFractionDigits: 0 }), [currency]);
  const numFmt2 = useMemo(() => new Intl.NumberFormat(currency.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), [currency]);
  const fmt = (n, dec) => currency.symbol + (dec ? numFmt2.format(n) : numFmt0.format(n));
  const dfmt = (d) => d.toLocaleDateString(currency.locale, { day: "2-digit", month: "short" });

  const pwdResolveRef = useRef(null);
  const [pwdFileLabel, setPwdFileLabel] = useState("");
  const [pwdSkippable, setPwdSkippable] = useState(false);

  function parseCsvFile(file) {
    return new Promise((resolve, reject) => {
      Papa.parse(file, {
        skipEmptyLines: true,
        complete: (out) => resolve(out.data),
        error: () => reject(new Error("csv")),
      });
    });
  }

  function parseExcelFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const wb = XLSX.read(new Uint8Array(e.target.result), { type: "array", cellDates: true });
          const ws = wb.Sheets[wb.SheetNames[0]];
          resolve(XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" }));
        } catch (err) { reject(err); }
      };
      reader.onerror = () => reject(new Error("read"));
      reader.readAsArrayBuffer(file);
    });
  }

  function waitForPassword(fileLabel, wrong, skippable) {
    return new Promise((resolve) => {
      setLoading(false); // reveal the password prompt (it's gated behind !loading)
      setPwdNeeded(true); setPwdWrong(wrong); setPwd(""); setPwdFileLabel(fileLabel); setPwdSkippable(skippable);
      pwdResolveRef.current = (val) => { setLoading(true); resolve(val); };
    });
  }

  async function parsePdfInteractive(file, fileLabel, skippable) {
    const buf = await file.arrayBuffer();
    let password = "";
    let wrong = false;
    while (true) {
      let res;
      try {
        res = await parsePdf(buf.slice(0), password); // pdf.js consumes the buffer, so always pass a fresh copy
      } catch {
        return { error: "Couldn't read this PDF. Try downloading the statement as CSV or Excel instead." };
      }
      if (res.needPassword) {
        password = await waitForPassword(fileLabel, wrong, skippable);
        if (password === null) return { error: "Skipped (no password provided)." };
        wrong = false;
        continue;
      }
      setPwdNeeded(false);
      return res;
    }
  }

  function dedupeExact(list) {
    // Only collapses byte-for-byte identical rows (e.g. the exact same file
    // uploaded twice by mistake). Deliberately does NOT do fuzzy/"looks similar"
    // matching across files — real transactions can legitimately share the same
    // date, merchant and amount (e.g. two equal SIP installments), and a financial
    // tool must never silently guess-and-drop real money-moving rows.
    const seen = new Set();
    const out = [];
    for (const t of list) {
      // Balance is a running-total snapshot, so two genuinely different transactions
      // (even same date/desc/amount, e.g. repeated SIP debits after ref-number
      // stripping) will virtually never share the post-transaction balance too.
      const key = t.date.toISOString().slice(0, 10) + "|" + t.desc + "|" + t.amount + "|" + t.type + "|" + (t.balance ?? "");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(t);
    }
    return out;
  }

  /* ----- file handling (supports multiple files, merged into one dataset) ----- */
  async function processFiles(fileList, appendMode) {
    const files = Array.from(fileList || []).filter((f) => f);
    if (!files.length) return;
    setError(""); setWarning(""); setLoading(true);

    const accumulated = appendMode && txns ? txns.map((t) => ({ ...t })) : [];
    let detectedCurrency = appendMode ? currency : null;
    const failed = [];
    const fileRanges = [];
    if (accumulated.length) {
      const times = accumulated.map((t) => +t.date);
      fileRanges.push({ name: fileName || "already-loaded statement", from: Math.min(...times), to: Math.max(...times) });
    }

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const label = files.length > 1 ? `${file.name} (${i + 1} of ${files.length})` : file.name;
      setFileName(label);
      const ext = file.name.split(".").pop().toLowerCase();
      try {
        let res;
        if (ext === "csv" || ext === "txt") {
          res = buildTxns(await parseCsvFile(file));
        } else if (ext === "xlsx" || ext === "xls") {
          res = buildTxns(await parseExcelFile(file));
        } else if (ext === "pdf") {
          res = await parsePdfInteractive(file, file.name, files.length > 1);
        } else {
          res = { error: "Unsupported file type." };
        }
        if (res.error) { failed.push(`${file.name}: ${res.error}`); continue; }
        accumulated.push(...res.txns);
        if (res.txns.length) {
          const times = res.txns.map((t) => +t.date);
          fileRanges.push({ name: file.name, from: Math.min(...times), to: Math.max(...times) });
        }
        if (res.currency && !detectedCurrency) detectedCurrency = res.currency;
      } catch {
        failed.push(`${file.name}: couldn't be read.`);
      }
    }

    setPwdNeeded(false); setPwd("");
    // Only worth deduping when genuinely combining multiple sources — a plain
    // single-file upload has no cross-file duplication risk, and some banks'
    // PDF narrations strip long reference numbers, which can make distinct
    // same-day/same-amount transactions look identical within one file alone.
    const isMerging = files.length > 1 || (appendMode && !!txns);
    const deduped = (isMerging ? dedupeExact(accumulated) : accumulated).sort((a, b) => a.date - b.date);
    deduped.forEach((t, idx) => { t.id = idx; });
    setLoading(false);

    if (!deduped.length) {
      setError(failed.length ? failed.join(" · ") : "No transactions found.");
      return;
    }

    let overlapNote = "";
    for (let a = 0; a < fileRanges.length && !overlapNote; a++) {
      for (let b = a + 1; b < fileRanges.length; b++) {
        if (fileRanges[a].from <= fileRanges[b].to && fileRanges[b].from <= fileRanges[a].to) {
          overlapNote = `"${fileRanges[a].name}" and "${fileRanges[b].name}" cover overlapping dates — if they're the same statement in two formats, check the transaction table for duplicates (they weren't auto-merged, to avoid hiding real transactions).`;
          break;
        }
      }
    }

    setFileName(files.length > 1 || (appendMode && txns) ? `${appendMode && txns ? "multiple" : files.length} statements merged` : files[0].name);
    setTxns(deduped);
    setCurrency(detectedCurrency || defaultCurrency());
    setCatFilter(null); setSearch(""); setTypeFilter("all");
    const msgs = [];
    if (failed.length) msgs.push(`Some files had issues and were skipped: ${failed.join(" · ")}`);
    if (overlapNote) msgs.push(overlapNote);
    setWarning(msgs.join(" "));
  }

  /* ----- derived data ----- */
  const stats = useMemo(() => {
    if (!txns) return null;
    const credits = txns.filter((t) => t.type === "credit");
    const debits = txns.filter((t) => t.type === "debit");
    const totalCr = credits.reduce((s, t) => s + t.amount, 0);
    const totalDr = debits.reduce((s, t) => s + t.amount, 0);

    const byCat = {};
    debits.forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
    const catData = Object.entries(byCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

    const byCreditCat = {};
    credits.forEach((t) => { byCreditCat[t.category] = (byCreditCat[t.category] || 0) + t.amount; });
    const creditData = Object.entries(byCreditCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

    const balanceSeries = txns
      .filter((t) => t.balance !== null && t.balance !== undefined)
      .map((t) => ({ day: dfmt(t.date), key: t.date.toISOString().slice(0, 10), balance: t.balance }));

    const repeatPayments = findRepeatPayments(debits);

    const byDay = {};
    txns.forEach((t) => {
      const k = t.date.toISOString().slice(0, 10);
      byDay[k] = byDay[k] || { day: dfmt(t.date), key: k, debit: 0, credit: 0 };
      byDay[k][t.type] += t.amount;
    });
    const dayData = Object.values(byDay).sort((a, b) => (a.key < b.key ? -1 : 1));

    const byMerch = {};
    debits.forEach((t) => {
      byMerch[t.merchant] = byMerch[t.merchant] || { name: t.merchant, total: 0, count: 0, category: t.category };
      byMerch[t.merchant].total += t.amount; byMerch[t.merchant].count++;
    });
    const topMerch = Object.values(byMerch).sort((a, b) => b.total - a.total).slice(0, 8);

    const biggest = debits.slice().sort((a, b) => b.amount - a.amount)[0];
    const avgDaily = totalDr / Math.max(dayData.length, 1);
    const from = txns[0].date, to = txns[txns.length - 1].date;

    const investTxns = debits.filter((t) => t.category === "Investments");
    let invest = null;
    if (investTxns.length) {
      const byKind = {};
      const byName = {};
      investTxns.forEach((t) => {
        const kind = investKind(t.desc);
        byKind[kind] = (byKind[kind] || 0) + t.amount;
        const name = t.merchant;
        byName[name] = byName[name] || { name, total: 0, count: 0, kind };
        byName[name].total += t.amount; byName[name].count++;
      });
      invest = {
        total: investTxns.reduce((s, t) => s + t.amount, 0),
        count: investTxns.length,
        byKind: Object.entries(byKind).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
        byName: Object.values(byName).sort((a, b) => b.total - a.total),
      };
    }

    return { totalCr, totalDr, net: totalCr - totalDr, catData, creditData, balanceSeries, repeatPayments, dayData, topMerch, biggest, avgDaily, from, to, count: txns.length, drCount: debits.length, crCount: credits.length, invest };
  }, [txns, currency]);

  const visible = useMemo(() => {
    if (!txns) return [];
    let list = txns.filter((t) => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;
      if (catFilter && t.category !== catFilter) return false;
      if (search && !(t.desc.toLowerCase().includes(search.toLowerCase()) || t.category.toLowerCase().includes(search.toLowerCase()))) return false;
      return true;
    });
    const [k, dir] = sortBy.split("-");
    list.sort((a, b) => {
      const v = k === "date" ? a.date - b.date : a.amount - b.amount;
      return dir === "asc" ? v : -v;
    });
    return list;
  }, [txns, search, typeFilter, catFilter, sortBy]);

  function setCategory(id, cat) {
    setTxns((prev) => prev.map((t) => (t.id === id ? { ...t, category: cat } : t)));
  }

  function exportRows(scope) {
    const source = scope === "filtered" ? visible : txns;
    return source.map((t) => ({
      Date: t.date.toLocaleDateString(currency.locale), Description: t.desc, Type: t.type,
      Amount: t.amount, Category: t.category, Merchant: t.merchant,
    }));
  }

  function downloadBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function doExport(format, requestedScope) {
    const scope = requestedScope === "filtered" && visible.length !== txns.length ? "filtered" : "all";
    const rows = exportRows(scope);
    const suffix = scope === "filtered" ? "-filtered" : "";
    if (format === "csv") {
      downloadBlob(new Blob([Papa.unparse(rows)], { type: "text/csv" }), `categorized-statement${suffix}.csv`);
    } else if (format === "excel") {
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Transactions");
      XLSX.writeFile(wb, `categorized-statement${suffix}.xlsx`);
    } else if (format === "pdf") {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const doc = new jsPDF({ orientation: "landscape" });
      doc.setFontSize(14);
      doc.text("Statement report", 14, 14);
      autoTable(doc, {
        startY: 20,
        head: [["Date", "Description", "Type", "Amount", "Category", "Merchant"]],
        body: rows.map((r) => [r.Date, r.Description, r.Type, r.Amount.toFixed(2), r.Category, r.Merchant]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [30, 42, 38] },
      });
      doc.save(`categorized-statement${suffix}.pdf`);
    }
    setExportOpen(false);
  }

  async function submitFeedback() {
    if (!fbMsg.trim() || fbStatus === "sending") return;
    setFbStatus("sending"); setFbError("");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: fbMsg, email: fbEmail, honeypot: fbHoneypot }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't send feedback.");
      setFbStatus("sent"); setFbMsg(""); setFbEmail("");
    } catch (e) {
      setFbStatus("error"); setFbError(e.message || "Couldn't send feedback.");
    }
  }

  /* ================= RENDER ================= */
  return (
    <ThemeCtx.Provider value={P}>
    <div style={{ minHeight: "100vh", background: P.bg, color: P.ink, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
        * { box-sizing: border-box; }
        ::selection { background: ${P.accent}; color: #111; }
        select, input { outline: none; }
        select:focus-visible, input:focus-visible, button:focus-visible { outline: 2px solid ${P.accent}; outline-offset: 2px; }
        .grid-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
        .grid-main { display: grid; grid-template-columns: 1.1fr 1fr; gap: 12px; }
        @media (max-width: 820px) { .grid-main { grid-template-columns: 1fr; } }
        .row:hover { background: ${P.panel2}; }
        .chip { cursor: pointer; border: 1px solid ${P.line}; border-radius: 999px; padding: 4px 12px; font-size: 12px; background: transparent; color: ${P.sub}; font-family: 'IBM Plex Mono', monospace; }
        .chip.on { background: ${P.accent}; color: #14100a; border-color: ${P.accent}; font-weight: 600; }
        @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
      `}</style>

      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "28px 16px 60px" }}>
        {/* header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
          <div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, color: P.accent, letterSpacing: "0.2em" }}>LEDGER LENS</div>
            <h1 style={{ margin: "4px 0 0", fontSize: 26, fontWeight: 700 }}>Statement report</h1>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", position: "relative" }}>
            <div style={{ position: "relative" }}>
              <button className="chip" onClick={() => { setAboutOpen((v) => !v); setFbOpen(false); }}>ℹ︎ about</button>
              {aboutOpen && (
                <Card style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 20, width: 300, padding: 14 }}>
                  <Label>what this does</Label>
                  <ul style={{ margin: "8px 0 0", padding: "0 0 0 18px", fontSize: 13, lineHeight: 1.6 }}>
                    <li>Parses CSV, Excel and PDF (incl. password-protected) bank statements from most banks, in most currencies</li>
                    <li>Auto-categorizes spending &amp; income, editable per row</li>
                    <li>Spending/income breakdowns, daily activity, balance trend, repeat-payment detection, top merchants, investments</li>
                    <li>Upload multiple statements at once — merged into one report</li>
                    <li>Export to CSV, Excel or PDF — all rows or just the filtered ones</li>
                    <li>Light/dark theme, and everything runs locally in your browser</li>
                  </ul>
                  <div style={{ marginTop: 10, fontSize: 12, color: P.sub }}>🔒 Nothing is uploaded or stored — all parsing happens on your device.</div>
                  <button className="chip" style={{ marginTop: 10 }} onClick={() => setAboutOpen(false)}>close</button>
                </Card>
              )}
            </div>
            <button className="chip" title={themeMode === "light" ? "Switch to dark theme" : "Switch to light theme"}
              onClick={() => setThemeMode((m) => (m === "light" ? "dark" : "light"))}>
              {themeMode === "light" ? "☀︎ light" : "☾ dark"}
            </button>
            <button className="chip" onClick={() => { setFbOpen((v) => !v); setAboutOpen(false); setFbStatus(""); setFbError(""); }}>💬 feedback</button>

            {fbOpen && (
              <Card style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 20, width: 280, padding: 14 }}>
                <Label>send feedback</Label>
                {fbStatus === "sent" ? (
                  <div style={{ marginTop: 10, fontSize: 13 }}>
                    <div style={{ color: P.credit, fontWeight: 600 }}>Thanks — sent!</div>
                    <button className="chip" style={{ marginTop: 10 }} onClick={() => setFbOpen(false)}>close</button>
                  </div>
                ) : (
                  <>
                    <textarea
                      value={fbMsg}
                      onChange={(e) => setFbMsg(e.target.value)}
                      placeholder="Bug, idea, anything…"
                      rows={4}
                      maxLength={4000}
                      style={{ marginTop: 8, width: "100%", background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "8px 10px", fontSize: 13, fontFamily: "inherit", resize: "vertical" }}
                    />
                    <input
                      type="email"
                      value={fbEmail}
                      onChange={(e) => setFbEmail(e.target.value)}
                      placeholder="Email (optional)"
                      style={{ marginTop: 8, width: "100%", background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "8px 10px", fontSize: 13 }}
                    />
                    {/* honeypot — hidden from real users, bots tend to fill every field */}
                    <input
                      type="text"
                      value={fbHoneypot}
                      onChange={(e) => setFbHoneypot(e.target.value)}
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }}
                    />
                    {fbStatus === "error" && <div style={{ color: P.debit, fontSize: 12, marginTop: 6 }}>{fbError}</div>}
                    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                      <button className="chip on" style={{ padding: "8px 18px" }} disabled={!fbMsg.trim() || fbStatus === "sending"}
                        onClick={submitFeedback}>
                        {fbStatus === "sending" ? "sending…" : "send"}
                      </button>
                      <button className="chip" onClick={() => setFbOpen(false)}>cancel</button>
                    </div>
                  </>
                )}
              </Card>
            )}

            {txns && (
            <div style={{ display: "flex", gap: 8, position: "relative" }}>
              <button className="chip" onClick={() => addMoreRef.current && addMoreRef.current.click()}>+ add statement</button>
              <input ref={addMoreRef} type="file" accept=".csv,.xls,.xlsx,.txt,.pdf" multiple style={{ display: "none" }}
                onChange={(e) => processFiles(e.target.files, true)} />
              <button className="chip" onClick={() => setExportOpen((v) => !v)}>↓ export</button>
              <button className="chip" onClick={() => { setTxns(null); setFileName(""); setError(""); setWarning(""); }}>new file</button>

              {exportOpen && (
                <Card style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 10, width: 240, padding: 14 }}>
                  {(search || typeFilter !== "all" || catFilter) && (
                    <div style={{ marginBottom: 10 }}>
                      <Label>scope</Label>
                      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                        <button className={`chip ${exportScope === "filtered" ? "on" : ""}`} onClick={() => setExportScope("filtered")}>filtered ({visible.length})</button>
                        <button className={`chip ${exportScope === "all" ? "on" : ""}`} onClick={() => setExportScope("all")}>all ({txns.length})</button>
                      </div>
                    </div>
                  )}
                  <Label>format</Label>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                    <button className="chip" onClick={() => doExport("csv", exportScope)}>CSV</button>
                    <button className="chip" onClick={() => doExport("excel", exportScope)}>Excel (.xlsx)</button>
                    <button className="chip" onClick={() => doExport("pdf", exportScope)}>PDF</button>
                  </div>
                </Card>
              )}
            </div>
            )}
          </div>
        </div>
        <div style={{ color: P.sub, fontSize: 12, marginBottom: 20 }}>🔒 Runs 100% in your browser — nothing is ever uploaded or stored.</div>

        {/* ---------- UPLOAD SCREEN ---------- */}
        {/* password / loading / error overlays — always available, not just on the
            initial upload screen, since "add statement" can trigger them too */}
        {loading && <div style={{ marginBottom: 14, color: P.sub }}>Reading {fileName}…</div>}

        {pwdNeeded && !loading && (
          <Card style={{ marginBottom: 14, borderColor: P.accent }}>
            <div style={{ fontWeight: 600 }}>🔒 {pwdFileLabel} is password-protected</div>
            <div style={{ color: P.sub, fontSize: 13, marginTop: 4 }}>
              Enter the statement's PDF password — many banks set this to a combination of your name/account number and date of birth; check the email or app notification that sent you the statement. The password stays on your device.
            </div>
            {pwdWrong && <div style={{ color: P.debit, fontSize: 13, marginTop: 6 }}>That password didn't work — double check it and try again.</div>}
            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              <input
                type="password"
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && pwd && pwdResolveRef.current) pwdResolveRef.current(pwd); }}
                placeholder="PDF password"
                autoFocus
                style={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "8px 12px", fontSize: 14, flex: 1, minWidth: 180 }}
              />
              <button className="chip on" style={{ padding: "8px 18px" }} onClick={() => pwd && pwdResolveRef.current && pwdResolveRef.current(pwd)}>unlock</button>
              {pwdSkippable && <button className="chip" onClick={() => pwdResolveRef.current && pwdResolveRef.current(null)}>skip this file</button>}
            </div>
          </Card>
        )}

        {error && (
          <Card style={{ marginBottom: 14, borderColor: P.debit }}>
            <div style={{ color: P.debit, fontWeight: 600 }}>Couldn't process the file</div>
            <div style={{ color: P.sub, marginTop: 4, fontSize: 14 }}>{error}</div>
          </Card>
        )}

        {!txns && (
          <div>
            <div
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); processFiles(e.dataTransfer.files, false); }}
              onClick={() => inputRef.current && inputRef.current.click()}
              style={{
                border: `2px dashed ${drag ? P.accent : P.line}`, borderRadius: 18, padding: "56px 24px",
                textAlign: "center", cursor: "pointer", background: drag ? P.panel2 : P.panel, transition: "all .15s",
              }}
            >
              <div style={{ fontSize: 40 }}>🏦</div>
              <div style={{ fontSize: 18, fontWeight: 600, marginTop: 8 }}>Drop your bank statement(s) here</div>
              <div style={{ color: P.sub, marginTop: 6, fontSize: 14 }}>
                Supports <b style={{ color: P.ink }}>PDF</b> (including password-protected ones), <b style={{ color: P.ink }}>CSV</b> and{" "}
                <b style={{ color: P.ink }}>Excel</b> (.xls / .xlsx) statements from most banks, in most currencies.<br />
                You can select multiple files at once — they'll be merged into one report.<br />
                Everything runs in your browser; nothing is uploaded, and your statement and password never leave your device.
              </div>
              <div style={{ marginTop: 16 }}>
                <span className="chip on">choose file(s)</span>
              </div>
              <input ref={inputRef} type="file" accept=".csv,.xls,.xlsx,.txt,.pdf" multiple style={{ display: "none" }}
                onChange={(e) => processFiles(e.target.files, false)} />
            </div>

            <div style={{ textAlign: "center", marginTop: 22, color: P.sub, fontSize: 13 }}>
              No file handy?{" "}
              <button className="chip" onClick={() => { setTxns(sampleTxns()); setCurrency(CURRENCIES[0]); setFileName(""); setCatFilter(null); setSearch(""); setTypeFilter("all"); }}>try with sample data</button>
            </div>
          </div>
        )}

        {/* ---------- DASHBOARD ---------- */}
        {txns && stats && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ color: P.sub, fontSize: 13, fontFamily: "'IBM Plex Mono', monospace" }}>
              {fileName || "sample data"} · {stats.from.toLocaleDateString(currency.locale)} → {stats.to.toLocaleDateString(currency.locale)} · {stats.count} transactions
            </div>

            {warning && (
              <Card style={{ borderColor: P.accent, display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                <div style={{ fontSize: 13 }}>⚠ {warning}</div>
                <button className="chip" onClick={() => setWarning("")}>dismiss</button>
              </Card>
            )}

            {/* money flow signature bar */}
            <Card>
              <Label>money flow</Label>
              <div style={{ display: "flex", height: 26, borderRadius: 8, overflow: "hidden", marginTop: 10, border: `1px solid ${P.line}` }}>
                <div style={{ width: `${(stats.totalCr / (stats.totalCr + stats.totalDr)) * 100}%`, background: P.credit, minWidth: 4 }} title="Money in" />
                <div style={{ flex: 1, background: P.debit }} title="Money out" />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 13, fontFamily: "'IBM Plex Mono', monospace" }}>
                <span style={{ color: P.credit }}>▲ in {fmt(stats.totalCr)}</span>
                <span style={{ color: P.debit }}>▼ out {fmt(stats.totalDr)}</span>
              </div>
            </Card>

            {/* stat cards */}
            <div className="grid-cards">
              {[
                { l: "total credited", v: fmt(stats.totalCr), c: P.credit, s: `${stats.crCount} txns` },
                { l: "total debited", v: fmt(stats.totalDr), c: P.debit, s: `${stats.drCount} txns` },
                { l: "net for period", v: (stats.net >= 0 ? "+" : "−") + fmt(Math.abs(stats.net)), c: stats.net >= 0 ? P.credit : P.debit, s: stats.net >= 0 ? "you saved" : "spent over income" },
                { l: "avg daily spend", v: fmt(Math.round(stats.avgDaily)), c: P.ink, s: "on active days" },
              ].map((k) => (
                <Card key={k.l}>
                  <Label>{k.l}</Label>
                  <div style={{ fontSize: 22, fontWeight: 700, color: k.c, marginTop: 6, fontFamily: "'IBM Plex Mono', monospace" }}>{k.v}</div>
                  <div style={{ color: P.sub, fontSize: 12, marginTop: 2 }}>{k.s}</div>
                </Card>
              ))}
            </div>

            {stats.biggest && (
              <Card style={{ borderLeft: `3px solid ${P.accent}` }}>
                <Label>biggest single debit</Label>
                <div style={{ marginTop: 6, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 14 }}>{stats.biggest.desc.slice(0, 70)}</span>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 700, color: P.debit }}>{fmt(stats.biggest.amount, true)}</span>
                </div>
              </Card>
            )}

            {/* charts */}
            <div className="grid-main">
              <Card>
                <Label>where the money went — tap a slice to filter</Label>
                <div style={{ height: 260 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={stats.catData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={95} paddingAngle={2}
                        onClick={(d) => setCatFilter(catFilter === d.name ? null : d.name)}>
                        {stats.catData.map((e) => (
                          <Cell key={e.name} fill={catColor(e.name)} stroke={P.bg}
                            opacity={catFilter && catFilter !== e.name ? 0.25 : 1} style={{ cursor: "pointer" }} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => fmt(v, true)}
                        contentStyle={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {stats.catData.map((c) => (
                    <button key={c.name} className={`chip ${catFilter === c.name ? "on" : ""}`}
                      onClick={() => setCatFilter(catFilter === c.name ? null : c.name)}>
                      <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: catColor(c.name), marginRight: 6 }} />
                      {c.name} · {fmt(c.value)}
                    </button>
                  ))}
                </div>
              </Card>

              <Card>
                <Label>daily activity</Label>
                <div style={{ height: 300 }}>
                  <ResponsiveContainer>
                    <BarChart data={stats.dayData} margin={{ top: 16, right: 4, left: -14, bottom: 0 }}>
                      <CartesianGrid stroke={P.line} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="day" tick={{ fill: P.sub, fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis tick={{ fill: P.sub, fontSize: 10 }} tickFormatter={(v) => (v >= 1000 ? v / 1000 + "k" : v)} />
                      <Tooltip formatter={(v, n) => [fmt(v, true), n === "debit" ? "Spent" : "Received"]}
                        contentStyle={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink }} />
                      <Bar dataKey="credit" stackId="a" fill={P.credit} radius={[3, 3, 0, 0]} />
                      <Bar dataKey="debit" stackId="a" fill={P.debit} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            {/* top merchants */}
            <Card>
              <Label>top places you paid</Label>
              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                {stats.topMerch.map((m) => (
                  <div key={m.name} style={{ display: "grid", gridTemplateColumns: "minmax(90px,1fr) 3fr auto", gap: 10, alignItems: "center", fontSize: 13 }}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</span>
                    <div style={{ background: P.panel2, borderRadius: 6, height: 10, overflow: "hidden" }}>
                      <div style={{ width: `${(m.total / stats.topMerch[0].total) * 100}%`, height: "100%", background: catColor(m.category) }} />
                    </div>
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: P.sub }}>{fmt(m.total)} <span style={{ opacity: 0.6 }}>×{m.count}</span></span>
                  </div>
                ))}
              </div>
            </Card>

            {/* investments breakdown */}
            {stats.invest && (
              <Card style={{ borderLeft: `3px solid ${catColor("Investments")}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
                  <Label>investments — mutual funds &amp; stock broker payments</Label>
                  <button className={`chip ${catFilter === "Investments" ? "on" : ""}`}
                    onClick={() => setCatFilter(catFilter === "Investments" ? null : "Investments")}>
                    {catFilter === "Investments" ? "showing in table below ✓" : "view these in table ↓"}
                  </button>
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 8, fontFamily: "'IBM Plex Mono', monospace", color: catColor("Investments") }}>
                  {fmt(stats.invest.total)} <span style={{ fontSize: 13, color: P.sub, fontWeight: 400 }}>across {stats.invest.count} payments</span>
                </div>
                <div style={{ display: "flex", gap: 16, marginTop: 10, flexWrap: "wrap" }}>
                  {stats.invest.byKind.map((k) => (
                    <div key={k.name} style={{ fontSize: 13 }}>
                      <span style={{ color: P.sub }}>{k.name}: </span>
                      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600 }}>{fmt(k.value)}</span>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                  {stats.invest.byName.map((m) => (
                    <div key={m.name} style={{ display: "grid", gridTemplateColumns: "minmax(90px,1fr) 3fr auto", gap: 10, alignItems: "center", fontSize: 13 }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {m.name} <span style={{ color: P.sub, fontSize: 11 }}>({m.kind})</span>
                      </span>
                      <div style={{ background: P.panel2, borderRadius: 6, height: 10, overflow: "hidden" }}>
                        <div style={{ width: `${(m.total / stats.invest.byName[0].total) * 100}%`, height: "100%", background: catColor("Investments") }} />
                      </div>
                      <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: P.sub }}>{fmt(m.total)} <span style={{ opacity: 0.6 }}>×{m.count}</span></span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* income breakdown */}
            <Card>
              <Label>where the money came from — tap a slice to filter</Label>
              <div style={{ height: 220 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={stats.creditData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={82} paddingAngle={2}
                      onClick={(d) => setCatFilter(catFilter === d.name ? null : d.name)}>
                      {stats.creditData.map((e) => (
                        <Cell key={e.name} fill={creditCatColor(e.name)} stroke={P.bg}
                          opacity={catFilter && catFilter !== e.name ? 0.25 : 1} style={{ cursor: "pointer" }} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => fmt(v, true)}
                      contentStyle={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {stats.creditData.map((c) => (
                  <button key={c.name} className={`chip ${catFilter === c.name ? "on" : ""}`}
                    onClick={() => setCatFilter(catFilter === c.name ? null : c.name)}>
                    <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: creditCatColor(c.name), marginRight: 6 }} />
                    {c.name} · {fmt(c.value)}
                  </button>
                ))}
              </div>
            </Card>

            {/* balance trend */}
            {stats.balanceSeries.length > 1 && (
              <Card>
                <Label>balance over time</Label>
                <div style={{ height: 220 }}>
                  <ResponsiveContainer>
                    <LineChart data={stats.balanceSeries} margin={{ top: 16, right: 4, left: -14, bottom: 0 }}>
                      <CartesianGrid stroke={P.line} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="day" tick={{ fill: P.sub, fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis tick={{ fill: P.sub, fontSize: 10 }} tickFormatter={(v) => (v >= 1000 ? v / 1000 + "k" : v)} domain={["auto", "auto"]} />
                      <Tooltip formatter={(v) => fmt(v, true)}
                        contentStyle={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink }} />
                      <Line type="monotone" dataKey="balance" stroke={P.accent} strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}

            {/* repeat payments */}
            {stats.repeatPayments.length > 0 && (
              <Card>
                <Label>repeat payments — same merchant, charged more than once</Label>
                <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                  {stats.repeatPayments.map((m) => (
                    <div key={m.name + m.count + m.total} style={{ display: "grid", gridTemplateColumns: "minmax(90px,1fr) auto auto", gap: 10, alignItems: "center", fontSize: 13 }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {m.name} <span style={{ color: P.sub, fontSize: 11 }}>({m.category})</span>
                      </span>
                      <span style={{ color: P.sub, fontFamily: "'IBM Plex Mono', monospace" }}>×{m.count} · avg {fmt(m.avg)}</span>
                      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600 }}>{fmt(m.total)}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* transactions table */}
            <Card style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ padding: "14px 16px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", borderBottom: `1px solid ${P.line}` }}>
                <Label>all transactions ({visible.length})</Label>
                <div style={{ flex: 1 }} />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="search…"
                  style={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "6px 10px", fontSize: 13, width: 150 }} />
                <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}
                  style={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "6px 8px", fontSize: 13 }}>
                  <option value="all">all</option><option value="debit">debits</option><option value="credit">credits</option>
                </select>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
                  style={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "6px 8px", fontSize: 13 }}>
                  <option value="date-desc">newest first</option>
                  <option value="date-asc">oldest first</option>
                  <option value="amount-desc">amount ↓</option>
                  <option value="amount-asc">amount ↑</option>
                </select>
                {catFilter && <button className="chip on" onClick={() => setCatFilter(null)}>{catFilter} ✕</button>}
              </div>

              <div style={{ maxHeight: 460, overflowY: "auto" }}>
                {visible.map((t) => (
                  <div key={t.id} className="row" style={{ display: "grid", gridTemplateColumns: "58px 1fr auto", gap: 10, padding: "10px 16px", borderBottom: `1px solid ${P.line}`, alignItems: "center" }}>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, color: P.sub }}>{dfmt(t.date)}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.desc}</div>
                      <select value={t.category} onChange={(e) => setCategory(t.id, e.target.value)}
                        style={{ marginTop: 3, background: "transparent", border: "none", color: catColor(t.category), fontSize: 11, fontFamily: "'IBM Plex Mono', monospace", cursor: "pointer", padding: 0 }}>
                        {(t.type === "credit" ? CREDIT_CATS : CATS).map((c) => (
                          <option key={c.name} value={c.name} style={{ background: P.panel, color: P.ink }}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600, fontSize: 13, color: t.type === "credit" ? P.credit : P.debit, textAlign: "right" }}>
                      {t.type === "credit" ? "+" : "−"}{fmt(t.amount, true)}
                    </div>
                  </div>
                ))}
                {!visible.length && <div style={{ padding: 24, color: P.sub, textAlign: "center" }}>No transactions match — clear the search or filters above.</div>}
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
    </ThemeCtx.Provider>
  );
}