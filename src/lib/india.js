import { compileKeys, categorize, investKind, CATS } from "./categories.js";

/* Keyword / regex sets for Indian bank narrations. Everything is word-boundary
   matched (via compileKeys), never a substring match. */

const has = (re, desc) => !!re && re.test(String(desc || "").toLowerCase());

/* ---------- food delivery (kept apart from groceries) ---------- */
const FOOD_RE = compileKeys(["swiggy", "zomato", "instamart", "blinkit", "zepto", "zeptomarketplace", "eatfit", "dunzo"]);
export const isFoodDelivery = (desc) => has(FOOD_RE, desc);

/* ---------- UPI ---------- */
export const isUpi = (desc) => /^\s*upi[/\-\s]/i.test(String(desc || ""));
const P2M_MARKER_RE = compileKeys(["pay", "merchant", "store", "mart", "shop", "enterprises", "services", "restaurant", "cafe", "hotel", "bazaar", "foods", "traders", "stores", "pvt", "ltd", "limited", "technologies", "retail", "coffee", "tea", "bakery", "sweets", "electronics", "medical", "medicals", "pharmacy", "supermarket", "bhandar", "dairy", "kirana", "general", "mobiles", "fuels", "petroleum", "jewellers", "jewellery"]);
const MERCHANT_CATS = new Set(CATS.map((c) => c.name).filter((n) => !["Transfers", "Other", "Rent & Housing", "ATM / Cash", "Fees & Charges"].includes(n)));
/** "P2P" (payee looks like a person), "P2M" (merchant), or null when the row isn't a UPI payment. */
export function upiKind(t) {
  const desc = t.desc || "";
  if (!isUpi(desc)) return null;
  if (has(P2M_MARKER_RE, desc) || MERCHANT_CATS.has(t.category)) return "P2M";
  const payee = String(t.merchant || "").trim();
  if (/^[A-Za-z]{2,}(?: [A-Za-z]{1,}){0,2}$/.test(payee)) return "P2P"; // 1-3 plain words: a person's name
  return /@/.test(desc) ? "P2P" : "P2M"; // a bare UPI handle with no merchant keyword
}

/* ---------- NACH / auto-debit ---------- */
const NACH_RE = /(?:^|[^a-z])(?:nach|ach\s?d|ecs|mandate|si-|standing instruction)/i;
export const isNach = (desc) => NACH_RE.test(String(desc || ""));

const INSURANCE_KEYS = ["insurance", "lic", "premium", "hdfc life", "sbi life", "max life", "icici pru", "icici prudential", "tata aia", "bajaj allianz", "kotak life", "star health", "care health", "niva bupa", "hdfc ergo", "icici lombard", "aditya birla sun life"];
export const INSURANCE_RE = compileKeys(INSURANCE_KEYS);
const HEALTH_INS_RE = compileKeys(["star health", "care health", "niva bupa", "hdfc ergo", "icici lombard", "health insurance", "health premium", "religare", "manipal cigna", "aditya birla health", "bajaj allianz health"]);
export const isHealthInsurance = (desc) => has(HEALTH_INS_RE, desc);
const EMI_RE = CATS.find((c) => c.name === "EMI & Loans").re;
export const isSip = (desc) => investKind(desc) === "Mutual Fund" || /(?:^|[^a-z])sip(?![a-z])/i.test(String(desc || ""));
/** SIP, EMI or Insurance (from the existing keyword lists), else "Other". */
export function classifyNach(desc) {
  const d = String(desc || "").toLowerCase();
  if (isSip(d)) return "SIP";
  if (has(INSURANCE_RE, d)) return "Insurance";
  if (has(EMI_RE, d)) return "EMI";
  return "Other";
}

/* ---------- SIPs ---------- */
const FUND_HOUSES = [
  ["HDFC", ["hdfc mf", "hdfc mutual", "hdfc amc"]], ["SBI", ["sbi mf", "sbi mutual"]], ["ICICI Prudential", ["icici pru", "icici prudential"]],
  ["Axis", ["axis mf", "axis mutual"]], ["Nippon India", ["nippon"]], ["Aditya Birla", ["aditya birla"]], ["Kotak", ["kotak mutual", "kotak mf"]],
  ["UTI", ["uti mf", "uti mutual"]], ["Franklin", ["franklin"]], ["DSP", ["dsp"]], ["Tata", ["tata mutual"]], ["Mirae", ["mirae"]],
  ["Parag Parikh", ["parag parikh", "ppfas"]], ["Quant", ["quant"]], ["Edelweiss", ["edelweiss"]], ["Bandhan", ["bandhan"]],
  ["Canara Robeco", ["canara robeco"]], ["Invesco", ["invesco"]], ["Motilal Oswal", ["motilal oswal mf"]],
].map(([name, keys]) => ({ name, re: compileKeys(keys) }));
export function fundHouseOf(t) {
  const d = String(t.desc || "").toLowerCase();
  for (const f of FUND_HOUSES) if (f.re.test(d)) return f.name;
  return t.merchant ? String(t.merchant).trim() : "Unknown fund";
}
const BOUNCE_RE = compileKeys(["return", "rev", "bounce", "insuff", "insufficient"]);
export const isBounce = (desc) => has(BOUNCE_RE, desc);

