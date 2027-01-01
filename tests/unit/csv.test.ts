import { describe, expect, it } from "vitest";
import {
  type CsvTable,
  decodeBytes,
  distanceHeaders,
  findSpeedUnit,
  guardCell,
  guessColumns,
  headerFactor,
  parseCsv,
  parseNumber,
  readQuantity,
  unguardCell,
} from "../../src/data/validation/csv";

// Every CSV text here is made up. None is a real export from any device.
const ok = (text: string): CsvTable => {
  const t = parseCsv(text);
  if ("error" in t) throw new Error(t.error);
  return t;
};

describe("reading CSV text", () => {
  it("finds the delimiter, also with decimal commas", () => {
    expect(ok("speed,spin\n60,1100\n").delimiter).toBe(",");
    expect(ok("speed\tspin\n60\t1100\n").delimiter).toBe("\t");
    const semi = ok("speed;spin;nose\n26,8;1100;0,5\n27,1;1120;1,5\n");
    expect(semi.delimiter).toBe(";");
    expect(semi.rows).toEqual([
      ["26,8", "1100", "0,5"],
      ["27,1", "1120", "1,5"],
    ]);
  });

  it("handles a byte order mark, CRLF, quotes, line breaks in quotes and blank lines", () => {
    const t = ok('\ufeff"speed","name"\r\n"60","a, ""b""\nc"\r\n\r\n61,d\r\n');
    expect(t.headers).toEqual(["speed", "name"]);
    expect(t.rows).toEqual([
      ["60", 'a, "b"\nc'],
      ["61", "d"],
    ]);
  });

  it("follows a sep= line, skips lines above the names and reads a line of units", () => {
    const t = ok("sep=;\nSession of 3 May;;\nSpeed;Spin;Nose Angle\n[km/h];[rpm];[deg]\n96;1100;1\n");
    expect(t.headers).toEqual(["Speed (km/h)", "Spin (rpm)", "Nose Angle (deg)"]);
    expect(t.rows).toHaveLength(1);
    expect(t.problems.join()).toContain("One line above");
  });

  it("says when rows are uneven, names are missing or a quote is left open", () => {
    expect(ok("speed,spin,nose\n60,1100,1\n61,1100\n").problems[0]).toContain("One row has");
    const bare = ok("60,1100\n61,1110\n");
    expect(bare.headers).toEqual(["Column 1", "Column 2"]);
    expect(bare.rows).toHaveLength(2);
    expect(ok('speed,spin\n60,"1100\n61,1100\n').problems[0]).toContain("quotation mark");
  });

  it("refuses files that are not CSV, in words", () => {
    for (const [text, word] of [
      ["  \n", "empty"],
      ["PK\u0003\u0004zzz", "spreadsheet"],
      ["a\u0000b,c", "not a text file"],
      ["just some words", "No columns"],
      ["speed,spin\n", "no throws"],
    ] as const)
      expect(parseCsv(text)).toMatchObject({ error: expect.stringContaining(word) });
  });

  it("decodes UTF-16 and old Windows files", () => {
    expect(decodeBytes(new Uint8Array([0xff, 0xfe, 0x61, 0, 0xb0, 0]))).toContain("a°");
    expect(decodeBytes(new Uint8Array([0x35, 0xb0]))).toBe("5°");
    expect(decodeBytes(new TextEncoder().encode("5°"))).toBe("5°");
  });
});

