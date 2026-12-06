import { isInvestmentNarration } from "./invest-in.js";
import { isCardBillNarration, isCardCreditNarration } from "./cards-in.js";

/* ---------- categories (keyword lists mix Indian and global brands/terms so the
   app works for statements from any country, not just HDFC/India) ---------- */
export const CATS = [
  // first, so card-bill payments are never mistaken for generic bills or shopping
  // no keyword list: card bill payments are decided by the detector in cards-in.js
  { name: "Credit Card Bill", color: "#9575CD", keys: [] },
  { name: "Food & Dining", color: "#FF8A5C", keys: ["swiggy","zomato","dominos","domino","mcdonald","kfc","pizza","restaurant","cafe","biryani","hotel","eatfit","dhaba","food","starbucks","subway","burger king","wendy","chipotle","taco bell","doordash","uber eats","ubereats","grubhub","just eat","deliveroo","costa coffee","dunkin","panera","pizza hut","five guys"] },
  { name: "Groceries", color: "#9CCC65", keys: ["bigbasket","blinkit","zepto","zeptomarketplace","instamart","dmart","d-mart","grofers","grocery","supermarket","kirana","reliance fresh","more retail","walmart","target","costco","whole foods","trader joe","kroger","safeway","tesco","sainsbury","asda","aldi","lidl","morrisons","waitrose"] },
  { name: "Shopping", color: "#CE93D8", keys: ["amazon","flipkart","myntra","ajio","meesho","nykaa","snapdeal","tatacliq","croma","decathlon","ikea","mall","store","ebay","best buy","etsy","shein","h&m","zara","asos","alibaba","aliexpress","costco wholesale"] },
  { name: "Transport & Fuel", color: "#4FC3F7", keys: ["uber","ola","olacabs","rapido","irctc","redbus","makemytrip","goibibo","indigo","air india","metro","fastag","petrol","fuel","hpcl","iocl","bpcl","shell","lyft","grab","bolt","gasoline","gas station","exxon","chevron","bp ","delta air","united air","american air","southwest air","ryanair","easyjet","trainline","amtrak","parking"] },
  { name: "Bills & Utilities", color: "#FFD54F", keys: ["electricity","msedcl","mseb","bescom","tneb","airtel","jio","vodafone","vi recharge","bsnl","broadband","wifi","dth","tatasky","recharge","billdesk","bbps","gas","water bill","postpaid","comcast","xfinity","verizon","t-mobile","tmobile","at&t","spectrum","internet bill","insurance","utility co"] },
  { name: "Entertainment", color: "#F06292", keys: ["netflix","spotify","hotstar","prime video","bookmyshow","youtube","sonyliv","zee5","gaana","pvr","inox","game","disney+","disney plus","hbo max","hulu","apple music","apple tv","steam","playstation","xbox","cinema","ticketmaster"] },
  { name: "Rent & Housing", color: "#A1887F", keys: ["rent","maintenance","society","nobroker","housing","landlord","apartments","property mgmt"] },
  { name: "Health", color: "#4DB6AC", keys: ["pharmacy","apollo","medplus","1mg","pharmeasy","netmeds","hospital","clinic","diagnostic","lab ","practo","medical","cvs pharmacy","walgreens","boots","dental","doctor","urgent care","optometry"] },
  // no keyword list: investments are decided by the structured detector in invest-in.js
  { name: "Investments", color: "#7986CB", keys: [] },

  { name: "EMI & Loans", color: "#E57373", keys: ["emi","loan","bajaj fin","hdfc loan","repayment","lending","mortgage","installment"] },
  { name: "ATM / Cash", color: "#B0BEC5", keys: ["atm","cash wdl","cwd","cash withdrawal","self chq","cheque","check dep"] },
  { name: "Fees & Charges", color: "#FF7043", keys: ["charges","chrg","fee","gst","cgst","sgst","igst","penalty","amc","sms chg","min bal","service charge","overdraft","nsf fee","late fee","maintenance fee","atm fee","foreign transaction fee","annual fee"] },
  { name: "Transfers", color: "#90A4AE", keys: [] },
  { name: "Other", color: "#78909C", keys: [] },
];
export const CREDIT_CATS = [
  { name: "Salary", color: "#3ECF8E", keys: ["salary","sal cr","payroll","wages","direct deposit","direct dep"] },
  { name: "Interest", color: "#7986CB", keys: ["interest","int.cr","int cr"] },
  { name: "Refund / Cashback", color: "#F5C451", keys: ["refund","cashback","reversal","rev-","chargeback"] },
  // CRED cashback, issuer refunds, loan-on-card disbursals (decided by cards-in.js)
  { name: "Card Credits", color: "#BA68C8", keys: [] },
  // credits from brokers, MF redemptions, dividends, IPO refunds, maturities (decided by invest-in.js)
  { name: "Investment Returns", color: "#5C6BC0", keys: [] },
  { name: "Money Received", color: "#4FC3F7", keys: [] },
];
export const catColor = (n) => (CATS.find((c) => c.name === n) || {}).color || "#78909C";
export const creditCatColor = (n) => (CREDIT_CATS.find((c) => c.name === n) || {}).color || "#78909C";

/* Keywords are matched as whole words/phrases, never as substrings, so "coffee"
   doesn't hit "fee", "premium" doesn't hit "emi" and "current" doesn't hit "rent".
   Each list is compiled once into a single RegExp. */
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function compileKeys(keys) {
  const parts = keys.map((k) => escapeRe(k.trim().toLowerCase())).filter(Boolean);
  if (!parts.length) return null;
  // no lookbehind (older Safari): consume the leading separator instead
  // letters are the boundary (digits are not: "YOUTUBE9" is still YouTube); an optional plural "s" is allowed
  return new RegExp("(?:^|[^a-z])(?:" + parts.join("|") + ")s?(?![a-z])");
}
for (const c of [...CATS, ...CREDIT_CATS]) c.re = compileKeys(c.keys);

const TRANSFER_RE = compileKeys(["upi","imps","neft","rtgs","paytm","phonepe","gpay","google pay","to transfer","trf","wire transfer","ach","swift","sepa","eft","zelle","venmo","cash app","cashapp","paypal","e-transfer","etransfer"]);

export function categorize(desc, isCredit) {
  const d = (desc || "").toLowerCase();
  if (isCredit) {
    if (isInvestmentNarration(d, "credit")) return "Investment Returns";
    if (isCardCreditNarration(d)) return "Card Credits";
    for (const c of CREDIT_CATS) if (c.re && c.re.test(d)) return c.name;
    return "Money Received";
  }
  for (const c of CATS) {
    if (c.name === "Credit Card Bill") { if (isCardBillNarration(d)) return c.name; continue; }
    if (c.name === "Investments") { if (isInvestmentNarration(d, "debit")) return c.name; continue; }
    if (c.re && c.re.test(d)) return c.name;
  }
  if (TRANSFER_RE.test(d)) return "Transfers";
  return "Other";
}
