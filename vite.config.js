import { readFileSync } from "node:fs";
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Apply the same security headers as vercel.json to `vite preview`, so the CSP can
// be checked locally against the production build.
const vercel = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8"));
const previewHeaders = Object.fromEntries(
  vercel.headers.flatMap((h) => h.headers.map(({ key, value }) => [key, value])),
);

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  preview: { headers: previewHeaders },
})
