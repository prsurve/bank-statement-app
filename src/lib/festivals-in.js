/* Major Indian festivals, 2024-2028, as ISO dates. Used only to tag whole months
   ("this month contains Diwali"), so being off by a day or two never matters unless
   a date sits right at a month boundary. Lunar dates are announced yearly: treat the
   later years as approximate. */
export const FESTIVALS = [
  { name: "Pongal", dates: ["2024-01-15", "2025-01-14", "2026-01-14", "2027-01-14", "2028-01-15"] },
  { name: "Holi", dates: ["2024-03-25", "2025-03-14", "2026-03-04", "2027-03-22", "2028-03-11"] },
  { name: "Onam", dates: ["2024-09-15", "2025-09-05", "2026-08-26", "2027-09-12", "2028-09-01"] },
  { name: "Dussehra", dates: ["2024-10-12", "2025-10-02", "2026-10-20", "2027-10-09", "2028-09-28"] },
  { name: "Diwali", dates: ["2024-11-01", "2025-10-20", "2026-11-08", "2027-10-29", "2028-10-17"] },
];

/** Festival names that fall in a "YYYY-MM" month. */
export function festivalsInMonth(key) {
  return FESTIVALS.filter((f) => f.dates.some((d) => d.startsWith(key))).map((f) => f.name);
}
