/* UPI narration parsing: who was paid, and is that a person or a business?
   Pure functions on a (lower-cased or not) narration. Used by categorize() so a clear merchant payment is
   never filed under "Transfers", and by the people ledger to find person-to-person flows.

   Shape (HDFC style): UPI-<payee>-<masked id>@<handle>-<ifsc>-<rrn>-<memo>
                       UPI-AUTOPAY-<payee>-...      (an auto-pay mandate)
                       UPI-Lite-<account>-<rrn>-AddMoney
   Signals, strongest first:
     business rail: a pseudo IFSC that ends in UPI ("HDFC0MERUPI", "YESB0YBLUPI") belongs to a merchant QR / app
                    handle, a person's account shows the real branch IFSC ("SBIN0000471")
     name:          business words (Ltd, Store, Kitchen, Garments, Tourism ...) or a brand the app already knows
     handle:        payment-gateway ids (payu, razorpay, ...) and business handles (@ypbiz)
     person:        Mr / Mrs / Miss / Shri prefix, or a real branch IFSC with a name that holds no business word */

const BUSINESS_WORD = new RegExp("(?:^|[^a-z])(?:" + [
  "ltd", "limited", "pvt", "private", "llp", "llc", "inc", "corp", "co", "company", "enterprises?", "traders?", "trading", "store", "stores", "mart", "shop", "shoppe",
  "services?", "solutions?", "technologies", "tech", "industries", "restaurant", "cafe", "kitchen", "bakery", "sweets?", "foods?", "garments?", "fashions?", "textiles?",
  "jewell?ery", "jewell?ers", "pharma(?:cy)?", "medical", "clinic", "hospital", "hotel", "resorts?", "tourism", "travels?", "tours", "energy", "motors?", "auto", "mobiles?",
  "electronics?", "electricals?", "supermarket", "super", "agency", "agencies", "clothing", "apparels?", "boutique", "salon", "gym", "fitness", "nutrition", "protein",
  "supplements?", "dairy", "bhandar", "stationers?", "hardware", "opticals?", "cinemas?", "app", "online", "digital", "payments?", "bill ?desk", "recharge", "booking", "bookings",
  "media", "club", "mess", "canteen", "petrol", "fuel", "gas", "wholesale", "retail", "market", "emporium", "centre", "center", "academy", "institute", "school", "college",
].join("|") + ")(?![a-z])", "i");
const TITLE = /^(?:mr|mrs|ms|miss|shri|smt|sri|shree|dr|kumari|master)\.?(?:\s|$)/i;
const GATEWAY_ID = /payu|razorpay|rzp|billdesk|bdsi|cashfree|paytmqr|ptybl|biz|merchant|pos\d|\.bd@|ikwik|enai|\bbharatpe|\bbpcl|\bpaytm\b/i;

const BANK_CODE = "[a-z]{4}0[a-z0-9]{5,6}";

/** Parse a UPI narration. Returns null when the text is not in the UPI-<payee>-<id> shape. */
export function parseUpi(desc) {
  const s = String(desc || "").replace(/\s+/g, " ").trim();
  const head = s.match(/^upi\s*-\s*(autopay\s*-\s*)?/i);
  if (!head) return null;
  const rest = s.slice(head[0].length);
  // the payee runs up to the first masked id or name@handle
  const cut = rest.search(/-?\s*(?:[\w.*]*\*{2,}|[\w.]+@)/);
  const payeeRaw = (cut > 0 ? rest.slice(0, cut) : rest.split("-")[0]).replace(/-+$/, "").trim();
  if (!payeeRaw) return null;
  const autopay = !!head[1];
  const lite = /^lite$/i.test(payeeRaw) || /\baddmoney\b/i.test(s);
  const web = /^web upi$/i.test(payeeRaw);
  const after = cut > 0 ? rest.slice(cut) : "";
  const handleM = after.match(/[\w.*]*@\s*([a-z0-9]+)/i);
  const idPart = (after.match(/^-?\s*([\w.*]*)@/i) || [])[1] || "";
  const ifscM = after.match(new RegExp("\\b(" + BANK_CODE + ")\\b", "i"));
  const ifsc = ifscM ? ifscM[1].toLowerCase() : null;
  const idTail = ((after.match(/\*+([a-z0-9._]*(?:-\d)?)\s*@/i) || [])[1] || "").toLowerCase();
  const rrnM = after.match(/\b\d{9,}\b-?\s*([^]*)$/);
  const memo = (rrnM ? rrnM[1] : "").replace(/value\s*dt.*$/i, "").replace(/payment from phone|payment for|execution test|mandate\s*execute|upi\s*intent|^upi$/gi, "").replace(/\s+/g, " ").trim();
  const payee = lite ? "UPI Lite top-up" : web ? "" : payeeRaw;

  const pseudoIfsc = !!ifsc && /upi$/.test(ifsc); // HDFC0MERUPI, YESB0YBLUPI: a merchant / app rail, not a branch
  const realBranch = !!ifsc && !pseudoIfsc;
  const businessName = BUSINESS_WORD.test(payee);
  const gateway = GATEWAY_ID.test(idPart) || (handleM ? GATEWAY_ID.test(handleM[1]) : false);
  const titled = TITLE.test(payee);

  let kind = "unknown";
  if (lite) kind = "wallet";
  else if (web || !payee) kind = "unknown";
  else if (pseudoIfsc || businessName || gateway || autopay) kind = "merchant";
  else if (titled || realBranch) kind = "person";
  return { payee, handle: handleM ? handleM[1].toLowerCase() : null, ifsc, idTail, memo, autopay, lite, web, kind, text: (payee + " " + memo).trim().toLowerCase() };
}

/** Is this narration a UPI payment to a person (not a business, not a wallet)? */
export const isUpiPerson = (desc) => { const u = parseUpi(desc); return !!u && u.kind === "person"; };
