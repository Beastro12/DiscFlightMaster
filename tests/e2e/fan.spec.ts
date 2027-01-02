import { expect, type Page } from "@playwright/test";
import { test } from "./test";

// The numbers in the bar: rest on one and the field shows what it does, drag it to change it, click it for the settings.

const START = "./#v=1&u=m&f=Reference~destroyer~BR~26.9~1270~5.5~0.5~8.5~4.5~1~0~0~0~15";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const value = (page: Page, name: string) => page.getByRole("slider", { name: `${name}: drag to change` });
const said = (page: Page) => page.locator(".said .fan");
const carry = (page: Page) => page.locator('.outcome [data-name="Carry"] dd');
const release = (page: Page) => page.locator(".release .value").allInnerTexts();
/** longer than a pointer has to rest */
const REST = 450;

async function open(page: Page, width = 1280, height = 720): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(START);
  await expect(value(page, "Nose")).toHaveText("0.5°");
  // with the letters of the page the numbers move a little
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}
async function middle(page: Page, name: string): Promise<[number, number]> {
  const b = (await value(page, name).boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2];
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("discflightmaster.met", "1"));
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("resting on a number opens the fan, leaving closes it, and passing by does nothing", async ({
  page,
}) => {
  await open(page);
  const [x, y] = await middle(page, "Nose");
  // across the whole bar, as on the way to somewhere else
  const [from] = await middle(page, "Speed");
  const [to] = await middle(page, "Wind");
  await page.mouse.move(from, y);
  await page.mouse.move(to, y, { steps: 12 });
  await page.mouse.move(to, y - 300);
  await page.waitForTimeout(REST);
  await expect(said(page)).toHaveCount(0);

  await page.mouse.move(x, y);
  await expect(said(page)).toHaveText(/^Nose −2\.5° to 3\.5°, all else the same: 100 to 124/);
  await page.mouse.move(x, y - 300);
  await expect(said(page)).toHaveCount(0);
});

test("no number slides away when the range beside the distance arrives", async ({ page }) => {
  await open(page);
  const [x] = await middle(page, "Wind");
  await expect(page.locator(".outcome .between")).toBeVisible({ timeout: 15_000 });
  expect(Math.abs((await middle(page, "Wind"))[0] - x)).toBeLessThan(2);
});

test("a line of the fan and the number dragged to its value say the same", async ({ page }) => {
  await open(page);
  const [x, y] = await middle(page, "Nose");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 24, y, { steps: 3 });
  // the throw does not start, and the field shows both paths
  await expect(value(page, "Nose")).toHaveText("−1.0°");
  await page.mouse.move(x + 48, y, { steps: 3 });
  await page.mouse.up();
  await expect(value(page, "Nose")).toHaveText("3.5°");
  await expect(carry(page)).toContainText("111");
  await expect(page.getByRole("slider", { name: "Time in the flight" })).toHaveValue("0");
  // and the click after a drag opens nothing
  await expect(page.locator(".drawer")).toHaveCount(0);

  await button(page, "Nose back to 0.5°").click();
  await expect(value(page, "Nose")).toHaveText("0.5°");
  await expect(carry(page)).toContainText("124");
  await expect(page.locator(".was")).toHaveCount(0);
});

test("Shift and the arrow keys change a number too", async ({ page }) => {
  await open(page);
  const [x, y] = await middle(page, "Hyzer");
  await page.mouse.move(x, y);
  await page.keyboard.down("Shift");
  await page.mouse.down();
  await page.mouse.move(x + 24, y);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(value(page, "Hyzer")).toHaveText("8.8°");
  await value(page, "Speed").focus();
  await page.keyboard.press("ArrowRight");
  await expect(value(page, "Speed")).toHaveText("97.0 km/h");
  await page.keyboard.press("ArrowLeft");
  await expect(value(page, "Speed")).toHaveText("96.0 km/h");
});

