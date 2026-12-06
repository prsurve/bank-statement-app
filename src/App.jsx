import { useState, useMemo, useRef, useEffect, useDeferredValue } from "react";
import Papa from "papaparse";
import { DARK, LIGHT, ThemeCtx, Card, GlobalStyle, MONO } from "./theme.jsx";
import { buildTxns } from "./lib/parse.js";
import { parsePdf, extractPdfLines } from "./lib/pdf.js";
import { reconcile } from "./lib/reconcile.js";
import { applyReversals } from "./lib/reversals.js";
import { markOwnAccounts } from "./lib/own-accounts.js";
import ReconBadge from "./components/ReconBadge.jsx";
import { currencyByCode, defaultCurrency, mixedCurrencyWarning } from "./lib/currency.js";
import { downloadBlob } from "./lib/download.js";
import { dateKey } from "./lib/dates.js";
import { computeStats } from "./lib/stats.js";
import { sampleTxns } from "./lib/sample.js";
import { exportRows, exportPdf } from "./lib/export.js";
import { monthOverMonth } from "./lib/insights.js";
import { loadRules, saveRules, upsertRule, deleteRule, applyRules, ruleFor } from "./lib/rules.js";
import { loadBudgets, saveBudgets, budgetProgress } from "./lib/budgets.js";
import { readJSON, writeJSON } from "./lib/storage.js";
import { groupByMonth } from "./lib/compare-in.js";
import { analyzeInvestments } from "./lib/invest-in.js";
import { analyzeCards } from "./lib/cards-in.js";
import { analyzeSalary } from "./lib/compare-in.js";
import CreditCards from "./components/CreditCards.jsx";
import { parseCardStatementLines, statementToTxns, rowsToLines, matchStatement, mergeCardSpending, bankCardIdOf } from "./lib/card-statement-in.js";
import { normalizeMerchant } from "./lib/merchant.js";
import { matrixRows, matrixWorkbook, buildIndiaPdfData } from "./lib/compare-export.js";
import Header from "./components/Header.jsx";
import UploadZone from "./components/UploadZone.jsx";
import PasswordPrompt from "./components/PasswordPrompt.jsx";
import SummaryCards from "./components/SummaryCards.jsx";
import { SpendingPie, ActivityChart, IncomePie, BalanceChart } from "./components/Charts.jsx";
import TopMerchants, { RepeatPayments } from "./components/TopMerchants.jsx";
import Investments from "./components/Investments.jsx";
import AutoDebits from "./components/AutoDebits.jsx";
import People from "./components/People.jsx";
import { buildLedger, upiSplit } from "./lib/people-in.js";
import { detectAutoDebits, summarizeAutoDebits } from "./lib/autodebit-in.js";
import Subscriptions from "./components/Subscriptions.jsx";
import MonthOverMonth from "./components/MonthOverMonth.jsx";
import Budgets from "./components/Budgets.jsx";
import RulePrompt from "./components/RulePrompt.jsx";
import MonthCompare from "./components/MonthCompare.jsx";
import TransactionsTable from "./components/TransactionsTable.jsx";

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
  const [recon, setRecon] = useState([]); // one reconciliation report per uploaded statement
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [catFilter, setCatFilter] = useState(null);
  const [sortBy, setSortBy] = useState("date-desc");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportScope, setExportScope] = useState("filtered");
  const [aboutOpen, setAboutOpen] = useState(false);
  const [fbOpen, setFbOpen] = useState(false);
  const [pwdNeeded, setPwdNeeded] = useState(false);
  const [pwdWrong, setPwdWrong] = useState(false);
  const [currency, setCurrency] = useState(defaultCurrency());
  const addMoreRef = useRef(null);

  const [rules, setRules] = useState(() => loadRules());
  const [pendingRule, setPendingRule] = useState(null); // offered after a manual category change
  const [budgets, setBudgets] = useState(() => loadBudgets());
  const [platformFilter, setPlatformFilter] = useState(null); // { id, name } from the investments card
  const [view, setView] = useState("dashboard"); // "dashboard" | "compare"
  const [cmpSettings, setCmpSettings] = useState(() => ({ alignSalary: true, excludeCardBills: true, excludeInvestments: true, homeLoanPrincipal: 0, ...readJSON("ledgerlens-compare", {}) }));
  useEffect(() => { writeJSON("ledgerlens-compare", cmpSettings); }, [cmpSettings]);
  const [countCardBills, setCountCardBills] = useState(() => readJSON("ledgerlens-count-card-bills", false) === true);
  useEffect(() => { writeJSON("ledgerlens-count-card-bills", countCardBills); }, [countCardBills]);
  const [cardStatements, setCardStatements] = useState([]); // optional credit card statements (separate dataset)
  const [spendMode, setSpendMode] = useState(() => readJSON("ledgerlens-spend-mode", "bank")); // "bank" | "bank+card"
  useEffect(() => { writeJSON("ledgerlens-spend-mode", spendMode); }, [spendMode]);
  const addCardRef = useRef(null);
  const [cardFilter, setCardFilter] = useState(null); // { id, name } from the credit cards card
  const [cardPrefs, setCardPrefs] = useState(() => readJSON("ledgerlens-cards", { names: {}, merges: {} }));
  useEffect(() => { writeJSON("ledgerlens-cards", cardPrefs); }, [cardPrefs]);
  const [excludeNonSpend, setExcludeNonSpend] = useState(() => readJSON("ledgerlens-exclude-nonspend", true) !== false);
  useEffect(() => { writeJSON("ledgerlens-exclude-nonspend", excludeNonSpend); }, [excludeNonSpend]);

  const numFmt0 = useMemo(() => new Intl.NumberFormat(currency.locale, { maximumFractionDigits: 0 }), [currency]);
  const numFmt2 = useMemo(() => new Intl.NumberFormat(currency.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), [currency]);
  const fmt = (n, dec) => currency.symbol + (dec ? numFmt2.format(n) : numFmt0.format(n));
  const dfmt = useMemo(() => (d) => d.toLocaleDateString(currency.locale, { day: "2-digit", month: "short" }), [currency]);
  const mfmt = useMemo(() => (d) => d.toLocaleDateString(currency.locale, { month: "short", year: "2-digit" }), [currency]);
  const dateFmtFull = (d) => d.toLocaleDateString(currency.locale, { day: "2-digit", month: "short", year: "numeric" });
  const monthName = (key) => { const [y, m] = key.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString(currency.locale, { month: "long", year: "numeric" }); };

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
      reader.onload = async (e) => {
        try {
          const XLSX = await import("xlsx"); // lazy: only loaded when a spreadsheet is opened or exported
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
      setPwdNeeded(true); setPwdWrong(wrong); setPwdFileLabel(fileLabel); setPwdSkippable(skippable);
      pwdResolveRef.current = (val) => { setLoading(true); resolve(val); };
    });
  }

  async function parsePdfInteractive(file, fileLabel, skippable, parser = parsePdf) {
    const buf = await file.arrayBuffer();
    let password = "";
    let wrong = false;
    while (true) {
      let res;
      try {
        res = await parser(buf.slice(0), password); // pdf.js consumes the buffer, so always pass a fresh copy
      } catch {
        return { error: "Couldn't read this PDF. Try downloading the statement as CSV or Excel instead." };
      }
      if (res.needPassword) {
        wrong = !!res.wrong; // true when the previous attempt's password was rejected
        password = await waitForPassword(fileLabel, wrong, skippable);
        if (password === null) return { error: "Skipped (no password provided)." };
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
      const key = dateKey(t.date) + "|" + t.desc + "|" + t.amount + "|" + t.type + "|" + (t.balance ?? "");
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
    const seenCurrencies = appendMode && txns ? [currency] : [];
    const failed = [];
    const reports = appendMode && txns ? recon.slice() : [];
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
        reports.push({ name: file.name, ...reconcile(res.txns, res.summary) }); // always computed, always shown
        accumulated.push(...markOwnAccounts(applyRules(res.txns.map((x) => ({ ...x, source: file.name })), rules), res.holder)); // own-account moves leave spending and income // remembered rules run after the built-in categorizer, only on new rows
        if (res.txns.length) {
          const times = res.txns.map((t) => +t.date);
          fileRanges.push({ name: file.name, from: Math.min(...times), to: Math.max(...times) });
        }
        if (res.currency) seenCurrencies.push(res.currency);
      } catch {
        failed.push(`${file.name}: couldn't be read.`);
      }
    }

    setPwdNeeded(false);
    // Only worth deduping when genuinely combining multiple sources — a plain
    // single-file upload has no cross-file duplication risk, and some banks'
    // PDF narrations strip long reference numbers, which can make distinct
    // same-day/same-amount transactions look identical within one file alone.
    const isMerging = files.length > 1 || (appendMode && !!txns);
    const sorted = (isMerging ? dedupeExact(accumulated) : accumulated).sort((a, b) => a.date - b.date);
    sorted.forEach((t, idx) => { t.id = idx; });
    const deduped = applyReversals(sorted); // a debit and the credit that undid it (or passed it through) leave spending and income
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
    setRecon(reports);
    setCurrency(seenCurrencies[0] || defaultCurrency());
    setCatFilter(null); setPlatformFilter(null); setCardFilter(null); setSearch(""); setTypeFilter("all");
    const msgs = [];
    if (failed.length) msgs.push(`Some files had issues and were skipped: ${failed.join(" · ")}`);
    if (overlapNote) msgs.push(overlapNote);
    const mixed = mixedCurrencyWarning(seenCurrencies);
    if (mixed) msgs.push(mixed);
    setWarning(msgs.join(" "));
  }

  /* ----- optional credit card statements: parsed into their own dataset, tagged with the card ----- */
  async function addCardStatements(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setError(""); setLoading(true);
    const added = [], problems = [];
    let nextId = 100000 + cardStatements.reduce((s, c) => s + c.txns.length, 0);
    for (const file of files) {
      setFileName(file.name);
      const ext = file.name.split(".").pop().toLowerCase();
      try {
        let lines;
        if (ext === "pdf") {
          const res = await parsePdfInteractive(file, file.name, files.length > 1, extractPdfLines);
          if (res.error) { problems.push(`${file.name}: ${res.error}`); continue; }
          lines = res.lines;
        } else if (ext === "csv" || ext === "txt") lines = rowsToLines(await parseCsvFile(file));
        else if (ext === "xls" || ext === "xlsx") lines = rowsToLines(await parseExcelFile(file));
        else { problems.push(`${file.name}: unsupported file type.`); continue; }
        const parsed = parseCardStatementLines(lines);
        if (!parsed.txns.length && !parsed.paymentsReceived.length) { problems.push(`${file.name}: no transactions found. Card statements need rows like "12/09/2026 MERCHANT 450.00".`); continue; }
        const txs = statementToTxns(parsed, file.name, nextId);
        nextId += txs.length;
        added.push({ id: file.name + "|" + (parsed.statementDate ? +parsed.statementDate : nextId), fileName: file.name, ...parsed, txns: txs });
      } catch { problems.push(`${file.name}: couldn't be read.`); }
    }
    setPwdNeeded(false); setLoading(false);
    if (added.length) setCardStatements((prev) => [...prev, ...added]);
    setWarning(problems.length ? `Some card statements had issues: ${problems.join(" · ")}` : "");
  }

  /* ----- derived data ----- */
  const invest = useMemo(() => (txns ? analyzeInvestments(txns, { rules }) : null), [txns, rules]);
  const [hideNames, setHideNames] = useState(() => readJSON("ledgerlens-hide-names", false) === true);
  useEffect(() => { writeJSON("ledgerlens-hide-names", hideNames); }, [hideNames]);
  const ledger = useMemo(() => (txns ? buildLedger(txns) : []), [txns]);
  const split = useMemo(() => (txns ? upiSplit(txns) : null), [txns]);
  const autoDebits = useMemo(() => (txns ? detectAutoDebits(txns, invest ? invest.classes : undefined) : []), [txns, invest]);
  const salaryTotal = useMemo(() => (txns ? Object.values(analyzeSalary(txns).months).reduce((s, m) => s + m.salary, 0) : 0), [txns]);
  const cards = useMemo(() => (txns ? analyzeCards(txns, { rules, prefs: cardPrefs, salaryTotal }) : null), [txns, rules, cardPrefs, salaryTotal]);
  const bankCardId = useMemo(() => (cards ? bankCardIdOf(cards) : () => null), [cards]);
  const cardTxns = useMemo(() => cardStatements.flatMap((s) => s.txns), [cardStatements]);
  // "Bank + card spending (deduplicated)": card purchases counted, bank-side bills of loaded cards left out
  const spendTxns = useMemo(() => {
    if (!txns || spendMode !== "bank+card" || !cardTxns.length) return txns;
    return mergeCardSpending(txns, cardTxns, cardStatements.map((s) => (s.issuer ? s.issuer.id : "unknown") + ":" + (s.last4 || "?")), bankCardId);
  }, [txns, spendMode, cardTxns, cardStatements, bankCardId]);
  const stats = useMemo(() => computeStats(spendTxns, dfmt, { excludeNonSpend, countCardBills, mfmt }), [spendTxns, dfmt, mfmt, excludeNonSpend, countCardBills]);
  const mom = useMemo(() => (txns ? monthOverMonth(txns, { excludeNonSpend }) : null), [txns, excludeNonSpend]);
  const stmtResults = useMemo(() => cardStatements.map((s) => ({ s, match: matchStatement(s, cards ? cards.cards.flatMap((c) => c.payments) : [], bankCardId) })), [cardStatements, cards, bankCardId]);
  const monthCount = useMemo(() => (txns ? groupByMonth(txns).length : 0), [txns]);
  const showCompareTab = monthCount >= 2; // only when the data spans 2+ calendar months
  const activeView = showCompareTab ? view : "dashboard";
  const budgetInfo = useMemo(() => (txns ? budgetProgress(txns, budgets) : null), [txns, budgets]);

  const deferredSearch = useDeferredValue(search); // keeps typing responsive on very large statements
  const visible = useMemo(() => {
    if (!txns) return [];
    const q = deferredSearch.toLowerCase(); // lowercased once per pass, not once per row
    const list = txns.filter((t) => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;
      if (catFilter && t.category !== catFilter) return false;
      if (platformFilter && (invest?.classes.get(t)?.platform?.id !== platformFilter.id)) return false;
      if (cardFilter && !cardFilter.set.has(t)) return false;
      if (q && !(t.desc.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))) return false;
      return true;
    });
    const [k, dir] = sortBy.split("-");
    list.sort((a, b) => {
      const v = k === "date" ? a.date - b.date : a.amount - b.amount;
      return dir === "asc" ? v : -v;
    });
    return list;
  }, [txns, deferredSearch, typeFilter, catFilter, sortBy, platformFilter, invest, cardFilter]);

  function setCategory(id, cat) {
    const row = txns.find((t) => t.id === id);
    setTxns((prev) => prev.map((t) => (t.id === id ? { ...t, category: cat } : t)));
    if (!row || row.category === cat) return;
    const key = ruleFor(row);
    const existing = rules.find((r) => r.match === key.match && r.type === key.type);
    if (key.match && !(existing && existing.category === cat)) setPendingRule({ ...key, category: cat, merchant: row.merchant });
    else setPendingRule(null);
  }

  function confirmRule() {
    if (!pendingRule) return;
    const rule = { match: pendingRule.match, type: pendingRule.type, category: pendingRule.category };
    const next = upsertRule(rules, rule);
    setRules(next); saveRules(next);
    setTxns((prev) => applyRules(prev, [rule])); // all matching rows right away
    setPendingRule(null);
  }

  // "confirm" on a low-confidence investment: a Phase 5 rule, so it applies to every row from that merchant
  function confirmInvestment(txn) {
    const rule = { match: normalizeMerchant(txn.merchant), type: txn.type, category: txn.type === "credit" ? "Investment Returns" : "Investments" };
    const next = upsertRule(rules, rule);
    setRules(next); saveRules(next);
    setTxns((prev) => applyRules(prev, [rule]));
  }

  // "Is this a card payment?" on a low-confidence row: a Phase 5 rule for that payee
  function confirmCardPayment(txn) {
    const rule = { match: normalizeMerchant(txn.merchant), type: "debit", category: "Credit Card Bill" };
    const next = upsertRule(rules, rule);
    setRules(next); saveRules(next);
    setTxns((prev) => applyRules(prev, [rule]));
  }

  function markRent(p) {
    const rule = { match: p.key, type: "debit", category: "Rent & Housing" };
    const next = upsertRule(rules, rule);
    setRules(next); saveRules(next);
    setTxns((prev) => applyRules(prev, [rule]));
  }

  function removeRule(index) {
    const next = deleteRule(rules, index);
    setRules(next); saveRules(next);
  }

  function setBudget(category, raw) {
    const n = parseFloat(raw);
    setBudgets((prev) => {
      const next = { ...prev };
      if (Number.isFinite(n) && n > 0) next[category] = n; else delete next[category];
      saveBudgets(next);
      return next;
    });
  }

  async function doExport(format, requestedScope) {
    const scope = requestedScope === "filtered" && visible.length !== txns.length ? "filtered" : "all";
    const source = scope === "filtered" ? visible : txns;
    const suffix = scope === "filtered" ? "-filtered" : "";
    if (format === "csv") {
      downloadBlob(new Blob([Papa.unparse(exportRows(source, currency.locale))], { type: "text/csv" }), `categorized-statement${suffix}.csv`);
    } else if (format === "excel") {
      const XLSX = await import("xlsx");
      const ws = XLSX.utils.json_to_sheet(exportRows(source, currency.locale));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Transactions");
      XLSX.writeFile(wb, `categorized-statement${suffix}.xlsx`);
    } else if (format === "pdf") {
      const india = buildIndiaPdfData(source, cmpSettings); // null unless the rows span 2+ months
      await exportPdf(source, currency, { excludeNonSpend, filename: `categorized-statement${suffix}.pdf`, india });
    } else if (format === "csv-months") {
      downloadBlob(new Blob([Papa.unparse(matrixRows(txns, cmpSettings))], { type: "text/csv" }), "categories-by-month.csv");
    } else if (format === "excel-months") {
      const XLSX = await import("xlsx");
      XLSX.writeFile(matrixWorkbook(XLSX, txns, cmpSettings), "categories-by-month.xlsx");
    }
    setExportOpen(false);
  }

  /* ================= RENDER ================= */
  const filtersActive = !!(search || typeFilter !== "all" || catFilter || platformFilter || cardFilter);
  return (
    <ThemeCtx.Provider value={P}>
    <div style={{ minHeight: "100vh", background: P.bg, color: P.ink, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
      <GlobalStyle P={P} />

      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "28px 16px 60px" }}>
        <Header
          themeMode={themeMode} onToggleTheme={() => setThemeMode((m) => (m === "light" ? "dark" : "light"))}
          aboutOpen={aboutOpen} setAboutOpen={setAboutOpen} fbOpen={fbOpen} setFbOpen={setFbOpen}
          rules={rules} onDeleteRule={removeRule}
          hasData={!!txns} addMoreRef={addMoreRef} onAddFiles={(f) => processFiles(f, true)} addCardRef={addCardRef} onAddCardFiles={addCardStatements}
          onNewFile={() => { setCardStatements([]); setPlatformFilter(null); setCardFilter(null); setTxns(null); setRecon([]); setFileName(""); setError(""); setWarning(""); }}
          exportOpen={exportOpen} setExportOpen={setExportOpen}
          exportProps={{ filtersActive, scope: exportScope, setScope: setExportScope, visibleCount: visible.length, totalCount: txns ? txns.length : 0, onExport: doExport, monthsAvailable: showCompareTab }}
        />

        {/* password / loading / error overlays — always available, not just on the
            initial upload screen, since "add statement" can trigger them too */}
        {loading && <div style={{ marginBottom: 14, color: P.sub }}>Reading {fileName}…</div>}

        {pwdNeeded && !loading && (
          <PasswordPrompt fileLabel={pwdFileLabel} wrong={pwdWrong} skippable={pwdSkippable}
            onSubmit={(v) => pwdResolveRef.current && pwdResolveRef.current(v)}
            onSkip={() => pwdResolveRef.current && pwdResolveRef.current(null)} />
        )}

        {error && (
          <Card style={{ marginBottom: 14, borderColor: P.debit }}>
            <div style={{ color: P.debit, fontWeight: 600 }}>Couldn't process the file</div>
            <div style={{ color: P.sub, marginTop: 4, fontSize: 14 }}>{error}</div>
          </Card>
        )}

        {!txns && (
          <UploadZone onFiles={(f) => processFiles(f, false)}
            onSample={() => { setRecon([]); setTxns(applyRules(sampleTxns(), rules)); setCurrency(currencyByCode("INR")); setFileName(""); setCatFilter(null); setPlatformFilter(null); setCardFilter(null); setSearch(""); setTypeFilter("all"); }} />
        )}

        {txns && stats && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ color: P.sub, fontSize: 13, fontFamily: MONO }}>
              {fileName || "sample data"} · {stats.from.toLocaleDateString(currency.locale)} → {stats.to.toLocaleDateString(currency.locale)} · {stats.count} transactions
            </div>

            <ReconBadge reports={recon} fmt={fmt} />

            {warning && (
              <Card style={{ borderColor: P.accent, display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                <div style={{ fontSize: 13 }}>⚠ {warning}</div>
                <button className="chip" onClick={() => setWarning("")}>dismiss</button>
              </Card>
            )}

            {showCompareTab && (
              <div role="tablist" aria-label="Report view" style={{ display: "flex", gap: 8 }}>
                {[["dashboard", "Dashboard"], ["compare", "Compare months"]].map(([id, label]) => (
                  <button key={id} role="tab" aria-selected={activeView === id} className={`chip ${activeView === id ? "on" : ""}`} onClick={() => setView(id)}>{label}</button>
                ))}
              </div>
            )}

            {activeView === "compare" ? (
              <MonthCompare txns={txns} invest={invest} cards={cards} settings={cmpSettings} setSettings={setCmpSettings} onMarkRent={markRent} setCategory={setCategory} dfmt={dfmt} />
            ) : (
            <>
            <SummaryCards stats={stats} fmt={fmt} excludeNonSpend={excludeNonSpend} setExcludeNonSpend={setExcludeNonSpend} countCardBills={countCardBills} setCountCardBills={setCountCardBills} cardStatementsLoaded={cardStatements.length > 0} spendMode={spendMode} setSpendMode={setSpendMode} />
            {cards && (cards.cards.length > 0 || stmtResults.length > 0) && <CreditCards statements={stmtResults} analysis={cards} fmt={fmt} mfmt={mfmt} cardFilter={cardFilter} setCardFilter={setCardFilter} setPrefs={setCardPrefs} onConfirm={confirmCardPayment} />}

            <div className="grid-main">
              <SpendingPie data={stats.catData} catFilter={catFilter} setCatFilter={setCatFilter} fmt={fmt} />
              <ActivityChart dayData={stats.dayData} monthData={stats.monthData} rangeDays={Math.round((stats.to - stats.from) / 86400000)} fmt={fmt} />
            </div>

            {(mom || budgetInfo) && (
              <div className="grid-main">
                {mom ? <MonthOverMonth data={mom} monthName={monthName} fmt={fmt} /> : <div />}
                <Budgets progress={budgetInfo} budgets={budgets} setBudget={setBudget} fmt={fmt}
                  monthLabel={budgetInfo ? monthName(budgetInfo.monthKey) : ""} />
              </div>
            )}

            <TopMerchants merchants={stats.topMerch} fmt={fmt} />
            {stats.subscriptions.length > 0
              ? <Subscriptions items={stats.subscriptions} fmt={fmt} dateFmt={dateFmtFull} />
              : stats.repeatPayments.length > 0 && <RepeatPayments items={stats.repeatPayments} fmt={fmt} />}
            {split && (ledger.length > 0 || split.outTotal > 0) && <People ledger={ledger} split={split} fmt={fmt} hideNames={hideNames} setHideNames={setHideNames} />}
            {autoDebits.length > 0 && <AutoDebits list={autoDebits} summary={summarizeAutoDebits(autoDebits)} fmt={fmt} dfmt={dfmt} />}
            {invest && invest.classes.size > 0 && <Investments analysis={invest} fmt={fmt} mfmt={mfmt} platformFilter={platformFilter} setPlatformFilter={setPlatformFilter} onConfirm={confirmInvestment} />}
            <IncomePie data={stats.creditData} catFilter={catFilter} setCatFilter={setCatFilter} fmt={fmt} />
            {stats.balanceSeries.length > 1 && <BalanceChart data={stats.balanceSeries} fmt={fmt} />}

            <TransactionsTable visible={visible} search={search} setSearch={setSearch} typeFilter={typeFilter} setTypeFilter={setTypeFilter}
              sortBy={sortBy} setSortBy={setSortBy} catFilter={catFilter} setCatFilter={setCatFilter} setCategory={setCategory} fmt={fmt} dfmt={dfmt}
              title={cardFilter ? `${cardFilter.name} payments` : platformFilter ? `${platformFilter.name} transactions` : "all transactions"} onClear={cardFilter ? () => setCardFilter(null) : platformFilter ? () => setPlatformFilter(null) : null} />
            </>
            )}
          </div>
        )}
      </div>
      <RulePrompt pending={pendingRule} onYes={confirmRule} onNo={() => setPendingRule(null)} />
    </div>
    </ThemeCtx.Provider>
  );
}
