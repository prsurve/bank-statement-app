import { merchantOf } from "./merchant.js";

/* Money moved between the account holder's own accounts and wallets (a UPI Lite top-up, a UPI payment to your own
   account at another bank, an NEFT to "self"). Nothing was spent or earned, so these rows leave spending and
   income and are shown as "Moved between your accounts/wallets". Pure functions. */

export const MOVED_CAT = "Moved between your accounts/wallets";

// categories a row has by default; anything the user (or another detector) chose is left alone
const DEFAULT_CATS = new Set(["Transfers", "Money Received", "UPI – uncategorized", "Other"]);
const OWN_MARKER = /(?:^|[^a-z])(?:to|from)\s+self(?![a-z])|(?:^|[^a-z])own\s*(?:a\/c|ac|account)(?![a-z])|(?:^|[^a-z])(?:sb|savings?)\s*to\s*(?:sb|savings?)(?![a-z])|(?:^|[^a-z])self\s*(?:transfer|trf|a\/c)(?![a-z])/i;
const TITLES = new Set(["mr", "mrs", "ms", "miss", "shri", "smt", "sri", "dr"]);

const tokens = (s) => String(s || "").toUpperCase().replace(/[^A-Z\s]/g, " ").split(/\s+/).filter((t) => t && !TITLES.has(t.toLowerCase()));

/** The account holder's name from the lines around the statement header ("Name : ...", or the line above "Customer ID"). */
export function parseHolder(lines) {
  for (let i = 0; i < lines.length; i++) {
    const l = String(lines[i]).trim();
    const named = l.match(/^(?:account\s*holder(?:\s*name)?|customer\s*name|name\s*of\s*(?:the\s*)?(?:account\s*holder|customer)|a\/c\s*holder|name)\s*[:\-]\s*([A-Za-z][A-Za-z .]{3,60})$/i);
    if (named) return named[1].trim();
    if (/^customer\s*id\b/i.test(l) && i > 0) {
      const prev = String(lines[i - 1]).trim();
      if (/^[A-Za-z][A-Za-z .]{3,60}$/.test(prev) && tokens(prev).length >= 2 && !/statement|savings|account|bank/i.test(prev)) return prev;
    }
  }
  return null;
}

/** Does this payee name belong to the holder? Order and a truncated last word ("SURV") are tolerated. */
export function sameName(payee, holder) {
  const p = tokens(payee), h = tokens(holder);
  if (p.length < Math.min(2, h.length) || !p.length) return false;
  return p.every((pt) => h.some((ht) => ht === pt || (pt.length >= 3 && ht.startsWith(pt))));
}

/** Is this row a move between your own accounts or wallets? */
export function isOwnMove(t, holder) {
  const d = String(t.desc || "");
  if (/(?:^|[^a-z])upi[\s._-]*lite(?![a-z])|\baddmoney\b/i.test(d) && /^\s*upi/i.test(d)) return true;
  if (OWN_MARKER.test(d) && /(?:neft|imps|rtgs|upi|trf|transfer)/i.test(d)) return true;
  if (holder) {
    const payee = t.merchant || merchantOf(d);
    if (/^\s*(?:upi|imps|neft|rtgs)/i.test(d) && sameName(payee, holder)) return true;
  }
  return false;
}

/** Re-label the own-account rows. `holder` is the account holder's name when known (from the PDF header). */
export function markOwnAccounts(txns, holder = null) {
  let changed = false;
  const out = txns.map((t) => {
    if (!DEFAULT_CATS.has(t.category) && t.category !== MOVED_CAT) return t;
    if (!isOwnMove(t, holder)) return t;
    if (t.category === MOVED_CAT) return t;
    changed = true;
    return { ...t, category: MOVED_CAT, ownMove: true };
  });
  return changed ? out : txns;
}
