/**
 * Draws the app icons and the small icon of the browser tab: `node scripts/run.mjs scripts/icon.ts`
 * The disc in flight, seen a little from above, with the master's head as its stamp.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { HEAD } from "../src/ui/emblem";

/** half the width of the disc, small enough for a round icon, and how much of the height its tilt leaves */
const R = 205;
const TILT = 0.86;
/** a driver is 1.4 cm thick on 21.1 cm */
const EDGE = (2 * R * 1.4 * Math.sqrt(1 - TILT ** 2)) / 21.1;

const head = HEAD.map(
  ({ d, gap, cut }) =>
    `<path d="${d}" fill="${cut ? "#000" : "#fff"}" stroke="${gap ? "#000" : "none"}" stroke-width="${2 * gap}" stroke-linejoin="round" paint-order="stroke"/>`,
).join("");
const defs = `<defs><mask id="head" maskUnits="userSpaceOnUse" x="-256" y="-256" width="512" height="512">${head}</mask>
<radialGradient id="wood" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="#1f6a57"/><stop offset=".55" stop-color="#0f3d33"/><stop offset="1" stop-color="#06201a"/></radialGradient>
<linearGradient id="top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a3c"/><stop offset=".5" stop-color="#d9142b"/><stop offset="1" stop-color="#8d0418"/></linearGradient>
<linearGradient id="under" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a30d22"/><stop offset=".5" stop-color="#5a0310"/><stop offset="1" stop-color="#3d0009"/></linearGradient></defs>`;
const stamp = (fill: string) =>
  `<rect x="-256" y="-256" width="512" height="512" fill="${fill}" mask="url(#head)"/>`;

const app = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">${defs}
<rect width="512" height="512" fill="url(#wood)"/>
<g transform="translate(256 249) rotate(-13)">
<ellipse cy="${EDGE.toFixed(1)}" rx="${R}" ry="${R * TILT}" fill="url(#under)"/><ellipse rx="${R}" ry="${R * TILT}" fill="url(#top)"/>
<ellipse cy="-2" rx="${R * 0.79}" ry="${R * 0.79 * TILT}" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="5"/>
<path d="M${-R + 6} -18A${R - 6} ${(R - 6) * TILT} 0 0 1 40 ${-(R - 9) * TILT}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>
<g transform="translate(-11 26) scale(1.1 ${1.1 * TILT})">${stamp("#fff")}</g>
</g></svg>`;
const tab = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-256 -256 512 512" width="100%" height="100%">${defs}<circle r="255" fill="#d9142b"/><g transform="translate(-13 42) scale(1.36)">${stamp("#fff")}</g></svg>`;

const browser = await chromium.launch();
async function draw(svg: string, size: number): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg}`);
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  return png;
}
writeFileSync("public/apple-touch-icon.png", await draw(app, 180));
writeFileSync("public/icon-192.png", await draw(app, 192));
writeFileSync("public/icon-512.png", await draw(app, 512));
// the tab icon stands in the page itself, so that the single file has it too
const icon = `<link rel="icon" href="data:image/png;base64,${(await draw(tab, 64)).toString("base64")}" />`;
await browser.close();
const page = readFileSync("index.html", "utf8");
writeFileSync(
  "index.html",
  page.replace(/<link\s+rel="icon"\s+href="data:[^"]*"\s*\/?>/, () => icon),
);
