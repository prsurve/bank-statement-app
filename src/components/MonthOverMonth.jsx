import { Card, Label, MONO, useTheme } from "../theme.jsx";

export default function MonthOverMonth({ data, monthName, fmt }) {
  const P = useTheme();
  const change = (pct) => {
    if (pct === null) return { text: "new", color: P.sub };
    if (Math.abs(pct) < 0.05) return { text: "no change", color: P.sub };
    // spending up = red, down = green; arrows keep it readable without colour
    return pct > 0 ? { text: `▲ ${pct.toFixed(0)}%`, color: P.debit } : { text: `▼ ${Math.abs(pct).toFixed(0)}%`, color: P.credit };
  };
  const total = change(data.totalPct);
  return (
    <Card>
      <Label>month over month — {monthName(data.current)} vs {monthName(data.previous)}{data.previousPartial ? " (partial)" : ""}</Label>
      <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", alignItems: "baseline", fontFamily: MONO }}>
        <span style={{ fontSize: 20, fontWeight: 700 }}>{fmt(data.totalCurrent)}</span>
        <span style={{ fontSize: 13, color: total.color }}>{total.text} <span style={{ color: P.sub }}>vs {fmt(data.totalPrevious)}</span></span>
      </div>
      <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
        {data.rows.map((r) => {
          const c = change(r.pct);
          return (
            <div key={r.category} style={{ display: "grid", gridTemplateColumns: "minmax(100px,1fr) auto auto", gap: 10, alignItems: "center", fontSize: 13 }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.category}</span>
              <span style={{ fontFamily: MONO, color: P.sub }}>{fmt(r.previous)} → {fmt(r.current)}</span>
              <span style={{ fontFamily: MONO, color: c.color, minWidth: 70, textAlign: "right" }}>{c.text}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
