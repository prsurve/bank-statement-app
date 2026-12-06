// Generates fixtures/synthetic-5000.csv: 5,000 FAKE transactions for performance
// testing. Deterministic (seeded) and contains no real data.
import { writeFileSync } from "node:fs";

let seed = 20260101;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const merchants = ["SWIGGY", "ZOMATO", "AMAZON PAY", "FLIPKART", "UBER INDIA", "BIGBASKET", "BLINKIT", "NETFLIX", "SPOTIFY", "AIRTEL POSTPAID", "APOLLO PHARMACY", "DMART", "HPCL PETROL", "MYNTRA", "BOOKMYSHOW", "RAPIDO", "KFC", "STARBUCKS", "ZERODHA", "ATM WDL", "SMS CHRG"];
const people = ["A KUMAR", "B SHARMA", "C IYER", "D PATEL", "E KHAN", "F REDDY"];
const rows = [["Date", "Narration", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"]];
let bal = 50000;
const start = new Date(2023, 0, 1);
for (let i = 0; i < 5000; i++) {
  const d = new Date(start.getTime() + Math.floor((i / 5000) * 1095) * 86400000);
  const dd = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  const credit = rnd() < 0.12;
  let desc, amt;
  if (credit) {
    desc = rnd() < 0.3 ? `NEFT CR SALARY FAKECORP ${1000 + i}` : `UPI/CR/${700000 + i}/${pick(people)}/OKAXIS/payback`;
    amt = Math.round((500 + rnd() * 40000) * 100) / 100;
    bal += amt;
  } else {
    desc = `UPI/DR/${600000 + i}/${pick(merchants)}/ICIC/order`;
    amt = Math.round((20 + rnd() * 3000) * 100) / 100;
    bal -= amt;
  }
  if (bal < 1000) { bal += 30000; rows.push([dd, `NEFT CR TOPUP ${i}`, "", "30000.00", bal.toFixed(2)]); }
  rows.push([dd, desc, credit ? "" : amt.toFixed(2), credit ? amt.toFixed(2) : "", bal.toFixed(2)]);
}
writeFileSync(new URL("../fixtures/synthetic-5000.csv", import.meta.url), rows.map((r) => r.join(",")).join("\n") + "\n");
console.log("rows:", rows.length - 1);
