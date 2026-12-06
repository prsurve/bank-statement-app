/** Key used to group the "same" merchant: lowercase letters only, single spaces. */
export function normalizeMerchant(name) {
  return String(name || "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
}
