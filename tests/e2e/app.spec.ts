import { expect, type Locator, type Page } from "@playwright/test";
import { holdTime, pass, passUntil } from "./clock";
import { test } from "./test";

const COACH = ["Which shot", "Farthest", "Work on", "Reach a spot", "My numbers"] as const;
type Part = "Throw" | "Disc" | "Place" | "Result" | "More" | (typeof COACH)[number];
/** Opens a part of the settings at the right, when it is not open already. */
async function open(page: Page, part: Part): Promise<void> {
  if (COACH.some((c) => c === part)) {
    const coach = page.locator(".tools").getByRole("button", { name: "Coach", exact: true });
    if ((await coach.getAttribute("aria-expanded")) !== "true") await coach.click();
    await page.locator(".coach > .segmented").getByRole("button", { name: part, exact: true }).click();
    return;
  }
  const name = part === "Throw" ? "Throw settings" : part;
  const word = page.locator(".tools").getByRole("button", { name, exact: true });
  if ((await word.getAttribute("aria-expanded")) !== "true") await word.click();
}
/** Opens one of the four views of the results. */
async function view(page: Page, name: "Throws" | "Numbers" | "Maps" | "Curves"): Promise<void> {
  await open(page, "Result");
  const word = page.getByRole("group", { name: "What to show" }).getByRole("button", { name, exact: true });
  if ((await word.getAttribute("aria-pressed")) !== "true") await word.click();
}
const RELEASE = ["Speed", "Spin", "Launch", "Aim", "Nose", "Hyzer", "Wobble", "Height"];
/** The box of a number, with the part of the settings open where it stands. */
async function number(page: Page, name: string): Promise<Locator> {
  await open(page, RELEASE.includes(name) ? "Throw" : ["Weight", "Wear"].includes(name) ? "Disc" : "Place");
  return page.getByRole("textbox", { name, exact: true });
}
const disc = (page: Page) => page.getByRole("button", { name: /^Disc: / });
/** One line of the list of discs. In the bag a disc is there twice. */
const inList = (page: Page, name: string) =>
  page.locator(".disc-list .take").filter({ has: page.locator("b", { hasText: new RegExp(`^${name}$`) }) });
async function choose(page: Page, name: string): Promise<void> {
  await open(page, "Disc");
  await disc(page).click();
  await inList(page, name).first().click();
}
const clock = (page: Page) => page.getByRole("slider", { name: "Time in the flight" });
/** The distance in the bar, in sight at all times. */
const carry = (page: Page) => card(page, "Carry");
/** The same without the small range beside it, which comes a moment later. */
const carried = (page: Page): Promise<string> =>
  carry(page).evaluate((dd) => dd.firstChild!.textContent!.trim());
/** One number of a throw from the tables: `cell(page, 0, "Lands")` is where the first throw lands. */
async function cell(page: Page, nth: number, name: string): Promise<string> {
  await view(page, "Numbers");
  return page
    .locator(".sign tbody tr")
    .filter({ has: page.getByRole("rowheader", { name: new RegExp(`^${name}( \\S+)?$`) }) })
    .locator("td")
    .nth(nth)
    .innerText();
}
/** The numbers of all throws. The likely ranges come a moment after the rest, later still on a slow machine. */
async function tables(page: Page): Promise<string[]> {
  await view(page, "Numbers");
  await expect(page.locator(".sign .tables")).not.toContainText("\u2026", { timeout: 15_000 });
  return page.locator(".sign tbody").allInnerTexts();
}
const throwsShown = (page: Page) => page.locator(".chips .throw-chip");
/** One number of the selected throw from the card. */
const card = (page: Page, name: string) =>
  page
    .locator(".card dl > div")
    .filter({ has: page.locator("dt", { hasText: new RegExp(`^${name}(was|$)`) }) })
    .locator("dd");
async function set(page: Page, name: string, value: string) {
  const box = await number(page, name);
  await box.fill(value);
  await box.press("Enter");
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  (page as Page & { errors?: string[] }).errors = errors;
  await page.emulateMedia({ reducedMotion: "reduce" });
  // tests start from the reference throw, not from the starter that visitors see
  await page.goto("./#v=1&u=m&f=Reference~destroyer~BR~26.8224~1100~9~0~0~0~1~0~0~0~15");
  await expect(carry(page)).toBeVisible();
});
test.afterEach(async ({ page }) => {
  expect((page as Page & { errors?: string[] }).errors).toEqual([]);
});

test("reference throw carries about 400 ft and unit changes do not change the flight", async ({ page }) => {
  await expect(carry(page)).toContainText("125 m");
  await open(page, "More");
  await page.getByRole("button", { name: "Imperial" }).click();
  await expect(carry(page)).toContainText("410 ft");
  await expect(await number(page, "Speed")).toHaveValue("60");
  await open(page, "More");
  await page.getByRole("button", { name: "Metric", exact: true }).click();
  await expect(carry(page)).toContainText("125 m");
});

test("more spin gives less right turn", async ({ page }) => {
  // with some hyzer: a flat one turns over and dives, and then the one that flies on gets farther to the right
  await set(page, "Hyzer", "8");
  const before = Number.parseFloat(await cell(page, 0, "Most right"));
  await set(page, "Spin", "1600");
  const after = Number.parseFloat(await cell(page, 0, "Most right"));
  expect(after).toBeLessThan(before);
});

test("left hand mirrors right hand", async ({ page }) => {
  await set(page, "Hyzer", "10");
  const right = await cell(page, 0, "Lands");
  await open(page, "Throw");
  await page.getByRole("button", { name: "Left hand" }).click();
  const left = await cell(page, 0, "Lands");
  expect(right).toMatch(/^\d+ L$/);
  expect(left).toBe(right.replace("L", "R"));
});

test("a headwind adds turn, and the ground is a range", async ({ page }) => {
  await set(page, "Hyzer", "14");
  // measured a moment after the flight
  await expect.poll(() => cell(page, 0, "On the ground")).toMatch(/^\d+\u2013\d+$/);
  const calm = Number.parseFloat(await cell(page, 0, "Most right"));
  await set(page, "Wind speed", "15");
  expect(Number.parseFloat(await cell(page, 0, "Most right"))).toBeGreaterThan(calm);
});

test("plays, scrubs and rewinds", async ({ page }) => {
  await page.getByRole("button", { name: "Throw", exact: true }).click();
  await expect
    .poll(async () => Number(await clock(page).inputValue()), { timeout: 10_000 })
    .toBeGreaterThan(0.5);
  await page.getByRole("button", { name: "Pause" }).click();
  await clock(page).fill("3");
  await expect(clock(page)).toHaveAttribute("aria-valuetext", /3\.0 seconds, in the air/);
  await clock(page).press("Home");
  await expect(clock(page)).toHaveAttribute("aria-valuetext", /0\.0 seconds/);
  await clock(page).press("End");
  await expect(clock(page)).toHaveAttribute("aria-valuetext", /at rest/);
});