test("a click, a double click and the wheel over a number change nothing", async ({ page }) => {
  await open(page);
  const before = await release(page);
  for (const name of ["Speed", "Nose", "Wobble"]) {
    const [x, y] = await middle(page, name);
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 300);
    await page.mouse.wheel(0, -300);
    await page.mouse.click(x, y);
    await expect(button(page, "Close the panel").or(page.locator(".drawer")).first()).toBeVisible();
    await page.mouse.dblclick(x, y);
    await page.keyboard.press("Escape");
  }
  expect(await release(page)).toEqual(before);
});

test("wind has two parts: its strength and where it comes from", async ({ page }) => {
  await open(page);
  let [x, y] = await middle(page, "Wind");
  await page.mouse.move(x, y);
  await expect(said(page)).toContainText("No wind is set. 14 km/h from eight sides");
  await page.mouse.down();
  await page.mouse.move(x + 80, y, { steps: 4 });
  await page.mouse.up();
  await expect(value(page, "Wind")).toHaveText("10.0 km/h");
  [x, y] = await middle(page, "Wind from");
  const before = await value(page, "Wind from").getAttribute("aria-valuenow");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 4 });
  await page.mouse.up();
  await expect(value(page, "Wind from")).not.toHaveAttribute("aria-valuenow", before!);
  await button(page, "Wind back to None").click();
  await expect(value(page, "Wind")).toHaveText("None");
});

test("no fan for a result that is a secret, nor in the middle of a flight", async ({ page }) => {
  await open(page);
  const clock = page.getByRole("slider", { name: "Time in the flight" });
  const rest = async () => {
    const [x, y] = await middle(page, "Nose");
    await page.mouse.move(x, y - 300);
    await page.mouse.move(x, y);
    await page.waitForTimeout(REST);
  };
  await clock.fill("2");
  await rest();
  await expect(said(page)).toHaveCount(0);
  await clock.fill("0");
  await rest();
  await expect(said(page)).toHaveCount(1);
  await button(page, "Lines").click();
  await page.getByRole("switch", { name: /^Path before the throw/ }).click();
  await page.keyboard.press("Escape");
  await rest();
  await expect(said(page)).toHaveCount(0);
});

for (const [width, height] of [
  [956, 369],
  [440, 760],
] as const)
  test(`a finger at ${width} x ${height}: a tap opens the settings, a swipe does nothing, holding opens the fan, sliding changes it`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, width, height);
    const [x, y] = await middle(page, "Hyzer");
    const session = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: at === undefined ? [] : [{ x: at, y }],
      });
    const pad = page.locator(".aim");
    await expect(pad).toBeVisible();
    await touch("touchStart", x);
    for (const d of [15, 40, 80]) await touch("touchMove", x + d);
    await touch("touchEnd");
    await expect(value(page, "Hyzer")).toHaveText("8.5°");
    await expect(page.locator(".drawer")).toHaveCount(0);

    await touch("touchStart", x);
    await expect(said(page)).toHaveText(/^Hyzer 2\.5° to 14\.5°, all else the same/);
    const line = (await said(page).boundingBox())!;
    expect(line.x).toBeGreaterThanOrEqual(0);
    expect(line.x + line.width).toBeLessThanOrEqual(width);
    // nothing that can be seen lies under the sentence
    if (await pad.isVisible()) {
      const at = (await pad.boundingBox())!;
      const clear = at.x >= line.x + line.width || line.x >= at.x + at.width;
      expect(clear || at.y >= line.y + line.height || line.y >= at.y + at.height).toBe(true);
    }
    for (const d of [6, 20, 40]) await touch("touchMove", x + d);
    await expect(page.locator(".above")).toHaveText("Hyzer 13.0°");
    const above = (await page.locator(".above").boundingBox())!;
    expect(above.x).toBeGreaterThanOrEqual(0);
    expect(above.x + above.width).toBeLessThanOrEqual(width);
    expect(above.y + above.height).toBeLessThan(y - 15);
    await touch("touchEnd");
    await expect(page.locator(".above")).toHaveCount(0);
    await expect(value(page, "Hyzer")).toHaveText("13.0°");
    await expect(page.locator(".drawer")).toHaveCount(0);

    await touch("touchStart", x);
    await touch("touchEnd");
    await expect(page.locator(".drawer")).toBeVisible();
  });
