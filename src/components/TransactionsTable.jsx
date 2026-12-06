import { memo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Card, Label, MONO, useTheme } from "../theme.jsx";
import { CATS, CREDIT_CATS, catColor } from "../lib/categories.js";

const ROW_H = 58;

// Memoized so scrolling only mounts the newly visible rows instead of re-rendering every rendered one.
const TxnRow = memo(function TxnRow({ t, start, P, fmt, dfmt, setCategory, mfmt }) {
  return (
    <div role="listitem" className="row"
      style={{ position: "absolute", top: 0, left: 0, width: "100%", height: ROW_H, transform: `translateY(${start}px)`, display: "grid", gridTemplateColumns: mfmt ? "62px 58px 1fr auto" : "58px 1fr auto", gap: 10, padding: "0 16px", borderBottom: `1px solid ${P.line}`, alignItems: "center" }}>
      {mfmt && <div style={{ fontFamily: MONO, fontSize: 11, color: P.accent }}>{mfmt(t.date)}</div>}
      <div style={{ fontFamily: MONO, fontSize: 12, color: P.sub }}>{dfmt(t.date)}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.desc}{t.reversedWith !== undefined && <span title={`Paired with row ${t.reversedWith} (${t.reversedBy})`} style={{ color: P.credit, marginLeft: 8, fontFamily: MONO, fontSize: 11 }}>{t.reversedBy === "pass-through" ? "passed through ✓" : "reversed ✓"}</span>}</div>
        <select value={t.category} aria-label={`Category for ${t.desc}`} onChange={(e) => setCategory(t.id, e.target.value)}
          style={{ marginTop: 3, background: "transparent", border: "none", color: catColor(t.category), fontSize: 11, fontFamily: MONO, cursor: "pointer", padding: 0, maxWidth: "100%" }}>
          {(t.type === "credit" ? CREDIT_CATS : CATS).map((c) => (
            <option key={c.name} value={c.name} style={{ background: P.panel, color: P.ink }}>{c.name}</option>
          ))}
        </select>
      </div>
      <div style={{ fontFamily: MONO, fontWeight: 600, fontSize: 13, color: t.type === "credit" ? P.credit : P.debit, textAlign: "right" }}>
        <span className="sr-only">{t.type} </span>{t.type === "credit" ? "+" : "−"}{fmt(t.amount, true)}
      </div>
    </div>
  );
});

export default function TransactionsTable({
  visible, search, setSearch, typeFilter, setTypeFilter, sortBy, setSortBy,
  catFilter, setCatFilter, setCategory, fmt, dfmt, title = "all transactions", hideControls = false, mfmt = null, onClear = null,
}) {
  const P = useTheme();
  const scrollRef = useRef(null);
  const virtualizer = useVirtualizer({
    count: visible.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_H,
    overscan: 8,
  });
  const ctl = { background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, fontSize: 13 };
  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ padding: "14px 16px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", borderBottom: `1px solid ${P.line}` }}>
        <Label>{title} ({visible.length})</Label>
        <div style={{ flex: 1 }} />
        {!hideControls && (
          <>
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
          </>
        )}
        {onClear && <button className="chip on" onClick={onClear}>clear filter ✕</button>}
        {catFilter && <button className="chip on" onClick={() => setCatFilter(null)}>{catFilter} ✕</button>}
      </div>

      <div ref={scrollRef} role="list" aria-label="Transactions" style={{ maxHeight: 460, overflowY: "auto" }}>
        <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
          {virtualizer.getVirtualItems().map((v) => {
            const t = visible[v.index];
            return <TxnRow key={t.id} t={t} start={v.start} P={P} fmt={fmt} dfmt={dfmt} setCategory={setCategory} mfmt={mfmt} />;
          })}
        </div>
        {!visible.length && <div style={{ padding: 24, color: P.sub, textAlign: "center" }}>No transactions match — clear the search or filters above.</div>}
      </div>
    </Card>
  );
}
