import { Vector3 } from "three";
import { expect, test } from "vitest";
import { groundPieces } from "../../src/render3d/environment";

/**
 * A graphics chip rounds places inside a triangle in proportion to its size. On triangles of 3 km the grass jumped 7 cm
 * between two pictures. So no piece of ground may be much bigger than its distance from the camera.
 */
test("the ground is made of pieces that are small where they are near", () => {
  const g = groundPieces();
  const at = g.attributes.position!;
  const index = g.index!;
  let reach = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(at, index.getX(i + k)));
    const longest = Math.max(a!.distanceTo(b!), b!.distanceTo(c!), c!.distanceTo(a!));
    const nearest = Math.min(a!.length(), b!.length(), c!.length());
    expect(longest).toBeLessThan(Math.max(0.6, 1.3 * nearest));
    // seen from above, or it would not be drawn
    expect(b!.clone().sub(a!).cross(c!.clone().sub(a!)).z).toBeGreaterThan(0);
    reach = Math.max(reach, a!.length(), b!.length(), c!.length());
  }
  expect(reach).toBeGreaterThan(1500);
});
