import { expect, type Page } from "@playwright/test";
import { test } from "./test";

// The landing marker: click it, pull it to another spot, and the app finds the throw that lands there.

const START = "./#v=1&u=m&f=Reference~destroyer~BR~26.9~1270~5.5~0.5~8.5~4.5~1~0~0~0~15";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const value = (page: Page, name: string) => page.getByRole("slider", { name: `${name}: drag to change` });
const lands = (page: Page) => page.locator('.outcome [data-name="Lands"] dd');
const card = (page: Page) => page.getByRole("group", { name: "Pull the landing" });
const says = (page: Page) => card(page).getByRole("status");

async function open(page: Page, width = 1280, height = 720): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(START);
  await expect(value(page, "Nose")).toHaveText("0.5°");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}
/** The middle of what a mouse can take hold of on the field: there the pointer becomes a hand. */
async function grip(page: Page): Promise<[number, number]> {
  const find = () =>
    page.evaluate(() => {
      const el = document.querySelector("canvas")!;
      const box = el.getBoundingClientRect();
      const on: [number, number][] = [];
      for (let y = box.top + 3; y < box.bottom; y += 6)
        for (let x = box.left + 3; x < box.right; x += 6) {
          const at = { pointerType: "mouse", pointerId: 77, clientX: x, clientY: y };
          el.dispatchEvent(new PointerEvent("pointermove", at));
          if (el.style.cursor === "grab") on.push([x, y]);
        }
      el.dispatchEvent(new PointerEvent("pointerleave"));
      const middle = (i: 0 | 1) => on.reduce((s, p) => s + p[i], 0) / on.length;
      return on.length ? [middle(0), middle(1)] : null;
    });
  // the marker is there with the first picture, and while the camera glides it moves
  let last: number[] | null = null;
  await expect
    .poll(async () => {
      const was = last;
      last = await find();
      return was && last ? Math.hypot(last[0]! - was[0]!, last[1]! - was[1]!) : 99;
    })
    .toBeLessThan(2);
  return last as unknown as [number, number];
}

/** The whole card is on the screen with a margin, and every button can be pressed. */
async function expectFree(page: Page, width: number, others: string[]): Promise<void> {
  const box = (await card(page).boundingBox())!;
  expect(box.x).toBeGreaterThan(4);
  expect(box.x + box.width).toBeLessThan(width - 4);
  for (const name of ["Launch and hyzer", "Aim and power", "Put it back", "Done", ...others]) {
    const on = await button(page, name)
      .first()
      .evaluate((el) => {
        const b = el.getBoundingClientRect();
        // and no word is cut off at the edge of its button
        const tight = el.scrollWidth > el.clientWidth + 1;
        return !tight && el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      });
    expect(on, name).toBe(true);
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("discflightmaster.met", "1"));
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("click the marker, pull the ring, and the throw has other angles", async ({ page }) => {
  await open(page);
  const [x, y] = await grip(page);
  await page.mouse.move(x, y);
  await expect(page.locator(".hint-pull")).toBeVisible();
  await page.mouse.click(x, y);
  await expect(says(page)).toHaveText("Pull the ring to where the disc should land");
  await expect(button(page, "Above")).toHaveAttribute("aria-pressed", "true");

  const [rx, ry] = await grip(page);
  await page.mouse.move(rx, ry);
  await page.mouse.down();
  await page.mouse.move(rx + 30, ry + 6, { steps: 4 });
  await page.mouse.up();
  await expect(says(page)).toHaveText(/further right: launch 5\.5 to [\d.]+°, hyzer 8\.5 to [\d.−]+°/);
  await expect(value(page, "Hyzer")).not.toHaveText("8.5°");
  await expect(value(page, "Speed")).toHaveText("96.8 km/h");
  // it waits for the Throw button
  await expect(page.getByRole("slider", { name: "Time in the flight" })).toHaveValue("0");

  // the same spot with the other two numbers
  const there = await lands(page).innerText();
  await button(page, "Aim and power").click();
  await expect(says(page)).toHaveText(/further right: aim [\d.]+° right/);
  await expect(value(page, "Hyzer")).toHaveText("8.5°");
  await expect(lands(page)).toHaveText(there);

  // and the throw stays, in the view from before
  await button(page, "Done").click();
  await expect(card(page)).toHaveCount(0);
  await expect(value(page, "Aim")).toHaveText(/right/);
  await expect(button(page, "Flight")).toHaveAttribute("aria-pressed", "true");
});

test("a drag that starts beside the marker turns the camera, and the wheel changes nothing", async ({
  page,
}) => {
  await open(page);
  await button(page, "Above").click();
  const [x, y] = await grip(page);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, 200);
  await page.mouse.move(x + 90, y + 60);
  await page.mouse.down();
  await page.mouse.move(x + 150, y + 90, { steps: 4 });
  await page.mouse.up();
  await expect(card(page)).toHaveCount(0);
  await expect(button(page, "Above")).toHaveAttribute("aria-pressed", "false");
  await expect(value(page, "Hyzer")).toHaveText("8.5°");
  await expect(lands(page)).toContainText(/^1\sm right/);
});