test("a machine that needs over a second per picture still shows real time", async ({ page }) => {
  await page.getByRole("button", { name: "Throw", exact: true }).waitFor();
  const flown = await page.evaluate(async () => {
    const button = [...document.querySelectorAll<HTMLElement>(".playback button")].find(
      (b) => b.textContent?.trim() === "Throw",
    )!;
    const range = [...document.querySelectorAll<HTMLInputElement>("input[type=range]")].find((r) =>
      /seconds/.test(r.getAttribute("aria-valuetext") ?? ""),
    )!;
    const real = window.requestAnimationFrame.bind(window);
    const block = () =>
      real(() => {
        for (const end = performance.now() + 1200; performance.now() < end; );
        block();
      });
    button.click();
    block();
    await new Promise((done) => setTimeout(done, 4500));
    return Number(range.value);
  });
  expect(flown).toBeGreaterThan(2);
});

/** Five throws with different hyzer, the last one with a name. Their numbers, to compare with. */
async function fiveThrows(page: Page): Promise<string[]> {
  for (let i = 0; i < 4; i++) {
    await view(page, "Throws");
    await page.getByRole("button", { name: "Copy to a new throw" }).click();
    await set(page, "Hyzer", String((i + 1) * 5));
  }
  await view(page, "Throws");
  await page.getByRole("textbox", { name: "Name of this throw" }).fill("Big hyzer");
  return tables(page);
}
test("compares five throws and keeps them after a reload", async ({ page }) => {
  const table = await fiveThrows(page);
  await view(page, "Throws");
  await expect(page.getByRole("button", { name: "Five throws is the limit" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "5 of 5" })).toBeDisabled();
  await page.reload();
  await expect(throwsShown(page)).toHaveCount(5);
  expect(await tables(page)).toEqual(table);
});
test("a share link holds all five throws", async ({ page, browser }) => {
  const table = await fiveThrows(page);
  await open(page, "More");
  await page.getByRole("button", { name: "Share link" }).click();
  const link = await page.locator(".popover input").inputValue();
  await page.close();
  // at rest: while the disc flies, drawing comes before measuring the ranges
  const other = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await other.goto(link);
  await expect(throwsShown(other)).toHaveCount(5);
  expect(await tables(other)).toEqual(table);
  await other.context().close();
});

test("a damaged link explains itself", async ({ page }) => {
  await page.goto("./#v=1&u=m&f=x~destroyer~BR~9999~1100~9~0~0~0~1~0~0~0~15");
  await expect(page.getByRole("status")).toContainText("speed was out of range");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("works from the keyboard", async ({ page }) => {
  await page.locator("body").press("ArrowRight");
  await expect(clock(page)).toHaveAttribute("aria-valuetext", /0\.1 seconds/);
  await (await number(page, "Hyzer")).focus();
  await page.keyboard.press("ArrowUp");
  await expect(await number(page, "Hyzer")).toHaveValue("1");
  // typing digits in a box must not switch throws or play
  await (await number(page, "Spin")).focus();
  await page.keyboard.type("1200");
  await expect(clock(page)).toHaveAttribute("aria-valuetext", /0\.1 seconds/);
});

test("nothing is wider than the screen", async ({ page }) => {
  const beyond = () =>
    page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return [scrollWidth - innerWidth, scrollHeight - innerHeight];
    });
  // the simulator is the window, and does not scroll at all
  expect(await beyond()).toEqual([0, 0]);
  await open(page, "More");
  await page.getByRole("button", { name: "How accurate is it?" }).click();
  expect((await beyond())[0]).toBeLessThanOrEqual(0);
  // the errors of every disc at every speed are seen without scrolling sideways
  expect(await page.locator(".off").evaluate((t) => t.scrollWidth - t.parentElement!.clientWidth)).toBe(0);
});

test("imports throws, keeps bad values out and compares with typed distances", async ({ page }) => {
  await open(page, "More");
  await page.getByRole("button", { name: "How accurate is it?" }).click();
  await page.getByRole("button", { name: "Import a CSV file" }).click();
  // made-up sample, not a real export
  const csv =
    "Name,Speed (mph),Spin (rpm),Launch angle,Nose angle,Hyzer angle,Distance (ft)\n" +
    "Good,60,1100,9,0,0,999\nTyping error,sixty,1100,9,0,0,999\n";
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "made-up.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("Distance (ft)”")).toBeVisible();
  await page.getByRole("button", { name: "Add 2 throws" }).click();
  await expect(page.getByText(/Speed says “sixty”/)).toBeVisible();
  await expect(page.getByText(/You have 0 of the 10 throws needed/)).toBeVisible();
  await page
    .getByRole("textbox", { name: /distance/i })
    .first()
    .fill("100");
  await page.keyboard.press("Tab");
  await expect(page.getByText(/You have 1 of the 10 throws needed/)).toBeVisible();
});

