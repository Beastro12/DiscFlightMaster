import { defineConfig, devices } from "@playwright/test";

// GitHub's machines have no graphics card: the processor draws every 3D picture. Four browsers at once starve
// each other there, so run two and give them time.
const slow = Boolean(process.env.CI);

// Runs against the built app, the same files that are published.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: slow ? 90_000 : 30_000,
  expect: { timeout: slow ? 15_000 : 5_000 },
  // every test has its own browser context, so tests of one file can run side by side
  fullyParallel: true,
  workers: slow ? 2 : 4,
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
    { name: "desktop", testMatch: "app.spec.ts", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", testMatch: "phone.spec.ts", use: { ...devices["Pixel 7"] } },
  ],
});
