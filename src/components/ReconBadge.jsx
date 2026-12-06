import { Card, MONO, useTheme } from "../theme.jsx";

/* One line per uploaded file: "✓ Reconciled", "⚠ N rows / ₹X don't match", or why it could not be checked.
   Not dismissible: a mismatch must never be hidden. */
export default function ReconBadge({ reports, fmt }) {
  const P = useTheme();
  if (!reports || !reports.length) return null;
  const bad = reports.some((r) => r.status === "mismatch");
  return (
    <Card style={{ borderColor: bad ? P.accent : P.line, padding: "10px 14px" }} data-testid="recon-badge">
      {reports.map((r, i) => {
        const color = r.status === "ok" ? P.credit : r.status === "mismatch" ? P.accent : P.sub;
        const text = r.status === "ok" ? "✓ Reconciled" : r.status === "mismatch" ? `⚠ ${r.rows} row${r.rows === 1 ? "" : "s"} / ${fmt(r.amount, true)} don't match` : r.message;
        return (
          <div key={i} style={{ fontSize: 13, fontFamily: MONO, color, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <strong>{text}</strong>
            {reports.length > 1 && <span style={{ color: P.sub }}>{r.name}</span>}
            {r.status === "ok" && <span style={{ color: P.sub }}>rows, running balance and statement summary agree</span>}
            {r.status === "mismatch" && <span style={{ color: P.sub }}>{r.issues.map((x) => x.what).join(" · ")}. Some rows may be missing or misread; check against the original statement.</span>}
          </div>
        );
      })}
    </Card>
  );
}
