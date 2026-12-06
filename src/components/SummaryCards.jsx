import { Card, Label, MONO, useTheme } from "../theme.jsx";
import { catColor } from "../lib/categories.js";

export default function SummaryCards({ stats, fmt, excludeNonSpend, setExcludeNonSpend, countCardBills, setCountCardBills, cardStatementsLoaded, spendMode, setSpendMode }) {
  const P = useTheme();
  const cardColor = catColor("Credit Card Bill");
  const parts = [excludeNonSpend && "transfers, investments & foreign remittances", !countCardBills && stats.cardBills > 0 && "card bills"].filter(Boolean).join(", ");
  const exclNote = stats.excludedDr > 0 && parts ? ` · excl. ${fmt(stats.excludedDr)} (${parts})` : "";
  const total = stats.grossCr + stats.grossDr;
  return (
    <>
      {/* money flow signature bar */}
      <Card>
        <Label>money flow</Label>
        <div style={{ display: "flex", height: 26, borderRadius: 8, overflow: "hidden", marginTop: 10, border: `1px solid ${P.line}` }}>
          <div style={{ width: `${(stats.grossCr / total) * 100}%`, background: P.credit, minWidth: 4 }} title="Money in" />
          <div style={{ width: `${(stats.directDr / total) * 100}%`, background: P.debit }} title="Direct spending" />
          {stats.cardBills > 0 && <div style={{ width: `${(stats.cardBills / total) * 100}%`, background: cardColor, minWidth: 4 }} title="Credit card bills" />}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 13, fontFamily: MONO }}>
          <span style={{ color: P.credit }}>▲ in {fmt(stats.grossCr)}</span>
          <span>
            <span style={{ color: P.debit }}>▼ spending {fmt(stats.directDr)}</span>
            {stats.cardBills > 0 && <span style={{ color: cardColor }}> · ▣ card bills {fmt(stats.cardBills)}</span>}
          </span>
        </div>
        {stats.moved && stats.moved.out + stats.moved.in > 0 && (
          <div style={{ marginTop: 6, fontSize: 12, fontFamily: MONO, color: P.sub }}>
            ⇄ moved between your accounts/wallets: out {fmt(stats.moved.out)} · in {fmt(stats.moved.in)} (not counted as spending or income)
          </div>
        )}
      </Card>

      {/* stat cards */}
      <div className="grid-cards">
        {[
          { l: "total credited", v: fmt(stats.totalCr), c: P.credit, s: excludeNonSpend && stats.returnsCr + stats.cardCr > 0 ? `${stats.crCount} txns · excl. ${fmt(stats.returnsCr + stats.cardCr)} investment returns & card credits` : `${stats.crCount} txns` },
          { l: "total debited", v: fmt(stats.totalDr), c: P.debit, s: `${stats.drCount} txns${exclNote}` },
          { l: "net for period", v: (stats.net >= 0 ? "+" : "−") + fmt(Math.abs(stats.net)), c: stats.net >= 0 ? P.credit : P.debit, s: (stats.net >= 0 ? "you saved" : "spent over income") + (parts ? ` (excl. ${parts})` : "") },
          { l: "avg daily spend", v: fmt(Math.round(stats.avgDaily)), c: P.ink, s: "on active days" },
        ].map((k) => (
          <Card key={k.l}>
            <Label>{k.l}</Label>
            <div style={{ fontSize: 22, fontWeight: 700, color: k.c, marginTop: 6, fontFamily: MONO }}>{k.v}</div>
            <div style={{ color: P.sub, fontSize: 12, marginTop: 2 }}>{k.s}</div>
          </Card>
        ))}
      </div>

      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: P.sub, cursor: "pointer", fontFamily: MONO }}>
        <input type="checkbox" checked={excludeNonSpend} onChange={(e) => setExcludeNonSpend(e.target.checked)} />
        Exclude transfers &amp; investments from spending
      </label>
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: P.sub, cursor: "pointer", fontFamily: MONO }}>
        <input type="checkbox" checked={countCardBills} onChange={(e) => setCountCardBills(e.target.checked)} />
        Count card bills as spending (off: they pay for purchases counted elsewhere, so they are shown separately)
      </label>

      {cardStatementsLoaded && (
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: P.sub, cursor: "pointer", fontFamily: MONO }}>
          <input type="checkbox" checked={spendMode === "bank+card"} onChange={(e) => setSpendMode(e.target.checked ? "bank+card" : "bank")} />
          Bank + card spending (deduplicated): count card purchases from the loaded card statements, leave those cards' bills out
        </label>
      )}

      {stats.biggest && (
        <Card style={{ borderLeft: `3px solid ${P.accent}` }}>
          <Label>biggest single debit</Label>
          <div style={{ marginTop: 6, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 14 }}>{stats.biggest.desc.slice(0, 70)}</span>
            <span style={{ fontFamily: MONO, fontWeight: 700, color: P.debit }}>{fmt(stats.biggest.amount, true)}</span>
          </div>
        </Card>
      )}
    </>
  );
}
