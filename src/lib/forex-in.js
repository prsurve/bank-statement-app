/* Foreign remittances under the Liberalised Remittance Scheme (LRS) and the tax collected on them.
   Pure functions on a lower-cased narration.

   Outward remittance narrations name a currency amount and a rate ("USD100.00@83.25"), or carry a remittance
   marker (RFX, LRS, "outward remittance"). TCS (tax collected at source) is charged as its own debit and is
   claimable as a credit against income tax, so it is labelled separately and kept out of spending. */

export const FX_CAT = "Foreign remittance (LRS)";
export const TCS_CAT = "TCS (claimable)";

const CCY = "usd|eur|gbp|aud|cad|sgd|aed|chf|jpy|nzd|hkd|cny";
const RATE = new RegExp(`(?:^|[^a-z])(?:${CCY})\\s?\\d[\\d,]*(?:\\.\\d+)?\\s*@\\s*\\d`);
const MARKER = /(?:^|[^a-z])(?:rfx|lrs)(?![a-z])|outward\s+(?:foreign\s+)?remit|foreign\s+(?:outward\s+)?remit|remittance\s+to\s+(?:abroad|overseas)|(?:^|[^a-z])swift\s+(?:out|outward)/;
const TCS = /(?:^|[^a-z])tcs(?![a-z])|tax\s*collected\s*(?:at|on)\s*source/;
const GST = /(?:^|[^a-z])(?:cgst|sgst|igst|gst)(?![a-z])/;

/** { kind: "remittance" | "tcs", currency?, foreignAmount?, rate? } for a debit that is part of an LRS remittance, else null. */
export function classifyForex(desc, type = "debit") {
  if (type !== "debit") return null;
  const d = String(desc || "").toLowerCase();
  if (TCS.test(d) && !GST.test(d)) return { kind: "tcs" };
  if (GST.test(d)) return null; // GST on the remittance fee stays a fee
  const m = d.match(new RegExp(`(?:^|[^a-z])(${CCY})\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s*@\\s*(\\d[\\d.]*)`));
  if (m) return { kind: "remittance", currency: m[1].toUpperCase(), foreignAmount: parseFloat(m[2].replace(/,/g, "")), rate: parseFloat(m[3]) };
  if (MARKER.test(d)) return { kind: "remittance" };
  return null;
}
export { RATE as FX_RATE_RE };
