import { Card, Label, MONO, useTheme } from "../theme.jsx";
import { catColor } from "../lib/categories.js";

export default function TopMerchants({ merchants, fmt }) {
  const P = useTheme();
  return (
    <Card>
      <Label>top places you paid</Label>
      <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
        {merchants.map((m) => (
          <div key={m.name} style={{ display: "grid", gridTemplateColumns: "minmax(90px,1fr) 3fr auto", gap: 10, alignItems: "center", fontSize: 13 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</span>
            <div style={{ background: P.panel2, borderRadius: 6, height: 10, overflow: "hidden" }}>
              <div style={{ width: `${(m.total / merchants[0].total) * 100}%`, height: "100%", background: catColor(m.category) }} />
            </div>
            <span style={{ fontFamily: MONO, color: P.sub }}>{fmt(m.total)} <span style={{ opacity: 0.6 }}>×{m.count}</span></span>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function RepeatPayments({ items, fmt }) {
  const P = useTheme();
  return (
    <Card>
      <Label>repeat payments — same merchant, charged more than once</Label>
      <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
        {items.map((m) => (
          <div key={m.name + m.count + m.total} style={{ display: "grid", gridTemplateColumns: "minmax(90px,1fr) auto auto", gap: 10, alignItems: "center", fontSize: 13 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {m.name} <span style={{ color: P.sub, fontSize: 11 }}>({m.category})</span>
            </span>
            <span style={{ color: P.sub, fontFamily: MONO }}>×{m.count} · avg {fmt(m.avg)}</span>
            <span style={{ fontFamily: MONO, fontWeight: 600 }}>{fmt(m.total)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