test("saves own throws to a file, with the disc of each, and reads it back", async ({ page }) => {
  await open(page, "More");
  await page.getByRole("button", { name: "How accurate is it?" }).click();
  await page.getByRole("button", { name: "Import a CSV file" }).click();
  // made-up sample, not a real export
  const csv =
    "Name,Disc,Speed (mph),Spin (rpm),Launch angle,Nose angle,Hyzer angle\n" +
    "One,Star Destroyer,60,1100,9,0,0\nTwo,Wraith,58,1000,8,0,0\nThree,Rhyno,50,900,9,0,0\n";
  const file = page.locator('input[type="file"]');
  await file.setInputFiles({ name: "made-up.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Add 3 throws" }).click();
  await expect(page.getByText(/Disc says “Rhyno”/)).toBeVisible();
  await expect(page.getByText(/^Wraith: /)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Disc", exact: true })).toContainText("Wraith, 0 usable");

  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save to a file" }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("my-throws.csv");
  const path = await download.path();

  await page.getByRole("button", { name: "Remove all" }).click();
  await page.getByRole("button", { name: "Yes, remove all" }).click();
  await page.getByRole("button", { name: "Import a CSV file" }).click();
  await file.setInputFiles(path);
  await page.getByRole("button", { name: "Add 3 throws" }).click();
  await expect(page.getByText(/^Wraith: /)).toBeVisible();
  await expect(page.getByText(/Disc says “Rhyno”/)).toBeVisible();
});

test("ten measured throws make a disc of one's own, and it can be thrown", async ({ page }) => {
  await open(page, "More");
  await page.getByRole("button", { name: "How accurate is it?" }).click();
  await page.getByRole("button", { name: "Import a CSV file" }).click();
  // made up: flown by the model with other settings for the Teebird, not real throws
  await page.locator('input[type="file"]').setInputFiles("tests/e2e/made-up-teebird.csv");
  await page.getByRole("button", { name: "Add 12 throws" }).click();
  await page.getByRole("button", { name: "Fit the model to my throws" }).click();
  await page.getByRole("button", { name: "Save as “My Teebird”" }).click({ timeout: 20_000 });
  await page.getByRole("button", { name: "Fly My Teebird" }).click();
  // from far down that page to the top of this one
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await open(page, "Disc");
  await expect(disc(page)).toContainText("My Teebird");
  await view(page, "Throws");
  await expect(page.getByText("Set on throws measured by hand")).toBeVisible();
  const own = await carried(page);
  // another disc and back, and after a reload
  await choose(page, "Teebird");
  await expect.poll(() => carried(page)).not.toBe(own);
  await page.reload();
  await choose(page, "My Teebird");
  await expect.poll(() => carried(page)).toBe(own);
});

test("aim turns the flight against the target line", async ({ page }) => {
  await expect(card(page, "Aim")).toHaveText("Straight");
  const far = await cell(page, 0, "Carry");
  await set(page, "Aim", "20");
  await expect(card(page, "Aim")).toHaveText("20.0° right");
  await expect(card(page, "Lands")).toHaveText(/ right$/);
  expect(await cell(page, 0, "Carry")).toBe(far);
  await set(page, "Aim", "-20");
  await expect(card(page, "Lands")).toHaveText(/ left$/);
  // and with the pad on the picture: sideways is aim, up is launch
  const pad = page.getByRole("button", { name: /^Aim: / });
  await pad.press("ArrowRight");
  await expect(await number(page, "Aim")).toHaveValue("-19.5");
  await pad.press("ArrowUp");
  await expect(await number(page, "Launch")).toHaveValue("9.5");
  await pad.press("Shift+ArrowDown");
  await expect(await number(page, "Launch")).toHaveValue("9.4");
  const { x, y, width } = (await pad.boundingBox())!;
  await page.mouse.move(x + width / 2, y + width / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 - 60, y + width / 2, { steps: 12 });
  await page.mouse.up();
  expect(Number(await (await number(page, "Aim")).inputValue())).toBeLessThan(-20);
  await expect(await number(page, "Launch")).toHaveValue("9.4");
  await pad.press("Enter");
  await expect(await number(page, "Aim")).toHaveValue("0");
});

test("another place changes the flight, the ground and the numbers, and is shared", async ({
  page,
  browser,
}) => {
  const place = page.getByRole("combobox", { name: "Place" });
  const before = await carried(page);
  await open(page, "Place");
  await expect(place).toHaveValue("Open field, calm");
  await place.selectOption("Downhill");
  await expect(await number(page, "Slope ahead")).toHaveValue("-8");
  await expect.poll(() => carried(page)).not.toBe(before);
  // in the bar by the name of the place, and with every number when the pointer rests on it
  await expect(page.locator(".whose-throw")).toContainText("Downhill");
  await expect(page.locator(".whose-throw")).toHaveAttribute("title", /8% down/);
  await view(page, "Maps");
  await expect(page.locator(".maps .soil")).toHaveCount(1);
  // a place of one's own: every part of it can be changed
  await set(page, "Raised tee", "10");
  await set(page, "Slope to the side", "-6");
  await set(page, "Temperature", "-5");
  await page.getByRole("combobox", { name: "Lands on" }).selectOption("ice");
  await expect(place).toHaveValue("");
  const table = await tables(page);
  await open(page, "More");
  await page.getByRole("button", { name: "Share link" }).click();
  const link = await page.locator(".popover input").inputValue();
  const other = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await other.goto(link);
  await expect(await number(other, "Slope to the side")).toHaveValue("-6");
  expect(await tables(other)).toEqual(table);
  await other.context().close();
  await page.keyboard.press("Escape");
  // the throw was not touched, so the place is what goes back
  await open(page, "Throw");
  await page.getByRole("button", { name: "Reset place", exact: true }).click();
  await open(page, "Place");
  await expect(place).toHaveValue("Open field, calm");
  await expect.poll(() => carried(page)).toBe(before);
});

test("a throw can be thrown for the place", async ({ page }) => {
  await open(page, "Place");
  await page.getByRole("combobox", { name: "Place" }).selectOption("Uphill");
  await set(page, "Launch", "3"); // too low for a slope of 4.6 degrees
  const same = Number.parseInt(await carried(page), 10);
  await open(page, "Place");
  await page.getByRole("button", { name: "Throw it for this place" }).click();
  await expect(page.getByRole("button", { name: "Thrown for this place" })).toBeDisabled();
  expect(Number.parseInt(await carried(page), 10)).toBeGreaterThan(same + 5);
  await set(page, "Wind speed", "20");
  await expect(page.getByRole("button", { name: "Throw it for this place" })).toBeEnabled();
});

test("a bad wobble brings a bad release along, or comes alone", async ({ page }) => {
  const before = Number.parseInt(await carried(page), 10);
  const nose = await (await number(page, "Nose")).inputValue();
  await set(page, "Wobble", "10");
  await expect(await number(page, "Nose")).not.toHaveValue(nose);
  expect(Number.parseInt(await carried(page), 10)).toBeLessThan(before - 8);
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(await number(page, "Nose")).toHaveValue(nose);
  await page.getByRole("checkbox", { name: /rest of a bad release/ }).uncheck();
  await set(page, "Wobble", "10");
  await expect(await number(page, "Nose")).toHaveValue(nose);
});

test("opening a link keeps the visitor's own throws", async ({ page }) => {
  await set(page, "Hyzer", "33");
  const own = await tables(page);
  await page.goto("about:blank");
  await page.goto("./#v=1&u=m&f=Friend~destroyer~BR~26~1100~9~0~0~0~1~0~0~0~15");
  await view(page, "Throws");
  await expect(page.getByRole("textbox", { name: "Name of this throw" })).toHaveValue("Friend");
  // a change made after opening a link survives a reload
  await set(page, "Hyzer", "12");
  await page.reload();
  await expect(await number(page, "Hyzer")).toHaveValue("12");
  // giving up the own throws takes a second tap, and that one can be taken back
  await view(page, "Throws");
  await page.getByRole("button", { name: "Keep these instead" }).click();
  await expect(page.getByText("This deletes your own throw.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Back to my throws" }).first().click();
  expect(await tables(page)).toEqual(own);
});

test("a second tab shows its throws too, and wipes nothing", async ({ page, context }) => {
  await set(page, "Hyzer", "33");
  const other = await context.newPage();
  await other.goto("./");
  await expect(await number(other, "Hyzer")).toHaveValue("33");
  await set(page, "Hyzer", "21");
  // the change arrives by itself, and what is done there starts from it
  await expect(await number(other, "Hyzer")).toHaveValue("21");
  await set(other, "Nose", "2");
  await expect(await number(page, "Nose")).toHaveValue("2");
  await expect(await number(page, "Hyzer")).toHaveValue("21");
});

test("an unreadable link leaves the throws alone", async ({ page }) => {
  await set(page, "Hyzer", "33");
  await page.goto("about:blank");
  await page.goto("./#v=2&f=x");
  await expect(page.getByRole("status")).toContainText("different version");
  await expect(await number(page, "Hyzer")).toHaveValue("33");
});

test("numbers with a thousands separator are read, others are refused in words", async ({ page }) => {
  await set(page, "Spin", "1,200");
  await expect(await number(page, "Spin")).toHaveValue("1200");
  await set(page, "Spin", "fast");
  await expect(page.getByText("That is not a number")).toBeVisible();
  await expect(await number(page, "Spin")).toHaveValue("1200");
});

test("a first visit shows a realistic throw, and forehand changes the spin", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await page.goto(baseURL!);
  await expect(await number(page, "Speed")).toHaveValue("97");
  await expect(await number(page, "Spin")).toHaveValue("1270");
  await page.getByRole("button", { name: "Forehand" }).click();
  await expect(await number(page, "Spin")).toHaveValue("750");
  await page.getByRole("button", { name: "Your own camera" }).click();
  await page.getByRole("button", { name: "Stay" }).click();
  await page.locator(".field3d canvas").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(clock(page)).toHaveAttribute("aria-valuetext", /0\.0 seconds/);
  await page.context().close();
});