describe("numbers", () => {
  it("reads units, signs and separators", () => {
    const v = (s: string, comma = false) => parseNumber(s, comma);
    expect(v("60 mph")).toEqual({ value: 60, unit: "mph" });
    expect(v("−3.5°")).toEqual({ value: -3.5, unit: "°" });
    expect(v("1,100 rpm")).toEqual({ value: 1100, unit: "rpm" });
    expect(v("1 100")?.value).toBe(1100);
    expect(v("26,8")?.value).toBe(26.8);
    expect(v("26,812", true)?.value).toBe(26.812);
    expect(v("0,125")?.value).toBe(0.125);
    expect(v("1.100,5")?.value).toBe(1100.5);
    expect(v("1,100.5")?.value).toBe(1100.5);
  });

  it("returns nothing for text that is not one clear number", () => {
    for (const s of ["", "n/a", "--", "1.2.3", "1,2,3", "1.10,2,3", "abc 5"])
      expect(parseNumber(s, false), s).toBeNull();
    for (const s of ["60 bananas", "2024-05-01", "12:30"])
      expect(readQuantity(s, "speed", 1, false), s).toBeNull();
  });

  it("converts to SI, and a unit in the cell wins over the default", () => {
    expect(readQuantity("60", "speed", 0.44704, false)).toBeCloseTo(26.8224, 6);
    expect(readQuantity("90 km/h", "speed", 0.44704, false)).toBeCloseTo(25, 9);
    expect(readQuantity("100 ft", "distance", 1, false)).toBeCloseTo(30.48, 9);
    expect(readQuantity("3° down", "angle", 1, false)).toBe(-3);
    expect(readQuantity("5 anhyzer", "angle", 1, false)).toBe(-5);
    expect(readQuantity("-3 down", "angle", 1, false)).toBeNull();
  });
});

describe("guessing the columns", () => {
  it("copes with different naming habits", () => {
    const a = guessColumns([
      "Throw Name",
      "Wind Speed",
      "Release Speed (mph)",
      "Spin Rate",
      "Launch Angle",
      "Nose Angle",
      "Hyzer Angle",
      "Wobble",
      "Throw Type",
      "Hand",
      "Distance",
    ]);
    expect(a).toEqual({
      label: 0,
      disc: null,
      speedMs: 2,
      spinRpm: 3,
      launchDeg: 4,
      noseDeg: 5,
      hyzerDeg: 6,
      wobbleDeg: 7,
      throwType: 8,
      hand: 9,
    });
    const b = guessColumns(["id", "speedKmh", "rpm", "launch_deg", "nose_deg", "roll"]);
    expect(b).toMatchObject({ label: 0, speedMs: 1, spinRpm: 2, launchDeg: 3, noseDeg: 4, hyzerDeg: 5 });
  });

  it("finds the disc column, and does not take it for the name", () => {
    expect(guessColumns(["Disc name", "Throw name", "Disc speed"])).toMatchObject({
      disc: 0,
      label: 1,
      speedMs: 2,
    });
    for (const h of ["Disc", "Mold", "MOULD"]) expect(guessColumns([h]).disc, h).toBe(0);
  });

  it("guards a cell that a spreadsheet would run, and takes the guard off again", () => {
    for (const s of ["=1+1", "+a", "-a", "@a", "\ta", "'=a"]) {
      expect(guardCell(s)).toBe(`'${s}`);
      expect(unguardCell(guardCell(s))).toBe(s);
    }
    for (const s of ["a-b", "'quoted'", ""]) expect([guardCell(s), unguardCell(s)]).toEqual([s, s]);
  });

  it("leaves unknown names open and never offers a distance", () => {
    const g = guessColumns(["A", "B", "Carry distance"]);
    expect(Object.values(g).every((v) => v === null)).toBe(true);
    expect(distanceHeaders(["Speed", "Carry distance", "totalDistance"])).toEqual([
      "Carry distance",
      "totalDistance",
    ]);
  });

  it("finds units in names and cells, or admits it does not know", () => {
    expect(findSpeedUnit("Speed (km/h)", [])).toBe("km/h");
    expect(findSpeedUnit("speed_mph", [])).toBe("mph");
    expect(findSpeedUnit("releaseSpeed_m_s", [])).toBe("m/s");
    expect(findSpeedUnit("Speed", ["", "60 mph"])).toBe("mph");
    expect(findSpeedUnit("Speed", ["60"])).toBeNull();
    expect(headerFactor("spin", "spin (rad/s)")).toBeCloseTo(9.5493, 3);
    expect(headerFactor("angle", "nose")).toBeNull();
  });
});
