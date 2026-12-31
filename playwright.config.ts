import { defineConfig, devices } from "@playwright/test";

// Runs against the built app, the same files that are published.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  // every test has its own browser context, so tests of one file can run side by side
  fullyParallel: true,
  workers: 4,
  reporter: "line",
  use: {
    baseURL: "http://localhost:4173/",
    trace: "off",
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  webServer: {
    command: "npm run build && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173/",
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
