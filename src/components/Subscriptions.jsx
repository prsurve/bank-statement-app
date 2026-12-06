import { Card, Label, MONO, useTheme } from "../theme.jsx";

export default function Subscriptions({ items, fmt, dateFmt }) {
  const P = useTheme();
  const total = items.reduce((s, x) => s + x.yearlyCost, 0);
  const cols = "minmax(120px,1.5fr) 70px 90px 100px 100px 100px";
  const head = { fontSize: 11, color: P.sub, fontFamily: MONO };
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
        <Label>subscriptions &amp; recurring charges</Label>
        <span style={{ fontFamily: MONO, fontSize: 13 }}>
          <span style={{ color: P.sub }}>≈ per year: </span><b>{fmt(total)}</b>
        </span>
      </div>
      <div style={{ overflowX: "auto", marginTop: 10 }}>
        <div style={{ minWidth: 640, display: "grid", gap: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: cols, gap: 10, ...head }}>
            <span>merchant</span><span>cadence</span><span style={{ textAlign: "right" }}>typical</span>
            <span>last charge</span><span>next (est.)</span><span style={{ textAlign: "right" }}>per year</span>
          </div>
          {items.map((s) => (
            <div key={s.key + s.cadence + s.typical} style={{ display: "grid", gridTemplateColumns: cols, gap: 10, alignItems: "center", fontSize: 13 }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {s.name} <span style={{ color: P.sub, fontSize: 11 }}>×{s.count}</span>
              </span>
              <span style={{ fontFamily: MONO, color: P.sub }}>{s.cadence}</span>
              <span style={{ fontFamily: MONO, textAlign: "right" }}>{fmt(s.typical, true)}</span>
              <span style={{ fontFamily: MONO, color: P.sub }}>{dateFmt(s.last)}</span>
              <span style={{ fontFamily: MONO, color: P.sub }}>{dateFmt(s.next)}</span>
              <span style={{ fontFamily: MONO, fontWeight: 600, textAlign: "right" }}>{fmt(s.yearlyCost)}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
