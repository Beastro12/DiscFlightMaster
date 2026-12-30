import {
  BackSide,
  type BufferGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Vector2,
} from "three";

export const DISC_DIAMETER = 0.211;
export const DISC_HEIGHT = 0.014;

const R = DISC_DIAMETER / 2;
const H = DISC_HEIGHT / 2;

/** Half a cross-section of a distance driver: low dome, sharp nose, 2.2 cm wide rim, hollow below. */
const PROFILE: readonly (readonly [number, number])[] = [
  [0, H],
  [0.045, H - 0.0002],
  [0.075, H - 0.0009],
  [0.0845, H - 0.0022],
  [0.095, H - 0.0048],
  [0.102, H - 0.0072],
  [R, H - 0.0094],
  [0.1042, H - 0.0109],
  [0.099, H - 0.0127],
  [0.093, -H],
  [0.0852, -H],
  [0.0836, -H + 0.0025],
  [0.0834, H - 0.0035],
  [0.0745, H - 0.0026],
  [0, H - 0.0018],
];

/** The lathe turns around y. The disc normal has to be +z. */
function lathe(points: readonly (readonly [number, number])[], segments: number, from: number, arc: number) {
  return new LatheGeometry(
    // bottom to top, so that the faces point outwards
    points.map(([r, h]) => new Vector2(r, h)).reverse(),
    segments,
    from,
    arc,
  ).rotateX(Math.PI / 2);
}

/** Slightly larger copy of part of the profile, so paint sits on top of the plastic. */
const paint = (from: number, to: number) =>
  PROFILE.slice(from, to).map(([r, h]) => [r * 1.004, h * 1.04 + 0.0001] as const);

export interface DiscGeometry {
  body: BufferGeometry;
  mark: BufferGeometry;
  shell: BufferGeometry;
}

export function discGeometry(): DiscGeometry {
  return {
    body: lathe(PROFILE, 56, 0, Math.PI * 2),
    // one wide mark across the rim shows the spin
    mark: lathe([[0.05, H + 0.0003], ...paint(2, 10)], 6, -0.3, 0.6),
    shell: lathe([...PROFILE.slice(0, 10), [0, -H]], 40, 0, Math.PI * 2),
  };
}

export interface DiscModel {
  group: Group;
  /** White shell just outside the disc. Only its far side is drawn, which leaves an outline around the disc. */
  shell: Mesh;
}

export function discModel(geometry: DiscGeometry, color: string): DiscModel {
  const group = new Group();
  const body = new MeshLambertMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.35,
    side: DoubleSide,
    fog: false,
    transparent: true,
  });
  const white = new MeshLambertMaterial({
    color: "#ffffff",
    emissive: "#8a8a8a",
    side: DoubleSide,
    fog: false,
    transparent: true,
  });
  const outline = new MeshBasicMaterial({ color: "#ffffff", side: BackSide, fog: false, transparent: true });
  const shell = new Mesh(geometry.shell, outline);
  group.add(shell, new Mesh(geometry.body, body), new Mesh(geometry.mark, white));
  return { group, shell };
}
