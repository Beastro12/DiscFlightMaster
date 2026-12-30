/**
 * Simple skip. ALL values are assumptions: no published friction or bounce data for golf discs on grass was found.
 */
export const GROUND = {
  /** share of the vertical speed kept after a contact */
  restitution: 0.25,
  /** Coulomb friction during a contact */
  bounceFriction: 0.5,
  /** Coulomb friction while sliding to rest */
  slideFriction: 0.6,
  /** share of the disc's tilt removed at each contact */
  flatten: 0.7,
  /** share of the spin kept at each contact */
  spinKept: 0.7,
  maxContacts: 3,
  /** below this rebound speed the disc slides, m/s */
  minRebound: 0.3,
} as const;
