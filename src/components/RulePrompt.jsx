import { Card, useTheme } from "../theme.jsx";

export default function RulePrompt({ pending, onYes, onNo }) {
  const P = useTheme();
  if (!pending) return null;
  return (
    <div role="alert" style={{ position: "fixed", bottom: 20, left: 0, right: 0, display: "flex", justifyContent: "center", zIndex: 30, pointerEvents: "none", padding: "0 12px" }}>
      <Card style={{ borderColor: P.accent, pointerEvents: "auto", padding: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", maxWidth: 560, boxShadow: "0 8px 30px rgba(0,0,0,.35)" }}>
        <div style={{ fontSize: 13 }}>
          Always categorize <b>{pending.merchant}</b> as <b>{pending.category}</b>?
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="chip on" onClick={onYes}>Yes</button>
          <button className="chip" onClick={onNo}>Just this one</button>
        </div>
      </Card>
    </div>
  );
}
