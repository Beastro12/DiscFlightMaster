import { expect, type Page, test } from "@playwright/test";

const number = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const clock = (page: Page) => page.getByRole("slider", { name: "Time in the flight" });
const carry = (page: Page) => page.locator(".sign .distance");
/** One number of a throw from the tables: `cell(page, 0, "Lands")` is where the first throw lands. */
const cell = (page: Page, nth: number, name: string): Promise<string> =>
  page
    .locator(".sign tbody tr")
    .filter({ has: page.getByRole("rowheader", { name: new RegExp(`^${name}( \\S+)?$`) }) })
    .locator("td")
    .nth(nth)
    .innerText();
const throwsShown = (page: Page) => page.locator(".sign table").first().locator("thead .badge");
/** One number of the selected throw from the card. */
const card = (page: Page, name: string) =>
  page
    .locator(".card dl > div")
    .filter({ has: page.locator("dt", { hasText: new RegExp(`^${name}(was|$)`) }) })
    .locator("dd");
async function set(page: Page, name: string, value: string) {
  await number(page, name).fill(value);
  await number(page, name).press("Enter");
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
  await expect(carry(page)).toContainText("121 m");
  await page.getByRole("button", { name: "Imperial" }).click();
  await expect(carry(page)).toContainText("398 ft");
  await expect(number(page, "Speed")).toHaveValue("60");
  await page.getByRole("button", { name: "Metric", exact: true }).click();
  await expect(carry(page)).toContainText("121 m");
});

test("more spin gives less right turn", async ({ page }) => {
  await set(page, "Nose", "-3");
  const before = Number.parseFloat(await cell(page, 0, "Most right"));
  await set(page, "Spin", "1600");
  const after = Number.parseFloat(await cell(page, 0, "Most right"));
  expect(after).toBeLessThan(before);
});

test("left hand mirrors right hand", async ({ page }) => {
  await set(page, "Hyzer", "10");
  const right = await cell(page, 0, "Lands");
  await page.getByRole("button", { name: "Left hand" }).click();
  const left = await cell(page, 0, "Lands");
  expect(right).toMatch(/^\d+ L$/);
  expect(left).toBe(right.replace("L", "R"));
});

