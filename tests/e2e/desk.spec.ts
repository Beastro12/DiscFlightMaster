import { inflateSync } from "node:zlib";
import { expect, type Page } from "@playwright/test";
import { test } from "./test";

// The layout of a wide window: the field is the window, one bar under it, and everything else one click away.

const START = "Reference~destroyer~BR~26.8224~1100~9~0~0~0~1~0~0~0~15";
const FIVE = [
  "A name of thirty letters, full~destroyer~BR~26.9~1270~5.5~0.5~8.5~4.5~1~0~0~0~15",
  "More hyzer~destroyer~BR~26.9~1270~8~0.5~25~4.5~1~0~0~0~15",
  "Buzzz~buzzz~BR~22~1100~8~0~2~4~1~0~0~0~15",
  "Forehand~firebird~FR~22~800~8~0~0~4~1~0~0~0~15",
  "Leopard~leopard~BR~23~1150~7~0~-6~4~1~0~0~0~15",
];
const link = (throws: readonly string[], units = "m") =>
  `./#v=1&u=${units}${throws.map((t) => `&f=${encodeURIComponent(t).replaceAll("%7E", "~")}`).join("")}`;

const word = (page: Page, name: string) =>
  page
    .locator(".tools")
    .getByRole("button", { name: name === "Throw" ? "Throw settings" : name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const camera = (page: Page) => page.locator('.cameras .segmented [aria-pressed="true"]');
const yours = (page: Page) => button(page, "Your own camera");
const clock = (page: Page) => page.getByRole("slider", { name: "Time in the flight" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("discflightmaster.met", "1"));
  await page.emulateMedia({ reducedMotion: "reduce" });
});

interface Box {
  name: string;
  x: number;
  y: number;
  right: number;
  bottom: number;
}
/** What lies on the field or under it, and the boxes of the numbers in the bar. */
const boxes = (page: Page) =>
  page.evaluate(() => {
    const of = (list: readonly string[]) =>
      list.flatMap((s) =>
        [...document.querySelectorAll(s)]
          .filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden")
          .map((e) => {
            const r = e.getBoundingClientRect();
            return {
              name: `${s} ${e.textContent?.slice(0, 20)}`,
              x: r.left,
              y: r.top,
              right: r.right,
              bottom: r.bottom,
            };
          }),
      );
    return {
      apart: of([
        ".chips",
        ".tools",
        ".cameras .tray",
        ".aim",
        ".drawer",
        ".said > *",
        ".strip",
        ".playback",
      ]),
      // what stands side by side in the bar, and every button
      bar: of([".strip .whose-throw", ".strip dl > div", ".playback > *"]),
      cut: [...document.querySelectorAll<HTMLElement>(".tray button, .strip dd, .strip dt, .playback button")]
        // the arrow of the wind turns, and its corners stand out a little
        .filter(
          (e) =>
            !e.querySelector(".arrow") &&
            e.scrollWidth > e.clientWidth + 1 &&
            getComputedStyle(e).display !== "inline",
        )
        .map((e) => e.textContent),
    };
  });
function expectApart(list: readonly Box[], [w, h]: readonly [number, number], where: string) {
  for (const [i, a] of list.entries()) {
    expect(a.x, `${where}: ${a.name}`).toBeGreaterThanOrEqual(-0.5);
    expect(a.right, `${where}: ${a.name}`).toBeLessThanOrEqual(w + 0.5);
    expect(a.y, `${where}: ${a.name}`).toBeGreaterThanOrEqual(-0.5);
    expect(a.bottom, `${where}: ${a.name}`).toBeLessThanOrEqual(h + 0.5);
    for (const b of list.slice(i + 1)) {
      const over = Math.min(
        Math.min(a.right, b.right) - Math.max(a.x, b.x),
        Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y),
      );
      expect(over, `${where}: ${a.name} over ${b.name}`).toBeLessThanOrEqual(1);
    }
  }
}

