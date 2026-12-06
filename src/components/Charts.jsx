import { useState } from "react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  LineChart, Line,
} from "recharts";
import { Card, Label, useTheme } from "../theme.jsx";
import { catColor, creditCatColor } from "../lib/categories.js";

const tipStyle = (P) => ({ background: P.panel2, border: `1px solid ${P.line}`, borderRadius: 8, color: P.ink });
const kfmt = (v) => (v >= 1000 ? v / 1000 + "k" : v);

export function SpendingPie({ data, catFilter, setCatFilter, fmt }) {
  const P = useTheme();
  return (
    <Card>
      <Label>where the money went — tap a slice to filter</Label>
      <div style={{ height: 260 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={95} paddingAngle={2}
              onClick={(d) => setCatFilter(catFilter === d.name ? null : d.name)}>
              {data.map((e) => (
                <Cell key={e.name} fill={catColor(e.name)} stroke={P.bg}
                  opacity={catFilter && catFilter !== e.name ? 0.25 : 1} style={{ cursor: "pointer" }} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => fmt(v, true)} contentStyle={tipStyle(P)} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {data.map((c) => (
          <button key={c.name} className={`chip ${catFilter === c.name ? "on" : ""}`}
            onClick={() => setCatFilter(catFilter === c.name ? null : c.name)}>
            <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: catColor(c.name), marginRight: 6 }} />
            {c.name} · {fmt(c.value)}
          </button>
        ))}
      </div>
    </Card>
  );
}

export function ActivityChart({ dayData, monthData, rangeDays, fmt }) {
  const P = useTheme();
  const [choice, setChoice] = useState(null);
  const view = choice || (rangeDays > 60 && monthData.length > 1 ? "monthly" : "daily");
  const monthly = view === "monthly";
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Label>{monthly ? "monthly in / out" : "daily activity"}</Label>
        <div style={{ display: "flex", gap: 6 }} role="group" aria-label="Activity chart interval">
          {["daily", "monthly"].map((v) => (
            <button key={v} className={`chip ${view === v ? "on" : ""}`} aria-pressed={view === v} onClick={() => setChoice(v)}>{v}</button>
          ))}
        </div>
      </div>
      <div style={{ height: 300 }}>
        <ResponsiveContainer>
          <BarChart data={monthly ? monthData : dayData} margin={{ top: 16, right: 4, left: -14, bottom: 0 }}>
            <CartesianGrid stroke={P.line} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey={monthly ? "label" : "day"} tick={{ fill: P.sub, fontSize: 10 }} interval="preserveStartEnd" />
            <YAxis tick={{ fill: P.sub, fontSize: 10 }} tickFormatter={kfmt} />
            <Tooltip formatter={(v, n) => [fmt(v, true), n === "debit" ? "Out" : "In"]} contentStyle={tipStyle(P)} />
            {monthly ? (
              <>
                <Bar dataKey="credit" fill={P.credit} radius={[3, 3, 0, 0]} />
                <Bar dataKey="debit" fill={P.debit} radius={[3, 3, 0, 0]} />
              </>
            ) : (
              <>
                <Bar dataKey="credit" stackId="a" fill={P.credit} radius={[3, 3, 0, 0]} />
                <Bar dataKey="debit" stackId="a" fill={P.debit} radius={[3, 3, 0, 0]} />
              </>
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function IncomePie({ data, catFilter, setCatFilter, fmt }) {
  const P = useTheme();
  return (
    <Card>
      <Label>where the money came from — tap a slice to filter</Label>
      <div style={{ height: 220 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={50} outerRadius={82} paddingAngle={2}
              onClick={(d) => setCatFilter(catFilter === d.name ? null : d.name)}>
              {data.map((e) => (
                <Cell key={e.name} fill={creditCatColor(e.name)} stroke={P.bg}
                  opacity={catFilter && catFilter !== e.name ? 0.25 : 1} style={{ cursor: "pointer" }} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => fmt(v, true)} contentStyle={tipStyle(P)} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {data.map((c) => (
          <button key={c.name} className={`chip ${catFilter === c.name ? "on" : ""}`}
            onClick={() => setCatFilter(catFilter === c.name ? null : c.name)}>
            <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: creditCatColor(c.name), marginRight: 6 }} />
            {c.name} · {fmt(c.value)}
          </button>
        ))}
      </div>
    </Card>
  );
}

export function BalanceChart({ data, fmt }) {
  const P = useTheme();
  return (
    <Card>
      <Label>balance over time</Label>
      <div style={{ height: 220 }}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 16, right: 4, left: -14, bottom: 0 }}>
            <CartesianGrid stroke={P.line} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="day" tick={{ fill: P.sub, fontSize: 10 }} interval="preserveStartEnd" />
            <YAxis tick={{ fill: P.sub, fontSize: 10 }} tickFormatter={kfmt} domain={["auto", "auto"]} />
            <Tooltip formatter={(v) => fmt(v, true)} contentStyle={tipStyle(P)} />
            <Line type="monotone" dataKey="balance" stroke={P.accent} strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
