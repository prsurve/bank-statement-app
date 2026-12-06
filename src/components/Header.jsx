import { Card, Label, MONO, useTheme } from "../theme.jsx";
import FeedbackPopover from "./FeedbackPopover.jsx";
import ExportPopover from "./ExportPopover.jsx";
import RulesPopover from "./RulesPopover.jsx";
import { useState } from "react";
import { usePopover } from "./usePopover.js";

export default function Header({
  themeMode, onToggleTheme, aboutOpen, setAboutOpen, fbOpen, setFbOpen,
  rules, onDeleteRule, hasData, addMoreRef, onAddFiles, addCardRef, onAddCardFiles, onNewFile, exportOpen, setExportOpen,
  exportProps,
}) {
  const P = useTheme();
  const about = usePopover(aboutOpen, () => setAboutOpen(false));
  const feedback = usePopover(fbOpen, () => setFbOpen(false));
  const [rulesOpen, setRulesOpen] = useState(false);
  const rulesPop = usePopover(rulesOpen, () => setRulesOpen(false));
  const exporter = usePopover(exportOpen, () => setExportOpen(false));
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
        <div>
          <div style={{ fontFamily: MONO, fontSize: 12, color: P.accent, letterSpacing: "0.2em" }}>LEDGER LENS</div>
          <h1 style={{ margin: "4px 0 0", fontSize: 26, fontWeight: 700 }}>Statement report</h1>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", position: "relative", flexWrap: "wrap" }}>
          <div style={{ position: "relative" }}>
            <button ref={about.triggerRef} className="chip" aria-expanded={aboutOpen} aria-haspopup="dialog" onClick={() => { setAboutOpen((v) => !v); setFbOpen(false); }}>ℹ︎ about</button>
            {aboutOpen && (
              <Card panelRef={about.panelRef} role="dialog" aria-label="About Ledger Lens" style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 20, width: 300, padding: 14 }}>
                <Label>what this does</Label>
                <ul style={{ margin: "8px 0 0", padding: "0 0 0 18px", fontSize: 13, lineHeight: 1.6 }}>
                  <li>Parses CSV, Excel and PDF (incl. password-protected) bank statements from most banks, in most currencies</li>
                  <li>Auto-categorizes spending &amp; income, editable per row</li>
                  <li>Spending/income breakdowns, daily &amp; monthly activity, month-over-month, balance trend, top merchants, investments</li>
                  <li>“Compare months” tab (when the data spans 2+ months): designed for Indian statements, in ₹. Month, quarter and FY comparisons, UPI / SIP / NACH / utilities / rent insights, festive months and an old-regime tax organizer</li>
                  <li>Investments: SIPs (paid, missed, bounced, step-ups), broker deposits and payouts, IPOs, NPS, PPF, gold and more, detected for Indian brokers, fund houses and platforms</li>
                  <li>Credit cards: bill payments detected per card (issuer and last 4), kept out of spending by default, with missed / late / bounced / minimum-due flags; optional card statement import checks each bill was paid</li>
                  <li>Detects subscriptions and recurring charges, with estimated next charge and yearly cost</li>
                  <li>Optional monthly category budgets and remembered category rules (stored only in this browser)</li>
                  <li>Honest spending totals: transfers, investments &amp; card bills can be left out</li>
                  <li>Upload multiple statements at once — merged into one report</li>
                  <li>Export to CSV, Excel or PDF (with a summary page) — all rows or just the filtered ones</li>
                  <li>Light/dark theme, and everything runs locally in your browser</li>
                </ul>
                <div style={{ marginTop: 10, fontSize: 12, color: P.sub }}>🔒 Your statement data never leaves your browser — all parsing happens on your device and nothing is stored. The site does collect anonymous page-view analytics (Vercel Analytics); that never includes statement contents.</div>
                <button className="chip" style={{ marginTop: 10 }} onClick={() => setAboutOpen(false)}>close</button>
              </Card>
            )}
          </div>
          <button className="chip" title={themeMode === "light" ? "Switch to dark theme" : "Switch to light theme"} onClick={onToggleTheme}>
            {themeMode === "light" ? "☀︎ light" : "☾ dark"}
          </button>
          <button ref={rulesPop.triggerRef} className="chip" aria-expanded={rulesOpen} aria-haspopup="dialog" onClick={() => { setRulesOpen((v) => !v); setAboutOpen(false); setFbOpen(false); }}>rules{rules.length ? ` (${rules.length})` : ""}</button>
          {rulesOpen && <RulesPopover panelRef={rulesPop.panelRef} rules={rules} onDelete={onDeleteRule} />}
          <button ref={feedback.triggerRef} className="chip" aria-expanded={fbOpen} aria-haspopup="dialog" onClick={() => { setFbOpen((v) => !v); setAboutOpen(false); }}>💬 feedback</button>

          {fbOpen && <FeedbackPopover panelRef={feedback.panelRef} onClose={() => setFbOpen(false)} />}

          {hasData && (
            <div style={{ display: "flex", gap: 8, position: "relative" }}>
              <button className="chip" onClick={() => addMoreRef.current && addMoreRef.current.click()}>+ add statement</button>
              <input ref={addMoreRef} type="file" accept=".csv,.xls,.xlsx,.txt,.pdf" multiple style={{ display: "none" }}
                onChange={(e) => { const files = Array.from(e.target.files); e.target.value = ""; onAddFiles(files); }} />
              <button className="chip" onClick={() => addCardRef.current && addCardRef.current.click()}>+ add credit card statement</button>
              <input ref={addCardRef} type="file" accept=".csv,.xls,.xlsx,.txt,.pdf" multiple style={{ display: "none" }}
                onChange={(e) => { const files = Array.from(e.target.files); e.target.value = ""; onAddCardFiles(files); }} />
              <button ref={exporter.triggerRef} className="chip" aria-expanded={exportOpen} aria-haspopup="dialog" onClick={() => setExportOpen((v) => !v)}>↓ export</button>
              <button className="chip" onClick={onNewFile}>new file</button>
              {exportOpen && <ExportPopover panelRef={exporter.panelRef} {...exportProps} />}
            </div>
          )}
        </div>
      </div>
      <div style={{ color: P.sub, fontSize: 12, marginBottom: 20 }}>🔒 Runs 100% in your browser — nothing is ever uploaded or stored.</div>
    </>
  );
}