/** Width on the map of the active flight, in pixels. */
async function drawn(page: Page): Promise<number> {
  await view(page, "Maps");
  return page
    .locator('svg[aria-label^="Flight path from above"] .trace .ahead')
    .first()
    .evaluate((p: SVGPathElement) => p.getBBox().width);
}
const ghosts = (page: Page) => page.locator(".maps .ghost");

test("a change shows the starting flight, the difference and a way back", async ({ page }) => {
  await view(page, "Maps");
  await expect(ghosts(page)).toHaveCount(0);
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  await open(page, "Throw");
  await expect(reset).toBeDisabled();
  await set(page, "Speed", "110");
  await set(page, "Nose", "3");
  await set(page, "Wind speed", "10");
  await view(page, "Maps");
  await expect(ghosts(page)).toHaveCount(2);
  await open(page, "Throw");
  await expect(page.locator(".change p")).toHaveText(/^[+\u2212]\d+\sm, \d+\sm further (left|right)/);
  // one value back, then all of them, also after a reload
  await page.getByRole("button", { name: "Reset nose to 0 °" }).click();
  await expect(await number(page, "Nose")).toHaveValue("0");
  await page.reload();
  await reset.click();
  // the throw first, and the place only when it is asked for
  await expect(await number(page, "Speed")).toHaveValue("96.6");
  await expect(await number(page, "Wind speed")).toHaveValue("10");
  await open(page, "Throw");
  await page.getByRole("button", { name: "Reset place" }).click();
  await expect(await number(page, "Wind speed")).toHaveValue("0");
  await view(page, "Maps");
  await expect(ghosts(page)).toHaveCount(0);
  await expect(carry(page)).toContainText("125 m");
});

test("a faster throw is drawn longer, not zoomed to the same size", async ({ page }) => {
  await set(page, "Speed", "80");
  const slow = await drawn(page);
  await set(page, "Speed", "100");
  // 1 if it were zoomed. The carry is a third longer, the line on the ground a little less
  expect((await drawn(page)) / slow).toBeGreaterThan(1.2);
});

test("a value outside the slider can still be typed", async ({ page }) => {
  await set(page, "Speed", "99.4");
  await expect(await number(page, "Speed")).toHaveValue("99.4");
  // the same exact number everywhere
  await expect(card(page, "Speed")).toHaveText("99.4\u00a0km/h");
  expect(await cell(page, 0, "Speed")).toBe("99.4");
  await set(page, "Wobble", "11");
  await expect(await number(page, "Wobble")).toHaveValue("11");
});

test("nothing flies by itself after the first visit: a change waits for the Throw button", async ({
  browser,
  baseURL,
}) => {
  test.slow();
  const page = await (await browser.newContext({ reducedMotion: "no-preference" })).newPage();
  await holdTime(page);
  await page.goto(baseURL!);
  const [pause, go] = ["Pause", "Throw"].map((name) => page.getByRole("button", { name, exact: true }));
  await passUntil(page, () => pause!.isVisible());
  await page.reload();
  const waits = async () => {
    await pass(page, 5000);
    await expect(go!).toBeVisible();
    await expect(clock(page)).toHaveValue("0");
  };
  await waits();
  await open(page, "Throw");
  const slider = page.getByRole("slider", { name: "Speed", exact: true });
  await slider.focus();
  await slider.press("ArrowRight");
  await slider.blur();
  await waits();
  await page.getByRole("button", { name: "Forehand", exact: true }).first().click();
  await waits();
  await open(page, "Place");
  await page.getByRole("combobox", { name: "Place" }).selectOption({ index: 2 });
  await waits();
  await choose(page, "Buzzz");
  await waits();
  await page.getByRole("button", { name: "New throw", exact: true }).click();
  await waits();
  await go!.click();
  await passUntil(page, () => pause!.isVisible());
  await page.context().close();
});

test("in auto mode, letting go of a slider throws again", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ reducedMotion: "no-preference" })).newPage();
  await holdTime(page);
  await page.goto(baseURL!);
  const pause = page.getByRole("button", { name: "Pause" });
  await passUntil(page, () => pause.isVisible());
  await pause.click();
  await page.getByRole("button", { name: "Auto", exact: true }).click();
  await clock(page).press("End");
  await open(page, "Throw");
  const slider = page.getByRole("slider", { name: "Speed", exact: true });
  await slider.focus();
  await slider.press("ArrowRight");
  await passUntil(page, () => pause.isVisible());
  // from the start, and in real time
  const from = Number(await clock(page).inputValue());
  expect(from).toBeLessThan(0.5);
  await pass(page, 1000);
  expect(Number(await clock(page).inputValue()) - from).toBeCloseTo(1, 1);
  await expect(await number(page, "Speed")).toHaveValue("98");
  await page.context().close();
});

test("every number of every throw is on screen, inside the picture", async ({ page }) => {
  await set(page, "Launch", "7.5");
  await set(page, "Wind speed", "12");
  await view(page, "Throws");
  await page.getByRole("button", { name: "Copy to a new throw" }).click();
  await set(page, "Nose", "-2.5");
  await expect(card(page, "Aim")).toHaveCount(1);
  const names = ["Speed", "Spin", "Launch", "Nose", "Hyzer", "Wobble", "Height", "Wind", "Wind from"];
  for (const name of [...names, "Carry", "Lands", "Peak", "In the air"]) {
    // in the bar the direction of the wind stands with the wind
    await expect(card(page, name)).toHaveCount(name === "Wind from" ? 0 : 1);
    for (const nth of [0, 1]) expect(await cell(page, nth, name)).toMatch(/\d/);
  }
  expect([await cell(page, 0, "Nose"), await cell(page, 1, "Nose")]).toEqual(["0.0", "\u22122.5"]);
  await expect(card(page, "Nose")).toHaveText("\u22122.5°");
  await expect(page.locator(".card")).toContainText("was 0.0°");

  await expect(card(page, "Wind")).toHaveText(/^12\.0\u00a0km\/h 0°/);
  await numbersBelowField(page);
});

