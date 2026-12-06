import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Run date logic in a timezone west of UTC so local-vs-UTC bugs show up.
    globalSetup: ["./src/lib/__tests__/setup-tz.js"],
    exclude: ["node_modules/**", "dist/**", "e2e/**"],
  },
});
