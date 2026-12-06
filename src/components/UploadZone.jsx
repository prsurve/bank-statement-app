import { useRef, useState } from "react";
import { useTheme } from "../theme.jsx";

export default function UploadZone({ onFiles, onSample }) {
  const P = useTheme();
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const open = () => inputRef.current && inputRef.current.click();
  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(e.dataTransfer.files); }}
        onClick={open}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } }}
        role="button"
        tabIndex={0}
        aria-label="Choose bank statement files to upload, or drop them here"
        style={{
          border: `2px dashed ${drag ? P.accent : P.line}`, borderRadius: 18, padding: "56px 24px",
          textAlign: "center", cursor: "pointer", background: drag ? P.panel2 : P.panel, transition: "all .15s",
        }}
      >
        <div style={{ fontSize: 40 }}>🏦</div>
        <div style={{ fontSize: 18, fontWeight: 600, marginTop: 8 }}>Drop your bank statement(s) here</div>
        <div style={{ color: P.sub, marginTop: 6, fontSize: 14 }}>
          Supports <b style={{ color: P.ink }}>PDF</b> (including password-protected ones), <b style={{ color: P.ink }}>CSV</b> and{" "}
          <b style={{ color: P.ink }}>Excel</b> (.xls / .xlsx) statements from most banks, in most currencies.<br />
          You can select multiple files at once — they'll be merged into one report.<br />
          Everything runs in your browser; nothing is uploaded, and your statement and password never leave your device.
        </div>
        <div style={{ marginTop: 16 }}>
          <span className="chip on" aria-hidden="true">choose file(s)</span>
        </div>
        <input ref={inputRef} type="file" accept=".csv,.xls,.xlsx,.txt,.pdf" multiple style={{ display: "none" }}
          onChange={(e) => { const files = Array.from(e.target.files); e.target.value = ""; onFiles(files); }} />
      </div>

      <div style={{ textAlign: "center", marginTop: 22, color: P.sub, fontSize: 13 }}>
        No file handy?{" "}
        <button className="chip" onClick={onSample}>try with sample data</button>
      </div>
    </div>
  );
}
