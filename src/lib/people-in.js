import { parseUpi } from "./upi-in.js";
import { dateKey, monthKey } from "./dates.js";

/* People ledger: who you send UPI money to and receive it from, and the person-to-person vs merchant split.
   Only UPI-<payee>-<id> narrations name a payee reliably, so only those are read; NEFT/IMPS to a person is not
   guessed. The same person is recognised across spellings by their bank branch code and the tail of their masked
   id, not by name alone. Pure functions. */

const NEUTRAL = new Set(["Reversed", "Moved between your accounts/wallets"]);

const nameKey = (n) => String(n || "").toUpperCase().replace(/[^A-Z]+/g, " ").trim().split(" ").sort().join(" ");

/** A stable key for one person: bank branch + masked id tail when both are readable, otherwise the sorted name. */
export function personKey(u) {
  if (u.ifsc && !/upi$/.test(u.ifsc) && u.idTail && u.idTail.length >= 2) return `${u.ifsc}|${u.idTail}`;
  return `n:${nameKey(u.payee)}`;
}

/** Display name: the real name, or "Person N" (N = rank by money moved) when names are hidden for a screenshot or a share. */
export const displayName = (person, rank, hide = false) => (hide ? `Person ${rank}` : person.name);

export function buildLedger(txns) {
  const by = new Map();
  for (const t of txns) {
    if (NEUTRAL.has(t.category)) continue;
    const u = parseUpi(t.desc);
    if (!u || u.kind !== "person") continue;
    const k = personKey(u);
    if (!by.has(k)) by.set(k, { key: k, names: new Map(), sent: 0, sentCount: 0, received: 0, receivedCount: 0, dates: [], months: new Set(), largest: 0 });
    const p = by.get(k);
    p.names.set(u.payee, (p.names.get(u.payee) || 0) + 1);
    if (t.type === "debit") { p.sent += t.amount; p.sentCount++; } else { p.received += t.amount; p.receivedCount++; }
    p.dates.push(t.date);
    p.months.add(monthKey(t.date));
    p.largest = Math.max(p.largest, t.amount);
  }
  const people = [...by.values()].map((p) => {
    const names = [...p.names.entries()].sort((a, b) => b[0].length - a[0].length || b[1] - a[1]);
    const dates = p.dates.slice().sort((a, b) => a - b);
    return {
      key: p.key, name: names[0][0], variants: names.map(([n]) => n),
      sent: p.sent, sentCount: p.sentCount, received: p.received, receivedCount: p.receivedCount,
      net: p.received - p.sent, volume: p.sent + p.received, largest: p.largest,
      twoWay: p.sent > 0 && p.received > 0, months: p.months.size,
      first: dates[0], last: dates[dates.length - 1], firstKey: dateKey(dates[0]),
    };
  });
  return people.sort((a, b) => b.volume - a.volume);
}

/** UPI split: money out to people (P2P), to merchants (P2M), unnamed payees, and money in from people. Own-account moves and reversals are left out. */
export function upiSplit(txns) {
  const z = () => ({ amount: 0, count: 0 });
  const out = { p2p: z(), p2m: z(), unnamed: z() }, inn = { p2p: z(), other: z() };
  for (const t of txns) {
    if (NEUTRAL.has(t.category)) continue;
    const u = parseUpi(t.desc);
    if (!u || u.kind === "wallet") continue;
    const bucket = t.type === "debit" ? (u.kind === "person" ? out.p2p : u.kind === "merchant" ? out.p2m : out.unnamed) : (u.kind === "person" ? inn.p2p : inn.other);
    bucket.amount += t.amount; bucket.count++;
  }
  const outTotal = out.p2p.amount + out.p2m.amount + out.unnamed.amount;
  return { out, in: inn, outTotal, p2pShare: outTotal ? out.p2p.amount / outTotal : 0, p2mShare: outTotal ? (out.p2m.amount + out.unnamed.amount) / outTotal : 0 };
}
