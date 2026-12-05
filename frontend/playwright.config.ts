import { defineConfig } from "@playwright/test";

// Roda contra o sistema já de pé (sh scripts/demo-offline.sh ou docker compose). Só por disparo manual, nunca no CI.
export default defineConfig({
  testDir: "e2e",
  timeout: 300_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.GUARDA_URL ?? "http://localhost", trace: "retain-on-failure" },
});
