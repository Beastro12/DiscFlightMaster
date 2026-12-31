import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("credits", () => {
  it("name every airflow table the discs fly on", () => {
    const notice = read("NOTICE.md");
    const tables = readdirSync("src/data/discs").filter((f) => /^aero-.*\.json$/.test(f));
    expect(tables.length).toBeGreaterThan(3);
    for (const table of tables) expect(notice, table).toContain(table);
  });
  it("are the same in the app as in the repository", () => {
    expect(read("public/licences.txt").trimEnd().endsWith(read("NOTICE.md").trim())).toBe(true);
  });
});
