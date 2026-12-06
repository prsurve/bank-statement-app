import { Card, Label, MONO, useTheme } from "../theme.jsx";
import { catColor } from "../lib/categories.js";
import { groupSchedule } from "../lib/invest-in.js";
import { normalizeMerchant } from "../lib/merchant.js";

const TYPE_LABEL = {
  sip: "SIP", lumpsum_mf: "Lumpsum MF", broker_deposit: "Broker deposits", ipo: "IPO applications", nps: "NPS", ppf_ssy: "PPF / SSY", gold: "Gold",
  broker_mandate: "Broker mandates (possible SIP)", fd_rd: "FD / RD", bonds: "Bonds", p2p: "P2P lending", us_stocks: "US stocks", other: "Other",
  mf_redemption: "MF redemptions", broker_withdrawal: "Broker withdrawals", dividend: "Dividends", ipo_refund: "IPO refunds", interest: "Interest", maturity: "Maturities",
};
const KIND_LABEL = { broker: "broker", mf_platform: "MF platform", intermediary: "intermediary", amc: "fund house", other_investment: "other" };
const SYMBOL = { paid: ["✓", "paid"], missed: ["✗", "missed"], bounced: ["⚠", "bounced"], pending: ["·", "not due yet"] };

export default function Investments({ analysis, fmt, platformFilter, setPlatformFilter, onConfirm, mfmt }) {
  const P = useTheme();
  const { summary, schedule } = analysis;
  const accent = catColor("Investments");
  const grouped = groupSchedule(schedule);
  const monthKeys = [...new Set(schedule.flatMap((s) => s.months.map((m) => m.key)))].sort();
  const label = (k) => { const [y, m] = k.split("-").map(Number); return mfmt(new Date(y, m - 1, 1)); };
  const sipTotals = monthKeys.map((k) => grouped.reduce((s, g) => s + (g.months.find((m) => m.key === k)?.status === "paid" ? g.months.find((m) => m.key === k).amount : 0), 0));
  // one chip per merchant: confirming creates a rule that covers all of its rows
  const lowGroups = [...summary.low.reduce((m, x) => { const k = x.txn.type + "|" + normalizeMerchant(x.txn.merchant); const g = m.get(k); if (g) g.n++; else m.set(k, { ...x, n: 1 }); return m; }, new Map()).values()];
  const mandateGroups = [...summary.mandates.reduce((m, x) => { const k = normalizeMerchant(x.txn.merchant); const g = m.get(k); if (g) g.n++; else m.set(k, { ...x, n: 1 }); return m; }, new Map()).values()];
  const outTypes = summary.byType.filter((t) => t.direction === "out").sort((a, b) => b.total - a.total);
  const inTypes = summary.byType.filter((t) => t.direction === "in").sort((a, b) => b.total - a.total);
  const num = { fontFamily: MONO, textAlign: "right" };
  const th = { fontFamily: MONO, fontSize: 11, fontWeight: 400, color: P.sub, padding: "4px 8px" };

  return (
    <Card style={{ borderLeft: `3px solid ${accent}` }}>
      <Label>investments — SIPs, brokers, IPOs, NPS, gold and more</Label>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginTop: 8, fontFamily: MONO }}>
        <div><div style={{ fontSize: 11, color: P.sub }}>invested (out)</div><div style={{ fontSize: 22, fontWeight: 700, color: accent }}>{fmt(summary.invested)}</div></div>
        <div><div style={{ fontSize: 11, color: P.sub }}>returned (in)</div><div style={{ fontSize: 22, fontWeight: 700 }}>{fmt(summary.returned)}</div></div>
        <div><div style={{ fontSize: 11, color: P.sub }}>net invested</div><div style={{ fontSize: 22, fontWeight: 700 }}>{fmt(summary.net)}</div></div>
      </div>
      <div style={{ fontSize: 11, color: P.sub, marginTop: 4 }}>Failed (bounced) debits and their return charges are left out. Returned money (redemptions, payouts, dividends, refunds) is shown here, not counted as income.</div>

      {summary.perMonth.length > 1 && (
        <div style={{ overflowX: "auto", marginTop: 10 }}>
          <table style={{ borderCollapse: "collapse", fontSize: 12, minWidth: 360 }}>
            <thead><tr><th scope="col" style={{ ...th, textAlign: "left" }}>month</th><th scope="col" style={{ ...th, textAlign: "right" }}>out</th><th scope="col" style={{ ...th, textAlign: "right" }}>in</th><th scope="col" style={{ ...th, textAlign: "right" }}>net</th></tr></thead>
            <tbody>
              {summary.perMonth.map((m) => (
                <tr key={m.key} style={{ borderTop: `1px solid ${P.line}` }}>
                  <th scope="row" style={{ ...th, textAlign: "left", color: P.ink }}>{label(m.key)}</th>
                  <td style={{ ...num, padding: "4px 8px" }}>{fmt(m.out)}</td><td style={{ ...num, padding: "4px 8px" }}>{fmt(m.in)}</td><td style={{ ...num, padding: "4px 8px", fontWeight: 600 }}>{fmt(m.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ marginTop: 14 }}><Label>by type</Label></div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
        {outTypes.map((t) => (
          <span key={t.type} className="chip" style={{ cursor: "default" }}>{TYPE_LABEL[t.type] || t.type}: {fmt(t.total)} ×{t.count}</span>
        ))}
        {inTypes.map((t) => (
          <span key={"in" + t.type} className="chip" style={{ cursor: "default", borderStyle: "dashed" }}>in · {TYPE_LABEL[t.type] || t.type}: {fmt(t.total)} ×{t.count}</span>
        ))}
      </div>

      <div style={{ marginTop: 14 }}><Label>by platform — click to filter the transactions below</Label></div>
      <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
        {summary.platforms.map((p) => {
          const on = platformFilter && platformFilter.id === p.id;
          return (
            <button key={p.id} className={`chip ${on ? "on" : ""}`} aria-pressed={!!on} onClick={() => setPlatformFilter(on ? null : { id: p.id, name: p.name })}
              style={{ display: "grid", gridTemplateColumns: "minmax(120px,1.4fr) 90px repeat(3, minmax(70px,1fr)) 40px", gap: 8, textAlign: "left", borderRadius: 8, padding: "6px 10px" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
              <span style={{ opacity: 0.7 }}>{KIND_LABEL[p.kind] || p.kind}</span>
              <span style={num}>out {fmt(p.out)}</span><span style={num}>in {fmt(p.in)}</span><span style={num}>net {fmt(p.net)}</span><span style={num}>×{p.count}</span>
            </button>
          );
        })}
      </div>

      {grouped.length > 0 && (
        <>
          <div style={{ marginTop: 14 }}><Label>SIP calendar</Label></div>
          <div style={{ overflowX: "auto", marginTop: 6 }}>
            <table style={{ borderCollapse: "collapse", fontSize: 12, minWidth: 420 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ ...th, textAlign: "left" }}>SIP</th>
                  {monthKeys.map((k) => <th key={k} scope="col" style={{ ...th, textAlign: "center" }}>{label(k)}</th>)}
                  <th scope="col" style={{ ...th, textAlign: "right" }}>next expected</th>
                </tr>
              </thead>
              <tbody>
                {grouped.map((g) => (
                  <tr key={g.id} style={{ borderTop: `1px solid ${P.line}` }}>
                    <th scope="row" style={{ textAlign: "left", fontWeight: 400, padding: "5px 8px" }}>
                      {g.platform.name} <span style={{ fontFamily: MONO, color: P.sub }}>{fmt(g.amount)}{g.count > 1 ? ` ×${g.count}` : ""} · day {g.usualDay}</span>
                      {g.stopped && <span style={{ color: P.debit }}> · stopped</span>}
                      {g.confidence === "low" && <span style={{ color: P.accent }}> · inferred</span>}
                      {g.changes.map((c) => <span key={c.key} style={{ color: P.sub }}> · {c.kind} {fmt(c.from)}→{fmt(c.to)}</span>)}
                    </th>
                    {monthKeys.map((k) => {
                      const m = g.months.find((x) => x.key === k);
                      if (!m) return <td key={k} style={{ textAlign: "center", color: P.sub }}>–</td>;
                      const [sym, word] = SYMBOL[m.status];
                      const color = m.status === "paid" ? P.credit : m.status === "pending" ? P.sub : m.status === "missed" ? P.debit : P.accent;
                      return <td key={k} style={{ textAlign: "center", color, fontFamily: MONO, fontWeight: 700 }} title={`${label(k)}: ${word}`}><span aria-hidden="true">{sym}</span><span className="sr-only">{word}</span></td>;
                    })}
                    <td style={{ ...num, padding: "5px 8px", color: P.sub }}>{g.stopped ? "–" : g.nextExpected.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</td>
                  </tr>
                ))}
                <tr style={{ borderTop: `2px solid ${P.line}` }}>
                  <th scope="row" style={{ textAlign: "left", padding: "5px 8px" }}>SIPs paid</th>
                  {sipTotals.map((v, i) => <td key={i} style={{ ...num, textAlign: "center", padding: "5px 8px", fontWeight: 600 }}>{fmt(v)}</td>)}
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 11, color: P.sub, marginTop: 4 }}>✓ paid · ✗ missed (expected but absent 5 days after the usual day) · ⚠ bounced · “stopped” after 2+ misses at the end of the data.</div>
        </>
      )}

      {summary.brokerFlow.length > 0 && (
        <>
          <div style={{ marginTop: 14 }}><Label>broker cash flow</Label></div>
          <div style={{ display: "grid", gap: 4, marginTop: 6, fontSize: 13 }}>
            {summary.brokerFlow.map((b) => (
              <div key={b.id} style={{ display: "grid", gridTemplateColumns: "minmax(110px,1.2fr) repeat(3, minmax(100px,1fr))", gap: 8 }}>
                <span>{b.name}</span>
                <span style={num}>deposits {fmt(b.deposits)}</span><span style={num}>withdrawals {fmt(b.withdrawals)}</span>
                <span style={{ ...num, fontWeight: 600 }}>still with broker {fmt(b.net)}</span>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 11, color: P.sub, marginTop: 4 }}>Deposits minus withdrawals only; it does not include gains or losses.</div>
        </>
      )}

      {summary.ipo.items.length > 0 && (
        <>
          <div style={{ marginTop: 14 }}><Label>IPO tracker</Label></div>
          <div style={{ fontFamily: MONO, fontSize: 13, marginTop: 6 }}>
            applied {fmt(summary.ipo.applied)} · refunded {fmt(summary.ipo.refunded)} · <b>pending / allotted {fmt(summary.ipo.pending)}</b>
          </div>
          <div style={{ display: "grid", gap: 2, marginTop: 4, fontSize: 12, color: P.sub }}>
            {summary.ipo.items.map((i) => <div key={i.txn.id}>{mfmt(i.txn.date)} · {i.txn.desc.slice(0, 50)} · {fmt(i.txn.amount)} · {i.status}</div>)}
          </div>
        </>
      )}

      {summary.mandates.length > 0 && (
        <>
          <div style={{ marginTop: 14 }}><Label>broker mandates: is this a SIP?</Label></div>
          <div style={{ display: "grid", gap: 6, marginTop: 6, fontSize: 12 }}>
            {mandateGroups.slice(0, 8).map(({ txn, n }) => (
              <div key={txn.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ color: P.sub }}>{mfmt(txn.date)} · {txn.merchant} · {fmt(txn.amount)} auto-debit{n > 1 ? ` · ${n} payments` : ""} · counted as a broker deposit until you say it is a SIP</span>
                <button className="chip on" onClick={() => onConfirm(txn)}>yes, a SIP</button>
              </div>
            ))}
          </div>
        </>
      )}

      {summary.low.length > 0 && (
        <>
          <div style={{ marginTop: 14 }}><Label>low confidence: please confirm</Label></div>
          <div style={{ display: "grid", gap: 6, marginTop: 6, fontSize: 12 }}>
            {lowGroups.slice(0, 8).map(({ txn, cls, n }) => (
              <div key={txn.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ color: P.sub }}>{mfmt(txn.date)} · {txn.desc.slice(0, 44)} · {fmt(txn.amount)} · {TYPE_LABEL[cls.type] || cls.type} ({cls.reason}){n > 1 ? ` · ${n} payments` : ""}</span>
                <button className="chip on" onClick={() => onConfirm(txn)}>confirm</button>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
