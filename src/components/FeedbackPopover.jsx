import { useState } from "react";
import { Card, Label, useTheme } from "../theme.jsx";

export default function FeedbackPopover({ onClose, panelRef }) {
  const P = useTheme();
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [status, setStatus] = useState(""); // "" | "sending" | "sent" | "error"
  const [error, setError] = useState("");

  async function submit() {
    if (!msg.trim() || status === "sending") return;
    setStatus("sending"); setError("");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg, email, honeypot }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't send feedback.");
      setStatus("sent"); setMsg(""); setEmail("");
    } catch (e) {
      setStatus("error"); setError(e.message || "Couldn't send feedback.");
    }
  }

  const field = { marginTop: 8, width: "100%", background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "8px 10px", fontSize: 13 };
  return (
    <Card panelRef={panelRef} role="dialog" aria-label="Send feedback" style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 20, width: 280, padding: 14 }}>
      <Label>send feedback</Label>
      {status === "sent" ? (
        <div style={{ marginTop: 10, fontSize: 13 }}>
          <div style={{ color: P.credit, fontWeight: 600 }}>Thanks — sent!</div>
          <button className="chip" style={{ marginTop: 10 }} onClick={onClose}>close</button>
        </div>
      ) : (
        <>
          <textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Bug, idea, anything…" rows={4} maxLength={4000}
            style={{ ...field, fontFamily: "inherit", resize: "vertical" }} />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" style={field} />
          {/* honeypot — hidden from real users, bots tend to fill every field */}
          <input type="text" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true"
            style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }} />
          {status === "error" && <div style={{ color: P.debit, fontSize: 12, marginTop: 6 }}>{error}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button className="chip on" style={{ padding: "8px 18px" }} disabled={!msg.trim() || status === "sending"} onClick={submit}>
              {status === "sending" ? "sending…" : "send"}
            </button>
            <button className="chip" onClick={onClose}>cancel</button>
          </div>
        </>
      )}
    </Card>
  );
}
