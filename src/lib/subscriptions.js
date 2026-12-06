import { normalizeMerchant } from "./merchant.js";
import { dayDiff } from "./dates.js";

/* Recurring-charge detection: group debits by merchant, cluster amounts within
   ±10%, and keep clusters whose charges arrive at a steady interval. */
const BANDS = [
  { cadence: "weekly", lo: 6, hi: 8, perYear: 52 },
  { cadence: "monthly", lo: 27, hi: 33, perYear: 12 },
  { cadence: "yearly", lo: 350, hi: 380, perYear: 1 },
];
const AMOUNT_TOLERANCE = 0.1;
const MIN_STEADY_SHARE = 0.6; // share of gaps that must sit inside the band

const median = (arr) => {
  const s = arr.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

function clusterByAmount(list) {
  const sorted = list.slice().sort((a, b) => a.amount - b.amount);
  const clusters = [];
  for (const t of sorted) {
    const cur = clusters[clusters.length - 1];
    if (cur) {
      const mean = cur.sum / cur.items.length;
      if (Math.abs(t.amount - mean) <= AMOUNT_TOLERANCE * mean) { cur.items.push(t); cur.sum += t.amount; continue; }
    }
    clusters.push({ items: [t], sum: t.amount });
  }
  return clusters.map((c) => c.items);
}

function classify(gaps) {
  const med = median(gaps);
  for (const b of BANDS) {
    if (med < b.lo || med > b.hi) continue;
    const inBand = gaps.filter((g) => g >= b.lo && g <= b.hi).length;
    if (inBand / gaps.length >= MIN_STEADY_SHARE) return b;
  }
  return null;
}

export function nextCharge(last, cadence) {
  const y = last.getFullYear(), m = last.getMonth(), d = last.getDate();
  if (cadence === "weekly") return new Date(y, m, d + 7);
  const target = cadence === "yearly" ? new Date(y + 1, m, 1) : new Date(y, m + 1, 1);
  const dim = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d, dim));
}

export function detectSubscriptions(txns) {
  const groups = new Map();
  for (const t of txns) {
    if (t.type !== "debit") continue;
    const key = normalizeMerchant(t.merchant);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  const found = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    for (const cluster of clusterByAmount(list)) {
      if (cluster.length < 2) continue;
      cluster.sort((a, b) => a.date - b.date);
      const gaps = [];
      for (let i = 1; i < cluster.length; i++) gaps.push(dayDiff(cluster[i - 1].date, cluster[i].date));
      const band = classify(gaps);
      if (!band) continue;
      const last = cluster[cluster.length - 1];
      const typical = median(cluster.map((t) => t.amount));
      found.push({
        key,
        name: cluster[0].merchant,
        category: last.category,
        cadence: band.cadence,
        count: cluster.length,
        typical,
        last: last.date,
        lastAmount: last.amount,
        next: nextCharge(last.date, band.cadence),
        yearlyCost: typical * band.perYear,
      });
    }
  }
  return found.sort((a, b) => b.yearlyCost - a.yearlyCost);
}
