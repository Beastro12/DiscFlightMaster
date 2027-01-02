import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

const LARGE = "public/field";
const SMALL = "src/render3d/assets";
const large = readdirSync(LARGE);
const weight = (folder: string) =>
  readdirSync(folder).reduce((sum, name) => sum + statSync(`${folder}/${name}`).size, 0) / 1e6;

describe("the pictures of the field", () => {
  it("are all there, and none that nobody asks for", () => {
    const code = ["environment", "trees"].map((f) => readFileSync(`src/render3d/${f}.ts`, "utf8")).join();
    const asked = [...code.matchAll(/"([\w-]+\.ktx2)"/g)].map((m) => m[1]!);
    expect(asked.length).toBe(9);
    expect([...large].sort()).toEqual(asked.sort());
  });
  it("are small where the first throw waits for them, and not too much to load in all", () => {
    expect(weight(SMALL)).toBeLessThan(3);
    expect(weight(SMALL) + weight(LARGE)).toBeLessThan(15);
  });
  // iOS closes a page that takes too much
  it("take less than 150 MB on the graphics chip", () => {
    const bytes = large.map((name) => {
      const file = readFileSync(`${LARGE}/${name}`);
      expect(file.toString("latin1", 1, 7), name).toBe("KTX 20");
      const [wide, high, steps] = [file.readUInt32LE(20), file.readUInt32LE(24), file.readUInt32LE(40)];
      // smaller copies for far away, or it flickers there
      expect(steps, name).toBeGreaterThan(8);
      // packed for the chip: a byte for a pixel, and a third more for the smaller copies
      return (wide * high * 4) / 3;
    });
    const all = bytes.reduce((a, b) => a + b) / 1e6;
    expect(all).toBeGreaterThan(50);
    expect(all).toBeLessThan(150);
  });
});
