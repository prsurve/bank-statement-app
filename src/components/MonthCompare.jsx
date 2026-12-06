import { useMemo, useState } from "react";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceArea } from "recharts";
import { Card, Label, MONO, useTheme } from "../theme.jsx";
import TransactionsTable from "./TransactionsTable.jsx";
import { catColor } from "../lib/categories.js";
import { monthKey } from "../lib/dates.js";
import * as IN from "../lib/india.js";
import {
  fmtINR, fmtShort, groupByMonth, groupByQuarter, comparableFY, defaultMonthPair, compareMonths, analyzeSalary,
  monthMatrix, taxSummary, formatTta, groupByFY, TAX_NOTE, LIMIT_80C,
} from "../lib/compare-in.js";

const MODES = [["month", "Month vs month"], ["quarter", "Quarter"], ["fy", "FY vs FY"]];
const NOTE = "Designed for Indian bank statements (HDFC, ICICI, SBI, Axis, Kotak and similar). Amounts are shown in ₹.";

/* spending going up is bad (red), down is good (green); money in is the other way round */
function Delta({ c, goodWhenUp = false, short = true, suffix = "" }) {
  const P = useTheme();
  const f = short ? fmtShort : fmtINR;
  if (c.isNew) return <span style={{ color: P.accent, fontFamily: MONO }}>new</span>;
  if (Math.abs(c.delta) < 0.5) return <span style={{ color: P.sub, fontFamily: MONO }}>no change</span>;
  const up = c.delta > 0, good = up === goodWhenUp;
  return (
    <span style={{ color: good ? P.credit : P.debit, fontFamily: MONO }}>
      {up ? "▲" : "▼"} {f(Math.abs(c.delta))} <span style={{ opacity: 0.8 }}>({Math.abs(c.pct).toFixed(0)}%)</span>{suffix}
    </span>
  );
}

function DivergingBar({ delta, max }) {
  const P = useTheme();
  const w = max ? Math.min(50, (Math.abs(delta) / max) * 50) : 0;
  return (
    <div aria-hidden="true" style={{ position: "relative", height: 8, background: P.panel2, borderRadius: 4, minWidth: 90 }}>
      <div style={{ position: "absolute", left: "50%", top: -2, bottom: -2, width: 1, background: P.line }} />
      <div style={{ position: "absolute", top: 0, bottom: 0, borderRadius: 4, width: `${w}%`, background: delta > 0 ? P.debit : P.credit, ...(delta > 0 ? { left: "50%" } : { right: "50%" }) }} />
    </div>
  );
}

const sel = (P) => ({ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink, padding: "6px 8px", fontSize: 13 });