/** The bar with the numbers lies under the field, whole and in the window, and the field keeps most of it. */
async function numbersBelowField(page: Page) {
  const [bar, field] = await Promise.all(
    [".strip", ".field3d"].map(async (s) => (await page.locator(s).boundingBox())!),
  );
  const { width, height } = page.viewportSize()!;
  expect(bar!.y).toBeGreaterThanOrEqual(field!.y + field!.height - 1);
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(height);
  expect(field!.width * field!.height).toBeGreaterThan(0.8 * width * height);
  for (const one of await page.locator(".strip dl > div").all()) {
    const box = (await one.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
}

test("auto mode throws a new throw at once, without it the Throw button does", async ({
  browser,
  baseURL,
}) => {
  const page = await (await browser.newContext({ reducedMotion: "no-preference" })).newPage();
  await holdTime(page);
  await page.goto(baseURL!);
  const [pause, auto] = ["Pause", "Auto"].map((name) => page.getByRole("button", { name, exact: true }));
  const add = page.getByRole("button", { name: "New throw", exact: true });
  const flies = () => passUntil(page, () => pause!.isVisible());
  await flies();
  await pause!.click();
  await expect(auto!).toHaveAttribute("aria-pressed", "false");
  await auto!.click();
  await add.click();
  await flies();
  await expect(throwsShown(page)).toHaveCount(2);
  await expect(page.locator(".card .badge")).toHaveText("2");

  await auto!.click();
  await expect(auto!).toHaveAttribute("aria-pressed", "false");
  await add.click();
  await set(page, "Hyzer", "20");
  await pass(page, 2000);
  await expect(page.getByRole("button", { name: "Throw", exact: true })).toBeVisible();
  await expect(clock(page)).toHaveValue("0");
  await page.getByRole("button", { name: "Throw", exact: true }).click();
  await flies();
  // remembered, and nothing flies on its own
  await page.reload();
  await expect(auto!).toHaveAttribute("aria-pressed", "false");
  await pass(page, 5000);
  await expect(page.getByRole("button", { name: "Throw", exact: true })).toBeVisible();
  await page.context().close();
});

test("ready cameras and one of your own, which stays where it is put", async ({ page }) => {
  await page.goto("./");
  const all = page.locator(".cameras .segmented button");
  await expect(all).toHaveText(["Flight", "Tee", "Close", "Side", "Above"]);
  const on = page.locator('.cameras .segmented [aria-pressed="true"]');
  await expect(on).toHaveText("Flight");
  for (const name of ["Tee", "Close", "Side", "Above", "Flight"]) {
    await all.filter({ hasText: name }).click();
    await expect(on).toHaveText(name);
  }
  // the own ones one click further
  const yours = page.getByRole("button", { name: "Your own camera", exact: true });
  await yours.click();
  await expect(all).toHaveText(["Flight", "Tee", "Close", "Side", "Above", "Stay", "Look", "Follow"]);
  for (const name of ["Look", "Follow"]) {
    await all.filter({ hasText: name }).click();
    await expect(on).toHaveText(name);
    await expect(yours).toContainText(name);
  }
  await page.keyboard.press("Escape");
  await all.filter({ hasText: "Flight" }).click();
  // dragging the picture makes the camera the visitor's own
  const box = (await page.locator(".field3d canvas").boundingBox())!;
  await page.mouse.move(box.x + 600, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 700, box.y + 230, { steps: 5 });
  await page.mouse.up();
  await expect(yours).toContainText("Stay");
  await set(page, "Hyzer", "3");
  await expect(yours).toContainText("Stay");
});

test("path off: nothing gives the result away until the disc has landed", async ({ page }) => {
  const path = page.getByRole("switch", { name: /^Path before the throw/ });
  const lines = page.getByRole("button", { name: "Lines", exact: true });
  await lines.click();
  await path.click();
  await expect(path).not.toBeChecked();
  await page.keyboard.press("Escape");
  await set(page, "Hyzer", "3");
  const far = /\d\s(m|ft)/;
  const secret = async () => {
    await expect(carry(page)).not.toContainText(far);
    for (const name of ["Carry", "Lands", "Peak", "In the air"])
      await expect(card(page, name)).toHaveText("\u2013");
    await expect(page.locator(".throw-chip")).toHaveText("1\u2013");
    expect(await cell(page, 0, "Likely")).toBe("\u2013");
    await view(page, "Throws");
    await expect(page.locator(".flights .carry")).toHaveText("\u2013");
    await expect(page.locator(".sign .distance")).not.toContainText(far);
    await view(page, "Maps");
    await expect(page.locator(".maps h2")).toHaveText(["From above", "From the side"]);
    await expect(page.locator(".maps svg")).toHaveCount(0);
    await view(page, "Curves");
    await expect(page.locator(".drawer svg .trace")).toHaveCount(0);
    await open(page, "Throw");
    await expect(page.locator(".change p")).not.toContainText(far);
    await expect(page.locator(".field3d canvas")).not.toHaveAttribute("aria-label", far);
  };
  await secret();
  await clock(page).fill("2");
  await secret();
  // the release stays in sight, and after the landing everything does
  await expect(card(page, "Hyzer")).toHaveText("3.0°");
  await clock(page).press("End");
  await expect(carry(page)).toContainText(far);
  await clock(page).press("Home");
  await expect(carry(page)).toContainText(far);
  await page.reload();
  await lines.click();
  await expect(path).not.toBeChecked();
});

test("what to work on: an answer for each wish, and a tap flies it beside the own throw", async ({
  page,
}) => {
  const speed = await (await number(page, "Speed")).inputValue();
  const card = page.getByRole("region", { name: "Numbers of this throw" });
  const own = (await card.locator(".thrown").textContent())!;
  await open(page, "Work on");
  const more = page.getByRole("button", { name: /^More speed/ });
  await expect(more).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole("heading", { name: "Work on this" })).toBeVisible();
  // never one number for speed: nobody has measured it
  await expect(more).toContainText(/\d+ to \d+\sm farther/);
  await more.click();
  await expect(more).toHaveAttribute("aria-pressed", "true");
  await expect(card.locator(".thrown")).toHaveText("More speed");
  await expect(page.locator(".strip .versus")).toContainText(/[+\u2212]\d+\sm/);
  // the own throw stays what it was: its values in the settings, its name in the list
  await expect(await number(page, "Speed")).toHaveValue(speed);
  const name = page.getByRole("textbox", { name: "Name of this throw" });
  await view(page, "Throws");
  await name.focus();
  await name.blur();
  await expect(name).toHaveValue(own);
  await expect(card.locator(".thrown")).toHaveText("More speed");
  await page.getByRole("button", { name: "Back to my throw", exact: true }).click();
  await expect(card.locator(".thrown")).toHaveText(own);
  await open(page, "Work on");
  await more.click();
  await expect(card.locator(".thrown")).toHaveText("More speed");
  await more.click();
  await expect(card.locator(".thrown")).toHaveText(own);
  await page.getByRole("button", { name: "Straighter", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Aim .*Lands on the line/ })).toBeVisible();
  // a result that is still hidden is not given away here either
  await page.getByRole("button", { name: "Lines", exact: true }).click();
  await page.getByRole("switch", { name: /^Path before the throw/ }).click();
  await set(page, "Hyzer", "7");
  await open(page, "Work on");
  await expect(page.getByText("The answer shows when this throw has landed.")).toBeVisible();
});

