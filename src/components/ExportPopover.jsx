import { Card, Label } from "../theme.jsx";

export default function ExportPopover({ filtersActive, scope, setScope, visibleCount, totalCount, onExport, panelRef, monthsAvailable }) {
  return (
    <Card panelRef={panelRef} role="dialog" aria-label="Export transactions" style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 10, width: 240, padding: 14 }}>
      {filtersActive && (
        <div style={{ marginBottom: 10 }}>
          <Label>scope</Label>
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <button className={`chip ${scope === "filtered" ? "on" : ""}`} onClick={() => setScope("filtered")}>filtered ({visibleCount})</button>
            <button className={`chip ${scope === "all" ? "on" : ""}`} onClick={() => setScope("all")}>all ({totalCount})</button>
          </div>
        </div>
      )}
      <Label>format</Label>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
        <button className="chip" onClick={() => onExport("csv", scope)}>CSV</button>
        <button className="chip" onClick={() => onExport("excel", scope)}>Excel (.xlsx)</button>
        <button className="chip" onClick={() => onExport("pdf", scope)}>PDF</button>
      </div>
      {monthsAvailable && (
        <>
          <div style={{ marginTop: 10 }}><Label>categories × months</Label></div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
            <button className="chip" onClick={() => onExport("csv-months", "all")}>CSV (months as columns)</button>
            <button className="chip" onClick={() => onExport("excel-months", "all")}>Excel (months as columns)</button>
          </div>
        </>
      )}
    </Card>
  );
}
