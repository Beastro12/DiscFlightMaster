// node scripts/pictures/pack.mjs <raw> <folder with ktx2-encoder and sharp> [name...] : packs the large pictures in a
// form that the graphics chip reads as it is. It takes up to a minute for each.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** how much of the detail is kept, up to 255 */
const KEPT = {
  "fir-a": 150,
  "fir-b": 150,
  broad: 130,
  small: 150,
  plants: 200,
  fairway: 200,
  rough: 200,
  floor: 180,
  sky: 255,
};
const [, , raw, tools, ...some] = process.argv;
const from = createRequire(join(resolve(tools), "package.json"));
const { encodeToKTX2 } = await import(
  pathToFileURL(join(resolve(tools), "node_modules/ktx2-encoder/dist/node/index.js")).href
);
const sharp = from("sharp");
const imageDecoder = async (file) => {
  const { data, info } = await sharp(file, { limitInputPixels: false })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
for (const name of some.length ? some : Object.keys(KEPT)) {
  const packed = await encodeToKTX2(new Uint8Array(readFileSync(join(raw, `${name}-2.png`))), {
    isUASTC: false,
    qualityLevel: KEPT[name],
    compressionLevel: 2,
    generateMipmap: true,
    isYFlip: true,
    needSupercompression: true,
    isPerceptual: true,
    isSetKTX2SRGBTransferFunc: name === "sky",
    imageDecoder,
  });
  writeFileSync(`public/field/${name}-2.ktx2`, packed);
  console.log(name, (packed.length / 1e6).toFixed(2), "MB");
}