test("which shot: side by side, searched again when the wind turns, and kept with one tap", async ({
  page,
}) => {
  // three searches of some thousand throws, on a machine that also has to draw the field without a graphics chip
  test.slow();
  // only the disc in the hand: enough to see it work
  await page.evaluate(() => localStorage.setItem("discflightmaster.bag.v1", "[]"));
  await page.reload();
  const card = page.getByRole("region", { name: "Numbers of this throw" });
  const own = (await card.locator(".thrown").textContent())!;
  await open(page, "Which shot");
  await page.getByRole("button", { name: /^Basket at 80/ }).click();
  const list = page.locator('section[aria-label="Shots"]');
  const shots = page.locator(".shots button.shot");
  await expect(list).toHaveAttribute("aria-busy", "false", { timeout: 60_000 });
  const many = await shots.count();
  expect(many).toBeGreaterThan(3);
  await expect(shots.first()).toContainText("Best here");
  // all of them in the tables, side by side
  await expect(throwsShown(page)).toHaveCount(many);
  await shots.nth(1).click();
  await expect(card.locator(".met")).toContainText("basket");
  // it is the one that was tapped that flies, and how to throw it stands below it
  await expect(card.locator(".thrown")).toHaveText((await shots.nth(1).locator("b").textContent())!);
  await expect(page.locator(".about-shot")).toContainText(/Starts .* high, .*Misses/);

  // head wind: another answer, with what it was before, and the chosen shot thrown unchanged
  await page.getByRole("textbox", { name: "Wind, km/h" }).fill("22");
  await page.getByRole("textbox", { name: "Wind, km/h" }).press("Enter");
  await expect(list).toHaveAttribute("aria-busy", "true");
  await expect(list).toHaveAttribute("aria-busy", "false", { timeout: 60_000 });
  await expect(shots.filter({ hasText: "than before" }).first()).toBeVisible();
  await expect(page.locator(".shots .met")).toContainText(
    /thrown just as before: (as likely as|less likely than|more likely than) before/,
    {
      timeout: 20_000,
    },
  );

  // only forehands, then one of them becomes a throw of one's own
  await page.getByRole("combobox", { name: "Backhand or forehand" }).selectOption("Forehand");
  await expect(list).toHaveAttribute("aria-busy", "false", { timeout: 20_000 });
  for (const text of await shots.allInnerTexts()) expect(text).toContain("Forehand");
  await page.getByRole("button", { name: "Keep as my throw" }).click();
  await view(page, "Throws");
  await expect(page.getByRole("textbox", { name: "Name of this throw" })).toHaveValue(/^Forehand/);
  await expect(page.getByRole("button", { name: `Edit throw 1: ${own}` })).toBeVisible();
  await expect(throwsShown(page)).toHaveCount(2);
});

test("the farthest line: how far, how to throw it, and another one against the wind", async ({ page }) => {
  // two searches of some hundred throws, on a machine that also has to draw the field without a graphics chip
  test.slow();
  await page.evaluate(() => {
    localStorage.setItem("discflightmaster.bag.v1", JSON.stringify(["buzzz"]));
    localStorage.setItem("discflightmaster.numbers.v1", JSON.stringify({ forehand: { used: false } }));
  });
  await page.reload();
  await open(page, "Farthest");
  const list = page.locator('section[aria-label="Farthest lines"]');
  const lines = list.locator("button.shot");
  await expect(list).toHaveAttribute("aria-busy", "false", { timeout: 90_000 });
  // the disc in the hand and the one in the bag, the farthest first and on the field
  await expect(lines).toHaveCount(2);
  const metres = async () =>
    (await lines.locator(".often").allInnerTexts()).map((t) => Number.parseInt(t, 10));
  const calm = await metres();
  expect(calm[0]).toBeGreaterThan(calm[1]!);
  await expect(lines.first()).toHaveAttribute("aria-pressed", "true");
  await expect(list.locator(".about-shot")).toContainText(/Launch .*hyzer.*Half of your throws stop between/);
  await expect(throwsShown(page)).toHaveCount(2);
  // nothing flies by itself
  await expect(clock(page)).toHaveValue("0");

  await page.getByRole("textbox", { name: "Wind, km/h" }).fill("25");
  await page.getByRole("textbox", { name: "Wind, km/h" }).press("Enter");
  await expect(list).toHaveAttribute("aria-busy", "true");
  await expect(list).toHaveAttribute("aria-busy", "false", { timeout: 90_000 });
  expect((await metres())[0]).toBeLessThan(calm[0]!);

  await page.getByRole("button", { name: "Keep as my throw" }).click();
  await view(page, "Throws");
  await expect(page.getByRole("textbox", { name: "Name of this throw" })).toHaveValue(/^Farthest/);
});

test("start with this throw: one from a link becomes the own start, and the own throws stay", async ({
  page,
}) => {
  await set(page, "Speed", "81");
  await page.goto("about:blank");
  await page.goto("./#v=1&u=m&f=Friend~teebird~BR~25~1000~7~0~12~0~1~0~0~0~15");
  await open(page, "Throw");
  await page.locator(".my-pair").getByRole("button", { name: "Start with this throw" }).click();
  await expect(throwsShown(page)).toHaveCount(2);
  await expect(await number(page, "Speed")).toHaveValue("90");
  // one tap brings it back, whatever has been changed
  await set(page, "Speed", "60");
  await page.getByRole("button", { name: "My start throw" }).click();
  await expect(await number(page, "Speed")).toHaveValue("90");
  await expect(await number(page, "Hyzer")).toHaveValue("12");
  // and this browser opens with it when there is nothing else
  await page.goto("about:blank");
  await page.goto("./#validation");
  await page.evaluate(() => localStorage.removeItem("discflightmaster.v1"));
  await page.goto("about:blank");
  await page.goto("./");
  await expect(await number(page, "Speed")).toHaveValue("90");
  await expect(disc(page)).toHaveCount(0);
  await open(page, "Disc");
  await expect(disc(page)).toHaveAccessibleName(/Teebird/);
});

test("the wind turns for all throws at once, or for one", async ({ page }) => {
  await page.getByRole("button", { name: "New throw", exact: true }).click();
  await set(page, "Hyzer", "20");
  const both = async () => [await cell(page, 0, "Carry"), await cell(page, 1, "Carry")];
  const calm = await both();
  await set(page, "Wind speed", "30");
  const windy = await both();
  expect(windy[0]).not.toBe(calm[0]);
  expect(windy[1]).not.toBe(calm[1]);
  await open(page, "Place");
  await page.getByRole("checkbox", { name: "Same place and wind for all 2 throws" }).uncheck();
  await set(page, "Wind speed", "0");
  expect(await both()).toEqual([windy[0], calm[1]]);
  // the standard throw keeps the place, and can be taken back
  await open(page, "Throw");
  await page.getByRole("button", { name: "Standard throw" }).click();
  await expect(await number(page, "Hyzer")).not.toHaveValue("20");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(await number(page, "Hyzer")).toHaveValue("20");
});

