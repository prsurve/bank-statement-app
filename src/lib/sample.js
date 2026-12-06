import { categorize } from "./categories.js";
import { merchantOf } from "./parse.js";

/* ---------- sample data ---------- */
export function sampleTxns() {
  const raw = [
    ["01","NEFT CR SALARY ACME TECH PVT LTD", 0, 85000],
    ["02","UPI/DR/6001/ZEPTO/YBL/groceries", 842, 0],
    ["02","UPI/DR/6002/SWIGGY/ICIC/order", 412, 0],
    ["03","POS AMAZON PAY INDIA", 2599, 0],
    ["04","UPI/DR/6003/RAHUL SHARMA/OKAXIS/rent share", 12000, 0],
    ["05","ACH DR NETFLIX ENTERTAINMENT", 649, 0],
    ["05","UPI/DR/6004/BLINKIT/YBL", 1230, 0],
    ["06","UPI/DR/6005/UBER INDIA/HDFC", 314, 0],
    ["07","ATM WDL MG ROAD", 5000, 0],
    ["08","UPI/DR/6006/ZOMATO/PAYTM", 386, 0],
    ["09","BILLDESK AIRTEL POSTPAID", 599, 0],
    ["10","UPI/DR/6007/DMART/ICIC", 2140, 0],
    ["11","SIP ZERODHA MUTUAL FUND", 10000, 0],
    ["17","UPI/DR/6020/ZERODHA BROKING/YBL/funds add", 5000, 0],
    ["12","UPI/DR/6008/APOLLO PHARMACY/SBI", 468, 0],
    ["13","UPI/CR/7001/PRIYA VERMA/OKHDFC/dinner split", 0, 650],
    ["14","POS MYNTRA DESIGNS", 1899, 0],
    ["15","UPI/DR/6009/HPCL PETROL PUMP/YBL", 2000, 0],
    ["16","UPI/DR/6010/SWIGGY INSTAMART/ICIC", 765, 0],
    ["18","IMPS DR EMI BAJAJ FINSERV", 4500, 0],
    ["19","UPI/DR/6011/BOOKMYSHOW/PAYTM", 780, 0],
    ["20","UPI/DR/6012/ZOMATO/PAYTM", 512, 0],
    ["21","INT.CR SAVINGS INTEREST", 0, 214],
    ["22","UPI/DR/6013/BIGBASKET/HDFC", 1670, 0],
    ["24","UPI/DR/6014/OLA CABS/YBL", 268, 0],
    ["25","POS FLIPKART INTERNET", 3450, 0],
    ["26","UPI/DR/6015/KFC RESTAURANT/ICIC", 540, 0],
    ["27","SMS CHRG QUARTERLY GST", 29.5, 0],
    ["28","UPI/DR/6016/JIO RECHARGE/YBL", 349, 0],
    ["28","UPI/CR/7002/AMAZON REFUND", 0, 899],
    ["29","UPI/DR/6017/RAPIDO/PAYTM", 96, 0],
  ];
  const build = (month, d, desc, dr, cr) => {
    const isCredit = cr > 0;
    return {
      date: new Date(2026, month, +d),
      desc,
      amount: isCredit ? cr : dr,
      type: isCredit ? "credit" : "debit",
      category: categorize(desc, isCredit),
      merchant: merchantOf(desc),
      balance: null,
    };
  };
  const all = raw.map(([d, desc, dr, cr]) => build(5, d, desc, dr, cr));

  // Jan-May: the same recurring items plus varied everyday spending, so the monthly
  // view, month-over-month, budgets and subscription detection have something to show.
  let seed = 5;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const between = (lo, hi) => Math.round(lo + rnd() * (hi - lo));
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const day = () => between(1, 28);
  for (let m = 0; m < 5; m++) {
    const add = (d, desc, dr, cr = 0) => all.push(build(m, d, desc, dr, cr));
    add(1, "NEFT CR SALARY ACME TECH PVT LTD", 0, 85000);
    add(4, "UPI/DR/6003/RAHUL SHARMA/OKAXIS/rent share", 12000);
    add(5, "ACH DR NETFLIX ENTERTAINMENT", 649);
    add(9, "BILLDESK AIRTEL POSTPAID", 599);
    add(11, "SIP ZERODHA MUTUAL FUND", 10000);
    add(17, "UPI/DR/6020/ZERODHA BROKING/YBL/funds add", 5000);
    add(18, "IMPS DR EMI BAJAJ FINSERV", 4500);
    add(21, "INT.CR SAVINGS INTEREST", 0, between(190, 230));
    add(28, "UPI/DR/6016/JIO RECHARGE/YBL", 349);
    for (let k = 0; k < 4; k++) add(day(), "UPI/DR/6002/SWIGGY/ICIC/order", between(180, 700));
    for (let k = 0; k < 2; k++) add(day(), "UPI/DR/6006/ZOMATO/PAYTM", between(250, 650));
    for (let k = 0; k < 3; k++) add(day(), pick(["UPI/DR/6001/ZEPTO/YBL/groceries", "UPI/DR/6005/BLINKIT/YBL", "UPI/DR/6013/BIGBASKET/HDFC", "UPI/DR/6007/DMART/ICIC"]), between(500, 2400));
    for (let k = 0; k < 3; k++) add(day(), pick(["UPI/DR/6005/UBER INDIA/HDFC", "UPI/DR/6014/OLA CABS/YBL", "UPI/DR/6017/RAPIDO/PAYTM"]), between(90, 420));
    add(day(), "UPI/DR/6009/HPCL PETROL PUMP/YBL", between(1500, 2600));
    for (let k = 0; k < 2; k++) add(day(), pick(["POS AMAZON PAY INDIA", "POS FLIPKART INTERNET", "POS MYNTRA DESIGNS"]), between(900, 4200));
    add(day(), "ATM WDL MG ROAD", 5000);
    add(day(), "UPI/DR/6008/APOLLO PHARMACY/SBI", between(200, 900));
    add(day(), "UPI/DR/6011/BOOKMYSHOW/PAYTM", between(400, 1100));
    if (m % 2 === 0) add(day(), "UPI/CR/7001/PRIYA VERMA/OKHDFC/dinner split", 0, between(300, 900));
  }
  return all.sort((a, b) => a.date - b.date).map((t, i) => ({ ...t, id: i }));
}
