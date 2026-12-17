export type PinballPartKind = 'BOON' | 'BLIGHT';
export type PinballPartType = 'BUMPER' | 'PASS_THROUGH' | 'EXTRA_FLIPPER' | 'SPEED_KICK' | 'GUIDE' | 'DRAIN' | 'POINT_REDUCER' | 'TWO_WAY_PISTON';
export interface PinballPartSpec { readonly type: PinballPartType; readonly kind: PinballPartKind; readonly label: string; readonly points: number | null; readonly movement: string | null; }

/** Customizable parts available through the in-machine Pinball shop. */
export const PINBALL_PARTS: readonly PinballPartSpec[] = [
  { type: 'BUMPER', kind: 'BOON', label: 'Circle bumper', points: 500, movement: 'Kicks ball away' },
  { type: 'PASS_THROUGH', kind: 'BOON', label: 'Pass-through gate', points: 250, movement: 'Carries ball through' },
  { type: 'EXTRA_FLIPPER', kind: 'BOON', label: 'Extra flipper', points: 100, movement: 'Launches on swing' },
  { type: 'SPEED_KICK', kind: 'BOON', label: 'Speed kick', points: null, movement: 'Adds forward speed' },
  { type: 'GUIDE', kind: 'BOON', label: 'Guide rail', points: null, movement: 'Steers toward open lanes' },
  { type: 'DRAIN', kind: 'BLIGHT', label: 'Drain trap', points: -250, movement: 'Pulls ball toward drain' },
  { type: 'POINT_REDUCER', kind: 'BLIGHT', label: 'Point reducer', points: -500, movement: null },
  { type: 'TWO_WAY_PISTON', kind: 'BLIGHT', label: 'Two-way piston', points: -100, movement: 'Knocks ball in either direction' },
];

export function signedPartPoints(points: number | null): string { return points === null ? 'MOVEMENT ONLY' : `${points >= 0 ? '+' : ''}${points}`; }
