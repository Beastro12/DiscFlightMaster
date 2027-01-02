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
  // the list says how long each test took, so a test that comes near its limit is seen before it fails
  reporter: slow ? "list" : "line",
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
    // A quarter dot per point: the field fills the window, and a processor that draws it alone needs over a second for a
    // picture with all of them. What is on the screen stays the same, and these tests do not look at the picture. With
    // half a dot the finer field took 20 s for one run-up, here. With a quarter it takes 10, as the field before it did.
    {
      name: "desktop",
      testMatch: "app.spec.ts",
      use: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 0.25 },
    },
    // The layout of a wide window. The two tests that count coloured dots ask for every dot themselves.
    {
      name: "layout",
      testMatch: "desk.spec.ts",
      use: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.25 },
    },
    // The numbers in the bar and the landing that is pulled, by mouse and by finger. Again it is not the picture that is looked at.
    {
      name: "bar",
      testMatch: /(fan|pull)\.spec\.ts/,
      use: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.25, hasTouch: true },
    },
    // Half a dot per point, for the same reason. The tests of a phone's own sharpness ask for it themselves.
    { name: "phone", testMatch: "phone.spec.ts", use: { ...devices["Pixel 7"], deviceScaleFactor: 0.5 } },
  ],
});
