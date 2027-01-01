import type { Box } from "./CameraRig";

/** What lies over what in the picture, in pixels. */
export const overlap = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/** How far a badge has to move to the left or right, pixels, to stand clear of what is there: the shorter way. */
export function stepAside(box: Box, taken: readonly Box[], width: number): number {
  const clear = (x: number) => !taken.some((t) => overlap(t, { ...box, x }, -4));
  if (clear(box.x)) return 0;
  const edges = taken
    .flatMap((t) => [t.x + t.w - 4, t.x - box.w + 4])
    .filter((x) => x >= 0 && x + box.w <= width && clear(x))
    .sort((a, b) => Math.abs(a - box.x) - Math.abs(b - box.x));
  return (edges[0] ?? box.x) - box.x;
}
