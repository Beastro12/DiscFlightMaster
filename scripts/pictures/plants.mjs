// node scripts/pictures/plants.mjs <raw folder>
// Photographs grass, ferns and low plants onto cards. See README.md in this folder.
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const raw = resolve(process.argv[2] ?? "raw");
const of = (model, names, count, size, spread = 0.05) => ({
  url: `/@fs${join(raw, model, `${model}.gltf`)}`,
  mask: `/@fs${join(raw, model, "alpha.png")}`,
  names: names.map((n) => `${model}_${n}`),
  count,
  size,
  spread,
});
const tiny = ["tiny_a_LOD0", "tiny_b_LOD0", "tiny_c_LOD0", "tiny_d_LOD0", "tiny_e_LOD0", "tiny_f_LOD0"];
const mown = () => ({
  wide: 0.3, high: 0.075, w: 512, h: 128, open: 0.035, cut: 0.055,
  from: [of("grass_medium_01", tiny, 60, [0.7, 1.15], 0.1), of("grass_bermuda_01", ["medium_a", "medium_b", "medium_d", "medium_f", "small_e"], 16, [0.6, 0.9], 0.1)],
});
const long = (dry) => ({
  wide: 0.5, high: 0.5, w: 512, h: 512, open: 0.16, cut: 0,
  from: [
    of("grass_medium_01", ["tall_a_LOD0", "tall_b_LOD0", "tall_c_LOD0"], 9, [0.9, 1.35], 0.12),
    of("grass_medium_01", ["mid_a_LOD0", "mid_b_LOD0"], 3, [0.9, 1.1], 0.1),
    ...(dry ? [of("grass_medium_02", ["c", "e"], 1, [0.7, 1], 0.05)] : []),
  ],
});
const fern = (name) => ({ wide: 1, high: 0.5, w: 512, h: 256, open: 0.2, cut: 0, from: [of("fern_02", [name], 1, [1, 1])] });
const low = (names, count) => ({
  wide: 0.5, high: 0.25, w: 512, h: 256, open: 0.1, cut: 0,
  from: [of("celandine_01", names, count, [0.9, 1.2], 0.1)],
});
const rows = [
  [mown(), mown(), mown(), mown()],
  [long(false), long(true), long(false), long(true)],
  [fern("a"), fern("b"), fern("c"), fern("d")],
  [low(["a_LOD0", "b_LOD0"], 3), low(["a_LOD0", "e_LOD0"], 3), low(["b_LOD0", "e_LOD0"], 4), low(["d_LOD0", "a_LOD0"], 3)],
];

const server = await createServer({
  configFile: false,
  root: here,
  cacheDir: join(raw, ".vite-plants"),
  logLevel: "error",
  server: { port: 0, fs: { allow: [join(here, "../.."), raw] } },
});
await server.listen();
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(new URL("plants.html", server.resolvedUrls.local[0]).href);
  await page.waitForFunction(() => window.plants);
  const made = await page.evaluate((r) => window.plants(r, 2048), rows);
  for (const kind of ["colour", "alpha"])
    writeFileSync(join(raw, `plants_${kind}.png`), Buffer.from(made[kind].split(",")[1], "base64"));
  console.log("plants", rows.length, "rows");
} finally {
  await browser.close();
  await server.close();
}
