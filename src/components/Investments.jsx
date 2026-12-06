import { Card, Label, MONO, useTheme } from "../theme.jsx";
import { catColor } from "../lib/categories.js";

export default function Investments({ invest, catFilter, setCatFilter, fmt }) {
  const P = useTheme();
  return (
    <Card style={{ borderLeft: `3px solid ${catColor("Investments")}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
        <Label>investments — mutual funds &amp; stock broker payments</Label>
        <button className={`chip ${catFilter === "Investments" ? "on" : ""}`}
          onClick={() => setCatFilter(catFilter === "Investments" ? null : "Investments")}>
          {catFilter === "Investments" ? "showing in table below ✓" : "view these in table ↓"}
        </button>
      </div>
      <div style={{ fontSize: 22, fontWeight: 700, marginTop: 8, fontFamily: MONO, color: catColor("Investments") }}>
        {fmt(invest.total)} <span style={{ fontSize: 13, color: P.sub, fontWeight: 400 }}>across {invest.count} payments</span>
      </div>
      <div style={{ display: "flex", gap: 16, marginTop: 10, flexWrap: "wrap" }}>
        {invest.byKind.map((k) => (
          <div key={k.name} style={{ fontSize: 13 }}>
            <span style={{ color: P.sub }}>{k.name}: </span>
            <span style={{ fontFamily: MONO, fontWeight: 600 }}>{fmt(k.value)}</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
        {invest.byName.map((m) => (
          <div key={m.name} style={{ display: "grid", gridTemplateColumns: "minmax(90px,1fr) 3fr auto", gap: 10, alignItems: "center", fontSize: 13 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {m.name} <span style={{ color: P.sub, fontSize: 11 }}>({m.kind})</span>
            </span>
            <div style={{ background: P.panel2, borderRadius: 6, height: 10, overflow: "hidden" }}>
              <div style={{ width: `${(m.total / invest.byName[0].total) * 100}%`, height: "100%", background: catColor("Investments") }} />
            </div>
            <span style={{ fontFamily: MONO, color: P.sub }}>{fmt(m.total)} <span style={{ opacity: 0.6 }}>×{m.count}</span></span>
          </div>
        ))}
      </div>
    </Card>
  );
}