export default function MonthCompare({ txns, invest, cards, settings, setSettings, onMarkRent, setCategory, dfmt }) {
  const P = useTheme();
  const { alignSalary, excludeCardBills, excludeInvestments = true, homeLoanPrincipal } = settings;
  const [mode, setMode] = useState("month");
  const [pickA, setPickA] = useState(null);
  const [pickB, setPickB] = useState(null);
  const [open, setOpen] = useState({});
  const [filter, setFilter] = useState(null); // { label, test }
  const [view, setView] = useState("compare"); // "compare" | "all"

  const months = useMemo(() => groupByMonth(txns), [txns]);
  const quarters = useMemo(() => groupByQuarter(txns), [txns]);
  const fyPair = useMemo(() => comparableFY(txns), [txns]);
  const salary = useMemo(() => analyzeSalary(txns, { align: alignSalary }), [txns, alignSalary]);

  const defaults = useMemo(() => ({ month: defaultMonthPair(months), quarter: quarters.length >= 2 ? quarters.slice(-2) : null }), [months, quarters]);
  const pool = mode === "quarter" ? quarters : months;
  const pair = (() => {
    if (mode === "fy") return fyPair ? [fyPair.a, fyPair.b] : null;
    const d = defaults[mode];
    if (!d) return null;
    const find = (k, fb) => pool.find((x) => x.key === k) || fb;
    return [find(pickA, d[0]), find(pickB, d[1])];
  })();

  const result = useMemo(
    () => (pair ? compareMonths(pair[0], pair[1], { all: txns, excludeCardBills, excludeInvestments, alignSalary, salary, invest, cards }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pair && pair[0].key + pair[0].label, pair && pair[1].key + pair[1].label, txns, excludeCardBills, excludeInvestments, alignSalary, salary, invest, cards],
  );

  const matrix = useMemo(() => (months.length >= 3 ? monthMatrix(txns, { excludeCardBills, excludeInvestments, alignSalary }) : null), [txns, months.length, excludeCardBills, excludeInvestments, alignSalary]);
  const fys = useMemo(() => groupByFY(txns), [txns]);
  const [fySel, setFySel] = useState(null);
  const fyStart = fySel ?? fys[fys.length - 1].startYear;
  const tax = useMemo(() => taxSummary(txns, fyStart, { homeLoanPrincipal }), [txns, fyStart, homeLoanPrincipal]);

  const filtered = useMemo(() => {
    if (!filter || !pair) return [];
    const keys = new Set([...pair[0].monthKeys, ...pair[1].monthKeys]);
    return txns.filter((t) => keys.has(monthKey(t.date)) && filter.test(t));
  }, [filter, pair, txns]);

  const mfmt = (d) => d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const setSetting = (k, v) => setSettings((s) => ({ ...s, [k]: v }));

  const header = (
    <Card>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <Label>compare</Label>
        <div role="group" aria-label="Comparison period" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {MODES.map(([id, label]) => (
            <button key={id} className={`chip ${view === "compare" && mode === id ? "on" : ""}`} aria-pressed={view === "compare" && mode === id} disabled={id === "fy" && !fyPair} title={id === "fy" && !fyPair ? "Needs data from two financial years" : undefined}
              onClick={() => { setView("compare"); setMode(id); setFilter(null); }}>{label}</button>
          ))}
          {matrix && <button className={`chip ${view === "all" ? "on" : ""}`} aria-pressed={view === "all"} onClick={() => setView("all")}>All months</button>}
        </div>
      </div>
      {view === "compare" && pair && mode !== "fy" && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap", fontSize: 13 }}>
          <select aria-label="Earlier period" value={pair[0].key} onChange={(e) => { setPickA(e.target.value); setFilter(null); }} style={sel(P)}>
            {pool.map((m) => <option key={m.key} value={m.key}>{m.label}{m.isPartial ? " (partial)" : ""}</option>)}
          </select>
          <span style={{ color: P.sub }}>vs</span>
          <select aria-label="Later period" value={pair[1].key} onChange={(e) => { setPickB(e.target.value); setFilter(null); }} style={sel(P)}>
            {pool.map((m) => <option key={m.key} value={m.key}>{m.label}{m.isPartial ? " (partial)" : ""}</option>)}
          </select>
        </div>
      )}
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 10, fontSize: 12, color: P.sub, fontFamily: MONO }}>
        <label style={{ cursor: "pointer", display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={alignSalary} onChange={(e) => setSetting("alignSalary", e.target.checked)} />
          Salary on the 25th or later counts toward next month
        </label>
        <label style={{ cursor: "pointer", display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={excludeCardBills} onChange={(e) => setSetting("excludeCardBills", e.target.checked)} />
          Leave credit card bills out of spending
        </label>
        <label style={{ cursor: "pointer", display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={excludeInvestments} onChange={(e) => setSetting("excludeInvestments", e.target.checked)} />
          Leave investments out of spending, and investment returns out of income
        </label>
      </div>
      <div style={{ marginTop: 8, fontSize: 11, color: P.sub }}>{NOTE}</div>
    </Card>
  );

  /* ---------- all-months view ---------- */
  if (view === "all" && matrix) {
    const top = matrix.rows.slice(0, 8).map((r) => r.category);
    const data = matrix.months.map((m, i) => {
      const row = { label: m.label, festive: m.festive.length > 0, festiveNames: m.festive.join(" / "), net: matrix.net[i] };
      let rest = 0;
      matrix.rows.forEach((r) => { if (top.includes(r.category)) row[r.category] = r.values[i]; else rest += r.values[i]; });
      row["Other categories"] = rest;
      return row;
    });
    const stack = [...top, "Other categories"];
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {header}
        <Card>
          <Label>spending by category per month, with net savings</Label>
          <div style={{ height: 320 }}>
            <ResponsiveContainer>
              <ComposedChart data={data} margin={{ top: 16, right: 8, left: -4, bottom: 0 }}>
                <CartesianGrid stroke={P.line} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: P.sub, fontSize: 10 }} />
                <YAxis tick={{ fill: P.sub, fontSize: 10 }} tickFormatter={(v) => fmtShort(v).replace("₹", "")} />
                <Tooltip formatter={(v, n) => [fmtINR(v), n]} contentStyle={{ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink }} />
                {data.filter((d) => d.festive).map((d) => <ReferenceArea key={d.label} x1={d.label} x2={d.label} fill={P.accent} fillOpacity={0.14} />)}
                {stack.map((c) => <Bar key={c} dataKey={c} stackId="s" fill={c === "Other categories" ? "#78909C" : catColor(c)} />)}
                <Line type="linear" dataKey="net" name="Net savings" stroke={P.ink} strokeWidth={2} dot />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, fontSize: 11, color: P.sub, fontFamily: MONO }}>
            {stack.map((c) => <span key={c}><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, marginRight: 5, background: c === "Other categories" ? "#78909C" : catColor(c) }} />{c}</span>)}
            <span><span style={{ display: "inline-block", width: 10, height: 10, marginRight: 5, background: P.accent, opacity: 0.4 }} />festive month ({matrix.months.filter((m) => m.festive.length).map((m) => `${m.label}: ${m.festive.join("/")}`).join(", ") || "none"})</span>
          </div>
        </Card>
        <Card style={{ overflowX: "auto" }}>
          <Label>categories × months</Label>
          <table style={{ marginTop: 10, borderCollapse: "collapse", fontSize: 12, fontFamily: MONO, minWidth: 520, width: "100%" }}>
            <thead>
              <tr>
                <th scope="col" style={{ textAlign: "left", color: P.sub, padding: "4px 8px" }}>category</th>
                {matrix.months.map((m) => <th key={m.key} scope="col" style={{ textAlign: "right", color: m.festive.length ? P.accent : P.sub, padding: "4px 8px" }}>{m.label}{m.isPartial ? "*" : ""}</th>)}
                <th scope="col" style={{ textAlign: "right", color: P.sub, padding: "4px 8px" }}>total</th>
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((r) => (
                <tr key={r.category} style={{ borderTop: `1px solid ${P.line}` }}>
                  <th scope="row" style={{ textAlign: "left", fontWeight: 400, padding: "5px 8px" }}>{r.category}</th>
                  {r.values.map((v, i) => <td key={i} style={{ textAlign: "right", padding: "5px 8px" }}>{v ? fmtShort(v) : "–"}</td>)}
                  <td style={{ textAlign: "right", padding: "5px 8px", fontWeight: 600 }}>{fmtShort(r.total)}</td>
                </tr>
              ))}
              <tr style={{ borderTop: `2px solid ${P.line}` }}>
                <th scope="row" style={{ textAlign: "left", padding: "5px 8px" }}>net savings</th>
                {matrix.net.map((v, i) => <td key={i} style={{ textAlign: "right", padding: "5px 8px", color: v >= 0 ? P.credit : P.debit }}>{v < 0 ? "−" : "+"}{fmtShort(Math.abs(v))}</td>)}
                <td style={{ textAlign: "right", padding: "5px 8px", fontWeight: 600 }}>{fmtShort(matrix.net.reduce((s, v) => s + v, 0))}</td>
              </tr>
            </tbody>
          </table>
          <div style={{ fontSize: 11, color: P.sub, marginTop: 6 }}>* partial month. Credit card bills {excludeCardBills ? "are left out" : "are included"}.</div>
        </Card>
        <TaxCard tax={tax} fys={fys} fyStart={fyStart} setFySel={setFySel} homeLoan={homeLoanPrincipal} setHomeLoan={(v) => setSetting("homeLoanPrincipal", v)} />
      </div>
    );
  }

  if (!pair || !result) {
    return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>{header}<Card><div style={{ color: P.sub, fontSize: 13 }}>Not enough data for this comparison. {mode === "fy" ? "FY vs FY needs statements from two financial years." : "Pick another period."}</div></Card></div>;
  }

  const t = result.totals;
  const partial = result.a.isPartial || result.b.isPartial;
  const rows = [
    { l: "Money in", a: t.in.a, b: t.in.b, c: t.in, good: true },
    { l: excludeCardBills ? "Spending (excl. card bills)" : "Spending", a: t.out.a, b: t.out.b, c: t.out },
    { l: "Net", a: t.net.a, b: t.net.b, c: t.net, good: true },
  ];
  const salaryRow = result.details.salary;
  const maxCat = Math.max(1, ...result.categories.slice(0, 8).map((c) => Math.abs(c.delta)));
  const sectionRows = IN.SECTIONS.map((s) => {
    const gs = result.groups.filter((g) => g.section === s.id);
    const a = gs.reduce((x, g) => x + g.a, 0), b = gs.reduce((x, g) => x + g.b, 0);
    return { ...s, a, b, delta: b - a, pct: a === 0 ? null : ((b - a) / a) * 100, isNew: a === 0 && b > 0, countA: gs.reduce((x, g) => x + g.countA, 0), countB: gs.reduce((x, g) => x + g.countB, 0) };
  });
  const maxSec = Math.max(1, ...sectionRows.map((s) => Math.abs(s.delta)));
  const lbl = (p) => p.label;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {header}

      <Card>
        <Label>headline — {lbl(pair[0])} vs {lbl(pair[1])}</Label>
        {partial && <div style={{ marginTop: 6, fontSize: 12, color: P.accent }}>⚠ A partial month is included (the statement doesn't cover all of it), so per-day averages are shown too.</div>}
        <div style={{ overflowX: "auto" }}>
          <table style={{ marginTop: 10, borderCollapse: "collapse", width: "100%", minWidth: 460, fontSize: 13 }}>
            <thead>
              <tr style={{ color: P.sub, fontFamily: MONO, fontSize: 11, textAlign: "right" }}>
                <th scope="col" style={{ textAlign: "left", padding: "4px 6px", fontWeight: 400 }} />
                <th scope="col" style={{ padding: "4px 6px", fontWeight: 400 }}>{pair[0].label}</th>
                <th scope="col" style={{ padding: "4px 6px", fontWeight: 400 }}>{pair[1].label}</th>
                <th scope="col" style={{ padding: "4px 6px", fontWeight: 400 }}>change</th>
              </tr>
            </thead>
            <tbody style={{ fontFamily: MONO }}>
              {rows.map((r) => (
                <tr key={r.l} style={{ borderTop: `1px solid ${P.line}` }}>
                  <th scope="row" style={{ textAlign: "left", fontWeight: 400, fontFamily: "inherit", padding: "7px 6px" }}>{r.l}</th>
                  <td style={{ textAlign: "right", padding: "7px 6px" }}>{fmtINR(r.a)}</td>
                  <td style={{ textAlign: "right", padding: "7px 6px", fontWeight: 600 }}>{fmtINR(r.b)}</td>
                  <td style={{ textAlign: "right", padding: "7px 6px" }}><Delta c={r.c} goodWhenUp={r.good} /></td>
                </tr>
              ))}
              <tr style={{ borderTop: `1px solid ${P.line}` }}>
                <th scope="row" style={{ textAlign: "left", fontWeight: 400, padding: "7px 6px" }}>Savings rate</th>
                <td style={{ textAlign: "right", padding: "7px 6px" }}>{t.savingsRate.a === null ? "–" : t.savingsRate.a.toFixed(0) + "%"}</td>
                <td style={{ textAlign: "right", padding: "7px 6px", fontWeight: 600 }}>{t.savingsRate.b === null ? "–" : t.savingsRate.b.toFixed(0) + "%"}</td>
                <td style={{ textAlign: "right", padding: "7px 6px", color: P.sub }}>{t.savingsRate.delta === null ? "–" : `${t.savingsRate.delta >= 0 ? "+" : "−"}${Math.abs(t.savingsRate.delta).toFixed(0)} pts`}</td>
              </tr>
              <tr style={{ borderTop: `1px solid ${P.line}` }}>
                <th scope="row" style={{ textAlign: "left", fontWeight: 400, padding: "7px 6px" }}>Transactions</th>
                <td style={{ textAlign: "right", padding: "7px 6px" }}>{t.count.a}</td>
                <td style={{ textAlign: "right", padding: "7px 6px", fontWeight: 600 }}>{t.count.b}</td>
                <td style={{ textAlign: "right", padding: "7px 6px", color: P.sub }}>{t.count.delta >= 0 ? "+" : "−"}{Math.abs(t.count.delta)}</td>
              </tr>
              {partial && t.outPerDay && (
                <tr style={{ borderTop: `1px solid ${P.line}` }}>
                  <th scope="row" style={{ textAlign: "left", fontWeight: 400, padding: "7px 6px" }}>Spending per day</th>
                  <td style={{ textAlign: "right", padding: "7px 6px" }}>{fmtINR(t.outPerDay.a)}</td>
                  <td style={{ textAlign: "right", padding: "7px 6px", fontWeight: 600 }}>{fmtINR(t.outPerDay.b)}</td>
                  <td style={{ textAlign: "right", padding: "7px 6px" }}><Delta c={t.outPerDay} /></td>
                </tr>
              )}
              <tr style={{ borderTop: `1px solid ${P.line}` }}>
                <th scope="row" style={{ textAlign: "left", fontWeight: 400, padding: "7px 6px" }}>Salary {salaryRow.aligned ? "(aligned)" : ""}</th>
                <td style={{ textAlign: "right", padding: "7px 6px" }}>{salaryRow.a ? fmtINR(salaryRow.a) : "–"}</td>
                <td style={{ textAlign: "right", padding: "7px 6px", fontWeight: 600 }}>{salaryRow.b ? fmtINR(salaryRow.b) : "–"}</td>
                <td style={{ textAlign: "right", padding: "7px 6px" }}>{salaryRow.a && salaryRow.b ? <Delta c={{ delta: salaryRow.b - salaryRow.a, pct: ((salaryRow.b - salaryRow.a) / salaryRow.a) * 100, isNew: false }} goodWhenUp /> : "–"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <Card style={{ borderLeft: `3px solid ${P.accent}` }}>
        <Label>what changed</Label>
        {result.insights.length ? (
          <ul style={{ margin: "8px 0 0", padding: "0 0 0 18px", fontSize: 13, lineHeight: 1.7 }}>
            {result.insights.map((i) => <li key={i.kind + i.text}>{i.text}</li>)}
          </ul>
        ) : <div style={{ marginTop: 8, fontSize: 13, color: P.sub }}>Nothing notable stands out between these periods.</div>}
      </Card>

      <Card>
        <Label>categories — biggest changes first (click to see the transactions)</Label>
        <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
          {result.categories.slice(0, 8).map((c) => (
            <button key={c.name} onClick={() => setFilter({ label: c.name, test: (x) => x.type === "debit" && x.category === c.name })}
              style={{ all: "unset", cursor: "pointer", display: "grid", gridTemplateColumns: "minmax(110px,1.2fr) 1fr minmax(150px,1fr)", gap: 10, alignItems: "center", fontSize: 13 }}>
              <span><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: catColor(c.name), marginRight: 6 }} />{c.name}</span>
              <DivergingBar delta={c.delta} max={maxCat} />
              <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right" }}>{fmtShort(c.a)} → {fmtShort(c.b)} <Delta c={c} /></span>
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <Label>India sections — can overlap (a Swiggy UPI payment is in UPI and food delivery)</Label>
        <div style={{ marginTop: 10, display: "grid", gap: 2 }}>
          {sectionRows.map((s) => (
            <div key={s.id} style={{ borderTop: `1px solid ${P.line}`, padding: "8px 0" }}>
              <div style={{ display: "grid", gridTemplateColumns: "auto minmax(120px,1.2fr) minmax(90px,1fr) minmax(150px,1fr)", gap: 10, alignItems: "center", fontSize: 13 }}>
                <button className="chip" aria-expanded={!!open[s.id]} aria-label={`${open[s.id] ? "Collapse" : "Expand"} ${s.label}`} onClick={() => toggle(s.id)} style={{ padding: "0 8px" }}>{open[s.id] ? "▾" : "▸"}</button>
                <button onClick={() => setFilter({ label: s.label, test: (x) => x.type === "debit" && s.test(x) })} title="Show these transactions"
                  style={{ all: "unset", cursor: "pointer", textDecoration: "underline dotted", textUnderlineOffset: 3 }}>{s.label}</button>
                <DivergingBar delta={s.delta} max={maxSec} />
                <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right" }}>{fmtShort(s.a)} → {fmtShort(s.b)} <Delta c={{ delta: s.delta, pct: s.pct, isNew: s.isNew }} /></span>
              </div>
              {open[s.id] && <div style={{ margin: "8px 0 2px 34px", fontSize: 12, color: P.sub, maxWidth: 560 }}><SectionDetail id={s.id} sec={s} result={result} pair={pair} excludeCardBills={excludeCardBills} onMarkRent={onMarkRent} /></div>}
            </div>
          ))}
        </div>
      </Card>

      <TaxCard tax={tax} fys={fys} fyStart={fyStart} setFySel={setFySel} homeLoan={homeLoanPrincipal} setHomeLoan={(v) => setSetting("homeLoanPrincipal", v)} />

      {filter && (
        <TransactionsTable visible={filtered} title={`${filter.label}: ${pair[0].label} + ${pair[1].label}`} hideControls onClear={() => setFilter(null)}
          search="" setSearch={() => {}} typeFilter="all" setTypeFilter={() => {}} sortBy="date-desc" setSortBy={() => {}} catFilter={null} setCatFilter={() => {}}
          setCategory={setCategory} fmt={(n) => fmtINR(n, true)} dfmt={dfmt} mfmt={mfmt} />
      )}
    </div>
  );
}

function Pair({ a, b, label, f = fmtINR }) {
  return <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontFamily: MONO }}><span>{label}</span><span>{f(a)} → <b>{f(b)}</b></span></div>;
}

