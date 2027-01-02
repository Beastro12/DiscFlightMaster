import { fullName, isSlow, measuredThrows, shortName } from "../data/discs";
import { discOf } from "../data/discs/own";
import type { Disc } from "../physics";
import { difference } from "../state/difference";
import {
  AIR_FIELDS,
  DEFAULT_AIR,
  DEFAULT_GROUND,
  type Field,
  GROUND_FIELDS,
  PARTS,
  plain,
  THROW_FIELDS,
} from "../state/fields";
import { basketWords, fromBasket, treeMet, treeWords } from "../state/place";
import { whyWide } from "../state/range";
import { activeRun, isOpen, playing, type Run, rangeOfRun, runs, time, units } from "../state/store";
import { numberOf } from "../state/thrown";
import { quantity, show, sideShort, sideSpan, signed, span, spanInWords, type Units } from "../state/units";

/** One line of a table: name, unit, and the text for each throw. */
interface Row {
  name: string;
  unit: string;
  read: (r: Run) => string;
}

/** shorter than in the settings, so five throws fit */
const SHORT: Record<string, string> = {
  heightM: "Height",
  windMs: "Wind",
  temperatureC: "Temp.",
  uphillPct: "Slope",
  sidePct: "Side slope",
  hillM: "Hill",
  basketM: "Basket",
  basketSideM: "Basket aside",
  gapM: "Tree gap",
  mandoM: "Mando",
  mandoSideM: "Mando aside",
};
/** one word for the ground */
const GROUND: Record<string, string> = {
  grass: "Grass",
  long: "Long",
  hard: "Hard",
  snow: "Snow",
  ice: "Ice",
};

function releaseRows(list: readonly Run[], u: Units): Row[] {
  const calm = (r: Run) => r.entry.air.windMs === 0;
  const number = (f: Field): Row => {
    const q = quantity(f.kind, u);
    return {
      name: SHORT[f.key] ?? f.label,
      unit: q.unit,
      read: ({ entry }) => {
        const all: Record<string, unknown> = { ...entry.throw, ...entry.air, ...entry.ground };
        const si = all[f.key] as number;
        return signed(q.toShown(si), f.digits);
      },
    };
  };
  const air = AIR_FIELDS.map((f): Row => {
    const row = number(f);
    return f.key === "windFromDeg" ? { ...row, read: (r) => (calm(r) ? "–" : row.read(r)) } : row;
  });
  // ordinary air is not worth a line for every throw
  const told = air.filter((_, i) => {
    const { key } = AIR_FIELDS[i]!;
    if (key === "windMs") return true;
    if (key === "windFromDeg") return !list.every(calm);
    return list.some((r) => r.entry.air[key] !== DEFAULT_AIR[key]);
  });
  // nor is level short grass
  const ground = GROUND_FIELDS.filter((f) =>
    list.some((r) => plain(r.entry.ground)[f.key] !== DEFAULT_GROUND[f.key]),
  ).map((f): Row => {
    const row = number(f);
    const part = PARTS.find((p) => (p.keys as readonly string[]).includes(f.key));
    // a throw without the hill, the basket or the trees has no number for them
    return part
      ? { ...row, read: (r) => (r.entry.ground[part.keys[0]] === 0 ? "\u2013" : row.read(r)) }
      : row;
  });
  if (list.some((r) => r.entry.ground.cover !== "grass"))
    ground.push({ name: "Lands on", unit: "", read: (r) => GROUND[r.entry.ground.cover]! });
  return [
    ...THROW_FIELDS.map(number),
    ...told,
    ...ground,
    {
      // the usual short form: right hand backhand is RHBH
      name: "Throw",
      unit: "",
      read: ({ entry: { throw: t } }) =>
        `${t.hand === "right" ? "RH" : "LH"}${t.throwType === "backhand" ? "BH" : "FH"}`,
    },
    ...(new Set(list.map((r) => r.entry.discId)).size > 1
      ? [{ name: "Disc", unit: "", read: (r: Run) => fullName(discOf(r.entry.discId)) }]
      : []),
  ];
}

