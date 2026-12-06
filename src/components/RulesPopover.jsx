import { Card, Label, MONO, useTheme } from "../theme.jsx";

export default function RulesPopover({ rules, onDelete, panelRef }) {
  const P = useTheme();
  return (
    <Card panelRef={panelRef} role="dialog" aria-label="Category rules" style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 20, width: 320, padding: 14 }}>
      <Label>remembered category rules</Label>
      {rules.length === 0 ? (
        <div style={{ marginTop: 8, fontSize: 13, color: P.sub }}>
          None yet. Change a transaction's category and choose “Always” to create one. Rules are stored only in this browser.
        </div>
      ) : (
        <>
          <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "grid", gap: 6, maxHeight: 260, overflowY: "auto" }}>
            {rules.map((r, i) => (
              <li key={r.type + r.match} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 13 }}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.match}</span>
                  <span style={{ fontFamily: MONO, fontSize: 11, color: P.sub }}>{r.type} → {r.category}</span>
                </span>
                <button className="chip" aria-label={`Delete rule for ${r.match}`} onClick={() => onDelete(i)}>delete</button>
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 8, fontSize: 11, color: P.sub }}>Deleting a rule doesn't change rows already categorized by it.</div>
        </>
      )}
    </Card>
  );
}
