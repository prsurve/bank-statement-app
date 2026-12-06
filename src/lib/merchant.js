/** Key used to group the "same" merchant: lowercase letters only, single spaces. */
export function normalizeMerchant(name) {
  return String(name || "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
}

export const UNKNOWN_MERCHANT = "Unknown merchant";

/* ---------- merchant name guess ----------
   A narration is: <rail>-<payee>-<handle>@<bank>-<ifsc>-<rrn>-<memo> <bank boilerplate>.
   The payee is a segment of it. Boilerplate (Payment from Phone, Value Dt ..., Ref ..., handles, IFSC and
   bank codes, reference numbers) is removed first so it can never win by being the longest piece of text. */

// the bank's own words: never a merchant
const BOILERPLATE = [
  /value\s*dt\b.*$/i, // "Value Dt 01/11/2026 Ref 123": also when glued to the previous token
  /\bref(?:erence)?\s*(?:no\.?|number)?\s*:?\s*[\w-]*\s*$/i,
  /\bpayment\s+from\s+phone\b/gi,
  /\bpayment\s+for\b/gi,
  /\bexecution\s+test\b/gi,
  /\bmandate\s*execute\b/gi,
  /\bupi\s*intent\b/gi,
  /\bupi\s*payment\b/gi,
  /\bsent\s+using\s+\w+\b/gi,
  /\bpaid\s+via\s+\w+\b/gi,
];
const HANDLE = /[\w.*]*\*{2,}[\w.*]*(?:-\d(?![\d]))?(?:\s*@\s*[a-z]+)?|[\w.]+@\s*[a-z0-9]+/gi; // masked ids and name@bank handles
const IFSC = /\b[A-Za-z]{4}0[A-Za-z0-9]{5,6}\b/g; // HDFC0001234, UTIB0AXLUPI
const LONG_NUM = /\b\d{6,}\b/g;

const SEG_JUNK = /^(upi|imps|neft|rtgs|mmt|p2p|p2m|pos|ecom|cr|dr|payment|pay|to|from|ref|txn|utr|ach|wire|swift|sepa|eft|zelle|venmo|paypal|cashapp|autopay|auto|mandate|web|web upi|lite)$/i;
const isNoise = (s) => !/[a-zA-Z]{3,}/.test(s) || SEG_JUNK.test(s.trim()) || /\*/.test(s);

const tidy = (s) => s.replace(/\*+/g, " ").replace(/\s+/g, " ").replace(/^[\s\-:/.]+|[\s\-:/.]+$/g, "").trim();

/** Remove the bank's boilerplate, handles, IFSCs and long reference numbers. */
export function stripBoilerplate(desc) {
  let s = String(desc || "");
  for (const re of BOILERPLATE) s = s.replace(re, " ");
  return s.replace(HANDLE, " - ").replace(IFSC, " - ").replace(LONG_NUM, " - ").replace(/-(?:\s*-)+/g, "-");
}

// shapes with a clear payee position
function byShape(raw, clean) {
  const low = raw.toLowerCase();
  if (/\b(?:cgst|sgst|igst)\b/.test(low)) return "GST";
  if (/^\s*rfx\b|\busd\s?\d[\d.,]*\s*@/.test(low)) return "Forex remittance";
  if (/^\s*upi[- ]lite\b/.test(low) || /\baddmoney\b/.test(low)) return "UPI Lite top-up";
  if (/\bach\b.*\bcams\b/.test(low)) return "CAMS";
  if (/\batm\b.*withdrawal|withdrawal.*\batm\b/.test(low)) return "ATM withdrawal";
  let m = low.match(/^\s*net\s*pi\s+to\s+(.+?)\s+(?:sec|a\/c)/);
  if (m) return /\bhsl\b/.test(m[1]) ? "HDFC Securities" : tidy(m[1]).toUpperCase();
  if (/billdk|bill\s*desk/.test(low) && /clearing/.test(low)) return "BillDesk (Indian Clearing)";
  // UPI-<payee>-... and UPI-AUTOPAY-<payee>-...
  m = clean.match(/^\s*upi\s*[-/]\s*(?:autopay\s*-\s*)?([^-/]+)/i);
  if (m && !isNoise(m[1])) return tidy(m[1]);
  // ACH D- / ACH C- <name>-<mandate or folio>
  m = clean.match(/^\s*(?:n?ach|ecs)\s*[dc]?(?:r)?\s*-\s*(?:tp\s+ach\s+)?([^-]+)(?:-([^-]+))?/i);
  if (m) {
    // a multi-word alphabetic second segment is a product name ("HDFC BANK LTD-PERSONAL LOAN EMI"); an id-like one is a mandate number
    const product = m[2] && /^[A-Za-z]+(?: [A-Za-z]+)+$/.test(m[2].trim()) && !isNoise(m[2]) ? tidy(m[2]) : null;
    const name = product || tidy(m[1].replace(/\b\d\w*\b/g, " "));
    if (/^sip$/i.test(name)) return "SIP mandate";
    if (!isNoise(name)) return name;
  }
  // NEFT Cr-<ifsc>-<name>-..., RTGS, IMPS
  m = clean.match(/^\s*(?:neft|rtgs|imps)\b[^-]*-\s*-?\s*([^-]+)/i);
  if (m && !isNoise(m[1])) return tidy(m[1]);
  return null;
}

/** Best guess of who a transaction was with. Never returns a handle, a reference or bank boilerplate. */
export function merchantOf(desc) {
  if (!desc) return UNKNOWN_MERCHANT;
  const raw = String(desc);
  const clean = stripBoilerplate(raw);
  const shaped = byShape(raw, clean);
  if (shaped) return shaped.slice(0, 28);

  // other formats (CSV exports, UPI/DR/123/NAME/BANK/note): the longest meaningful fragment
  const parts = clean.split(/[/|@-]+/).map((s) => s.trim()).filter(Boolean);
  let best = "";
  for (const p of parts) {
    const t = tidy(p.replace(/[0-9]/g, ""));
    if (t.length > best.length && !isNoise(t)) best = t;
  }
  return best ? best.slice(0, 28) : UNKNOWN_MERCHANT;
}
