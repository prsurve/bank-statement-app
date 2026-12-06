import { Card, Label, MONO, useTheme } from "../theme.jsx";

export default function SummaryCards({ stats, fmt, excludeNonSpend, setExcludeNonSpend }) {
  const P = useTheme();
  return (
    <>
      {/* money flow signature bar */}
      <Card>
        <Label>money flow</Label>
        <div style={{ display: "flex", height: 26, borderRadius: 8, overflow: "hidden", marginTop: 10, border: `1px solid ${P.line}` }}>
          <div style={{ width: `${(stats.grossCr / (stats.grossCr + stats.grossDr)) * 100}%`, background: P.credit, minWidth: 4 }} title="Money in" />
          <div style={{ flex: 1, background: P.debit }} title="Money out" />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 13, fontFamily: MONO }}>
          <span style={{ color: P.credit }}>▲ in {fmt(stats.grossCr)}</span>
          <span style={{ color: P.debit }}>▼ out {fmt(stats.grossDr)}</span>
        </div>
      </Card>

      {/* stat cards */}
      <div className="grid-cards">
        {[
          { l: "total credited", v: fmt(stats.totalCr), c: P.credit, s: excludeNonSpend && stats.returnsCr > 0 ? `${stats.crCount} txns · excl. ${fmt(stats.returnsCr)} investment returns` : `${stats.crCount} txns` },
          { l: "total debited", v: fmt(stats.totalDr), c: P.debit, s: excludeNonSpend ? `${stats.drCount} txns · excl. ${fmt(stats.excludedDr)} transfers, investments & card bills` : `${stats.drCount} txns` },
          { l: "net for period", v: (stats.net >= 0 ? "+" : "−") + fmt(Math.abs(stats.net)), c: stats.net >= 0 ? P.credit : P.debit, s: (stats.net >= 0 ? "you saved" : "spent over income") + (excludeNonSpend ? " (excl. transfers, investments & card bills)" : "") },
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
        Exclude transfers, investments &amp; card bills from spending
      </label>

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