for (const [w, h, least] of [
  [1280, 720, 68],
  [1440, 900, 74],
  [1920, 1080, 78],
  [1024, 768, 62],
  [820, 1180, 68],
] as const)
  test(`nothing covers anything else at ${w} x ${h}, with five throws and the longest names`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    // wind, a basket and imperial units make the longest lines of words and numbers
    const windy = FIVE.map((t) => t.replace(/0~0~0~15$/, "12~145~1200~31~5~-4~0~0~6~60~80~95~-4~0"));
    await page.goto(link(windy, "i"));
    await expect(page.locator(".throw-chip")).toHaveCount(5);
    await expect(page.locator(".strip .between")).toBeVisible();
    for (const open of [null, "Throw", "Result"]) {
      if (open) await word(page, open).click();
      const { apart, bar, cut } = await boxes(page);
      const where = open ?? "closed";
      expectApart(apart, [w, h], where);
      expectApart(bar, [w, h], `${where}, bar`);
      expect(cut, where).toEqual([]);
      if (open) continue;
      // share of the window where nothing lies over the field
      let clear = 0;
      for (let y = 2; y < h; y += 5)
        for (let x = 2; x < w; x += 5)
          if (!apart.some((r) => x >= r.x && x < r.right && y >= r.y && y < r.bottom)) clear++;
      expect((100 * clear * 25) / (w * h)).toBeGreaterThan(least);
    }
    expect(
      await page.evaluate(() => {
        const e = document.documentElement;
        return [e.scrollWidth - innerWidth, e.scrollHeight - innerHeight];
      }),
    ).toEqual([0, 0]);
  });

test("everything of the old long page is there, one or two clicks away", async ({ page }) => {
  await page.goto(link([START, START.replace("Reference", "Second")]));
  const names = () =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll<HTMLElement>(
          "button, input, select, summary, a[href], dt, th[scope=row], h2, h3",
        ),
      ]
        .filter((e) => e.getClientRects().length > 0)
        .map((e) => {
          const label = e.getAttribute("aria-label") || (e as HTMLInputElement).labels?.[0]?.textContent;
          return (label || e.textContent || "").replace(/\s+/g, " ").trim();
        })
        .join("\n"),
    );
  const has = async (where: string, list: readonly (string | RegExp)[]) => {
    const all = await names();
    for (const one of list)
      expect(all, `${where}: ${one}`).toMatch(typeof one === "string" ? new RegExp(`^${one}`, "m") : one);
  };
  const bar = [
    "Speed",
    "Spin",
    "Launch",
    "Aim",
    "Nose",
    "Hyzer",
    "Wobble",
    "Wind",
    "Height",
    "Carry",
    "Lands",
  ];
  await has("at once", [
    ...bar,
    ...["Peak", "In the air", "Throw$", "New throw", "Auto", "Time in the flight", "1×", "½×", "⅒×", "Now"],
    ...["Aim: Straight", "Show throw 1: Reference", "Line of throw 2: Second", "Flight", "Tee", "Close"],
  ]);
  await button(page, "Lines").click();
  await has("Lines", ["Path before the throw", "Before the changes", "Whole"]);
  await yours(page).click();
  await has("Yours", ["Stay", "Look", "Follow", "Keep this view"]);
  await page.keyboard.press("Escape");

  await word(page, "Throw").click();
  await has("Throw", [
    ...["Speed", "Spin", "Launch", "Aim", "Nose", "Hyzer", "Wobble", "Release height"],
    ...["With the rest of a bad release", "Reset", "Standard throw", "Backhand", "Forehand", "Right hand"],
    ...["Left hand", "Save as my backhand"],
  ]);
  await word(page, "Disc").click();
  await has("Disc", [
    "Disc: Destroyer",
    "Weight",
    "Wear",
    "Type in throws I measured",
    "About the Destroyer",
  ]);
  await word(page, "Place").click();
  for (const name of ["Basket", "Hill", "Trees", "Mando"]) await button(page, name).click();
  await page.getByRole("textbox", { name: "Wind speed", exact: true }).fill("12");
  await page.keyboard.press("Enter");
  await has("Place", [
    ...[
      "Place",
      "Same place and wind for all 2 throws",
      "Throw it for this place",
      "Wind speed",
      "Wind from",
    ],
    ...["Elevation", "Temperature", "Lands on", "Slope ahead", "Slope to the side", "Raised tee"],
    ...["Basket at", "Basket aside", "Hill height", "Hill at", "Hill length", "Gap in the trees"],
  ]);
  await word(page, "Coach").click();
  await has("Which shot", ["Backhand or forehand", "Line of the shot", "Wind is", "Wind, km/h"]);
  await button(page, "Work on").click();
  await has("Work on", ["Farther", "Straighter", "More even"]);
  await button(page, "Reach a spot").click();
  await has("Reach a spot", ["Pull the landing", "Throw it for this place"]);
  await button(page, "My numbers").click();
  await has("My numbers", ["I throw backhands", "Speed, at full power", "Aim, varies by"]);
  await word(page, "Result").click();
  await has("Result", [
    "Name of this throw",
    "Edit throw 2",
    "Remove Second",
    "Show Second",
    "Copy to a new throw",
  ]);
  await button(page, "Numbers").click();
  await has("Numbers", [
    ...bar.filter((n) => n !== "Aim"),
    ...["Likely", "On the ground", "Lies at", "Lies aside", "Most right", "Most left", "To the basket"],
    ...["Beside it", "Left over", "Basket", "Hill", "Tree gap", "Wind from", "Throw"],
  ]);
  await button(page, "Maps").click();
  await has("Maps", ["From above", "From the side"]);
  await button(page, "Curves").click();
  await has("Curves", ["Speed, km/h", "Spin, rpm", "Height, m"]);
  await word(page, "More").click();
  await has("More", [
    ...[
      "Metric",
      "Imperial",
      "Share link",
      "How accurate is it?",
      "Save to a file",
      "Bring back from a file",
    ],
    ...["Does a flight look wrong", "Licences", "Source code", "Keys for the field"],
  ]);
});