test("throws from the field: typed in a table that is not lost, and the data as a file", async ({ page }) => {
  await open(page, "Disc");
  await page.getByRole("button", { name: "Type in throws I measured" }).click();
  const box = (name: string, i: number) =>
    page.getByRole("textbox", { name: new RegExp(`^${name} of throw ${i}`) });
  const rows = [
    ["97", "1100", "9", "-1", "5", "", "104", "12"],
    ["96", "1150", "8", "0", "3", "2", "99", "4"],
  ];
  // one key after the other, as with the next key of a phone
  await box("Speed", 1).click();
  for (const [i, row] of rows.entries()) {
    for (const text of row) {
      if (text) await page.keyboard.type(text);
      await page.keyboard.press("Enter");
    }
    await page.keyboard.press("Enter");
    if (i === 0) await expect(box("Speed", 2)).toBeFocused();
  }
  await page.reload();
  await page.getByRole("button", { name: "Go on typing in throws" }).click();
  await expect(box("Distance", 2)).toHaveValue("99");
  await box("Spin", 2).fill("fast");
  await page.getByRole("button", { name: "Add 2 throws" }).click();
  await expect(page.getByRole("alert")).toContainText("One throw has a number that cannot be right");
  await box("Spin", 2).fill("1150");
  await page.getByRole("button", { name: "Add 2 throws" }).click();
  await expect(page.getByText("2 throws added.")).toBeVisible();
  await expect(page.locator(".throws > li")).toHaveCount(2);
  await expect(page.getByText(/wobble not known/)).toHaveCount(1);

  await page.getByRole("button", { name: "Simulator", exact: true }).click();
  const waiting = page.waitForEvent("download");
  await open(page, "More");
  await page.getByRole("button", { name: "Save to a file" }).click();
  const path = await (await waiting).path();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await open(page, "More");
  await page.locator('input[type="file"]').setInputFiles(path);
  await expect(
    page.getByText(/2 measured throws.*It replaces what is here.*0 measured throws/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Replace", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem("discflightmaster.field.v1") ?? "[]").length),
    )
    .toBe(2);
});

test("the shots are for the throw on the field until own numbers are entered", async ({ page }) => {
  await open(page, "Which shot");
  await page.getByRole("button", { name: /^Basket at 80/ }).click();
  const whose = page.locator(".whose");
  const says = async (words: RegExp) => {
    await open(page, "Which shot");
    await expect(whose).toContainText(words);
  };
  await says(/With the throw on the field\s*Backhand 97/);
  await set(page, "Speed", "70");
  await says(/With the throw on the field\s*Backhand 70/);
  await open(page, "Throw");
  await page.getByRole("button", { name: "Save as my backhand" }).click();
  await set(page, "Speed", "90");
  await says(/With your numbers\s*Backhand 70/);
});

test("my numbers: saved per throw type, thrown with one tap", async ({ page }) => {
  await set(page, "Speed", "88");
  await open(page, "Throw");
  await page.getByRole("button", { name: "Save as my backhand" }).click();
  await expect(page.getByRole("button", { name: "Saved as my backhand" })).toBeDisabled();
  // the other type comes with its own numbers, and back again
  await page.getByRole("button", { name: "Forehand", exact: true }).click();
  await expect(await number(page, "Speed")).not.toHaveValue("88");
  await expect(await number(page, "Spin")).toHaveValue("750");
  await page.getByRole("button", { name: "Backhand", exact: true }).click();
  await expect(await number(page, "Speed")).toHaveValue("88");
  await set(page, "Speed", "60");
  await page.getByRole("button", { name: "Throw my backhand" }).click();
  await expect(await number(page, "Speed")).toHaveValue("88");
  await page.reload();
  await expect(page.getByRole("button", { name: "Saved as my backhand" })).toBeVisible();
});

test("the distance comes with a range, the ground only as one", async ({ page }) => {
  await view(page, "Throws");
  await expect(page.locator(".likely")).toContainText(/Likely \d+ to \d+\sm/);
  await expect(page.locator(".likely")).toContainText(/Then \d+ to \d+\sm on the ground/);
  const [low, high] = (await cell(page, 0, "Likely")).split("\u2013").map(Number);
  const shown = Number(await cell(page, 0, "Carry"));
  expect(low!).toBeLessThanOrEqual(shown);
  expect(high!).toBeGreaterThanOrEqual(shown);
});

test("the share box follows the throws and closes with Escape", async ({ page }) => {
  await open(page, "More");
  await page.getByRole("button", { name: "Share link" }).click();
  const link = page.locator(".popover input");
  const before = await link.inputValue();
  await page.getByRole("button", { name: "New throw", exact: true }).click();
  await expect(link).not.toHaveValue(before);
  await page.keyboard.press("Escape");
  await expect(link).toHaveCount(0);
});

test("can be saved to a phone's home screen", async ({ page, request }) => {
  const href = async (rel: string) =>
    page.locator(`link[rel="${rel}"]`).evaluate((l: HTMLLinkElement) => l.href);
  const manifestUrl = await href("manifest");
  const manifest = await (await request.get(manifestUrl)).json();
  expect(manifest.display).toBe("standalone");
  expect(new URL(manifest.start_url, manifestUrl).pathname).toBe(new URL(page.url()).pathname);
  const icons = manifest.icons.map((i: { src: string }) => new URL(i.src, manifestUrl).href);
  for (const url of [await href("apple-touch-icon"), ...icons]) {
    const picture = await request.get(url);
    expect(picture.headers()["content-type"], url).toBe("image/png");
  }
});

test("another disc for the same throw: compared, reset and kept", async ({ page }) => {
  await open(page, "Disc");
  await expect(disc(page)).toContainText("Destroyer");
  const far = await carried(page);
  await choose(page, "Roc");
  await expect(page.locator(".card .held")).toContainText("Roc");
  await expect(page.locator(".whose-throw")).toContainText("was Destroyer");
  await expect.poll(() => carried(page)).not.toBe(far);

  // the same throw with another disc, side by side
  await page.getByRole("button", { name: "New throw", exact: true }).click();
  await choose(page, "Destroyer");
  expect(await cell(page, 0, "Disc")).toBe("Roc");
  expect(await cell(page, 1, "Disc")).toBe("Destroyer");

  await open(page, "Disc");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(disc(page)).toContainText("Roc");

  await page.reload();
  await expect(disc(page)).toContainText("Roc");
});

test("the list of discs: by name, by kind, and the own bag on top", async ({ page }) => {
  const rows = page.locator(".disc-list .take");
  await open(page, "Disc");
  await disc(page).click();
  const many = await rows.count();
  expect(many).toBeGreaterThan(30);
  const search = page.getByRole("searchbox", { name: "Search the discs" });
  await search.fill("innova fire");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Firebird");
  await search.fill("no such disc");
  await expect(page.locator(".disc-list")).toContainText("No disc like that here yet");
  await search.fill("");
  await page.getByRole("button", { name: "Putter", exact: true }).click();
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeLessThan(many / 2);
  await page.getByRole("button", { name: "All", exact: true }).click();

  const bag = page.locator(".disc-list section", { hasText: "My bag" });
  await expect(bag.locator(".take", { hasText: "Wraith" })).toHaveCount(0);
  await page.getByRole("button", { name: "Wraith in my bag" }).click();
  await expect(bag.locator(".take", { hasText: "Wraith" })).toHaveCount(1);
  await page.reload();
  await disc(page).click();
  await expect(bag.locator(".take", { hasText: "Wraith" })).toHaveCount(1);
  // Escape closes the list and changes nothing
  await page.keyboard.press("Escape");
  await expect(rows).toHaveCount(0);
  await expect(disc(page)).toContainText("Destroyer");
});

test("the disc in the hand: lighter and worn, and back to the one as filmed", async ({ page }) => {
  const far = await carried(page);
  await set(page, "Weight", "155");
  await set(page, "Wear", "1");
  await expect(page.locator(".card .held")).toContainText("Destroyer, 155 g, broken in");
  await expect(disc(page)).toContainText("Destroyer");
  await expect.poll(() => carried(page)).not.toBe(far);
  await page.reload();
  await expect(await number(page, "Weight")).toHaveValue("155");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(await number(page, "Weight")).toHaveValue("175");
  await expect(await number(page, "Wear")).toHaveValue("0");
});

const toggle = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
/** A line of words about the basket or the trees. */
const met = (page: Page, words: RegExp) => page.locator(".strip .met", { hasText: words });
async function rowNamed(page: Page, name: string): Promise<Locator> {
  await view(page, "Numbers");
  return page.locator(".sign tbody").getByRole("rowheader", { name: new RegExp(`^${name}( \\S+)?$`) });
}

test("a basket has its own numbers, and the app says how far from it the disc lands", async ({ page }) => {
  const basket = toggle(page, "Basket");
  await open(page, "Place");
  await expect(basket).toHaveAttribute("aria-pressed", "false");
  await expect(await number(page, "Basket at")).toHaveCount(0);
  await expect(await rowNamed(page, "To the basket")).toHaveCount(0);
  await open(page, "Place");
  await basket.click();
  await expect(basket).toHaveAttribute("aria-pressed", "true");
  await expect(await number(page, "Basket at")).toBeVisible();
  await expect(await number(page, "Basket aside")).toBeVisible();
  for (const name of ["To the basket", "Beside it", "Left over"])
    await expect(await rowNamed(page, name)).toHaveCount(1);
  const words = met(page, /basket/);
  await expect(words).toHaveText(/past.*basket/);
  const before = await words.innerText();
  await set(page, "Basket at", "150");
  await expect(words).toHaveText(/short.*basket/);
  await expect(words).not.toHaveText(before);
  await open(page, "Place");
  await basket.click();
  await expect(await number(page, "Basket at")).toHaveCount(0);
  await expect(await number(page, "Basket aside")).toHaveCount(0);
  await expect(words).toHaveCount(0);
  for (const name of ["To the basket", "Beside it", "Left over"])
    await expect(await rowNamed(page, name)).toHaveCount(0);
});

test("a hill shortens the throw and can be typed through zero to a valley", async ({ page }) => {
  const level = Number.parseInt(await carried(page), 10);
  await open(page, "Place");
  await toggle(page, "Hill").click();
  const height = await number(page, "Hill height");
  await set(page, "Hill height", "12");
  await expect.poll(async () => Number.parseInt(await carried(page), 10)).toBeLessThan(level - 20);
  await expect(height).toHaveAccessibleDescription(/^Hill, \d+° where it is steepest/);
  await set(page, "Hill height", "0");
  await expect(toggle(page, "Hill")).toHaveAttribute("aria-pressed", "false");
  await expect(height).toBeFocused();
  await expect(height).toHaveValue("0");
  await set(page, "Hill height", "-8");
  await expect(height).toHaveAccessibleDescription(/^Valley, \d+° where it is steepest/);
  await expect(height).toHaveValue("-8");
  await expect(toggle(page, "Hill")).toHaveAttribute("aria-pressed", "true");
});

test("trees stop a disc, and switched off they are out of the way", async ({ page }) => {
  await open(page, "Place");
  await page.getByRole("combobox", { name: "Place" }).selectOption("Tunnel shot");
  await expect(await number(page, "Gap in the trees")).toHaveValue("6");
  // started left of the lane, into the wood
  await set(page, "Aim", "-15");
  const hit = met(page, /Hit a tree after \d+\sm/);
  await expect(hit).toHaveCount(1);
  await expect(await rowNamed(page, "Tree after")).toHaveCount(1);
  await open(page, "Place");
  await toggle(page, "Trees").click();
  await expect(await number(page, "Gap in the trees")).toHaveCount(0);
  await expect(hit).toHaveCount(0);
  await expect(await rowNamed(page, "Tree after")).toHaveCount(0);
});

test("thrown for a place with a basket, the disc lands at it", async ({ page }) => {
  // a few hundred flights are tried
  test.slow();
  await open(page, "Place");
  await page.getByRole("combobox", { name: "Place" }).selectOption("Over a valley");
  await expect(await number(page, "Basket at")).toHaveValue("105");
  /** metres from the basket, from the words */
  const away = async () => {
    const words = await met(page, /basket/).innerText();
    if (/^(Hits the basket|Lands at the basket)$/.test(words)) return 0;
    return Math.hypot(...[...words.matchAll(/(\d+)\sm/g)].map((m) => Number(m[1])));
  };
  await expect.poll(away).toBeGreaterThan(10);
  await open(page, "Place");
  await page.getByRole("button", { name: "Throw it for this place" }).click();
  await expect(page.getByRole("button", { name: "Thrown for this place" })).toBeDisabled({ timeout: 60_000 });
  await expect.poll(away).toBeLessThanOrEqual(5);
});

test("a place no line gets to is not called done", async ({ page }) => {
  test.slow();
  await open(page, "Place");
  await page.getByRole("combobox", { name: "Place" }).selectOption("Left round the mando");
  await set(page, "Basket at", "190");
  await open(page, "Place");
  await page.getByRole("button", { name: "Throw it for this place" }).click();
  await expect(page.getByRole("button", { name: "No line gets there" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/^With your speed this disc /)).toBeVisible();
});

test("with neither backhand nor forehand there is an answer, not an endless search", async ({ page }) => {
  await page.evaluate(() => {
    const none = { used: false };
    localStorage.setItem("discflightmaster.numbers.v1", JSON.stringify({ backhand: none, forehand: none }));
  });
  await page.reload();
  await open(page, "Which shot");
  await page.getByRole("button", { name: /^Basket at 80/ }).click();
  await expect(page.getByText("Nothing to try: tick backhand or forehand")).toBeVisible();
  await expect(page.getByText(/Trying throws/)).toHaveCount(0);
});

test("a link keeps hill, basket and trees, and asks for the wind direction only with wind", async ({
  page,
}) => {
  const six = {
    "Hill height": "6",
    "Hill at": "60",
    "Hill length": "80",
    "Basket at": "95",
    "Basket aside": "-4",
    "Gap in the trees": "14",
  };
  const shown = async () => {
    for (const [name, value] of Object.entries(six))
      await expect(await number(page, name)).toHaveValue(value);
  };
  await page.goto("about:blank");
  await page.goto("./#v=1&u=m&f=Wood~destroyer~BR~26.8224~1100~9~0~0~0~1~0~0~0~15~0~0~0~0~6~60~80~95~-4~14");
  await view(page, "Throws");
  await expect(page.getByRole("textbox", { name: "Name of this throw" })).toHaveValue("Wood");
  await shown();
  await page.reload();
  await shown();
  await expect(await number(page, "Wind from")).toHaveCount(0);
  await set(page, "Wind speed", "10");
  await expect(await number(page, "Wind from")).toBeVisible();
  await set(page, "Wind speed", "0");
  await expect(await number(page, "Wind from")).toHaveCount(0);
});
