import { useState } from "react";
import { Card, Label, MONO, useTheme } from "../theme.jsx";
import { CATS } from "../lib/categories.js";

const BUDGET_CATS = CATS.filter((c) => !["Transfers", "Credit Card Bill", "Reversed", "Moved between your accounts/wallets", "Foreign remittance (LRS)", "TCS (claimable)"].includes(c.name));

export default function Budgets({ progress, budgets, setBudget, monthLabel, fmt }) {
  const P = useTheme();
  const [editing, setEditing] = useState(false);
  const colorFor = { ok: P.credit, warn: P.accent, over: P.debit };
  const word = { ok: "on track", warn: "close to limit", over: "over budget" };
  const hasAny = Object.keys(budgets).length > 0;
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
        <Label>budgets — {monthLabel}</Label>
        <button className={`chip ${editing ? "on" : ""}`} aria-pressed={editing} onClick={() => setEditing((v) => !v)}>
          {editing ? "done" : hasAny ? "edit budgets" : "set budgets"}
        </button>
      </div>

      {editing && (
        <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 8 }}>
          {BUDGET_CATS.map((c) => (
            <label key={c.name} style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 12, color: P.sub }}>
              <span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: c.color, marginRight: 6 }} />{c.name}</span>
              <input type="number" min="0" inputMode="decimal" placeholder="monthly budget"
                value={budgets[c.name] ?? ""} onChange={(e) => setBudget(c.name, e.target.value)}
                style={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "6px 8px", fontSize: 13, fontFamily: MONO }} />
            </label>
          ))}
        </div>
      )}

      {!hasAny && !editing && (
        <div style={{ marginTop: 10, fontSize: 13, color: P.sub }}>
          Set an optional monthly budget per category to track the latest month. Budgets are stored only in this browser.
        </div>
      )}

      {hasAny && (
        <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
          {progress.rows.map((r) => (
            <div key={r.category} style={{ fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <span>{r.category}</span>
                <span style={{ fontFamily: MONO, color: P.sub }}>
                  {fmt(r.spent)} of {fmt(r.budget)} · <span style={{ color: colorFor[r.level], fontWeight: 600 }}>{Math.round(r.pct)}% {word[r.level]}</span>
                </span>
              </div>
              <div role="progressbar" aria-label={`${r.category} budget used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(r.pct))}
                style={{ background: P.panel2, borderRadius: 6, height: 10, overflow: "hidden", marginTop: 4 }}>
                <div style={{ width: `${Math.min(100, r.pct)}%`, height: "100%", background: colorFor[r.level] }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
