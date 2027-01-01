import { type Cover, type GroundInput, terrain } from "../physics";

const SOIL: Record<Cover, string> = {
  grass: "#6f9b3c",
  long: "#4d7a35",
  hard: "#b08a57",
  snow: "#f4f8fb",
  ice: "#b9d3e0",
};

/** where two firs stand, pixels from the left, and how high they are: the middle stays free */
const FIRS = [
  [12, 17],
  [29, 20],
] as const;
/** a fir of two tiers with its top at 0 0, its foot `high` below */
const fir = (high: number) => {
  const [waist, foot] = [high * 0.55, high + 2];
  return `l4 ${waist}h-2l4.5 ${foot - waist}h-13l4.5 ${waist - foot}h-2Z`;
};
/** the basket of the maps, small and solid: chains, tray and the yellow band on top */
const CHAINS = "M-3.5 -8.5h7L1 -4.5h-2Z";
const TRAY = "M-4.5 -5h9l-1.5 2.5h-6Z";

/** The ground of this place from the side, with the tee at the left: slope, raised tee, what grows and stands there. */
export function PlaceIcon({ ground }: { ground: GroundInput }) {
  const [w, h] = [44, 44];
  const land = terrain(ground);
  // 100 m ahead, height drawn three times as large, the slope to the side as the lighter line behind
  const at = (x: number, y: number) => h * 0.55 - (land.height(x, y) * 3 * w) / 110;
  const clamp = (v: number) => Math.min(h - 5, Math.max(9, v));
  const line = (y: number) => {
    let d = "";
    for (let i = 0; i <= 22; i++) d += `${i ? "L" : "M"}${i * 2} ${clamp(at(i * 5 - 10, y)).toFixed(1)}`;
    return d;
  };
  const tee = clamp(at(0, 0));
  /** height of the ground line this many pixels from the left */
  const groundAt = (px: number) => clamp(at(px * 2.5 - 10, 0));
  const basket = Math.min(w - 6, Math.max(9, (ground.basketM + 10) * 0.4));
  return (
    <svg class="place-icon" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <rect width={w} height={h} fill="#bcd6e8" />
      {ground.sidePct !== 0 && (
        <path
          d={`${line(-Math.sign(ground.sidePct) * -30)}L${w} ${h}L0 ${h}Z`}
          fill={SOIL[ground.cover]}
          opacity="0.55"
        />
      )}
      {ground.gapM > 0 &&
        FIRS.map(([px, high]) => (
          <path
            key={px}
            class="fir"
            d={`M${px} ${(groundAt(px) - high).toFixed(1)}${fir(high)}`}
            fill="#1d4a34"
          />
        ))}
      <path d={`${line(0)}L${w} ${h}L0 ${h}Z`} fill={SOIL[ground.cover]} />
      <path d={line(0)} fill="none" stroke="#16241f" stroke-width="1.6" />
      <path d={`M4 ${tee}V${tee - 6}`} stroke="#16241f" stroke-width="2.4" />
      {ground.basketM > 0 && (
        <g class="basket-mark" transform={`translate(${basket.toFixed(1)} ${groundAt(basket).toFixed(1)})`}>
          {/* a soft light edge, only where a tree can stand behind it */}
          {ground.gapM > 0 && (
            <path
              d={`M-4 -8.8h8${CHAINS}${TRAY}`}
              fill="#bcd6e8"
              stroke="#bcd6e8"
              stroke-width="2.4"
              stroke-linejoin="round"
            />
          )}
          <path d="M0 0V-9" stroke="#16241f" stroke-width="1.6" />
          <path d={CHAINS} fill="#6d7f86" />
          <path d={TRAY} fill="#16241f" />
          <path d="M-4 -8.8h8" stroke="#f5c518" stroke-width="2.4" />
        </g>
      )}
    </svg>
  );
}