function SectionDetail({ id, sec, result, pair, excludeCardBills, onMarkRent }) {
  const P = useTheme();
  const d = result.details;
  const none = <div>No activity in these periods.</div>;
  if (id === "upi") {
    const parts = [["p2p", "To people (P2P)"], ["p2m", "To merchants (P2M)"]];
    return (
      <div style={{ display: "grid", gap: 10 }}>
        {parts.map(([k, name]) => (
          <div key={k}>
            <div style={{ color: P.ink }}>{name}</div>
            <Pair label="payments" a={d.upi.a[k].count} b={d.upi.b[k].count} f={String} />
            <Pair label="total" a={d.upi.a[k].total} b={d.upi.b[k].total} />
            <Pair label="average" a={d.upi.a[k].avg} b={d.upi.b[k].avg} />
            {d.upi.b[k].top.length > 0 && (
              <div style={{ marginTop: 4 }}>Top payees in {pair[1].label}: {d.upi.b[k].top.map((p) => `${p.name} ${fmtShort(p.total)}`).join(", ")}</div>
            )}
          </div>
        ))}
      </div>
    );
  }
  if (id === "sips") {
    const funds = [...new Set([...d.sips.a.map((x) => x.fund), ...d.sips.b.map((x) => x.fund)])];
    const get = (list, f) => list.find((x) => x.fund === f)?.amount || 0;
    return (
      <div>
        {funds.length ? funds.map((f) => <Pair key={f} label={f} a={get(d.sips.a, f)} b={get(d.sips.b, f)} />) : none}
        {d.sips.missing.map((m) => <div key={m.fund} style={{ color: P.debit, marginTop: 4 }}>⚠ {m.fund} SIP of {fmtINR(m.amount)} is missing this period.</div>)}
        {d.sips.bounced.map((t) => <div key={t.id} style={{ color: P.debit, marginTop: 4 }}>⚠ Returned or bounced: {t.desc}</div>)}
      </div>
    );
  }
  if (id === "emis") {
    return (
      <div>
        <Pair label="auto-debits and EMIs" a={sec.a} b={sec.b} />
        {d.nach.started.filter((m) => m.cls !== "SIP").map((m) => <div key={m.name + m.cls} style={{ marginTop: 4 }}>＋ New {m.cls} mandate: {m.name}, {fmtINR(m.amount)} a month</div>)}
        {d.nach.stopped.filter((m) => m.cls !== "SIP").map((m) => <div key={m.name + m.cls} style={{ marginTop: 4 }}>－ Ended {m.cls} mandate: {m.name} ({fmtINR(m.amount)} a month)</div>)}
      </div>
    );
  }
  if (id === "cards" && d.cards.length) {
    return (
      <div>
        {d.cards.map((c) => <Pair key={c.id} label={c.name} a={c.a} b={c.b} />)}
        <div style={{ marginTop: 4 }}>Credit card bill payments are {excludeCardBills ? "left out of spending and category totals (their purchases are already counted when you make them)" : "included in spending"}. This row always shows them.</div>
      </div>
    );
  }
  if (id === "cards") return <div>Credit card bill payments are {excludeCardBills ? "left out of spending and category totals (their purchases are already counted when you make them)" : "included in spending"}. This row always shows them.</div>;
  if (id === "utilities") {
    return d.utilities.length ? (
      <div>
        {d.utilities.map((u) => (
          <div key={u.board} style={{ marginBottom: 4 }}>
            <b style={{ color: P.ink }}>{u.board}</b>{u.biMonthly ? " · bi-monthly" : ""}: {u.previous ? <>latest bill {fmtINR(u.latest.amount)} vs previous bill {fmtINR(u.previous.amount)} ({u.previous.date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" })}) <Delta c={u} short={false} /></> : <>latest bill {fmtINR(u.latest.amount)} (no earlier bill to compare)</>}
          </div>
        ))}
      </div>
    ) : <div>No bill from a known electricity board in {pair[1].label}. Bi-monthly boards are compared with their previous bill, not the previous month.</div>;
  }
  if (id === "telecom") {
    const sum = (txns, p) => txns.filter((t) => t.type === "debit" && IN.telecomOf(t.desc) === p).reduce((s, t) => s + t.amount, 0);
    const names = [...new Set([...pair[0].txns, ...pair[1].txns].map((t) => IN.telecomOf(t.desc)).filter(Boolean))];
    return <div>{names.length ? names.map((n) => <Pair key={n} label={n} a={sum(pair[0].txns, n)} b={sum(pair[1].txns, n)} />) : none}<div style={{ marginTop: 4 }}>Plan price changes show up under “What changed”.</div></div>;
  }
  if (id === "rent") {
    return (
      <div>
        <Pair label="rent paid" a={sec.a} b={sec.b} />
        {d.rent.possible.map((p) => (
          <div key={p.key} style={{ marginTop: 6, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span>Possible rent: {p.name} paid about {fmtINR(p.amount)} in {p.months.length} consecutive months.</span>
            <button className="chip on" onClick={() => onMarkRent(p)}>Yes, it's rent</button>
          </div>
        ))}
      </div>
    );
  }
  if (id === "food") return <div><Pair label="orders" a={sec.countA} b={sec.countB} f={String} /><Pair label="spent" a={sec.a} b={sec.b} /><div style={{ marginTop: 4 }}>Swiggy, Zomato, Instamart, Blinkit, Zepto, EatFit and Dunzo, kept apart from groceries.</div></div>;
  return <div><Pair label="payments" a={sec.countA} b={sec.countB} f={String} /><Pair label="total" a={sec.a} b={sec.b} /></div>;
}

function TaxCard({ tax, fys, fyStart, setFySel, homeLoan, setHomeLoan }) {
  const P = useTheme();
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Label>tax view — {tax.fy}</Label>
        {fys.length > 1 && (
          <select aria-label="Financial year" value={fyStart} onChange={(e) => setFySel(+e.target.value)} style={sel(P)}>
            {fys.map((f) => <option key={f.startYear} value={f.startYear}>{f.label}</option>)}
          </select>
        )}
      </div>
      <div style={{ marginTop: 10, fontFamily: MONO, fontSize: 14 }}>
        80C so far: <b>{fmtINR(tax.c80.total)}</b> <span style={{ color: P.sub }}>of {fmtINR(LIMIT_80C)}</span>
      </div>
      <div role="progressbar" aria-label="80C used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(tax.c80.pct)}
        style={{ background: P.panel2, borderRadius: 6, height: 10, overflow: "hidden", marginTop: 6 }}>
        <div style={{ width: `${tax.c80.pct}%`, height: "100%", background: P.credit }} />
      </div>
      <div style={{ marginTop: 8, display: "grid", gap: 4, fontSize: 12, color: P.sub, fontFamily: MONO }}>
        <div>ELSS / tax saver funds: {fmtINR(tax.c80.elss.total)} · PPF: {fmtINR(tax.c80.ppf.total)} · LIC / life insurance: {fmtINR(tax.c80.life.total)}</div>
        <label style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          Home loan principal repaid (you enter this; an EMI mixes principal and interest):
          <input type="number" min="0" aria-label="Home loan principal repaid this financial year" value={homeLoan || ""} placeholder="0"
            onChange={(e) => setHomeLoan(Math.max(0, parseFloat(e.target.value) || 0))}
            style={{ ...sel(P), width: 120, fontFamily: MONO }} />
        </label>
      </div>
      <div style={{ marginTop: 12, display: "grid", gap: 6, fontSize: 13 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><span>80D health insurance</span><span style={{ fontFamily: MONO }}>{fmtINR(tax.d80.total)}</span></div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><span>Rent paid (for HRA)</span><span style={{ fontFamily: MONO }}>{fmtINR(tax.rent.total)}</span></div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><span>Savings interest (80TTA)</span><span style={{ fontFamily: MONO, textAlign: "right" }}>{formatTta(tax.tta)}</span></div>
      </div>
      <div style={{ marginTop: 12, fontSize: 11, color: P.sub }}>{TAX_NOTE}</div>
    </Card>
  );
}
