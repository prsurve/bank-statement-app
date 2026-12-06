import { Card, Label, MONO, useTheme } from "../theme.jsx";
import { displayName } from "../lib/people-in.js";

export default function People({ ledger, split, fmt, hideNames, setHideNames }) {
  const P = useTheme();
  if (!ledger.length && !split.outTotal) return null;
  const th = { fontFamily: MONO, fontSize: 11, fontWeight: 400, color: P.sub, padding: "4px 8px", textAlign: "left" };
  const td = { padding: "5px 8px", fontSize: 12.5 };
  const num = { ...td, fontFamily: MONO, textAlign: "right" };
  const pct = (x) => `${Math.round(x * 100)}%`;
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <Label>UPI: people vs merchants</Label>
        <label style={{ fontSize: 12, color: P.sub, display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
          <input type="checkbox" checked={hideNames} onChange={(e) => setHideNames(e.target.checked)} /> hide names (for screenshots)
        </label>
      </div>
      {split.outTotal > 0 && (
        <>
          <div style={{ display: "flex", height: 18, borderRadius: 6, overflow: "hidden", marginTop: 10, border: `1px solid ${P.line}` }} role="img" aria-label="UPI money out: people versus merchants">
            <div style={{ width: pct(split.p2pShare), background: P.accent, minWidth: split.out.p2p.amount ? 4 : 0 }} title="To people" />
            <div style={{ flex: 1, background: P.debit }} title="To merchants" />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: 6, fontSize: 12.5, fontFamily: MONO }}>
            <span style={{ color: P.accent }}>to people {fmt(split.out.p2p.amount)} · {split.out.p2p.count} payments · {pct(split.p2pShare)}</span>
            <span style={{ color: P.debit }}>to merchants {fmt(split.out.p2m.amount + split.out.unnamed.amount)} · {split.out.p2m.count + split.out.unnamed.count} payments{split.out.unnamed.count ? ` (${split.out.unnamed.count} unnamed)` : ""}</span>
            <span style={{ color: P.credit }}>from people {fmt(split.in.p2p.amount)} · {split.in.p2p.count}</span>
          </div>
        </>
      )}
      {ledger.length > 0 && (
        <div style={{ overflowX: "auto", marginTop: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>person</th><th style={{ ...th, textAlign: "right" }}>sent</th><th style={{ ...th, textAlign: "right" }}>received</th><th style={{ ...th, textAlign: "right" }}>net</th><th style={th}>pattern</th></tr></thead>
            <tbody>
              {ledger.slice(0, 10).map((p, i) => (
                <tr key={p.key} style={{ borderTop: `1px solid ${P.line}` }}>
                  <td style={td}>{displayName(p, i + 1, hideNames)}</td>
                  <td style={{ ...num, color: p.sent ? P.debit : P.sub }}>{p.sent ? `${fmt(p.sent)} (${p.sentCount})` : "–"}</td>
                  <td style={{ ...num, color: p.received ? P.credit : P.sub }}>{p.received ? `${fmt(p.received)} (${p.receivedCount})` : "–"}</td>
                  <td style={num}>{p.net >= 0 ? "+" : "−"}{fmt(Math.abs(p.net))}</td>
                  <td style={{ ...td, color: P.sub }}>{[p.twoWay && "two-way", p.months >= 2 && `${p.months} months`, p.sentCount + p.receivedCount === 1 && "once"].filter(Boolean).join(" · ") || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ fontSize: 11, color: P.sub, marginTop: 6 }}>Read from UPI narrations only; people paid by NEFT or IMPS are not listed. One person can appear under different spellings; they are joined by bank branch and masked id.</div>
        </div>
      )}
    </Card>
  );
}
