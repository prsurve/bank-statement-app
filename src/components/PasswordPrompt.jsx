import { useState } from "react";
import { Card, useTheme } from "../theme.jsx";

export default function PasswordPrompt({ fileLabel, wrong, skippable, onSubmit, onSkip }) {
  const P = useTheme();
  const [pwd, setPwd] = useState("");
  return (
    <Card style={{ marginBottom: 14, borderColor: P.accent }}>
      <div style={{ fontWeight: 600 }}>🔒 {fileLabel} is password-protected</div>
      <div style={{ color: P.sub, fontSize: 13, marginTop: 4 }}>
        Enter the statement's PDF password — many banks set this to a combination of your name/account number and date of birth; check the email or app notification that sent you the statement. The password stays on your device.
      </div>
      {wrong && <div style={{ color: P.debit, fontSize: 13, marginTop: 6 }}>That password didn't work — double check it and try again.</div>}
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <input
          type="password"
          value={pwd}
          onChange={(e) => setPwd(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && pwd) onSubmit(pwd); }}
          placeholder="PDF password"
          autoFocus
          style={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "8px 12px", fontSize: 14, flex: 1, minWidth: 180 }}
        />
        <button className="chip on" style={{ padding: "8px 18px" }} onClick={() => pwd && onSubmit(pwd)}>unlock</button>
        {skippable && <button className="chip" onClick={onSkip}>skip this file</button>}
      </div>
    </Card>
  );
}