/** Where it came down as seen from the tee, and what is left when it has come to rest. */
function basketRows(u: Units): Row[] {
  const q = quantity("distance", u);
  const to = (r: Run) => fromBasket(r.entry.ground, r.flight.samples[r.flight.landIndex]!);
  const row = (name: string, read: (r: Run) => string | undefined): Row => ({
    name,
    unit: q.unit,
    read: (r) => read(r) ?? "\u2013",
  });
  const size = (v: number, [one, other]: readonly [string, string]) => {
    const n = Math.round(q.toShown(Math.abs(v)));
    return n === 0 ? "0" : `${n} ${v > 0 ? one : other}`;
  };
  return [
    row("To the basket", (r) => {
      const p = to(r);
      return p ? size(p.short, ["short", "past"]) : undefined;
    }),
    row("Beside it", (r) => {
      const p = to(r);
      return p ? size(p.left, ["L", "R"]) : undefined;
    }),
    row("Left over", (r) => {
      const range = rangeOfRun(r);
      if (!range) return to(r) ? "\u2026" : undefined;
      return range.left ? span("distance", u, range.left) : undefined;
    }),
  ];
}

function resultRows(list: readonly Run[], u: Units): Row[] {
  const d = quantity("distance", u);
  const whole = (si: number) => String(Math.round(d.toShown(si)) + 0);
  const h = quantity("height", u);
  const between = (r: Run, key: "carry" | "ground" | "lies") => {
    const range = rangeOfRun(r);
    return range ? span("distance", u, range[key]) : "\u2026";
  };
  const aside = (r: Run, key: "side" | "liesSide") => {
    const range = rangeOfRun(r);
    return range ? sideShort(u, range[key]) : "\u2026";
  };
  const rows: Row[] = [
    { name: "Carry", unit: d.unit, read: (r) => whole(r.flight.summary.carryM) },
    { name: "Likely", unit: d.unit, read: (r) => between(r, "carry") },
    // never one number: it varies too much, above all after a low drive (P)
    { name: "On the ground", unit: d.unit, read: (r) => between(r, "ground") },
    { name: "Lies at", unit: d.unit, read: (r) => between(r, "lies") },
    { name: "Lies aside", unit: d.unit, read: (r) => aside(r, "liesSide") },
    { name: "Peak", unit: h.unit, read: (r) => h.toShown(r.flight.summary.apexM).toFixed(1) },
    { name: "Most right", unit: d.unit, read: (r) => whole(r.flight.summary.maxRightM) },
    { name: "Most left", unit: d.unit, read: (r) => whole(r.flight.summary.maxLeftM) },
    {
      name: "Lands",
      unit: d.unit,
      read: (r) => {
        const y = r.flight.summary.landingY;
        const v = whole(Math.abs(y));
        return v === "0" ? v : `${v} ${y > 0 ? "L" : "R"}`;
      },
    },
    { name: "Likely side", unit: d.unit, read: (r) => aside(r, "side") },
    ...(list.some((r) => Math.abs(r.flight.summary.landingZ) >= 0.5)
      ? [
          {
            name: "Lands higher",
            unit: h.unit,
            read: (r: Run) => signed(h.toShown(r.flight.summary.landingZ), 0),
          },
        ]
      : []),
    { name: "In the air", unit: "s", read: (r) => r.flight.summary.airTimeS.toFixed(1) },
    ...(list.some((r) => r.entry.ground.basketM > 0) ? basketRows(u) : []),
    ...(list.some((r) => treeMet(r.flight))
      ? [
          {
            name: "Tree after",
            unit: d.unit,
            read: ({ flight }: Run) => {
              const hit = treeMet(flight);
              return hit ? `${whole(hit.distanceM)}${hit.part === "leaves" ? " leaves" : ""}` : "\u2013";
            },
          },
        ]
      : []),
  ];
  return rows.map((row) => ({ ...row, read: (r) => (isOpen(r) ? row.read(r) : "\u2013") }));
}

