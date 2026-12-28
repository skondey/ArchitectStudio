// Browser tests. They need local Supabase, and use the Chrome already installed.
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e", timeout: 60_000, expect: { timeout: 12_000 }, fullyParallel: true, workers: 3, reporter: "list",
  use: { baseURL: "http://localhost:3000", channel: "chrome", screenshot: "only-on-failure", launchOptions: { args: ["--enable-unsafe-swiftshader"] } },
  webServer: { command: "npm start", url: "http://localhost:3000/login", reuseExistingServer: true, env: { ANTHROPIC_API_KEY: "" } },
});
