import { guardCell, OWN_HEADERS } from "./csv";
import { discName, type FieldThrow, RELEASE_KEYS } from "./fieldThrows";

/** The user's throws as a CSV file that the import reads back as the same throws. */

const number = (v: number) => String(Number(v.toFixed(6)) + 0);
const quoted = (cell: string) => (/[,;\t"\r\n]|^ | $/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell);

export function toOwnCsv(throws: readonly FieldThrow[]): string {
  const rows = throws.map((t) => {
    // what could not be read stays as it was written; a value that is only unusable becomes "?", never a default
    const value = (v: number | null, unread: string | undefined, factor = 1) =>
      v === null ? guardCell(unread || "?") : number(v * factor);
    const cells: Record<keyof typeof OWN_HEADERS, string> = {
      label: guardCell(t.label),
      disc: t.discId === null ? guardCell(t.unread.disc ?? "") : discName(t.discId),
      throwType: t.throwType ?? guardCell(t.unread.throwType ?? ""),
      hand: t.hand ?? guardCell(t.unread.hand ?? ""),
      speedMs: "",
      spinRpm: "",
      launchDeg: "",
      noseDeg: "",
      hyzerDeg: "",
      wobbleDeg: "",
      windMs: value(t.windMs, undefined, 3.6),
      windFromDeg:
        t.windMs === null && t.unread.windFromDeg ? guardCell(t.unread.windFromDeg) : number(t.windFromDeg),
      temperatureC: value(t.temperatureC, t.unread.temperatureC),
      uphillPct: value(t.uphillPct, t.unread.uphillPct),
      distanceM: t.distanceM === null ? guardCell(t.unread.distanceM ?? "") : number(t.distanceM),
      sideM: t.sideM === null ? guardCell(t.unread.sideM ?? "") : number(t.sideM),
    };
    for (const key of RELEASE_KEYS) {
      const v = t.release[key];
      const unread = t.unread[key];
      // an empty wobble would be read as 0
      if (v === null && !unread && key !== "wobbleDeg") continue;
      cells[key] = value(v, unread, key === "speedMs" ? 3.6 : 1);
    }
    return Object.keys(OWN_HEADERS).map((k) => cells[k as keyof typeof OWN_HEADERS]);
  });
  return [Object.values(OWN_HEADERS), ...rows].map((r) => `${r.map(quoted).join(",")}\r\n`).join("");
}