test("a headwind adds turn, and carry and total differ", async ({ page }) => {
  // in calm air: in this wind the skid goes sideways and the distance from the tee stays the same
  expect(await cell(page, 0, "Carry")).not.toBe(await cell(page, 0, "With skip"));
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
    const button = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Throw")!;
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

test("compares five throws, keeps them after a reload and in a share link", async ({ page, browser }) => {
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Copy to a new throw" }).click();
    await set(page, "Hyzer", String((i + 1) * 5));
  }
  await expect(page.getByRole("button", { name: "Five throws is the limit" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "5 of 5" })).toBeDisabled();
  await page.getByRole("textbox", { name: "Name of this throw" }).fill("Big hyzer");
  const numbers = (p: Page) => p.locator(".sign tbody").allInnerTexts();
  const table = await numbers(page);
  await page.reload();
  await expect(throwsShown(page)).toHaveCount(5);
  expect(await numbers(page)).toEqual(table);

  await page.getByRole("button", { name: "Share link" }).click();
  const link = await page.locator(".popover input").inputValue();
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await expect(throwsShown(other)).toHaveCount(5);
  expect(await numbers(other)).toEqual(table);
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
  await number(page, "Hyzer").focus();
  await page.keyboard.press("ArrowUp");
  await expect(number(page, "Hyzer")).toHaveValue("1");
  // typing digits in a box must not switch throws or play
  await number(page, "Spin").focus();
  await page.keyboard.type("1200");
  await expect(clock(page)).toHaveAttribute("aria-valuetext", /0\.1 seconds/);
});

test("nothing is wider than the screen", async ({ page }) => {
  for (const name of ["Simulator", "How accurate is it?"]) {
    await page.getByRole("button", { name }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
  }
  // the errors of every disc at every speed are seen without scrolling sideways
  expect(await page.locator(".off").evaluate((t) => t.scrollWidth - t.parentElement!.clientWidth)).toBe(0);
});

test("imports throws, keeps bad values out and compares with typed distances", async ({ page }) => {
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

test("aim turns the flight against the target line", async ({ page }) => {
  await expect(card(page, "Aim")).toHaveText("Straight");
  const far = await cell(page, 0, "Carry");
  await set(page, "Aim", "20");
  await expect(card(page, "Aim")).toHaveText("20.0° right");
  await expect(card(page, "Lands")).toHaveText(/ right$/);
  expect(await cell(page, 0, "Carry")).toBe(far);
  await set(page, "Aim", "-20");
  await expect(card(page, "Lands")).toHaveText(/ left$/);
  // and with the arrows on the picture
  const arrow = (way: string) => page.getByRole("button", { name: `Aim ${way}`, exact: true });
  await arrow("right").click();
  await expect(number(page, "Aim")).toHaveValue("-19");
  await arrow("up").click();
  await expect(number(page, "Launch")).toHaveValue("9.5");
  await arrow("down").press("Enter");
  await expect(number(page, "Launch")).toHaveValue("9");
  // held down it goes on, for as long as it is held
  const aim = async () => Number(await number(page, "Aim").inputValue());
  await arrow("left").hover();
  await page.mouse.down();
  await expect.poll(aim, { timeout: 15_000 }).toBeLessThan(-22);
  await page.mouse.up();
  const end = await aim();
  await page.waitForTimeout(1000);
  expect(await aim()).toBe(end);
});

test("another place changes the flight, the ground and the numbers, and is shared", async ({ page, browser }) => {
  const place = page.getByRole("combobox", { name: "Place" });
  const before = await carry(page).innerText();
  await expect(place).toHaveValue("Open field, calm");
  await place.selectOption("Downhill");
  await expect(number(page, "Slope ahead")).toHaveValue("-8");
  await expect(carry(page)).not.toHaveText(before);
  await expect(page.locator(".card")).toContainText("8% down");
  await expect(page.locator(".maps .soil")).toHaveCount(1);
  // a place of one's own: every part of it can be changed
  await set(page, "Raised tee", "10");
  await set(page, "Slope to the side", "-6");
  await set(page, "Temperature", "-5");
  await page.getByRole("combobox", { name: "Lands on" }).selectOption("ice");
  await expect(place).toHaveValue("");
  const table = await page.locator(".sign tbody").allInnerTexts();
  await page.getByRole("button", { name: "Share link" }).click();
  const link = await page.locator(".popover input").inputValue();
  const other = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await other.goto(link);
  await expect(number(other, "Slope to the side")).toHaveValue("-6");
  expect(await other.locator(".sign tbody").allInnerTexts()).toEqual(table);
  await other.context().close();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(place).toHaveValue("Open field, calm");
  await expect.poll(() => carry(page).innerText()).toBe(before);
});

test("a throw can be thrown for the place", async ({ page }) => {
  await page.getByRole("combobox", { name: "Place" }).selectOption("Uphill");
  await set(page, "Launch", "3"); // too low for a slope of 4.6 degrees
  const same = Number.parseInt(await carry(page).innerText());
  await page.getByRole("button", { name: "Throw it for this place" }).click();
  await expect(page.getByRole("button", { name: "Thrown for this place" })).toBeDisabled();
  expect(Number.parseInt(await carry(page).innerText())).toBeGreaterThan(same + 5);
  await set(page, "Wind speed", "20");
  await expect(page.getByRole("button", { name: "Throw it for this place" })).toBeEnabled();
});

test("a bad wobble brings a bad release along, or comes alone", async ({ page }) => {
  const before = Number.parseInt(await carry(page).innerText());
  const nose = await number(page, "Nose").inputValue();
  await set(page, "Wobble", "10");
  await expect(number(page, "Nose")).not.toHaveValue(nose);
  expect(Number.parseInt(await carry(page).innerText())).toBeLessThan(before - 8);
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(number(page, "Nose")).toHaveValue(nose);
  await page.getByRole("checkbox", { name: /rest of a bad release/ }).uncheck();
  await set(page, "Wobble", "10");
  await expect(number(page, "Nose")).toHaveValue(nose);
});

test("opening a link keeps the visitor's own throws", async ({ page }) => {
  await set(page, "Hyzer", "33");
  const own = await page.locator(".sign tbody").allInnerTexts();
  await page.goto("about:blank");
  await page.goto("./#v=1&u=m&f=Friend~destroyer~BR~26~1100~9~0~0~0~1~0~0~0~15");
  await expect(page.getByRole("textbox", { name: "Name of this throw" })).toHaveValue("Friend");
  // a change made after opening a link survives a reload
  await set(page, "Hyzer", "12");
  await page.reload();
  await expect(number(page, "Hyzer")).toHaveValue("12");
  await page.getByRole("button", { name: "Back to my throws" }).click();
  expect(await page.locator(".sign tbody").allInnerTexts()).toEqual(own);
});

test("an unreadable link leaves the throws alone", async ({ page }) => {
  await set(page, "Hyzer", "33");
  await page.goto("about:blank");
  await page.goto("./#v=2&f=x");
  await expect(page.getByRole("status")).toContainText("different version");
  await expect(number(page, "Hyzer")).toHaveValue("33");
});

test("numbers with a thousands separator are read, others are refused in words", async ({ page }) => {
  await set(page, "Spin", "1,200");
  await expect(number(page, "Spin")).toHaveValue("1200");
  await set(page, "Spin", "fast");
  await expect(page.getByText("That is not a number")).toBeVisible();
  await expect(number(page, "Spin")).toHaveValue("1200");
});

test("a first visit shows a realistic throw, and forehand changes the spin", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await page.goto(baseURL!);
  await expect(number(page, "Speed")).toHaveValue("97");
  await expect(number(page, "Spin")).toHaveValue("1270");
  await page.getByRole("button", { name: "Forehand" }).click();
  await expect(number(page, "Spin")).toHaveValue("750");
  await page.getByRole("button", { name: "Free" }).click();
  await page.locator(".field3d canvas").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(clock(page)).toHaveAttribute("aria-valuetext", /0\.0 seconds/);
  await page.context().close();
});

/** Width on the map of the active flight, in pixels. */
const drawn = (page: Page) =>
  page
    .locator('svg[aria-label^="Flight path from above"] .trace .ahead')
    .first()
    .evaluate((p: SVGPathElement) => p.getBBox().width);
const ghosts = (page: Page) => page.locator(".maps .ghost");

test("a change shows the starting flight, the difference and a way back", async ({ page }) => {
  await expect(ghosts(page)).toHaveCount(0);
  const reset = page.getByRole("button", { name: "Reset", exact: true });
  await expect(reset).toBeDisabled();
  await set(page, "Speed", "110");
  await set(page, "Nose", "3");
  await set(page, "Wind speed", "10");
  await expect(ghosts(page)).toHaveCount(2);
  await expect(page.locator(".change p")).toHaveText(/^[+\u2212]\d+\sm, \d+\sm further (left|right)/);
  // one value back, then all of them, also after a reload
  await page.getByRole("button", { name: "Reset nose to 0 °" }).click();
  await expect(number(page, "Nose")).toHaveValue("0");
  await page.reload();
  await reset.click();
  await expect(number(page, "Speed")).toHaveValue("96.6");
  await expect(number(page, "Wind speed")).toHaveValue("0");
  await expect(ghosts(page)).toHaveCount(0);
  await expect(carry(page)).toContainText("121 m");
});

test("a faster throw is drawn longer, not zoomed to the same size", async ({ page }) => {
  await set(page, "Speed", "80");
  const slow = await drawn(page);
  await set(page, "Speed", "100");
  expect((await drawn(page)) / slow).toBeGreaterThan(1.35);
});

test("a value outside the slider can still be typed", async ({ page }) => {
  await set(page, "Speed", "99.4");
  await expect(number(page, "Speed")).toHaveValue("99.4");
  // the same exact number everywhere
  await expect(card(page, "Speed")).toHaveText("99.4\u00a0km/h");
  expect(await cell(page, 0, "Speed")).toBe("99.4");
  await set(page, "Wobble", "11");
  await expect(number(page, "Wobble")).toHaveValue("11");
});

test("letting go of a slider throws again", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ reducedMotion: "no-preference" })).newPage();
  await page.goto(baseURL!);
  await page.getByRole("button", { name: "Pause" }).click();
  await clock(page).press("End");
  const slider = page.getByRole("slider", { name: "Speed", exact: true });
  await slider.focus();
  await slider.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect.poll(async () => Number(await clock(page).inputValue())).toBeLessThan(3);
  await expect(number(page, "Speed")).toHaveValue("98");
  await page.context().close();
});

