import { expect, type Page } from "@playwright/test";

/**
 * Time in the page stands still and moves only when the test says so. Without a graphics card a picture can take
 * seconds, and a flight is over before a button answers: a test that races the disc passes or fails by luck.
 */
export async function holdTime(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
}

/** Lets this much time pass, in a few pictures. */
export async function pass(page: Page, ms: number, pictures = 4): Promise<void> {
  for (let i = 0; i < pictures; i++) await page.clock.fastForward(ms / pictures);
}

/** Lets time pass in steps of a twentieth of a second until this is true. */
export async function passUntil(page: Page, ready: () => Promise<boolean>): Promise<void> {
  await expect
    .poll(
      async () => {
        await page.clock.fastForward(50);
        return ready();
      },
      { intervals: [20], timeout: 60_000 },
    )
    .toBe(true);
}
