/* Local-time date helpers. Dates in this app are local midnights, so keys must be
   built from local parts (toISOString() would shift them by the UTC offset). */
const pad = (n) => String(n).padStart(2, "0");
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const parseMonthKey = (k) => { const [y, m] = k.split("-").map(Number); return { y, m: m - 1 }; };
export const prevMonthKey = (k) => { const { y, m } = parseMonthKey(k); return monthKey(new Date(y, m - 1, 1)); };
/** Whole days between two dates, immune to DST (uses UTC of the local calendar day). */
export const dayDiff = (a, b) =>
  Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