test("every number of every throw is on screen, inside the picture", async ({ page }) => {
  await set(page, "Launch", "7.5");
  await set(page, "Wind speed", "12");
  await page.getByRole("button", { name: "Copy to a new throw" }).click();
  await set(page, "Nose", "-2.5");
  await expect(card(page, "Aim")).toHaveCount(1);
  const names = ["Speed", "Spin", "Launch", "Nose", "Hyzer", "Wobble", "Height", "Wind", "Wind from"];
  for (const name of [...names, "Carry", "Lands", "Peak", "In the air"]) {
    await expect(card(page, name)).toHaveCount(1);
    for (const nth of [0, 1]) expect(await cell(page, nth, name)).toMatch(/\d/);
  }
  expect([await cell(page, 0, "Nose"), await cell(page, 1, "Nose")]).toEqual(["0.0", "\u22122.5"]);
  await expect(card(page, "Nose")).toHaveText("\u22122.5°");
  await expect(page.locator(".card")).toContainText("was 0.0°");

  await page.evaluate(() => scrollTo(0, 0));
  await numbersInPicture(page);
});

/** The numbers lie on the picture, in the window, and leave most of the picture free. */
async function numbersInPicture(page: Page) {
  const [box, picture] = await Promise.all(
    [".card .numbers", ".field3d"].map((s) => page.locator(s).boundingBox()),
  );
  expect(box!.y).toBeGreaterThanOrEqual(picture!.y);
  expect(box!.y + box!.height).toBeLessThanOrEqual(picture!.y + picture!.height + 1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  expect(box!.width * box!.height).toBeLessThan(0.42 * picture!.width * picture!.height);
}

test.describe("a phone held sideways", () => {
  test.use({ viewport: { width: 956, height: 440 } });
  test("shows flight, numbers, buttons and settings at once, and the picture alone on request", async ({
    page,
  }) => {
    await numbersInPicture(page);
    const whole = async (name: string) =>
      expect(page.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
    for (const name of ["Throw", "New throw", "Auto", "Flight", "Free"]) await whole(name);
    for (const name of ["Carry", "Nose", "Wind"]) await expect(card(page, name)).toBeInViewport({ ratio: 1 });
    // the settings scroll beside the picture, which stays
    await number(page, "Hyzer").scrollIntoViewIfNeeded();
    await expect(number(page, "Hyzer")).toBeInViewport({ ratio: 1 });
    await numbersInPicture(page);
    await whole("Throw");
    const wide = async () => (await page.locator(".field3d").boundingBox())!.width;
    const beside = await wide();
    expect(beside).toBeLessThan(700);
    await page.getByRole("button", { name: "Settings beside the picture" }).click();
    expect(await wide()).toBe(956);
    await expect(number(page, "Hyzer")).toBeHidden();
    await page.getByRole("button", { name: "Settings beside the picture" }).click();
    expect(await wide()).toBe(beside);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(956);
  });
});

test("auto mode throws a new throw at once, without it the Throw button does", async ({
  browser,
  baseURL,
}) => {
  const page = await (await browser.newContext({ reducedMotion: "no-preference" })).newPage();
  await page.goto(baseURL!);
  const [pause, auto] = ["Pause", "Auto"].map((name) => page.getByRole("button", { name, exact: true }));
  const add = page.getByRole("button", { name: "New throw", exact: true });
  await pause!.click();
  await expect(auto!).toHaveAttribute("aria-pressed", "true");
  await add.click();
  await expect(pause!).toBeVisible();
  await expect(throwsShown(page)).toHaveCount(2);
  await expect(page.locator(".card .badge")).toHaveText("2");

  await auto!.click();
  await expect(auto!).toHaveAttribute("aria-pressed", "false");
  await add.click();
  await set(page, "Hyzer", "20");
  await expect(page.getByRole("button", { name: "Throw", exact: true })).toBeVisible();
  await expect(clock(page)).toHaveValue("0");
  await page.getByRole("button", { name: "Throw", exact: true }).click();
  await expect(pause!).toBeVisible();
  // remembered, and nothing flies on its own
  await page.reload();
  await expect(auto!).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Throw", exact: true })).toBeVisible();
  await page.context().close();
});

test("four cameras to choose from, the flight camera first", async ({ page }) => {
  await page.goto("./");
  const buttons = page.getByRole("group", { name: "Camera" }).getByRole("button");
  await expect(buttons).toHaveText(["Flight", "Tee", "Close", "Free"]);
  await expect(buttons.first()).toHaveAttribute("aria-pressed", "true");
  for (const name of ["Tee", "Close", "Free", "Flight"]) {
    await buttons.filter({ hasText: name }).click();
    await expect(buttons.filter({ hasText: name })).toHaveAttribute("aria-pressed", "true");
  }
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
  const disc = page.getByRole("combobox", { name: "Disc" });
  await expect(disc).toHaveValue("destroyer");
  const far = await card(page, "Carry").innerText();
  await disc.selectOption({ value: "roc" });
  await expect(page.locator(".card .held")).toContainText("Roc");
  await expect(page.locator(".card .held")).toContainText("was Destroyer");
  await expect(card(page, "Carry")).not.toHaveText(far);

  // the same throw with another disc, side by side
  await page.getByRole("button", { name: "New throw" }).first().click();
  await disc.selectOption({ value: "destroyer" });
  expect(await cell(page, 0, "Disc")).toBe("Roc");
  expect(await cell(page, 1, "Disc")).toBe("Destroyer");

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(disc).toHaveValue("roc");

  await page.reload();
  await expect(disc).toHaveValue("roc");
});
