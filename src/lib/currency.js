/* ---------- currency detection (statement content wins; otherwise guess from browser locale) ---------- */
// Order matters: A$ / C$ must be tested before the bare "$".
export const CURRENCIES = [
  { code: "INR", symbol: "₹", locale: "en-IN", re: /₹|\brs\.?\b|\binr\b/i },
  { code: "AUD", symbol: "A$", locale: "en-AU", re: /(?:^|[^a-z])(?:a|au)\$|\baud\b/i },
  { code: "CAD", symbol: "C$", locale: "en-CA", re: /(?:^|[^a-z])(?:c|ca)\$|\bcad\b/i },
  { code: "USD", symbol: "$", locale: "en-US", re: /\$|\busd\b/i },
  { code: "EUR", symbol: "€", locale: "de-DE", re: /€|\beur\b/i },
  { code: "GBP", symbol: "£", locale: "en-GB", re: /£|\bgbp\b/i },
  { code: "JPY", symbol: "¥", locale: "ja-JP", re: /¥|\bjpy\b/i },
];
export const currencyByCode = (code) => CURRENCIES.find((c) => c.code === code);

export function defaultCurrency() {
  const loc = (typeof navigator !== "undefined" && navigator.language || "en-US").toLowerCase();
  if (loc.includes("-in")) return currencyByCode("INR");
  if (loc.includes("-gb") || loc.includes("-uk")) return currencyByCode("GBP");
  if (loc.includes("-jp")) return currencyByCode("JPY");
  if (loc.includes("-au")) return currencyByCode("AUD");
  if (loc.includes("-ca")) return currencyByCode("CAD");
  if (/^(de|fr|es|it|nl|pt|ie|fi|gr|be|at)\b/.test(loc)) return currencyByCode("EUR");
  return currencyByCode("USD");
}
export function detectCurrency(sampleText) {
  for (const c of CURRENCIES) if (c.re.test(sampleText)) return c;
  return defaultCurrency();
}

/* Totals are plain sums, so merging statements in different currencies is
   meaningless. Say so instead of silently using the first one. */
export function mixedCurrencyWarning(currencies) {
  const codes = [...new Set(currencies.filter(Boolean).map((c) => c.code))];
  if (codes.length < 2) return "";
  return `These statements appear to use different currencies (${codes.join(", ")}). Totals mix them together and are shown in ${codes[0]}, so treat them as unreliable.`;
}
