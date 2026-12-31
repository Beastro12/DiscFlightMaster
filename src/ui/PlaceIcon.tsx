import { type Cover, type GroundInput, terrain } from "../physics";

const SOIL: Record<Cover, string> = {
  grass: "#6f9b3c",
  long: "#4d7a35",
  hard: "#b08a57",
  snow: "#f4f8fb",
  ice: "#b9d3e0",
};

/** The ground of this place from the side, with the tee at the left: slope, raised tee and what grows there. */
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
  return (
    <svg class="place-icon" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <rect width={w} height={h} fill="#bcd6e8" />
      {ground.sidePct !== 0 && (
        <path d={`${line(-Math.sign(ground.sidePct) * -30)}L${w} ${h}L0 ${h}Z`} fill={SOIL[ground.cover]} opacity="0.55" />
      )}
      <path d={`${line(0)}L${w} ${h}L0 ${h}Z`} fill={SOIL[ground.cover]} />
      <path d={line(0)} fill="none" stroke="#16241f" stroke-width="1.6" />
      <path d={`M4 ${tee}V${tee - 6}`} stroke="#16241f" stroke-width="2.4" />
    </svg>
  );
}
