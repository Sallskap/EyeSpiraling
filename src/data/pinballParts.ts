export type PinballPartKind = 'BOON' | 'BLIGHT';
export type PinballPartType = 'BUMPER' | 'PASS_THROUGH' | 'FLIPPER_LEFT_SMALL' | 'FLIPPER_LEFT_LARGE' | 'FLIPPER_RIGHT_SMALL' | 'FLIPPER_RIGHT_LARGE' | 'SPEED_KICK' | 'GUIDE' | 'DRAIN' | 'POINT_REDUCER' | 'TWO_WAY_PISTON' | 'ATTACHMENT_POINT';
export interface PinballPartSpec { readonly type: PinballPartType; readonly kind: PinballPartKind; readonly label: string; readonly points: number | null; readonly movement: string | null; readonly icon: string; readonly color: string; readonly flipperSide?: 'left' | 'right'; readonly flipperSize?: 'small' | 'large'; }

/** Customizable parts available through the in-machine Pinball shop. */
export const PINBALL_PARTS: readonly PinballPartSpec[] = [
  { type: 'BUMPER', kind: 'BOON', label: 'Circle bumper', points: 500, movement: 'Kicks ball away', icon: '●', color: '#c084fc' },
  { type: 'PASS_THROUGH', kind: 'BOON', label: 'Pass-through gate', points: 250, movement: 'Carries ball through', icon: '▥', color: '#22d3ee' },
  { type: 'FLIPPER_LEFT_SMALL', kind: 'BOON', label: 'Left squid flipper · small', points: 100, movement: 'Swings with A / left control', icon: '◀', color: '#a855f7', flipperSide: 'left', flipperSize: 'small' },
  { type: 'FLIPPER_LEFT_LARGE', kind: 'BOON', label: 'Left squid flipper · large', points: 200, movement: 'Swings with A / left control', icon: '◀', color: '#7c3aed', flipperSide: 'left', flipperSize: 'large' },
  { type: 'FLIPPER_RIGHT_SMALL', kind: 'BOON', label: 'Right squid flipper · small', points: 100, movement: 'Swings with D / right control', icon: '▶', color: '#06b6d4', flipperSide: 'right', flipperSize: 'small' },
  { type: 'FLIPPER_RIGHT_LARGE', kind: 'BOON', label: 'Right squid flipper · large', points: 200, movement: 'Swings with D / right control', icon: '▶', color: '#0891b2', flipperSide: 'right', flipperSize: 'large' },
  { type: 'SPEED_KICK', kind: 'BOON', label: 'Speed kick', points: null, movement: 'Adds forward speed', icon: '➤', color: '#facc15' },
  { type: 'GUIDE', kind: 'BOON', label: 'Guide rail', points: null, movement: 'Steers toward open lanes', icon: '⌁', color: '#4ade80' },
  { type: 'ATTACHMENT_POINT', kind: 'BOON', label: 'Mounting socket', points: null, movement: 'Adds a board attachment point', icon: '◆', color: '#f472b6' },
  { type: 'DRAIN', kind: 'BLIGHT', label: 'Drain trap', points: -250, movement: 'Pulls ball toward drain', icon: '▼', color: '#ef4444' },
  { type: 'POINT_REDUCER', kind: 'BLIGHT', label: 'Point reducer', points: -500, movement: null, icon: '−', color: '#fb7185' },
  { type: 'TWO_WAY_PISTON', kind: 'BLIGHT', label: 'Two-way piston', points: -100, movement: 'Knocks ball in either direction', icon: '↔', color: '#f97316' },
];

export function signedPartPoints(points: number | null): string { return points === null ? 'MOVEMENT ONLY' : `${points >= 0 ? '+' : ''}${points}`; }
