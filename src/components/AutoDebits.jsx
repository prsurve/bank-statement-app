import { Card, Label, MONO, useTheme } from "../theme.jsx";

export default function AutoDebits({ list, summary, fmt, dfmt }) {
  const P = useTheme();
  if (!list.length) return null;
  const th = { fontFamily: MONO, fontSize: 11, fontWeight: 400, color: P.sub, padding: "4px 8px", textAlign: "left" };
  const td = { padding: "5px 8px", fontSize: 12.5, verticalAlign: "top" };
  const range = (a, b) => (a.getTime() === b.getTime() ? dfmt(a) : `${dfmt(a)} → ${dfmt(b)}`);
  return (
    <Card>
      <Label>auto-debits: leaves your account without you acting</Label>
      <div style={{ fontSize: 12, color: P.sub, marginTop: 4, fontFamily: MONO }}>
        {summary.payees} payee{summary.payees === 1 ? "" : "s"} · {summary.debits} debit{summary.debits === 1 ? "" : "s"} · {fmt(summary.total)}
      </div>
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr><th style={th}>payee</th><th style={th}>type</th><th style={th}>via</th><th style={{ ...th, textAlign: "right" }}>debits</th><th style={{ ...th, textAlign: "right" }}>amount</th><th style={{ ...th, textAlign: "right" }}>total</th><th style={th}>when</th></tr>
          </thead>
          <tbody>
            {list.map((g) => (
              <tr key={g.key} style={{ borderTop: `1px solid ${P.line}` }}>
                <td style={td}>{g.name}</td>
                <td style={{ ...td, color: P.sub }}>{g.kind}</td>
                <td style={{ ...td, color: P.sub }}>{g.rail}</td>
                <td style={{ ...td, fontFamily: MONO, textAlign: "right" }}>{g.count}</td>
                <td style={{ ...td, fontFamily: MONO, textAlign: "right" }}>{g.amounts.length === 1 ? fmt(g.amounts[0]) : `${fmt(g.amounts[0])}–${fmt(g.amounts[g.amounts.length - 1])}`}</td>
                <td style={{ ...td, fontFamily: MONO, textAlign: "right" }}>{fmt(g.total)}</td>
                <td style={{ ...td, color: P.sub }}>{range(g.firstDate, g.lastDate)} · {g.cadence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
