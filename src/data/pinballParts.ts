export type PinballPartKind = 'BOON' | 'BLIGHT';
export type PinballPartType = 'BUMPER' | 'PASS_THROUGH' | 'FLIPPER_LEFT_SMALL' | 'FLIPPER_LEFT_LARGE' | 'FLIPPER_RIGHT_SMALL' | 'FLIPPER_RIGHT_LARGE' | 'SPEED_KICK' | 'GUIDE' | 'DRAIN' | 'POINT_REDUCER' | 'TWO_WAY_PISTON' | 'ATTACHMENT_POINT';
export interface PinballPartSpec { readonly type: PinballPartType; readonly kind: PinballPartKind; readonly label: string; readonly description: string; readonly points: number | null; readonly movement: string | null; readonly icon: string; readonly color: string; readonly flipperSide?: 'left' | 'right'; readonly flipperSize?: 'small' | 'large'; }

/** Customizable parts available through the in-machine Pinball shop. */
export const PINBALL_PARTS: readonly PinballPartSpec[] = [
  { type: 'BUMPER', kind: 'BOON', label: 'Circle bumper', description: 'Awards 500 points and rebounds the ball away on contact.', points: 500, movement: 'Kicks ball away', icon: '●', color: '#c084fc' },
  { type: 'PASS_THROUGH', kind: 'BOON', label: 'Pass-through gate', description: 'Awards 250 points and triggers when the ball crosses its gate; it does not block the ball. With Second Floor unlocked, it carries the ball to the other floor.', points: 250, movement: 'Carries ball through', icon: '▥', color: '#22d3ee' },
  { type: 'FLIPPER_LEFT_SMALL', kind: 'BOON', label: 'Left squid flipper · small', description: 'Awards 100 points on a hit. Swings from its pivot with A or the left flipper control.', points: 100, movement: 'Swings with A / left control', icon: '◀', color: '#a855f7', flipperSide: 'left', flipperSize: 'small' },
  { type: 'FLIPPER_LEFT_LARGE', kind: 'BOON', label: 'Left squid flipper · large', description: 'Awards 200 points on a hit. Its longer swing uses A or the left flipper control.', points: 200, movement: 'Swings with A / left control', icon: '◀', color: '#7c3aed', flipperSide: 'left', flipperSize: 'large' },
  { type: 'FLIPPER_RIGHT_SMALL', kind: 'BOON', label: 'Right squid flipper · small', description: 'Awards 100 points on a hit. Swings from its pivot with D or the right flipper control.', points: 100, movement: 'Swings with D / right control', icon: '▶', color: '#06b6d4', flipperSide: 'right', flipperSize: 'small' },
  { type: 'FLIPPER_RIGHT_LARGE', kind: 'BOON', label: 'Right squid flipper · large', description: 'Awards 200 points on a hit. Its longer swing uses D or the right flipper control.', points: 200, movement: 'Swings with D / right control', icon: '▶', color: '#0891b2', flipperSide: 'right', flipperSize: 'large' },
  { type: 'SPEED_KICK', kind: 'BOON', label: 'Speed kick', description: 'Adds forward speed on contact. It has no point value.', points: null, movement: 'Adds forward speed', icon: '➤', color: '#facc15' },
  { type: 'GUIDE', kind: 'BOON', label: 'Guide rail', description: 'Deflects the ball toward an open lane. It has no point value.', points: null, movement: 'Steers toward open lanes', icon: '⌁', color: '#4ade80' },
  { type: 'ATTACHMENT_POINT', kind: 'BOON', label: 'Mounting socket', description: 'Adds a new board attachment point for mounting another part.', points: null, movement: 'Adds a board attachment point', icon: '◆', color: '#f472b6' },
  { type: 'DRAIN', kind: 'BLIGHT', label: 'Drain trap', description: 'Pulls the ball toward the drain and costs a Heart if triggered in the lower field; subtracts 250 points.', points: -250, movement: 'Pulls ball toward drain', icon: '▼', color: '#ef4444' },
  { type: 'POINT_REDUCER', kind: 'BLIGHT', label: 'Point reducer', description: 'Subtracts 500 points when hit. The solid plate deflects the ball.', points: -500, movement: null, icon: '−', color: '#fb7185' },
  { type: 'TWO_WAY_PISTON', kind: 'BLIGHT', label: 'Two-way piston', description: 'Subtracts 100 points and kicks the ball left or right depending on its impact side.', points: -100, movement: 'Knocks ball in either direction', icon: '↔', color: '#f97316' },
];

export function signedPartPoints(points: number | null): string { return points === null ? 'MOVEMENT ONLY' : `${points >= 0 ? '+' : ''}${points}`; }
