import { describe, it, expect } from "vitest";
import { categorize, investKind } from "../categories.js";

describe("categorize", () => {
  it.each([
    ["UPI/DR/6002/SWIGGY/ICIC/order", "Food & Dining"],
    ["ACH DR NETFLIX ENTERTAINMENT", "Entertainment"],
    ["Netflix.com", "Entertainment"],
    ["SMS CHRG QUARTERLY GST", "Fees & Charges"],
    ["Monthly fee", "Fees & Charges"],
    ["IMPS DR EMI BAJAJ FINSERV", "EMI & Loans"],
    ["ATM WDL MG ROAD", "ATM / Cash"],
    ["UPI/DR/6004/RAHUL SHARMA/OKAXIS/rent share", "Rent & Housing"],
  ])("%s -> %s", (desc, cat) => {
    expect(categorize(desc, false)).toBe(cat);
  });

  it.each([
    ["Blue Tokai Coffee", "Fees & Charges"],
    ["PREMIUM MEMBERSHIP", "EMI & Loans"],
    ["Current a/c transfer", "Rent & Housing"],
    ["COCA COLA BOTTLING", "Transport & Fuel"],
  ])("%s is not %s (bug 2)", (desc, cat) => {
    expect(categorize(desc, false)).not.toBe(cat);
  });

  it("credits", () => {
    expect(categorize("NEFT CR SALARY ACME", true)).toBe("Salary");
    expect(categorize("Amazon refund", true)).toBe("Refund / Cashback");
    expect(categorize("Friend sent money", true)).toBe("Money Received");
  });
  it("keywords with special characters still match", () => {
    expect(categorize("PAYMENT H&M ONLINE", false)).toBe("Shopping");
    expect(categorize("DISNEY+ SUBSCRIPTION", false)).toBe("Entertainment");
  });
});

describe("investKind", () => {
  it("classifies mutual funds and brokers", () => {
    expect(investKind("SIP ZERODHA MUTUAL FUND")).toBe("Mutual Fund");
    expect(investKind("UPI/ZERODHA BROKING/funds add")).toBe("Stock Broker");
    expect(investKind("PPF deposit")).toBe("Other Investment");
  });
  it("does not substring match", () => {
    expect(investKind("KITEBOARD SHOP")).toBe("Other Investment");
    expect(investKind("CAMSHAFT PARTS")).toBe("Other Investment");
  });
});