/* ---------- credit card bills ---------- */
export const isCardBill = (t) => t.category === "Credit Card Bill" || categorize(t.desc, false) === "Credit Card Bill";

/* ---------- utilities ---------- */
const BOARDS = [
  ["MSEDCL", ["msedcl", "mahadiscom"]], ["BESCOM", ["bescom"]], ["TNEB", ["tneb", "tangedco"]], ["Tata Power", ["tata power"]],
  ["Adani Electricity", ["adani electricity"]], ["BSES", ["bses"]], ["CESC", ["cesc"]], ["KSEB", ["kseb"]], ["UPPCL", ["uppcl"]],
  ["PSPCL", ["pspcl"]], ["Torrent Power", ["torrent power"]], ["WBSEDCL", ["wbsedcl"]],
].map(([name, keys]) => ({ name, re: compileKeys(keys) }));
const UTILITY_OTHER_RE = compileKeys(["electricity", "water bill", "gas bill", "piped gas", "mahanagar gas", "indraprastha gas", "adani gas"]);
export function boardOf(desc) {
  const d = String(desc || "").toLowerCase();
  for (const b of BOARDS) if (b.re.test(d)) return b.name;
  return has(UTILITY_OTHER_RE, d) ? "Utility" : null;
}

/* ---------- telecom / DTH / broadband ---------- */
const TELECOM = [
  ["Jio", ["jio", "reliance jio"]], ["Airtel", ["airtel"]], ["Vi", ["vi", "vodafone idea", "vodafone"]], ["BSNL", ["bsnl"]],
  ["ACT Fibernet", ["act fibernet", "act broadband"]], ["Hathway", ["hathway"]], ["Tata Play", ["tata play", "tata sky", "tatasky"]], ["Dish TV", ["dish tv"]],
].map(([name, keys]) => ({ name, re: compileKeys(keys) }));
export function telecomOf(desc) {
  const d = String(desc || "").toLowerCase();
  for (const p of TELECOM) if (p.re.test(d)) return p.name;
  return null;
}

/* ---------- bank charges and cash ---------- */
const CHARGE_RE = compileKeys(["sms chg", "sms chrg", "sms charges", "min bal", "non maint", "atm chg", "atm fee", "cash handling", "chq book", "cheque book", "gst on", "cgst", "sgst", "igst", "dc annual fee", "debit card fee", "debit card annual", "annual fee"]);
export const isBankCharge = (t) => t.category === "Fees & Charges" || has(CHARGE_RE, t.desc);
const CASH_RE = compileKeys(["atm wdl", "atm cash", "nwd", "cash wdl", "cash withdrawal", "self chq", "self cheque"]);
export const isCash = (t) => !isBankCharge(t) && (t.category === "ATM / Cash" || has(CASH_RE, t.desc));

/* ---------- tax heads ---------- */
export const ELSS_RE = compileKeys(["elss", "tax saver"]);
export const PPF_RE = compileKeys(["ppf"]);
const LIFE_RE = compileKeys(["lic", "life insurance", "hdfc life", "sbi life", "max life", "icici pru life", "icici prudential life", "tata aia", "bajaj allianz life", "kotak life", "aditya birla sun life", "insurance premium"]);
export const isLifeInsurance = (desc) => !isHealthInsurance(desc) && has(LIFE_RE, desc);

/* ---------- India sections (debits). They can overlap: a Swiggy UPI payment is in "UPI" and "Food delivery". ---------- */
export const SECTIONS = [
  { id: "upi", label: "UPI", test: (t) => upiKind(t) !== null },
  { id: "food", label: "Food delivery", test: (t) => isFoodDelivery(t.desc) },
  { id: "sips", label: "SIPs", test: (t) => isSip(t.desc) },
  { id: "emis", label: "EMIs / NACH", test: (t) => (isNach(t.desc) && classifyNach(t.desc) !== "SIP") || (t.category === "EMI & Loans" && !isSip(t.desc)) },
  { id: "cards", label: "Credit card bills", test: (t) => isCardBill(t) },
  { id: "utilities", label: "Utilities", test: (t) => boardOf(t.desc) !== null },
  { id: "telecom", label: "Telecom / DTH / broadband", test: (t) => telecomOf(t.desc) !== null },
  { id: "rent", label: "Rent", test: (t) => t.category === "Rent & Housing" },
  { id: "charges", label: "Bank charges", test: (t) => isBankCharge(t) },
  { id: "cash", label: "Cash", test: (t) => isCash(t) },
];
export const sectionById = (id) => SECTIONS.find((s) => s.id === id);
