// node scripts/pictures/bake.mjs <raw folder> [tree]
// Photographs the tree models. See README.md in this folder.
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const raw = resolve(process.argv[2] ?? "raw");
const all = { cols: 4, views: 16, skies: 14, fine: 2, node: null, sun: [-0.3, -0.64, 0.707] };
// a broad leaf lets through about as much light as it throws back, a needle is thicker
const trees = {
  fir_a: { ...all, model: "fir_tree_01", node: "fir_tree_01_a_LOD0", cw: 560, ch: 1400, cols: 8, leaf: "twig", through: 0.55 },
  fir_b: { ...all, model: "fir_tree_01", node: "fir_tree_01_b_LOD0", cw: 560, ch: 1260, cols: 8, leaf: "twig", through: 0.55 },
  broad: { ...all, model: "jacaranda_tree", cw: 1232, ch: 952, leaf: "leaves|leaf", through: 0.95 },
  small: { ...all, model: "tree_small_02", cw: 936, ch: 728, leaf: "leaves", through: 0.95 },
};

const server = await createServer({
  configFile: false,
  root: here,
  cacheDir: join(raw, ".vite"),
  logLevel: "error",
  server: { port: 0, fs: { allow: [join(here, "../.."), raw] } },
});
await server.listen();
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--js-flags=--max-old-space-size=8000"],
});
try {
  for (const [name, { model, ...order }] of Object.entries(trees)) {
    if (process.argv[3] && process.argv[3] !== name) continue;
    const page = await browser.newPage();
    page.on("pageerror", (e) => console.error(e.message));
    await page.goto(new URL("bake.html", server.resolvedUrls.local[0]).href);
    await page.waitForFunction(() => window.bake);
    const url = `/@fs${join(raw, model, `${model}.gltf`)}`;
    const mask = `/@fs${join(raw, model, "alpha.png")}`;
    const made = await page.evaluate((o) => window.bake(o), { ...order, url, mask });
    for (const kind of ["colour", "alpha"])
      writeFileSync(join(raw, `${name}_${kind}.png`), Buffer.from(made[kind].split(",")[1], "base64"));
    writeFileSync(join(raw, `${name}.json`), JSON.stringify(made.info));
    console.log(name, made.info);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
