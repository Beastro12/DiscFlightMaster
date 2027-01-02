import { expect, type Page, test } from "@playwright/test";
import { holdTime, passUntil } from "./clock";

const START = "./#v=1&u=m&f=Reference~destroyer~BR~26.8224~1100~9~0~0~0~1~0~0~0~15";
const clock = (page: Page) => page.getByRole("slider", { name: "Time in the flight" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const pad = (page: Page) => page.getByRole("button", { name: /^Aim: / });
const card = (page: Page, name: string) =>
  page
    .locator(".card dl > div")
    .filter({ has: page.locator("dt", { hasText: new RegExp(`^${name}(was|$)`) }) })
    .locator("dd");

/** Opens the page as a phone shows it, with the room kept free that the camera island and the corners take. */
async function open(page: Page, width: number, height: number, at = START, first = false) {
  await page.setViewportSize({ width, height });
  // the card of a first visit has its own test
  if (!first) await page.addInitScript(() => localStorage.setItem("discflightmaster.met", "1"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(at);
  const cut =
    width < height
      ? height > 900
        ? "--cut-top:62px;--cut-below:34px"
        : ""
      : width > 800
        ? "--cut-left:62px;--cut-right:62px;--cut-below:20px"
        : "";
  await page.addStyleTag({ content: `:root{${cut.replaceAll(";", "!important;")}!important}` });
  await expect(page.locator(".card .numbers")).toBeVisible();
}
/** Share of the screen where nothing lies over the field, percent. */
const free = (page: Page) =>
  page.evaluate(() => {
    const over = [
      ".numbers",
      ".playback",
      ".drawer",
      ".aim",
      ".gear",
      ".bar > *",
      ".cameras > *",
      ".versus",
      ".notices",
    ]
      .flatMap((s) => [...document.querySelectorAll(s)])
      .filter((e) => getComputedStyle(e).visibility !== "hidden")
      .map((e) => e.getBoundingClientRect());
    let [clear, all] = [0, 0];
    for (let y = 1; y < innerHeight; y += 3)
      for (let x = 1; x < innerWidth; x += 3) {
        all++;
        if (!over.some((r) => x >= r.left && x < r.right && y >= r.top && y < r.bottom)) clear++;
      }
    const field = document.querySelector(".field3d")!.getBoundingClientRect();
    return { free: (100 * clear) / all, field: [field.width, field.height] };
  });

// An iPhone 17 Pro Max in Edge has 956 x 369 (measured). The others: taller bars, saved as an app, smaller phones.
for (const [width, height, least] of [
  [956, 369, 69],
  [956, 300, 60],
  // 74 until the button for the throws on the field came: it covers 1 %
  [956, 440, 73],
  [667, 375, 66],
  [440, 740, 65],
  [440, 640, 60],
  [440, 956, 70],
] as const)
  test(`the flight has the screen at ${width} x ${height}, and every button is whole`, async ({ page }) => {
    await open(page, width, height);
    const got = await free(page);
    expect(got.free).toBeGreaterThan(least);
    expect(got.field).toEqual([width, height]);
    const island = width > height && width > 800 ? 62 : 0;
    const inside = async () => {
      for (const b of await page.locator(".phone .stage button:not(.opener):visible").all()) {
        const r = (await b.boundingBox())!;
        const name = await b.innerText();
        expect(r.x, name).toBeGreaterThanOrEqual(island);
        expect(r.x + r.width, name).toBeLessThanOrEqual(width - island + 0.5);
        expect(r.y, name).toBeGreaterThanOrEqual(0);
        expect(r.y + r.height, name).toBeLessThanOrEqual(height);
      }
    };
    await inside();
    // every number of the throw in one look, none cut off
    for (const name of [
      "Speed",
      "Spin",
      "Launch",
      "Aim",
      "Nose",
      "Hyzer",
      "Wobble",
      "Wind",
      "Carry",
      "Lands",
      "Peak",
    ]) {
      await expect(card(page, name)).toBeInViewport({ ratio: 1 });
      expect(await card(page, name).evaluate((e) => e.scrollWidth - e.clientWidth), name).toBeLessThanOrEqual(
        1,
      );
    }
    // the settings: every part, no list longer than two and a half screens, nothing to push sideways
    await button(page, "Settings").click();
    for (const part of ["Throw", "Disc", "Place", "Coach", "Result"]) {
      await page.locator(".drawer nav button", { hasText: part }).click();
      const body = page.locator(".drawer-body");
      expect(await body.evaluate((e) => e.scrollWidth - e.clientWidth), part).toBeLessThanOrEqual(0);
    }
    await expect(page.locator(".phone .playback .play")).toBeInViewport({ ratio: 1 });
    await button(page, "Close the settings").click();
    await expect(page.locator(".drawer")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
  });

for (const [width, height] of [
  [956, 369],
  [667, 331],
  [440, 760],
] as const)
  test(`a first visit at ${width} x ${height} is shown where to start, once, after the first throw`, async ({
    page,
  }) => {
    await open(page, width, height, "./", true);
    const welcome = page.getByRole("region", { name: "Your turn" });
    await clock(page).press("End");
    await expect(welcome).toBeVisible();
    // it hides neither the button to throw nor the result
    const box = (await welcome.boundingBox())!;
    for (const free of [page.locator(".playback .play"), card(page, "Carry"), card(page, "Speed")]) {
      const r = (await free.boundingBox())!;
      const apart = r.y >= box.y + box.height || r.x >= box.x + box.width || r.x + r.width <= box.x;
      expect(apart, JSON.stringify([box, r])).toBe(true);
    }
    await welcome.getByRole("button", { name: /^Pick one of \d+ discs$/ }).click();
    await expect(page.locator(".drawer nav button", { hasText: "Disc" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await button(page, "Close the settings").click();
    await expect(welcome).toHaveCount(0);
    await page.reload();
    await clock(page).press("End");
    await expect(card(page, "Carry")).toBeVisible();
    await expect(welcome).toHaveCount(0);
  });

test("a friend who opens a shared throw is shown where to start, and nothing else", async ({ page }) => {
  await open(page, 956, 369, START, true);
  await clock(page).press("End");
  await expect(page.getByRole("region", { name: "Your turn" })).toBeVisible();
  await expect(page.locator(".notices")).toHaveCount(0);
});

for (const [width, height] of [
  [956, 369],
  [440, 760],
  [667, 331],
] as const)
  test(`a friend's throw at ${width} x ${height} leaves every setting free for who was here before`, async ({
    page,
  }) => {
    await open(page, width, height, "./");
    await page.goto("about:blank");
    await open(page, width, height, START);
    const line = page.locator(".theirs");
    await expect(line).toBeVisible();
    await button(page, "Settings").click();
    const tabs = page.locator(".drawer nav button:not([aria-label])");
    // the names stand apart, and none runs over its own tab
    for (const t of await tabs.all())
      expect(
        await t.evaluate((b) => b.scrollWidth - b.clientWidth),
        (await t.textContent())!,
      ).toBeLessThanOrEqual(0);
    for (let i = 0; i < (await tabs.count()); i++) {
      // a click fails when something lies over the button. It waits for two or three pictures first, and without a
      // graphics card each can take a second
      await tabs.nth(i).click({ timeout: 15_000 });
      await expect(tabs.nth(i)).toHaveAttribute("aria-current", "true");
    }
    await button(page, "Close the settings").click();
    const readable = await line
      .locator("button")
      .first()
      .evaluate((b) => {
        const { color, backgroundColor } = getComputedStyle(b);
        return color !== backgroundColor;
      });
    expect(readable).toBe(true);
    // it lies over no button either, and can be closed without deciding anything
    const box = (await line.boundingBox())!;
    for (const b of await page.locator("main button:visible").all()) {
      // its own buttons belong to it
      if (await b.evaluate((e) => !!e.closest(".theirs"))) continue;
      const r = (await b.boundingBox())!;
      const apart =
        r.y >= box.y + box.height ||
        r.y + r.height <= box.y ||
        r.x >= box.x + box.width ||
        r.x + r.width <= box.x;
      expect(apart, `${await b.textContent()} ${JSON.stringify([box, r])}`).toBe(true);
    }
    await button(page, "Close this line").click();
    await expect(line).toHaveCount(0);
  });

test("who sees a wrong flight can report it with the throws filled in", async ({ page }) => {
  await open(page, 956, 369);
  await button(page, "Settings").click();
  await button(page, "More").click();
  const link = page.getByRole("link", { name: /^Does a flight look wrong/ });
  // look at the address only: nothing is opened at GitHub from a test
  await link.evaluate((a) => a.addEventListener("click", (e) => e.preventDefault()));
  await link.click();
  const to = new URL((await link.getAttribute("href"))!);
  expect(to.origin + to.pathname).toBe("https://github.com/Beastro12/DiscFlightMaster/issues/new");
  expect(to.searchParams.get("body")).toContain("#v=1&u=m&f=Reference~destroyer~BRg~26.8224");
});

test("settings change the throw, numbers open the settings they come from", async ({ page }) => {
  await open(page, 956, 369);
  await page.getByRole("slider", { name: "Speed: drag to change" }).click();
  const nose = page.getByRole("textbox", { name: "Nose", exact: true });
  await nose.fill("3");
  await nose.press("Enter");
  await expect(card(page, "Carry")).not.toContainText("121");
  await expect(page.locator(".versus")).toHaveText(/[+\u2212]\d+\sm/);
  await page.locator(".drawer nav button", { hasText: "Place" }).click();
  await page.getByRole("combobox", { name: "Place" }).selectOption("Uphill");
  await button(page, "Close the settings").click();
  // what is not normal stands in the picture
  await expect(button(page, "Disc and place")).toContainText("Uphill");
  await button(page, "All results").click();
  await expect(page.locator(".drawer .distance")).toBeVisible();
  // turned upright, the picture and the throw stay
  await page.setViewportSize({ width: 440, height: 740 });
  await expect(page.locator(".sim.upright")).toHaveCount(1);
  await expect(card(page, "Carry")).toBeVisible();
});

test("what to work on is a part of Coach, and nothing to push sideways", async ({ page }) => {
  await open(page, 956, 369);
  await button(page, "Settings").click();
  await page.locator(".drawer nav button", { hasText: "Coach" }).click();
  await button(page, "Work on").click();
  await button(page, "Straighter").click();
  const step = page.locator(".drawer .step").first();
  await expect(step).toBeVisible({ timeout: 25_000 });
  const body = page.locator(".drawer-body");
  expect(await body.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await step.click();
  await expect(step).toHaveAttribute("aria-pressed", "true");
  // the picture says that this is not the own throw
  await expect(page.locator(".said")).toContainText("Only trying:");
});

test("the shots for a basket stay on the field when the settings close", async ({ page }) => {
  // one disc is enough to see it work
  await page.addInitScript(() => localStorage.setItem("discflightmaster.bag.v1", "[]"));
  await open(page, 956, 369);
  await button(page, "Settings").click();
  await page.locator(".drawer nav button", { hasText: "Coach" }).click();
  await button(page, "Basket at 80\u00a0m").click();
  const shots = page.locator(".shots button.shot");
  await expect(shots.first()).toContainText("Best here", { timeout: 40_000 });
  expect(await shots.count()).toBeGreaterThan(2);
  const body = page.locator(".drawer-body");
  expect(await body.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await shots.nth(1).click();
  await expect(shots.nth(1)).toHaveAttribute("aria-pressed", "true");
  const many = await shots.count();
  await button(page, "Close the settings").click();
  // the same shots as buttons on the picture, with their colours
  await expect(page.locator(".picks button")).toHaveCount(many);
  await expect(page.locator(".said .met")).toContainText("basket");
  // the own throw comes back with its own settings
  await button(page, "Settings").click();
  await page.locator(".drawer nav button", { hasText: "Throw" }).click();
  await expect(page.locator(".picks button")).toHaveCount(0);
});

test("a minus for number keypads that have none", async ({ page }) => {
  await open(page, 956, 369);
  await page.getByRole("slider", { name: "Speed: drag to change" }).click();
  const nose = page.getByRole("textbox", { name: "Nose", exact: true });
  const flip = button(page, "Plus or minus: nose");
  await expect(flip).toBeHidden();
  await nose.fill("3");
  await flip.click();
  await expect(nose).toHaveValue("-3");
  await nose.press("Enter");
  await expect(nose).toHaveValue("-3");
  // a speed cannot go below zero
  await page.getByRole("textbox", { name: "Speed", exact: true }).focus();
  await expect(button(page, "Plus or minus: speed")).toHaveCount(0);
});

test("the thumb pad aims to a tenth of a degree", async ({ page }) => {
  await open(page, 956, 369);
  const { x, y, width } = (await pad(page).boundingBox())!;
  const [cx, cy] = [x + width / 2, y + width / 2];
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  // slowly: 15 pixels are about half a degree
  for (let i = 1; i <= 15; i++) {
    await page.mouse.move(cx + i, cy);
    await page.waitForTimeout(25);
  }
  await expect(page.locator(".aiming b")).toHaveText(/^0\.\d° right$/);
  await page.mouse.up();
  await expect(card(page, "Aim")).toHaveText(/^0\.\d° right$/);
  // double tap: straight ahead
  await pad(page).dblclick();
  await expect(card(page, "Aim")).toHaveText("Straight");
});

test("the thumb pad leaves the picture while the disc flies", async ({ page }) => {
  await open(page, 667, 375);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await holdTime(page);
  await page.reload();
  // nothing flies by itself for who was here before
  await page.locator(".play").click();
  const pause = page.locator(".play", { hasText: "Pause" });
  await passUntil(page, () => pause.isVisible());
  await expect(page.locator(".aim")).toBeHidden();
  await pause.click();
  await expect(page.locator(".aim")).toBeVisible();
});

test("fingers move the camera: one turns, two move, a double tap goes there", async ({ page }) => {
  await open(page, 956, 369);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", at: number[][]) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: at.map(([x, y], id) => ({ x: x!, y: y!, id })),
    });
  const view = page.locator('.cameras > .segmented [aria-pressed="true"]');
  await expect(view).toHaveCount(0);
  await touch("touchStart", [[400, 150]]);
  for (const x of [385, 360, 330]) await touch("touchMove", [[x, 160]]);
  await touch("touchEnd", []);
  await expect(view).toHaveText("Stay");
  await page.locator(".cameras > .segmented button", { hasText: "Follow" }).click();
  await touch("touchStart", [
    [380, 150],
    [520, 150],
  ]);
  for (const d of [10, 25, 40])
    await touch("touchMove", [
      [380 - d, 150],
      [520 + d, 150],
    ]);
  await touch("touchEnd", []);
  await clock(page).fill("3");
  await expect(view).toHaveText("Follow");
  await page.touchscreen.tap(400, 220);
  await page.touchscreen.tap(400, 220);
  await expect(view).toHaveText("Stay");
  // and one tap back to the ready ones
  await button(page, "View").click();
  await page.locator(".menu button", { hasText: "Flight" }).click();
  await expect(view).toHaveCount(0);
});

test("upright the own camera and five throws are all in reach", async ({ page }) => {
  await open(page, 440, 740);
  for (let i = 0; i < 4; i++) await button(page, "New throw").click();
  await page.locator(".cameras .pops > .glass").click();
  await page.locator(".menu").getByRole("button", { name: "Look", exact: true }).click();
  await page.locator(".cameras .pops > .glass").click();
  for (const part of [
    ...(await page.locator(".picks button").all()),
    ...(await page.locator(".cameras > .segmented button").all()),
  ])
    await part.click({ timeout: 15_000 });
  await expect(page.locator(".picks button").last()).toHaveAttribute("aria-pressed", "true");
});

for (const [width, height] of [
  [956, 369],
  [667, 331],
  [440, 760],
] as const)
  test(`the camera menu at ${width} x ${height}: all of it can be reached, and it stays on the screen`, async ({
    page,
  }) => {
    await open(page, width, height);
    await page.locator(".cameras .pops > .glass").click();
    const menu = page.locator(".menu");
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(await menu.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    for (const name of [/^Clear lines/, /^On the ground/, /^Before the changes/, /^Path before/]) {
      const one = page.getByRole("switch", { name });
      const was = await one.isChecked();
      await one.click();
      expect(await one.isChecked()).toBe(!was);
      await one.click();
    }
    for (const name of ["Above", "Side", "Fit every throw in"]) await button(page, name).click();
    // the button says which camera it is: the own one after Fit
    await expect(page.locator(".cameras .pops > .glass")).toHaveText("View");
  });

test("path off hides the result on a phone too", async ({ page }) => {
  await open(page, 956, 369);
  await button(page, "Flight").click();
  await page.getByRole("switch", { name: /^Path before the throw/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".menu")).toHaveCount(0);
  await pad(page).press("ArrowRight");
  await expect(card(page, "Carry")).toHaveText("\u2013");
  await clock(page).press("End");
  await expect(card(page, "Carry")).toContainText(/\d\sm/);
});

test("a throw pressed right after aiming flies on", async ({ page }) => {
  await open(page, 956, 369);
  await pad(page).press("ArrowRight");
  await page.locator(".play").click();
  // longer than the pad waits for another touch
  await page.waitForTimeout(1200);
  await expect(page.locator(".play")).toContainText("Pause");
});

test("the accuracy page fits a phone, upright and sideways", async ({ page }) => {
  for (const [w, h] of [
    [440, 740],
    [956, 369],
  ] as const) {
    await open(page, w, h);
    await button(page, "Settings").click();
    await button(page, "More").click();
    await button(page, "How accurate is it?").click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
    expect(await page.locator(".off").evaluate((t) => t.scrollWidth - t.parentElement!.clientWidth)).toBe(0);
    await button(page, "Simulator").click();
    await expect(page.locator(".phone .numbers")).toBeVisible();
  }
});

test("a phone held sideways has the basket, hill and trees in reach", async ({ page }) => {
  await open(page, 956, 369);
  await button(page, "Settings").click();
  await page.locator(".drawer nav button", { hasText: "Place" }).click();
  for (const name of ["Basket", "Hill", "Trees", "Mando"]) {
    await expect(button(page, name)).toHaveAttribute("aria-pressed", "false");
    await expect(button(page, name)).toBeInViewport({ ratio: 1 });
  }
  await expect
    .poll(() => page.locator(".drawer-body").evaluate((e) => e.scrollHeight / e.clientHeight))
    .toBeLessThanOrEqual(2);
  await button(page, "Basket").click();
  await expect(button(page, "Basket")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Close the settings").click();
  await expect(page.locator(".said .met")).toHaveText(/basket/);
  await expect(page.locator(".said .met")).toBeInViewport({ ratio: 1 });
});

test("a mando says by how much the disc passes or misses it", async ({ page }) => {
  await open(page, 956, 369);
  await button(page, "Settings").click();
  await page.locator(".drawer nav button", { hasText: "Place" }).click();
  await button(page, "Mando").click();
  const met = page.locator(".said .met");
  await expect(met).toHaveText(/^Misses the mando by \d+\sm$/);
  const aside = page.getByRole("textbox", { name: "Mando aside", exact: true });
  await aside.fill("30");
  await aside.press("Enter");
  await expect(page.locator(".drawer")).toContainText("The disc has to pass it on the right");
  // this throw is a little to the right of the line there
  await expect(met).toHaveText(/^Misses the mando by 29\sm$/);
});

test("no word touches the edge of its switch", async ({ page }) => {
  await open(page, 956, 369);
  const tight = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".segmented button")]
        .filter((e) => e.offsetWidth)
        .flatMap((e) => {
          const words = document.createRange();
          words.selectNodeContents(e);
          const [w, b] = [words.getBoundingClientRect(), e.getBoundingClientRect()];
          const room = Math.min(w.left - b.left, b.right - w.right);
          return room < 6 ? [`${e.textContent}: ${room.toFixed(1)} px`] : [];
        }),
    );
  await page.locator(".cameras [aria-expanded]").click();
  await page.locator(".cameras .menu button", { hasText: "Follow" }).click();
  await expect(page.locator(".cameras > .segmented")).toBeVisible();
  expect(await tight()).toEqual([]);
  await page.keyboard.press("Escape");
  await page.locator(".gear").click();
  const tabs = page.locator(".drawer nav button:not([aria-label])");
  expect(await tabs.count()).toBeGreaterThan(2);
  for (const tab of await tabs.all()) {
    await tab.click();
    expect(await tight()).toEqual([]);
  }
});

test.describe("with the dots of a real phone", () => {
  test.use({ deviceScaleFactor: 3 });
  // thirty-six times the dots of the other tests
  test.beforeEach(() => test.slow());
  const dots = (page: Page) =>
    page.locator(".field3d canvas").evaluate((c: HTMLCanvasElement) => c.width / c.clientWidth);

  test("a still picture is sharp", async ({ page }) => {
    await open(page, 956, 369);
    await expect.poll(() => dots(page)).toBe(3);
  });

  test("the large pictures come by themselves where a graphics chip draws", async ({ page }) => {
    await page.addInitScript(() => {
      const chip = WebGL2RenderingContext.prototype;
      chip.drawElements = chip.drawArrays = chip.drawElementsInstanced = chip.drawArraysInstanced = () => {};
    });
    const came: string[] = [];
    page.on("response", (r) => {
      const name = /field\/([\w-]+)\.ktx2$/.exec(r.url())?.[1];
      if (name && r.ok()) came.push(name);
    });
    const unread: string[] = [];
    page.on("console", (m) => {
      if (m.text().includes("could not be read")) unread.push(m.text());
    });
    await open(page, 956, 369);
    await expect.poll(() => came.length, { timeout: 90_000 }).toBe(9);
    expect(unread).toEqual([]);
  });

  // The judge of speed once took a resting finger for a slow phone, and the picture stayed blurry from then on.
  test("the picture stays sharp while a finger moves it, rests and moves on", async ({ page }) => {
    // a graphics chip that needs no time: what is left is how the app judges it
    await page.addInitScript(() => {
      const chip = WebGL2RenderingContext.prototype;
      chip.drawElements = chip.drawArrays = chip.drawElementsInstanced = chip.drawArraysInstanced = () => {};
    });
    await open(page, 956, 369);
    await expect.poll(() => dots(page)).toBe(3);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y: 150 }] });
    await touch("touchStart", 400);
    for (let i = 1; i <= 14; i++) {
      await touch("touchMove", 400 + i * 4);
      // the finger rests: no picture is wanted in this time
      await page.waitForTimeout(220);
      expect(await dots(page)).toBe(3);
    }
    for (let i = 1; i <= 20; i++) await touch("touchMove", 456 - i * 4);
    expect(await dots(page)).toBe(3);
    await touch("touchEnd");
  });
});

test("with ?speed the page says how fast it draws, and without it nothing of that shows", async ({
  page,
}) => {
  await open(page, 956, 369);
  await expect(page.locator(".field3d-speed")).toHaveCount(0);
  await open(page, 956, 369, START.replace("./", "./?speed"));
  const says = page.locator(".field3d-speed");
  await expect(says).toContainText(/one picture costs [\d.]+ ms/, { timeout: 30_000 });
  await expect(says).toContainText("0.5 dots a point, 478 × 184");
});

for (const [width, height] of [
  [956, 369],
  [667, 331],
  [440, 760],
] as const)
  test(`which throws lie on the field is one button at ${width} x ${height}`, async ({ page }) => {
    await open(page, width, height);
    await button(page, "New throw").click();
    const choice = page.getByRole("button", { name: /^Throws on the field: / });
    await expect(choice).toHaveText("All");
    await choice.click();
    for (const way of await page.locator(".menu .way").all()) await expect(way).toBeInViewport({ ratio: 1 });
    await page.locator(".menu .way", { hasText: "One" }).click();
    await expect(page.locator(".menu")).toHaveCount(0);
    await expect(choice).toHaveText("One");
    await expect(page.locator(".picks button")).toHaveCount(2);
    await choice.click();
    await page.locator(".menu .way", { hasText: "Last 5" }).click();
    await expect(page.locator(".picks button")).toHaveCount(0);
    await expect(button(page, "Clear the throws before this one")).toBeInViewport({ ratio: 1 });
    // five throws: nothing at the upper edge lies on anything else, also beside the open settings
    await choice.click();
    await page.locator(".menu .way", { hasText: "All" }).click();
    for (let i = 0; i < 3; i++) await button(page, "New throw").click();
    await expect(page.locator(".picks button")).toHaveCount(5);
    const overlaps = () =>
      page.locator(".bar button:visible, .cameras button:visible, .gear:visible").evaluateAll((all) => {
        const boxes = all.map((e) => ({ name: e.textContent, r: e.getBoundingClientRect() }));
        return boxes.flatMap((a, i) =>
          boxes
            .slice(i + 1)
            .filter(
              (b) =>
                a.r.left < b.r.right - 1 &&
                b.r.left < a.r.right - 1 &&
                a.r.top < b.r.bottom - 1 &&
                b.r.top < a.r.bottom - 1,
            )
            .map((b) => `${a.name} on ${b.name}`),
        );
      });
    expect(await overlaps()).toEqual([]);
    // Coach holds its four parts without pushing sideways
    await button(page, "Settings").click();
    expect(await overlaps()).toEqual([]);
    await page.locator(".drawer nav button", { hasText: "Coach" }).click();
    for (const part of ["Work on", "Reach a spot", "My numbers", "Which shot"]) {
      await button(page, part).click();
      const body = page.locator(".drawer-body");
      expect(await body.evaluate((e) => e.scrollWidth - e.clientWidth), part).toBeLessThanOrEqual(0);
    }
  });
