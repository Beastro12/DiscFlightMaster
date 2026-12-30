/** Dry-air density from the standard atmosphere pressure at height and the air temperature. kg/m^3 */
export function airDensity(elevationM: number, temperatureC: number): number {
  const pressure = 101325 * (1 - 2.25577e-5 * elevationM) ** 5.25588;
  return pressure / (287.05 * (temperatureC + 273.15));
}
