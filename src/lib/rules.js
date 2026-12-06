import { CATS, CREDIT_CATS } from "./categories.js";
import { normalizeMerchant } from "./merchant.js";
import { readJSON, writeJSON } from "./storage.js";

/* Remembered category rules: [{ match, type, category }]
   match = normalized merchant, type = "debit" | "credit". */
export const RULES_KEY = "ledgerlens-rules";

const validCategory = (type, category) => (type === "credit" ? CREDIT_CATS : CATS).some((c) => c.name === category);
const isRule = (r) =>
  r && typeof r.match === "string" && r.match && (r.type === "debit" || r.type === "credit") && validCategory(r.type, r.category);

export function loadRules(storage) {
  const raw = readJSON(RULES_KEY, [], storage);
  return Array.isArray(raw) ? raw.filter(isRule).map(({ match, type, category }) => ({ match, type, category })) : [];
}
export const saveRules = (rules, storage) => writeJSON(RULES_KEY, rules, storage);

export const ruleFor = (t) => ({ match: normalizeMerchant(t.merchant), type: t.type });

/** Add a rule, replacing any existing rule for the same merchant + type. */
export function upsertRule(rules, rule) {
  if (!isRule(rule)) return rules;
  const rest = rules.filter((r) => !(r.match === rule.match && r.type === rule.type));
  return [...rest, { match: rule.match, type: rule.type, category: rule.category }];
}
export const deleteRule = (rules, index) => rules.filter((_, i) => i !== index);

/** Re-categorize matching rows. Returns the same array contents with new objects only where something changed. */
export function applyRules(txns, rules) {
  if (!rules.length) return txns;
  const map = new Map(rules.map((r) => [r.type + "|" + r.match, r.category]));
  return txns.map((t) => {
    const cat = map.get(t.type + "|" + normalizeMerchant(t.merchant));
    return cat && cat !== t.category ? { ...t, category: cat } : t;
  });
}