/** One column per throw, so five throws with every number fit on a phone. */
function Table({ title, rows, list, active }: { title: string; rows: Row[]; list: Run[]; active: Run }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling table must be reachable by keyboard
    <div class="scroll" role="region" aria-label={`${title}, all throws`} tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">{title}</th>
            {list.map((r) => (
              <th
                key={r.entry.id}
                scope="col"
                class={r === active && list.length > 1 ? "active" : ""}
                style={{ "--run": r.style.color, "--on-run": r.style.ink }}
                aria-label={`Throw ${numberOf(r.entry)}, ${r.entry.name}`}
                title={r.entry.name}
              >
                <span class="badge">{numberOf(r.entry)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <th scope="row">
                {row.name}
                {row.unit && <small> {row.unit}</small>}
              </th>
              {list.map((r) => (
                <td key={r.entry.id} class={r === active && list.length > 1 ? "active" : ""}>
                  {row.read(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** What stands in place of a result that is still secret. */
export const secret = () => (playing.value || time.value > 0 ? "In the air" : "Not thrown yet");

/** What happened at the basket and in the trees. Nothing when there is neither. */
export function PlaceWords({ run: { entry, flight } }: { run: Run }) {
  const u = units.value;
  const tree = treeWords(flight, u);
  const basket = basketWords(entry.ground, flight, u);
  return (
    <>
      {tree && <p class="met">{tree}</p>}
      {basket && <p class="met">{basket}</p>}
    </>
  );
}

/** How sure the distance is, and why when it is not. */
export function Likely({ run }: { run: Run }) {
  const range = rangeOfRun(run);
  const { entry, flight } = run;
  const u = units.value;
  const { hand, throwType } = entry.throw;
  const why =
    range && whyWide(range, flight, (hand === "right") === (throwType === "backhand"), entry.air.windMs);
  return (
    <div class="likely">
      <p>
        {/* the room is kept, so nothing moves when the numbers arrive */}
        {range ? `Likely ${spanInWords("distance", u, range.carry)}, ${sideSpan(u, range.side)}` : "\u00a0"}
      </p>
      {why && <p class="why">{why}.</p>}
      <p>{range ? `Then ${spanInWords("distance", u, range.ground)} on the ground` : "\u00a0"}</p>
      <p>
        {range
          ? `Lies ${spanInWords("distance", u, range.lies)} out, ${sideSpan(u, range.liesSide)}`
          : "\u00a0"}
      </p>
      {entry.ground.basketM > 0 && (
        <p>{range?.left ? `That is ${spanInWords("distance", u, range.left)} from the basket` : "\u00a0"}</p>
      )}
    </div>
  );
}

/** Distance of the selected throw as a tee sign. */
export function Sign() {
  const active = activeRun.value;
  const { entry, flight, start, style } = active;
  const s = flight.summary;
  const u = units.value;
  const open = isOpen(active);
  return (
    <div class="big" style={{ "--run": style.color, "--on-run": style.ink }}>
      <p class="who">
        <span class="badge">{numberOf(entry)}</span> {entry.name}
      </p>
      {open ? (
        <>
          <p class="distance">
            {show("distance", u, s.carryM)}
            <small>carry to first ground contact</small>
          </p>
          <PlaceWords run={active} />
          <Likely run={active} />
          {start && <p class="versus">{difference(start.summary, s, u)}</p>}
          {!flight.landed && (
            <p class="warn">Still in the air after 30 seconds, so these numbers stop there.</p>
          )}
          {flight.landed && !flight.ended && (
            <p class="warn">Still sliding after 30 seconds, so it ends farther away than shown.</p>
          )}
        </>
      ) : (
        <p class="distance">
          {"\u2013"}
          <small>{secret()}. The result shows when the disc has landed.</small>
        </p>
      )}
      {discOf(entry.discId).kind === "estimated" && (
        <p class="est">{restsOn(discOf(entry.discId))} Yours may fly a little differently.</p>
      )}
      {discOf(entry.discId).kind === "own" && (
        <p class="est">Set on throws measured by hand, on the page “How accurate is it?”.</p>
      )}
    </div>
  );
}

/** What stands behind the numbers of a disc, in one sentence. The long version is its note. */
function restsOn(disc: Disc): string {
  const [name, n] = [shortName(disc), measuredThrows(disc)];
  if (n) return `${n} throws of a ${name} have been measured, and this fits them within their errors.`;
  return `Nobody has published a measured throw of a ${name}, so this is ${isSlow(disc) ? "worked out from a wind tunnel" : "calculated"}.`;
}

/** Every number of every throw side by side. */
export function Tables() {
  const list = runs.value;
  const active = activeRun.value;
  const u = units.value;
  return (
    <div class="tables" style={{ "--throws": list.length }}>
      <Table title="Release" rows={releaseRows(list, u)} list={list} active={active} />
      <Table title="Result" rows={resultRows(list, u)} list={list} active={active} />
    </div>
  );
}