test("the panel: a click opens, a second one closes, and it is found as it was left", async ({ page }) => {
  await page.goto(link([START]));
  const drawer = page.locator(".drawer");
  await expect(drawer).toHaveCount(0);
  await word(page, "Place").click();
  await expect(drawer).toBeVisible();
  await expect(word(page, "Place")).toHaveAttribute("aria-expanded", "true");
  await word(page, "Disc").click();
  await expect(word(page, "Place")).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await expect(word(page, "Disc")).toHaveAttribute("aria-expanded", "true");
  await word(page, "Disc").click();
  await expect(drawer).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".chips")).toBeVisible();
  await expect(drawer).toHaveCount(0);
  // the bar leads to where its numbers come from
  await button(page, "Change the release").click();
  await expect(word(page, "Throw")).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("textbox", { name: "Spin", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(word(page, "Throw")).toBeFocused();
});

/** How many points of the field have about the colour of a throw on the grass. */
async function coloured(page: Page, near: (r: number, g: number, b: number) => boolean): Promise<number> {
  const canvas = page.locator(".field3d canvas");
  const box = (await canvas.boundingBox())!;
  const png = await page.screenshot({
    clip: { x: box.x, y: box.y + 70, width: box.width, height: box.height - 200 },
  });
  const { width, height, rgba } = readPng(png);
  let n = 0;
  for (let i = 0; i < width * height * rgba.step; i += rgba.step)
    if (near(rgba.data[i]!, rgba.data[i + 1]!, rgba.data[i + 2]!)) n++;
  return n;
}
/** Just enough of the format to read what the browser writes: 8 bit, not interlaced. */
function readPng(png: Buffer) {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const step = png[25] === 6 ? 4 : 3;
  const parts: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const size = png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + size));
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const line = width * step;
  const data = Buffer.alloc(line * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < line; x++) {
      const from = y * (line + 1) + 1 + x;
      const a = x >= step ? data[y * line + x - step]! : 0;
      const b = y ? data[(y - 1) * line + x]! : 0;
      const c = y && x >= step ? data[(y - 1) * line + x - step]! : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][
        raw[y * (line + 1)]!
      ]!;
      data[y * line + x] = raw[from]! + guess;
    }
  return { width, height, rgba: { data, step } };
}
const isRed = (r: number, g: number, b: number) => r > 150 && g < 105 && b < 95;

