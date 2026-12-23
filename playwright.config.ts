import { defineConfig } from "@playwright/test"

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:3106",
    browserName: "chromium",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run build && npm run start -- --hostname 127.0.0.1 --port 3106",
    url: "http://127.0.0.1:3106/login",
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      // Deliberately unreachable local backend: never test against production.
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-test-publishable-key",
      SUPABASE_SERVICE_ROLE_KEY: "local-test-service-key",
      APP_URL: "http://127.0.0.1:3106",
    },
  },
})
