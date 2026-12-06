import { categorize } from "./categories.js";
import { merchantOf } from "./parse.js";

/* ---------- sample data: fake Indian statement, Aug-Nov 2026 (no real data) ---------- */
export function sampleTxns() {
  // month: 8 = Aug ... 11 = Nov
  const rows = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const between = (lo, hi) => Math.round(lo + rnd() * (hi - lo));
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  let ref = 6000;
  const upi = (name, handle, note = "") => `UPI/DR/${ref++}/${name}/${handle}/${note}`;
  const dr = (m, d, desc, amt) => rows.push([m, d, desc, amt, 0]);
  const cr = (m, d, desc, amt) => rows.push([m, d, desc, 0, amt]);
  const EMPLOYER = "NEFT CR-HDFC0000123-ACME TECHNOLOGIES PVT LTD";

  // salary: 1st / 30th. Salary credited on the 25th or later counts toward the next month.
  cr(8, 1, `${EMPLOYER}-SALARY`, 85000);
  cr(8, 30, `${EMPLOYER}-SALARY`, 85000);
  cr(9, 30, `${EMPLOYER}-SALARY`, 85000);
  cr(10, 15, `${EMPLOYER}-VARIABLE PAY`, 12000);
  cr(10, 30, `${EMPLOYER}-SALARY`, 95000);
  cr(9, 30, "INT.CR SAVINGS INTEREST", 1184);

  for (const m of [8, 9, 10, 11]) {
    dr(m, 3, upi("SURESH KUMAR", "OKSBI"), 18000); // rent, same person every month
    dr(m, 6, "ACH D- NIPPON INDIA MF-SIP", 3000);
    dr(m, 7, "ACH D- MIRAE ASSET ELSS TAX SAVER FUND-SIP", 2500);
    dr(m, 9, "ACH D- NETFLIX ENTERTAINMENT", 649);
    dr(m, 12, upi("JIO PREPAID", "OKAXIS"), m === 11 ? 399 : 349); // plan price change in Nov
    dr(m, 20, "SMS CHRG MONTHLY", 17.7);
    dr(m, 20, "IGST ON CHARGES", 3.19);
    dr(m, 18, upi("CRED CLUB", "OKAXIS", "bill pay"), { 8: 24500, 9: 31200, 10: 28400, 11: 52800 }[m]);
    dr(m, 22, upi("APOLLO PHARMACY", "SBI"), between(400, 900));
    for (let k = 0; k < 3; k++) dr(m, between(1, 28), upi(pick(["PRIYA VERMA", "RAHUL MEHTA", "ANITA RAO", "KARAN SHAH"]), pick(["OKHDFC", "OKICICI", "OKAXIS"]), "split"), between(300, 2200));
    for (let k = 0; k < 4; k++) dr(m, between(1, 28), upi(pick(["ZEPTO", "BLINKIT", "BIGBASKET", "DMART"]), pick(["YBL", "ICIC", "HDFC"])), between(400, 2200));
    for (let k = 0; k < 3; k++) dr(m, between(1, 28), upi(pick(["UBER INDIA", "OLA CABS", "RAPIDO"]), "YBL"), between(90, 420));
    dr(m, between(10, 26), upi("HPCL PETROL PUMP", "YBL"), between(1500, 2400));
    dr(m, between(1, 28), upi("BLUE TOKAI COFFEE", "YBL"), between(250, 600));
    for (let k = 0; k < (m === 11 ? 9 : 5); k++) dr(m, between(1, 28), upi(pick(["SWIGGY", "ZOMATO"]), pick(["ICIC", "PAYTM"]), "order"), between(250, 700));
  }
  // SIPs: HDFC ran Aug-Oct and is missing in November
  for (const m of [8, 9, 10]) dr(m, 5, "ACH D- HDFC MUTUAL FUND-SIP", 5000);
  // a new Bajaj Finserv NACH EMI from October
  for (const m of [10, 11]) dr(m, 5, "ACH D- BAJAJ FINANCE LTD-EMI", 4500);
  // MSEDCL electricity: every other month
  dr(8, 12, "BILLDESK MSEDCL ELECTRICITY BILL", 2140);
  dr(10, 11, "BILLDESK MSEDCL ELECTRICITY BILL", 2860);
  // cash
  dr(8, 8, "ATM WDL MG ROAD", 5000); dr(9, 10, "ATM WDL MG ROAD", 5000); dr(10, 24, "ATM WDL MG ROAD", 10000); dr(11, 3, "ATM WDL MG ROAD", 5000);
  // investments beyond SIPs: a Groww SIP through a gateway, broker money, an IPO, a dividend
  for (const m of [8, 9, 10, 11]) dr(m, 8, `RAZORPAY ${"GROWW SIP"} ${ref++}`, 2000);
  for (const m of [9, 10, 11]) dr(m, 14, upi("KUVERA", "OKAXIS"), 1500); // recurring UPI to an MF platform: inferred SIP, asks to confirm
  dr(9, 8, upi("ZERODHA BROKING", "OKAXIS", "funds add"), 10000);
  cr(10, 20, "NEFT CR-ZERODHA BROKING LTD-PAYOUT", 6000);
  dr(10, 12, upi("ZERODHA BROKING", "OKAXIS", "ipo asba mandate"), 15000);
  cr(10, 17, "UPI/CR/7001/ZERODHA BROKING/OKAXIS/ipo refund unblock", 15000);
  cr(11, 14, "ACH C- NIPPON INDIA MF-IDCW DIVIDEND", 420);
  // credit card bills: an HDFC card paid by netbanking (no payment found in November), an ICICI autopay that jumps in November, a CRED cashback
  dr(8, 20, "BILLDESK HDFC BANK CREDIT CARD XX1234", 9200); dr(9, 20, "BILLDESK HDFC BANK CREDIT CARD XX1234", 11500); dr(10, 21, "BILLDESK HDFC BANK CREDIT CARD XX1234", 10800);
  for (const [m, a] of [[8, 3200], [9, 3100], [10, 3400], [11, 6900]]) dr(m, 15, "ACH D- ICICI BANK CREDIT CARD AUTOPAY XX9999", a);
  cr(10, 25, "CRED CASHBACK REWARD", 180);
  // tax-saving items
  dr(8, 20, upi("PPF SBI", "OKSBI"), 5000);
  dr(9, 15, "ACH D- STAR HEALTH INSURANCE", 18200);
  dr(9, 20, "ACH D- LIC OF INDIA PREMIUM", 24000);
  // everyday shopping
  dr(8, 14, "POS MYNTRA DESIGNS", 2199); dr(9, 16, "POS AMAZON PAY INDIA", 1499);
  dr(10, 9, "POS AMAZON PAY INDIA", 3200); dr(10, 21, "POS FLIPKART INTERNET", 2800);
  dr(9, 27, upi("BOOKMYSHOW", "PAYTM"), 780);
  // Diwali (8 Nov): a big electronics purchase and festive spending from late October
  dr(10, 26, upi("HALDIRAM SWEETS", "YBL", "gifts"), 1900);
  dr(11, 2, "POS CROMA ELECTRONICS", 24500);
  dr(11, 4, "POS AMAZON PAY INDIA", 3000);
  dr(11, 6, "POS MYNTRA DESIGNS", 2600);
  dr(11, 7, upi("HALDIRAM SWEETS", "YBL", "diwali gifts"), 4800);
  dr(11, 8, upi("TANISHQ JEWELLERY", "ICIC"), 15000);
  dr(11, 9, upi("BOOKMYSHOW", "PAYTM"), 1240);
  dr(11, 15, upi("CAFE DELHI HEIGHTS", "YBL", "family dinner"), 3800);

  return rows
    .map(([m, d, desc, debit, credit]) => {
      const isCredit = credit > 0;
      return {
        date: new Date(2026, m - 1, d), desc, amount: isCredit ? credit : debit, type: isCredit ? "credit" : "debit",
        category: categorize(desc, isCredit), merchant: merchantOf(desc), balance: null,
      };
    })
    .filter((t) => t.date <= new Date(2026, 10, 29))
    .sort((a, b) => a.date - b.date)
    .map((t, i) => ({ ...t, id: i }));
}
