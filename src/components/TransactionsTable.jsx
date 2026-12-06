import { Card, Label, MONO, useTheme } from "../theme.jsx";
import { CATS, CREDIT_CATS, catColor } from "../lib/categories.js";

export default function TransactionsTable({
  visible, search, setSearch, typeFilter, setTypeFilter, sortBy, setSortBy,
  catFilter, setCatFilter, setCategory, fmt, dfmt,
}) {
  const P = useTheme();
  const ctl = { background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, fontSize: 13 };
  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ padding: "14px 16px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", borderBottom: `1px solid ${P.line}` }}>
        <Label>all transactions ({visible.length})</Label>
        <div style={{ flex: 1 }} />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="search…" style={{ ...ctl, padding: "6px 10px", width: 150 }} />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ ...ctl, padding: "6px 8px" }}>
          <option value="all">all</option><option value="debit">debits</option><option value="credit">credits</option>
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ ...ctl, padding: "6px 8px" }}>
          <option value="date-desc">newest first</option>
          <option value="date-asc">oldest first</option>
          <option value="amount-desc">amount ↓</option>
          <option value="amount-asc">amount ↑</option>
        </select>
        {catFilter && <button className="chip on" onClick={() => setCatFilter(null)}>{catFilter} ✕</button>}
      </div>

      <div style={{ maxHeight: 460, overflowY: "auto" }}>
        {visible.map((t) => (
          <div key={t.id} className="row" style={{ display: "grid", gridTemplateColumns: "58px 1fr auto", gap: 10, padding: "10px 16px", borderBottom: `1px solid ${P.line}`, alignItems: "center" }}>
            <div style={{ fontFamily: MONO, fontSize: 12, color: P.sub }}>{dfmt(t.date)}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.desc}</div>
              <select value={t.category} onChange={(e) => setCategory(t.id, e.target.value)}
                style={{ marginTop: 3, background: "transparent", border: "none", color: catColor(t.category), fontSize: 11, fontFamily: MONO, cursor: "pointer", padding: 0 }}>
                {(t.type === "credit" ? CREDIT_CATS : CATS).map((c) => (
                  <option key={c.name} value={c.name} style={{ background: P.panel, color: P.ink }}>{c.name}</option>
                ))}
              </select>
            </div>
            <div style={{ fontFamily: MONO, fontWeight: 600, fontSize: 13, color: t.type === "credit" ? P.credit : P.debit, textAlign: "right" }}>
              {t.type === "credit" ? "+" : "−"}{fmt(t.amount, true)}
            </div>
          </div>
        ))}
        {!visible.length && <div style={{ padding: 24, color: P.sub, textAlign: "center" }}>No transactions match — clear the search or filters above.</div>}
      </div>
    </Card>
  );
}
