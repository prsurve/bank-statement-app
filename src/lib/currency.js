/* ---------- currency detection (statement content wins; otherwise guess from browser locale) ---------- */
export const CURRENCIES = [
  { symbol: "₹", locale: "en-IN", re: /₹|\brs\.?\b|\binr\b/i },
  { symbol: "$", locale: "en-US", re: /\$|\busd\b/ },
  { symbol: "€", locale: "de-DE", re: /€|\beur\b/i },
  { symbol: "£", locale: "en-GB", re: /£|\bgbp\b/i },
  { symbol: "¥", locale: "ja-JP", re: /¥|\bjpy\b/i },
  { symbol: "A$", locale: "en-AU", re: /\baud\b/i },
  { symbol: "C$", locale: "en-CA", re: /\bcad\b/i },
];
export function defaultCurrency() {
  const loc = (typeof navigator !== "undefined" && navigator.language || "en-US").toLowerCase();
  if (loc.includes("-in")) return CURRENCIES[0];
  if (loc.includes("-gb") || loc.includes("-uk")) return CURRENCIES[3];
  if (loc.includes("-jp")) return CURRENCIES[4];
  if (loc.includes("-au")) return CURRENCIES[5];
  if (loc.includes("-ca")) return CURRENCIES[6];
  if (/^(de|fr|es|it|nl|pt|ie|fi|gr|be|at)\b/.test(loc)) return CURRENCIES[2];
  return CURRENCIES[1];
}
export function detectCurrency(sampleText) {
  for (const c of CURRENCIES) if (c.re.test(sampleText)) return c;
  return defaultCurrency();
}