// These two count coloured dots, in 20 to 30 pictures that take the processor up to a second each.
test.describe("with every dot", () => {
  test.use({ deviceScaleFactor: 1, drawn: true });
  test.slow();
  /** The count when the camera has come to rest. On its way it gives other numbers. */
  const atRest = async (count: () => Promise<number>, atLeast: number) => {
    let last = -1;
    await expect
      .poll(
        async () => {
          const now = await count();
          const still = now === last && now > atLeast;
          last = now;
          return still;
        },
        { timeout: 30_000, intervals: [1000] },
      )
      .toBe(true);
    return last;
  };

  test("lines: off, behind the disc or whole, also during the flight, and the eye hides one", async ({
    page,
  }) => {
    await page.goto(link([FIVE[0]!]));
    await expect(page.locator(".field3d")).toHaveClass(/ready|./);
    await button(page, "Above").click();
    await clock(page).fill("3");
    await page.mouse.move(700, 400);
    const red = () => coloured(page, isRed);
    const behind = await atRest(red, 200);
    const lines = async (name: string) => {
      await button(page, "Lines").click();
      await page.locator(".menu").getByRole("button", { name, exact: true }).click();
      await button(page, "Lines").click();
      await page.mouse.move(700, 400);
    };
    await lines("Whole");
    await expect.poll(red).toBeGreaterThan(behind * 1.3);
    const whole = await red();
    await lines("Off");
    // the disc and its number are still there
    await expect.poll(red).toBeLessThan(behind * 0.5);
    await page.reload();
    await expect(camera(page)).toHaveText("Flight");
    await button(page, "Lines").click();
    await expect(page.locator('.menu [aria-pressed="true"]')).toHaveText("Off");
    await page.locator(".menu").getByRole("button", { name: "Whole", exact: true }).click();
    await button(page, "Lines").click();
    await button(page, "Above").click();
    await page.mouse.move(700, 400);
    await expect.poll(red, { timeout: 15_000 }).toBeGreaterThan(whole * 0.8);
    // the eye: also for the throw that is chosen
    const eye = page.getByRole("button", { name: /^Line of / });
    await eye.click();
    await expect(eye).toHaveAttribute("aria-pressed", "false");
    await page.mouse.move(700, 400);
    await expect.poll(red).toBeLessThan(behind * 0.5);
    await button(page, "All throws").click();
    await expect(eye).toHaveAttribute("aria-pressed", "true");
  });

  test("frozen discs: along the line in the Side view, and none while the camera flies along", async ({
    page,
  }) => {
    await page.goto(link([FIVE[0]!]));
    await button(page, "Side").click();
    await page.mouse.move(700, 300);
    const red = () => coloured(page, isRed);
    const without = await atRest(red, 200);
    const frozen = async () => {
      await button(page, "Lines").click();
      await page.getByRole("switch", { name: /^Frozen discs/ }).click();
      await button(page, "Lines").click();
      await page.mouse.move(700, 300);
    };
    await frozen();
    // from the side you see their dark undersides, where the line was
    await expect.poll(red, { timeout: 15_000 }).toBeLessThan(without * 0.97);
    await page.reload();
    await button(page, "Lines").click();
    await expect(page.getByRole("switch", { name: /^Frozen discs/ })).toBeChecked();
    await button(page, "Lines").click();
    // the Close camera sits behind the disc: the same picture as without them
    await button(page, "Close").click();
    await clock(page).fill("2");
    await page.mouse.move(700, 300);
    const behind = await atRest(red, 200);
    await frozen();
    await page.waitForTimeout(2000);
    expect(Math.abs((await red()) - behind)).toBeLessThan(0.02 * behind + 20);
  });
});

test("throws: one click chooses, the eye hides, a double click leaves only this one", async ({ page }) => {
  await page.goto(link(FIVE));
  const chip = (n: number) => page.getByRole("button", { name: new RegExp(`^Show throw ${n}: `) });
  const hidden = page.locator(".throw-chip.off");
  await chip(3).click();
  await expect(chip(3)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".strip .held")).toContainText("Buzzz");
  await expect(hidden).toHaveCount(0);
  await chip(2).dblclick();
  await expect(hidden).toHaveCount(4);
  await expect(chip(2)).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "One throw")).toHaveAttribute("aria-pressed", "true");
  await button(page, "All throws").click();
  await expect(hidden).toHaveCount(0);
  // hiding one throw moves nothing in the row: what is under the pointer stays there
  const places = () =>
    page.locator(".chips button").evaluateAll((all) =>
      all.map((e) => {
        const b = e.getBoundingClientRect();
        return [b.x, b.y, b.width].map(Math.round).join(" ");
      }),
    );
  const before = await places();
  await page.locator(".chips .eye").nth(2).click();
  await expect(hidden).toHaveCount(1);
  expect(await places()).toEqual(before);
  await button(page, "One throw").click();
  await expect(hidden).toHaveCount(4);
  // another one takes its place
  await chip(5).click();
  await expect(chip(5)).toHaveAttribute("aria-pressed", "true");
  await expect(hidden).toHaveCount(4);
  await page.keyboard.press("1");
  await expect(chip(1)).toHaveAttribute("aria-pressed", "true");
});