test("without a mouse: the button in the settings, the arrow keys and Escape", async ({ page }) => {
  await open(page);
  await button(page, "Coach").click();
  await button(page, "Reach a spot").click();
  await button(page, "Pull the landing").click();
  await expect(says(page)).toBeVisible();
  await page.locator("canvas").focus();
  for (let i = 0; i < 2; i++) await page.keyboard.press("Shift+ArrowRight");
  await expect(says(page)).toHaveText(/^10\sm further right: launch/);
  await expect(lands(page)).toContainText(/1[01]\sm right/);
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(value(page, "Hyzer")).toHaveText("8.5°");
  await expect(lands(page)).toContainText(/^1\sm right/);
});

for (const [width, height] of [
  [956, 369],
  [440, 760],
  [667, 331],
] as const)
  test(`a finger at ${width} x ${height}: tap the marker, then slide anywhere`, async ({ page }) => {
    await open(page, width, height);
    const [x, y] = await grip(page);
    await page.touchscreen.tap(x, y);
    await expect(says(page)).toHaveText("Slide anywhere on the field to move the landing");
    await expectFree(page, width, ["Throw", "Settings"]);
    // far from the marker, so that the finger hides nothing
    const session = await page.context().newCDPSession(page);
    const from = { x: width * 0.72, y: height * 0.42 };
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", dx?: number) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: dx === undefined ? [] : [{ x: from.x + dx, y: from.y }],
      });
    await touch("touchStart", 0);
    for (const dx of [8, 14, 20]) await touch("touchMove", dx);
    await touch("touchEnd");
    await expect(says(page)).toHaveText(/further right: launch 5\.5 to [\d.]+°/);
    await expect(value(page, "Hyzer")).not.toHaveText("8.5°");
    await button(page, "Put it back").click();
    await expect(value(page, "Hyzer")).toHaveText("8.5°");
    await expect(card(page)).toHaveCount(0);
  });

for (const width of [1440, 1280, 1024, 920])
  test(`in a window ${width} wide nothing lies on anything else, also beside open settings`, async ({
    page,
  }) => {
    await open(page, width, 720);
    const cameras = ["Flight", "Tee", "Close", "Side", "Above", "Fit"];
    await button(page, "Coach").click();
    await button(page, "Reach a spot").click();
    await button(page, "Pull the landing").click();
    await expectFree(page, width, cameras);
    await page
      .locator(".drawer")
      .getByRole("button", { name: "Close the panel" })
      .or(button(page, "Coach"))
      .first()
      .click();
    await expect(page.locator(".drawer")).toHaveCount(0);
    await expectFree(page, width, cameras);
  });

test("moving a landing teaches the graphics chip nothing new at every step", async ({ page }) => {
  // each kind of line has to be translated for the chip once. It was done again for every step of every slider
  await page.addInitScript(() => {
    const count = window as unknown as { links: number };
    count.links = 0;
    const link = WebGL2RenderingContext.prototype.linkProgram;
    WebGL2RenderingContext.prototype.linkProgram = function (program) {
      count.links++;
      link.call(this, program);
    };
  });
  const links = () => page.evaluate(() => (window as unknown as { links: number }).links);
  await open(page);
  await button(page, "Coach").click();
  await button(page, "Reach a spot").click();
  await button(page, "Pull the landing").click();
  await page.locator("canvas").focus();
  const right = async (to: RegExp) => {
    await page.keyboard.press("ArrowRight");
    await expect(says(page)).toHaveText(to);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  await right(/^1\sm further right: launch/);
  await right(/^2\sm further right: launch/);
  // everything that comes a moment after the field has to be translated once as well
  const grown = async () => {
    const was = await links();
    await page.waitForTimeout(700);
    return (await links()) - was;
  };
  await expect.poll(grown).toBe(0);
  const before = await links();
  expect(before).toBeGreaterThan(5);
  for (const m of [3, 4, 5]) await right(new RegExp(`^${m}\\sm further right: launch`));
  expect(await links()).toBe(before);
});
