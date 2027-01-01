// Browser tests. They need local Supabase, and use the Chrome already installed.
// They start their own copy of the built app on port 3100, so a running
// development server is left alone. Set E2E_PORT to use another port.
import { defineConfig } from "@playwright/test";
const port = process.env.E2E_PORT ?? "3100";
export default defineConfig({
  testDir: "tests/e2e", timeout: 60_000, expect: { timeout: 12_000 }, fullyParallel: true, workers: 2, reporter: "list",
  use: { baseURL: `http://localhost:${port}`, channel: "chrome", screenshot: "only-on-failure", launchOptions: { args: ["--enable-unsafe-swiftshader"] } },
  webServer: { command: `npm start -- -p ${port}`, url: `http://localhost:${port}/login`, reuseExistingServer: true, env: { ANTHROPIC_API_KEY: "" } },
});