test("keys: F fits, L changes the lines, C the camera, H hides the buttons, and none while typing", async ({
  page,
}) => {
  await page.goto(link([START]));
  await expect(camera(page)).toHaveText("Flight");
  for (const name of ["Tee", "Close", "Side", "Above", "Flight"]) {
    await page.keyboard.press("c");
    await expect(camera(page)).toHaveText(name);
  }
  await page.keyboard.press("f");
  await expect(yours(page)).toContainText("Stay");
  await button(page, "Lines").click();
  const line = page.locator('.menu [aria-pressed="true"]');
  await expect(line).toHaveText("Behind the disc");
  for (const name of ["Whole", "Off", "Behind the disc"]) {
    await page.keyboard.press("l");
    await expect(line).toHaveText(name);
  }
  await page.keyboard.press("Escape");
  await page.keyboard.press("h");
  await expect(page.locator(".chips, .tools, .aim")).toHaveCount(0);
  await expect(page.locator(".cameras")).toBeHidden();
  await expect(page.locator(".strip")).toBeVisible();
  await expect(page.locator(".playback")).toBeVisible();
  await button(page, "Show the buttons").click();
  await expect(page.locator(".chips")).toBeVisible();
  // in a box the letters are letters
  await word(page, "Result").click();
  const name = page.getByRole("textbox", { name: "Name of this throw" });
  await name.fill("");
  await name.pressSequentially("hflc1");
  await expect(name).toHaveValue("hflc1");
  await expect(page.locator(".chips")).toBeVisible();
  await expect(yours(page)).toContainText("Stay");
  // and they can be switched off
  await word(page, "More").click();
  await page.getByRole("checkbox", { name: /^Keys for the field/ }).uncheck();
  await page.locator(".field3d canvas").focus();
  await page.keyboard.press("h");
  await expect(page.locator(".chips")).toBeVisible();
});

test("the wheel zooms over the field and scrolls over the panel, and a place can be kept", async ({
  page,
}) => {
  await page.goto(link([START]));
  await word(page, "Throw").click();
  const box = (await page.locator(".drawer-body").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.setViewportSize({ width: 1440, height: 620 });
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.locator(".drawer-body").evaluate((e) => e.scrollTop)).toBeGreaterThan(50);
  await expect(camera(page)).toHaveText("Flight");
  await page.mouse.move(500, 300);
  await page.mouse.wheel(0, -300);
  await expect(yours(page)).toContainText("Stay");

  const kept = () => page.evaluate(() => localStorage.getItem("discflightmaster.viewpoint"));
  expect(await kept()).toBeNull();
  await yours(page).click();
  await expect(button(page, "Go to my view")).toBeDisabled();
  await button(page, "Keep this view").click();
  await expect.poll(kept).not.toBeNull();
  const first = await kept();
  await page.keyboard.press("Escape");
  await button(page, "Side").click();
  await page.reload();
  await yours(page).click();
  await button(page, "Go to my view").click();
  await expect(yours(page)).toContainText("Stay");
  // kept again from there it is the same place
  await button(page, "Keep this view").click();
  const again = JSON.parse((await kept())!);
  for (const [key, spot] of Object.entries(JSON.parse(first!) as Record<string, number[]>))
    for (const [i, v] of spot.entries()) expect(again[key][i]).toBeCloseTo(v, 1);
  await page.keyboard.press("Escape");
  await button(page, "Nearer").click();
  await yours(page).click();
  await button(page, "Keep this view").click();
  await expect.poll(kept).not.toBe(first);
});

test("one disc, the last five or all: one click, and it is still so after a reload", async ({ page }) => {
  await page.goto(link(FIVE));
  const says = page.locator("canvas");
  const way = (name: string) => page.locator(".chips .on-field").getByRole("button", { name, exact: true });
  const chips = page.locator(".throw-chip");
  await way("One throw").click();
  await expect(chips).toHaveCount(5);
  await expect(page.locator(".chips .eye")).toHaveCount(0);
  await expect(says).not.toHaveAttribute("aria-label", /throws/);
  // one after the other: the throw in hand, and nothing else until something was thrown
  await way("Last 5 throws").click();
  await expect(chips).toHaveCount(1);
  const nose = page.getByRole("textbox", { name: "Nose", exact: true });
  await word(page, "Throw settings").click();
  for (const deg of ["1", "2", "3", "4", "5", "6"]) {
    await nose.fill(deg);
    await page.keyboard.press("Enter");
    await button(page, "Throw").click();
    await button(page, "Pause").click();
  }
  await expect(chips).toHaveCount(5);
  await expect(chips.locator(".badge")).toHaveText(["2", "3", "4", "5", "6"]);
  // what was different, the way back to an earlier one, and keeping one
  await word(page, "Result").click();
  const rows = page.locator(".flights.last li");
  await expect(rows.first()).toContainText("Nose 6");
  await page.getByRole("button", { name: /^Take throw 3 in hand/ }).click();
  await expect(page.locator(".strip .badge")).toHaveText("3");
  await page.reload();
  await expect(way("Last 5 throws")).toHaveAttribute("aria-pressed", "true");
  await expect(chips).toHaveCount(5);
  await button(page, "Clear the throws before this one").click();
  await expect(chips).toHaveCount(1);
  // the five throws of the start are still there
  await way("All throws").click();
  await expect(chips).toHaveCount(5);
});
