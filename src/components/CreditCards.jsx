import { useState } from "react";
import { Card, Label, MONO, useTheme } from "../theme.jsx";
import { catColor } from "../lib/categories.js";
import { normalizeMerchant } from "../lib/merchant.js";

const CREDIT_LABEL = { cred_reward: "CRED cashback / rewards", card_refund: "issuer refunds", card_loan: "loans on card" };

function Chip({ tone, children }) {
  const P = useTheme();
  const color = tone === "ok" ? P.credit : tone === "bad" ? P.debit : P.accent;
  return <span style={{ border: `1px solid ${color}`, color, borderRadius: 999, padding: "1px 8px", fontSize: 11, fontFamily: MONO }}>{children}</span>;
}

export default function CreditCards({ statements = [], analysis, fmt, mfmt, cardFilter, setCardFilter, setPrefs, onConfirm }) {
  const P = useTheme();
  const { cards, summary, classes } = analysis;
  const color = catColor("Credit Card Bill");
  const [editing, setEditing] = useState(null);
  const label = (k) => { const [y, m] = k.split("-").map(Number); return mfmt(new Date(y, m - 1, 1)); };
  const maxMonth = Math.max(1, ...cards.flatMap((c) => c.months.map((m) => m.total)));
  const low = [...[...classes.payments].filter(([, c]) => c.isCardPayment && c.confidence === "low").reduce((m, [t, c]) => { const k = normalizeMerchant(t.merchant); const g = m.get(k); if (g) g.n++; else m.set(k, { t, c, n: 1 }); return m; }, new Map()).values()];
  const credits = [...classes.credits].reduce((m, [t, c]) => { const e = m.get(c.kind) || { kind: c.kind, total: 0, count: 0 }; e.total += t.amount; e.count++; m.set(c.kind, e); return m; }, new Map());
  const lbl = { fontSize: 11, color: P.sub, fontFamily: MONO };

  return (
    <Card style={{ borderLeft: `3px solid ${color}` }}>
      <Label>credit cards — bill payments from this account</Label>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginTop: 8, fontFamily: MONO }}>
        <div><div style={lbl}>card bills paid</div><div style={{ fontSize: 22, fontWeight: 700, color }}>{fmt(summary.total)}</div></div>
        <div><div style={lbl}>cards</div><div style={{ fontSize: 22, fontWeight: 700 }}>{summary.cardCount}</div></div>
        <div><div style={lbl}>% of salary</div><div style={{ fontSize: 22, fontWeight: 700 }}>{summary.pctOfSalary === null ? "–" : summary.pctOfSalary.toFixed(0) + "%"}</div></div>
        <div><div style={lbl}>share of outflow</div><div style={{ fontSize: 22, fontWeight: 700 }}>{summary.shareOfOutflow.toFixed(0)}%</div></div>
      </div>
      <div style={{ fontSize: 11, color: P.sub, marginTop: 4 }}>
        Card bills pay for purchases made on the card, so they are kept out of spending by default to avoid counting the same money twice. Salary comes from the detected salary credits.
      </div>

      <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
        {cards.map((c) => {
          const on = cardFilter && cardFilter.id === c.id;
          const recent = c.months.slice(-12);
          const flags = c.flags;
          const clean = !flags.missingPayment && !flags.lateDrift && !flags.minDuePattern && !flags.bounced;
          return (
            <div key={c.id} style={{ borderTop: `1px solid ${P.line}`, paddingTop: 10 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                {editing === c.id ? (
                  <input autoFocus aria-label="Card name" defaultValue={c.name} style={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "4px 8px", fontSize: 13 }}
                    onBlur={(e) => { const v = e.target.value.trim(); setPrefs((p) => ({ ...p, names: { ...p.names, [c.id]: v || undefined } })); setEditing(null); }}
                    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setEditing(null); }} />
                ) : (
                  <button className={`chip ${on ? "on" : ""}`} aria-pressed={!!on} title="Show this card's payments in the table"
                    onClick={() => setCardFilter(on ? null : { id: c.id, name: c.name, set: new Set(c.payments) })}>{c.name} · {c.payments.length} payments</button>
                )}
                <button className="chip" onClick={() => setEditing(c.id)} aria-label={`Rename ${c.name}`}>rename</button>
                {cards.length > 1 && (
                  <select aria-label={`Merge ${c.name} into another card`} value="" style={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.sub, fontSize: 12, padding: "3px 6px" }}
                    onChange={(e) => e.target.value && setPrefs((p) => ({ ...p, merges: { ...p.merges, [c.id]: e.target.value } }))}>
                    <option value="">merge into…</option>
                    {cards.filter((o) => o.id !== c.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                )}
                {c.confidence === "low" && <Chip tone="warn">inferred</Chip>}
              </div>
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 8, alignItems: "flex-end" }}>
                <div role="img" aria-label={`${c.name} monthly payments`} style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 44 }}>
                  {recent.map((m) => (
                    <div key={m.key} title={`${label(m.key)}: ${m.status === "paid" ? fmt(m.total) : m.status}`} style={{ width: 16, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: 44 }}>
                      <div style={{ height: m.status === "paid" ? Math.max(3, (m.total / maxMonth) * 40) : 3, background: m.status === "paid" ? color : m.status === "missed" ? P.debit : P.line, borderRadius: 2 }} />
                    </div>
                  ))}
                </div>
                <div style={{ fontFamily: MONO, fontSize: 12 }}>
                  <div><span style={{ color: P.sub }}>average </span>{fmt(c.average)} / month</div>
                  <div><span style={{ color: P.sub }}>usual pay day </span>{c.usualDay}</div>
                  <div><span style={{ color: P.sub }}>largest </span>{fmt(c.max)}</div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {clean && <Chip tone="ok">✓ on time</Chip>}
                  {flags.lateDrift && <Chip tone="warn">⚠ late drift</Chip>}
                  {flags.missingPayment && <Chip tone="warn">⚠ missed {c.missedKeys.slice(-1).map(label)}</Chip>}
                  {flags.minDuePattern && <Chip tone="warn">⚠ min-due pattern</Chip>}
                  {flags.bounced && <Chip tone="bad">✗ bounced{c.bounces.length ? ` ${c.bounces.map((b) => label(b.key)).join(", ")}` : ""}</Chip>}
                  {c.multipleKeys.length > 0 && <Chip tone="info">2+ payments in {c.multipleKeys.map(label).join(", ")}</Chip>}
                  {flags.fromMultipleAccounts && <Chip tone="info">paid from {c.sources.length} accounts</Chip>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 8, fontSize: 11, color: P.sub }}>Cards are told apart by issuer and last four digits. Without digits, a card is guessed from the issuer, route and payment day; rename or merge cards if that guess is wrong.</div>

      {statements.length > 0 && (
        <div style={{ marginTop: 12, display: "grid", gap: 8, fontSize: 12 }}>
          <Label>card statements loaded — was the bill paid?</Label>
          {statements.map(({ s, match }) => {
            const name = `${s.issuer ? s.issuer.name : "Card"}${s.last4 ? " ••" + s.last4 : ""}`;
            const tone = match.status === "paid_full" ? "ok" : match.status === "partly_paid" ? "warn" : "bad";
            const word = match.status === "paid_full" ? "✓ paid in full" : match.status === "partly_paid" ? `⚠ partly paid${match.remaining !== null ? `, ${fmt(match.remaining)} remaining` : ""}` : "✗ no matching bank payment found";
            const matched = match.lines.filter((l) => l.txn).length;
            return (
              <div key={s.id} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ fontFamily: MONO }}>{name}</span>
                <span style={{ color: P.sub }}>{s.totalDue !== null ? `total due ${fmt(s.totalDue)}` : "total due not found"}{s.dueDate ? ` · due ${s.dueDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}` : ""} · {s.txns.length} transactions{match.lines.length ? ` · ${matched}/${match.lines.length} "payment received" lines matched to your bank` : ""}</span>
                <Chip tone={tone}>{word}</Chip>
              </div>
            );
          })}
        </div>
      )}

      {low.length > 0 && (
        <div style={{ marginTop: 12, display: "grid", gap: 6, fontSize: 12 }}>
          <Label>low confidence</Label>
          {low.slice(0, 6).map(({ t, n }) => (
            <div key={t.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ color: P.sub }}>{mfmt(t.date)} · {t.desc.slice(0, 50)} · {fmt(t.amount)}{n > 1 ? ` · ${n} payments` : ""}</span>
              <button className="chip on" onClick={() => onConfirm(t)}>Is this a card payment?</button>
            </div>
          ))}
        </div>
      )}

      {credits.size > 0 && (
        <div style={{ marginTop: 12, fontSize: 12 }}>
          <Label>card credits (not income)</Label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
            {[...credits.values()].map((c) => <span key={c.kind} className="chip" style={{ cursor: "default" }}>{CREDIT_LABEL[c.kind]}: {fmt(c.total)} ×{c.count}</span>)}
          </div>
        </div>
      )}
    </Card>
  );
}
