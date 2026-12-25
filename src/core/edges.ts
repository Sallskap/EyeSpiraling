/** What happens at the edge of the field. */
/** Off the wall and back, as far as it would have gone past. */
export function bounce(value: number, low: number, high: number): number {
  const span = high - low;
  if (!(span > 0)) return (low + high) / 2;
  const turn = ((value - low) % (span * 2) + span * 2) % (span * 2);
  return low + (turn > span ? span * 2 - turn : turn);
}
/** Out one side and in at the other. */
export function teleport(value: number, low: number, high: number): number {
  const span = high - low;
  if (!(span > 0)) return (low + high) / 2;
  return value < low || value > high ? low + ((value - low) % span + span) % span : value;
}
/** The way something should be heading after meeting a wall: always away from it, so a growing emoji cannot get stuck there. */
export const heading = (speed: number, value: number, low: number, high: number): number => value < low ? Math.abs(speed) : value > high ? -Math.abs(speed) : speed;
