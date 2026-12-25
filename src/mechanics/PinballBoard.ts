import type { ISoulWallet } from '../core/SoulWallet';
import { GAME_CONFIG } from '../config/GameConfig';
import { canShareSocket } from './PinballExtraParts';
import { PINBALL_PARTS, type PinballPartSpec, type PinballPartType } from '../data/pinballParts';
export { PINBALL_PARTS, signedPartPoints } from '../data/pinballParts';
export type { PinballPartKind, PinballPartSpec, PinballPartType } from '../data/pinballParts';
/** How many sockets a part takes up. */
export function pinballPartSockets(part: { type: string; sockets?: 2 }): string { return part.type === 'ATTACHMENT_POINT' ? 'Is a socket' : part.sockets === 2 ? '2 sockets' : '1 socket'; }
export function pinballPartKindLabel(kind: 'BOON' | 'BLIGHT'): 'CHARM' | 'HEX' { return kind === 'BOON' ? 'CHARM' : 'HEX'; }
export interface PinballPart extends PinballPartSpec { id: number; floor: 1 | 2; x: number; y: number; /** Legacy save field; kept synchronized with rotationDeg. */ rotation: number; rotationDeg?: number; flipX: boolean; flipY: boolean; placed: boolean; /** Lies on Randall's wide table, where x counts 1.5 times. */ wideTable?: boolean; /** A course's own flipper, on no socket. */ station?: boolean; attachmentPointId?: number; generatedAttachmentPointId?: number; sourcePartId?: number; }
export interface PinballAttachmentPoint { id: number; x: number; y: number; label: string; icon: string; color: string; }
export interface PinballBoardEditorState {
  floor: 1 | 2;
  inventoryParts: PinballPart[];
  placedParts: PinballPart[];
  sockets: PinballAttachmentPoint[];
  socketInventory: PinballAttachmentPoint[];
  inventoryBlights: number;
  requiredBlights: number;
  requiredBlightsRemaining: number;
  placedBlights: number;
  floorTwoPlaced: number;
  floorTwoRequired: number;
}
export interface PinballBoardSave { inventory: PinballPart[]; acquiredParts: PinballPart[]; floors: Record<1 | 2, PinballPart[]>; attachmentPointsByFloor: Record<1 | 2, PinballAttachmentPoint[]>; removedAttachmentPointsByFloor: Record<1 | 2, PinballAttachmentPoint[]>; secondFloor: boolean; requiredBlights: number; seededBlightRoundKeys?: string[]; }
const SNAP_DISTANCE = .0125;
const MIN = .09, MAX = .89, TOP = .055, BOTTOM = .94;
export const PINBALL_BALL_RADIUS = .021;
export const PINBALL_SOCKET_RED_LINE_ORIGIN_Y = .8;
export const PINBALL_FLIPPER_HINGE_Y = .8;
export const PINBALL_SOCKET_RED_LINE_Y = Math.min(
  PINBALL_SOCKET_RED_LINE_ORIGIN_Y - 4 * PINBALL_BALL_RADIUS,
  PINBALL_FLIPPER_HINGE_Y - 4 * PINBALL_BALL_RADIUS,
);
const MAX_SOCKET_Y = PINBALL_SOCKET_RED_LINE_Y - .01;
const FLOOR_TWO_BOTTOM_HOLE_Y = .985;
const FLOOR_TWO_HOLE_LAUNCH_SPEED = .9;
const BASE_ATTACHMENT_POINTS = [[.34,.25,'A'],[.66,.27,'B'],[.5,.43,'C'],[.27,.52,'D'],[.78,.4,'E'],[.39,.58,'F'],[.61,.57,'G'],[.49,.18,'H'],[.28,.43,'I'],[.72,.49,'J'],[.5,.64,'K']] as const;
export function snapPinballPoint(x: number, y: number, threshold = SNAP_DISTANCE): { x: number; y: number; snappedX: boolean; snappedY: boolean } {
  const clampedX = Math.max(MIN, Math.min(MAX, x)), clampedY = Math.max(TOP, Math.min(BOTTOM, y));
  const left = Math.abs(clampedX - MIN) <= threshold, right = Math.abs(clampedX - MAX) <= threshold;
  const top = Math.abs(clampedY - TOP) <= threshold, bottom = Math.abs(clampedY - BOTTOM) <= threshold;
  return { x: left ? MIN : right ? MAX : clampedX, y: top ? TOP : bottom ? BOTTOM : clampedY, snappedX: left || right, snappedY: top || bottom };
}
export function clampPinballPoint(x: number, y: number): { x: number; y: number } {
  return { x: Math.max(MIN, Math.min(MAX, x)), y: Math.max(TOP, Math.min(BOTTOM, y)) };
}
export function isPinballSocketPositionAllowed(x: number, y: number): boolean { return Number.isFinite(x) && Number.isFinite(y) && y < PINBALL_SOCKET_RED_LINE_Y; }
export function clampPinballSocketPoint(x: number, y: number): { x: number; y: number } {
  const point = clampPinballPoint(x, y);
  return { ...point, y: Math.min(point.y, MAX_SOCKET_Y) };
}
function migratePinballSocket(point: PinballAttachmentPoint): PinballAttachmentPoint { return { ...point, ...clampPinballSocketPoint(point.x, point.y) }; }
export function normalizeRotationDeg(degrees: number): number { return ((Math.round(Number.isFinite(degrees) ? degrees : 0) % 360) + 360) % 360; }
export function pinballPartRotationDeg(part: { rotationDeg?: number; rotation?: number }): number { return normalizeRotationDeg(part.rotationDeg ?? part.rotation ?? 0); }
export function secondFloorPlacementRequirement(count: number): number { return Math.ceil(Math.max(0, count) / 2); }
export function secondFloorPartValue(part: PinballPartSpec): { points: number | null; movementKick: number } { return { points: part.points === null ? null : part.kind === 'BOON' ? part.points * 2 : part.points, movementKick: part.movement === null ? 0 : 1.5 }; }
export function pinballPartPointValue(part: Pick<PinballPart, 'floor' | 'kind' | 'points'>): number | null { return part.floor === 2 && part.kind === 'BOON' && part.points !== null ? part.points * 2 : part.points; }
export function pinballPartPointLabel(part: Pick<PinballPart, 'floor' | 'kind' | 'points'>): string {
  const points = pinballPartPointValue(part);
  if (points === null) return 'MOVEMENT ONLY';
  const label = `${points >= 0 ? '+' : ''}${points}`;
  return part.floor === 2 && part.kind === 'BOON' ? `${label} ×2` : label;
}
export function pinballPartCenterLabel(part: Pick<PinballPart, 'floor' | 'kind' | 'points' | 'tag'>): { value: string; tag: string } {
  return { value: part.points === null ? '' : pinballPartPointLabel(part), tag: part.tag };
}
export function pinballPartKickVector(part: Pick<PinballPart, 'rotation' | 'flipX' | 'flipY'> & { rotationDeg?: number }): { x: number; y: number } {
  const angle = pinballPartRotationDeg(part) * Math.PI / 180, x = Math.cos(angle) * (part.flipX ? -1 : 1), y = Math.sin(angle) * (part.flipY ? -1 : 1);
  return { x: Math.abs(x) < 1e-12 ? 0 : x, y: Math.abs(y) < 1e-12 ? 0 : y };
}
export function pinballPartLinearSegment(part: Pick<PinballPart, 'x' | 'y' | 'rotation' | 'flipX' | 'flipY' | 'type'> & { rotationDeg?: number; wideTable?: boolean }): [number, number, number, number] | null {
  if (!['PASS_THROUGH', 'BOOST_RAIL', 'TWO_WAY_PISTON'].includes(part.type)) return null;
  const direction = pinballPartKickVector(part);
  const halfLength = part.type === 'BOOST_RAIL' ? .07 : .052;
  const tall = part.wideTable ? halfLength * 1.5 : halfLength;
  return [part.x - direction.x * halfLength, part.y - direction.y * tall, part.x + direction.x * halfLength, part.y + direction.y * tall];
}
export function pinballPartPrice(previousPurchases: number): number { return 4 + Math.max(0, Math.floor(previousPurchases)) * 2; }
export function pinballPartCost(type: PinballPartType, previousPurchases: number): number { return type === 'ATTACHMENT_POINT' ? 2 * 2 ** Math.max(0, Math.floor(previousPurchases)) : pinballPartPrice(previousPurchases); }
export function requiredPinballBlights(cult: string, shopRound = 1): number {
  if (cult === 'TEST') return 0;
  const cap = Math.max(0, ...GAME_CONFIG.hazardCurve.draftsPerVisit);
  return Math.min(cap, Math.max(0, Math.floor(Number.isFinite(shopRound) ? shopRound : 0)));
}
export function rollPinballBoonOffers(random: () => number = Math.random, count = 5): PinballPartSpec[] {
  const pool = PINBALL_PARTS.filter(part => part.kind === 'BOON' && part.type !== 'ATTACHMENT_POINT').slice();
  for (let index = pool.length - 1; index > 0; index--) {
    const target = Math.max(0, Math.min(index, Math.floor(random() * (index + 1))));
    [pool[index], pool[target]] = [pool[target]!, pool[index]!];
  }
  return pool.slice(0, Math.max(0, Math.min(pool.length, Math.floor(count))));
}
export function rollPinballBlightParts(random: () => number = Math.random, count = 1): PinballPartType[] {
  const pool = PINBALL_PARTS.filter(part => part.kind === 'BLIGHT').slice();
  for (let index = pool.length - 1; index > 0; index--) {
    const target = Math.max(0, Math.min(index, Math.floor(random() * (index + 1))));
    [pool[index], pool[target]] = [pool[target]!, pool[index]!];
  }
  return pool.slice(0, Math.max(0, Math.min(pool.length, Math.floor(count)))).map(part => part.type);
}
const LIVE_PINBALL_PHASES = new Set(['ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND', 'AZATHOTH']);
export function isPinballRunLive(phase: string, roundStatus: string, paused: boolean, shopOverlayOpen: boolean): boolean {
  return !paused && !shopOverlayOpen && roundStatus === 'ACTIVE' && LIVE_PINBALL_PHASES.has(phase);
}
export function canEditPinballBoard(hasPinball: boolean, phase: string, roundStatus: string, paused = false, shopOverlayOpen = false, circuitwright = false): boolean {
  return hasPinball && (!isPinballRunLive(phase, roundStatus, paused, shopOverlayOpen) || circuitwright);
}
export function canAccessPinballShop(hasPinball: boolean, availableOutsideLiveRound: boolean, circuitwright: boolean, phase: string, roundStatus: string, paused = false): boolean {
  return hasPinball && (availableOutsideLiveRound || circuitwright && isPinballRunLive(phase, roundStatus, paused, false));
}
export function pinballPartFlipperSegment(part: PinballPart, progress: number): [number, number, number, number] | null {
  if (!part.flipperSide || !part.flipperSize) return null;
  const length = part.flipperSize === 'large' ? .19 : .115;
  const localAngle = part.flipperSide === 'left' ? -.08 - .46 * Math.max(0, Math.min(1, progress)) : Math.PI + .08 + .46 * Math.max(0, Math.min(1, progress));
  const localX = Math.cos(localAngle) * (part.flipX ? -1 : 1) * length;
  const localY = Math.sin(localAngle) * (part.flipY ? -1 : 1) * length;
  const angle = pinballPartRotationDeg(part) * Math.PI / 180;
  if (part.wideTable) {
    // Randall's Pinball Dungeons draws and collides on a table 1.5 times as wide as these units: one rigid length, whatever the angle.
    const turned = Math.atan2(localY, localX * 1.5) + angle;
    return [part.x, part.y, part.x + Math.cos(turned) * length, part.y + Math.sin(turned) * length * 1.5];
  }
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  // Board x and y are rendered at different pixel scales. Rotate in the same
  // 640×960 physical space used by PinballTable so a turn changes orientation,
  // not the flipper's rendered length or thickness.
  const boardAspect = 640 / 960;
  const physicalX = localX * boardAspect, physicalY = localY;
  const rotatedX = physicalX * cosine - physicalY * sine;
  const rotatedY = physicalX * sine + physicalY * cosine;
  return [part.x, part.y, part.x + rotatedX / boardAspect, part.y + rotatedY];
}
export function pinballSquidFlipperAppearance(part: PinballPart): { silhouette: 'curved-squid'; side: 'left' | 'right'; size: 'small' | 'large'; length: number; eyes: 2; tentacles: 5 } | null {
  if (!part.flipperSide || !part.flipperSize) return null;
  return { silhouette: 'curved-squid', side: part.flipperSide, size: part.flipperSize, length: part.flipperSize === 'large' ? .19 : .115, eyes: 2, tentacles: 5 };
}

/** Owns board editor state, loose inventory, attachment sockets, and the mirrored second-floor tier. */
export class PinballBoard {
  readonly inventory: PinballPart[] = [];
  readonly acquiredParts: PinballPart[] = [];
  readonly floors: Record<1 | 2, PinballPart[]> = { 1: [], 2: [] };
  readonly attachmentPointsByFloor: Record<1 | 2, PinballAttachmentPoint[]> = { 1: BASE_ATTACHMENT_POINTS.map(([x,y,label],index)=>({id:index+1,x,y,label,icon:String.fromCharCode(65+index),color:['#22d3ee','#a78bfa','#34d399','#fbbf24','#fb7185','#60a5fa','#e879f9','#4ade80','#f97316','#e879f9','#38bdf8'][index]!})), 2: [] };
  readonly removedAttachmentPointsByFloor: Record<1 | 2, PinballAttachmentPoint[]> = { 1: [], 2: [] };
  /** Floor-one aliases retained for existing callers. */
  get attachmentPoints(): PinballAttachmentPoint[] { return this.attachmentPointsByFloor[1]; }
  get removedAttachmentPoints(): PinballAttachmentPoint[] { return this.removedAttachmentPointsByFloor[1]; }
  secondFloor = false;
  /** While a Magnetic catch holds the ball, catches cannot be moved, turned or taken off. Never saved. */
  catchesLocked = false;
  private locked(part: PinballPart | undefined): boolean { return this.catchesLocked && part?.type === 'MAGNETIC_CATCH' && part.placed; }
  editing = false;
  requiredBlights = 0;
  readonly seededBlightRoundKeys = new Set<string>();
  private nextId = 1;
  private nextPointId = 12;
  private readonly defaultParts: PinballPart[] = [];
  constructor() {
    for (let index = 0; index < 4; index++) {
      const spec = PINBALL_PARTS.find(part => part.type === 'BUMPER')!;
      const point = this.attachmentPoints[index]!;
      const id = this.nextId++;
      const part = { ...spec, id, floor: 1 as const, x: point.x, y: point.y, rotation: 0, rotationDeg: 0, flipX: false, flipY: false, placed: true, attachmentPointId: point.id };
      this.defaultParts.push(part);
      this.floors[1].push(part);
    }
  }
  setRequiredBlights(count: number): void { this.requiredBlights = Math.max(0, Math.floor(count)); }
  seedBlightsForRound(roundKey: string, count: number, random: () => number = Math.random): PinballPart[] {
    if (this.seededBlightRoundKeys.has(roundKey)) return [];
    const seeded = rollPinballBlightParts(random, count).map(type => this.addPart(type));
    this.seededBlightRoundKeys.add(roundKey);
    this.requiredBlights = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
    this.makeRoomForHexes(random);
    return seeded;
  }
  serialize(): PinballBoardSave {
    const cloneParts = (parts: PinballPart[]) => parts.map(part => ({ ...part, rotationDeg: pinballPartRotationDeg(part), rotation: pinballPartRotationDeg(part) }));
    const clonePoints = (points: PinballAttachmentPoint[]) => points.map(point => ({ ...point }));
    return { inventory: cloneParts(this.inventory), acquiredParts: cloneParts(this.acquiredParts), floors: { 1: cloneParts(this.floors[1]), 2: cloneParts(this.floors[2]) }, attachmentPointsByFloor: { 1: clonePoints(this.attachmentPointsByFloor[1]), 2: clonePoints(this.attachmentPointsByFloor[2]) }, removedAttachmentPointsByFloor: { 1: clonePoints(this.removedAttachmentPointsByFloor[1]), 2: clonePoints(this.removedAttachmentPointsByFloor[2]) }, secondFloor: this.secondFloor, requiredBlights: this.requiredBlights, seededBlightRoundKeys: [...this.seededBlightRoundKeys] };
  }
  restore(saved: PinballBoardSave): void {
    const cloneParts = (parts: PinballPart[]) => parts.map(part => { const rotationDeg = pinballPartRotationDeg(part); return { ...part, rotationDeg, rotation: rotationDeg }; });
    const clonePoints = (points: PinballAttachmentPoint[]) => points.map(point => ({ ...point }));
    const defaultFloorOnePoints = clonePoints(this.attachmentPointsByFloor[1]);
    this.inventory.splice(0, this.inventory.length, ...cloneParts(saved.inventory ?? []));
    this.acquiredParts.splice(0, this.acquiredParts.length, ...cloneParts(saved.acquiredParts ?? []));
    for (const floor of [1, 2] as const) {
      this.floors[floor].splice(0, this.floors[floor].length, ...cloneParts(saved.floors?.[floor] ?? []));
      this.attachmentPointsByFloor[floor].splice(0, this.attachmentPointsByFloor[floor].length, ...(saved.attachmentPointsByFloor?.[floor] ?? (floor === 1 ? defaultFloorOnePoints : [])).map(migratePinballSocket));
      this.removedAttachmentPointsByFloor[floor].splice(0, this.removedAttachmentPointsByFloor[floor].length, ...(saved.removedAttachmentPointsByFloor?.[floor] ?? []).map(migratePinballSocket));
    }
    this.secondFloor = saved.secondFloor === true;
    this.requiredBlights = Math.max(0, Math.floor(saved.requiredBlights ?? 0));
    this.seededBlightRoundKeys.clear();
    for (const key of saved.seededBlightRoundKeys ?? []) if (typeof key === 'string') this.seededBlightRoundKeys.add(key);
    const ids = [...this.inventory, ...this.acquiredParts, ...this.floors[1], ...this.floors[2]].map(part => part.id);
    this.nextId = Math.max(1, ...ids) + 1;
    const pointIds = [...this.attachmentPointsByFloor[1], ...this.attachmentPointsByFloor[2], ...this.removedAttachmentPointsByFloor[1], ...this.removedAttachmentPointsByFloor[2]].map(point => point.id);
    this.nextPointId = Math.max(11, ...pointIds) + 1;
    this.makeRoomForHexes(); // A run saved while it was short of sockets can carry on.
  }
  getAttachmentPoints(floor: 1 | 2 = 1): PinballAttachmentPoint[] { return this.attachmentPointsByFloor[floor]; }
  getRemovedAttachmentPoints(floor: 1 | 2 = 1): PinballAttachmentPoint[] { return this.removedAttachmentPointsByFloor[floor]; }
  getEditorState(floor: 1 | 2): PinballBoardEditorState {
    const inventoryParts = floor === 1 ? this.inventory : this.floors[2].filter(part => !part.placed);
    const placedParts = this.floors[floor].filter(part => part.placed);
    const placedBlights = placedParts.filter(part => part.kind === 'BLIGHT').length;
    const requiredBlights = floor === 1 ? this.requiredBlights : 0;
    return {
      floor,
      inventoryParts,
      placedParts,
      sockets: this.attachmentPointsByFloor[floor],
      socketInventory: this.removedAttachmentPointsByFloor[floor],
      inventoryBlights: inventoryParts.filter(part => part.kind === 'BLIGHT').length,
      requiredBlights,
      requiredBlightsRemaining: Math.max(0, requiredBlights - placedBlights),
      placedBlights,
      floorTwoPlaced: this.placedSecondFloorHexes,
      floorTwoRequired: this.secondFloorRequirement,
    };
  }
  addAttachmentPoint(x: number, y: number, floor: 1 | 2 = 1): PinballAttachmentPoint | null {
    if (!isPinballSocketPositionAllowed(x, y)) return null;
    const position = clampPinballSocketPoint(x, y), sequence = this.nextPointId - 11;
    const point = { id: this.nextPointId++, ...position, label: `+${sequence}`, icon: '◆', color: `hsl(${(sequence * 47) % 360} 85% 65%)` };
    this.attachmentPointsByFloor[floor].push(point);
    if (floor === 1 && this.secondFloor) this.removedAttachmentPointsByFloor[2].push({ ...point });
    return point;
  }
  moveAttachmentPoint(id: number, x: number, y: number, floor: 1 | 2 = 1): boolean {
    const point = this.attachmentPointsByFloor[floor].find(item => item.id === id);
    if (!point || !isPinballSocketPositionAllowed(x, y)) return false;
    if (this.floors[floor].some(part => part.attachmentPointId === id && this.locked(part))) return false;
    const position = clampPinballSocketPoint(x, y); point.x = position.x; point.y = position.y;
    for (const part of this.floors[floor]) if (part.attachmentPointId === id) { part.x = point.x; part.y = point.y; }
    return true;
  }
  removeAttachmentPoint(id: number, floor: 1 | 2 = 1): boolean {
    const points = this.attachmentPointsByFloor[floor];
    const index = points.findIndex(point => point.id === id);
    if (index < 0) return false;
    const attached = this.floors[floor].filter(part => part.placed && part.attachmentPointId === id);
    if (attached.some(part => this.locked(part))) return false;
    for (const part of attached) {
      // Treat socket removal as a pickup: the board no longer counts the part,
      // but the player retains it in that floor's placement inventory.
      this.pickupPlacedPart(part.id, floor);
    }
    const [removed] = points.splice(index, 1);
    if (removed) this.removedAttachmentPointsByFloor[floor].push(removed);
    return true;
  }
  restoreAttachmentPoint(id: number, x: number, y: number, floor: 1 | 2 = 1): PinballAttachmentPoint | null {
    if (!isPinballSocketPositionAllowed(x, y)) return null;
    const removed = this.removedAttachmentPointsByFloor[floor];
    const index = removed.findIndex(point => point.id === id);
    if (index < 0) return null;
    const [point] = removed.splice(index, 1);
    if (!point) return null;
    Object.assign(point, clampPinballSocketPoint(x, y));
    this.attachmentPointsByFloor[floor].push(point);
    return point;
  }
  addPart(type: PinballPartType): PinballPart {
    const spec = PINBALL_PARTS.find(part => part.type === type);
    if (!spec) throw new Error(`Unknown pinball part: ${type}`);
    const part: PinballPart = { ...spec, id: this.nextId++, floor: 1, x: .5, y: .5, rotation: 0, rotationDeg: 0, flipX: false, flipY: false, placed: false };
    this.inventory.push(part);
    this.acquiredParts.push(part);
    if (this.secondFloor) this.floors[2].push({ ...part, id: this.nextId++, sourcePartId: part.id, floor: 2, x: .5, y: .5, placed: false });
    return part;
  }
  /** Puts a loose part on an open socket, making a socket if none is free. */
  placeAnywhere(part: PinballPart, random: () => number = Math.random): boolean {
    const free = () => this.attachmentPoints.filter(point => !this.floors[1].some(other => other.placed && other.attachmentPointId === point.id));
    if (!free().length) this.addSocket(random);
    for (const point of free()) if (this.place(part.id, 1, point.x, point.y)) return true;
    return false;
  }
  /** Every Hex has to go somewhere. When the board runs out of open sockets, it grows the ones it is short of. */
  makeRoomForHexes(random: () => number = Math.random): void {
    const open = () => this.attachmentPoints.filter(point => !this.floors[1].some(part => part.placed && part.attachmentPointId === point.id)).length + this.removedAttachmentPoints.length; // Sockets taken off the board can go back on.
    while (open() < this.blightsRemaining && this.addSocket(random));
  }
  /** One more socket, somewhere with room around it. */
  addSocket(random: () => number = Math.random): PinballAttachmentPoint | null {
    for (let gap = .14; gap > .04; gap -= .02) for (let tries = 0; tries < 40; tries += 1) {
      const x = .14 + random() * .68, y = .14 + random() * .46;
      if (this.attachmentPoints.every(point => Math.hypot((point.x - x) * 1.5, point.y - y) > gap)) { const point = this.addAttachmentPoint(x, y); if (point) return point; }
    }
    return null;
  }
  /** Takes a Hex away for good, from the board or the tray. */
  removeHex(id: number): boolean {
    const part = [...this.floors[1], ...this.inventory].find(item => item.id === id && item.kind === 'BLIGHT');
    if (!part) return false;
    for (const list of [this.inventory, this.acquiredParts, this.floors[1]]) { const at = list.findIndex(item => item.id === id); if (at >= 0) list.splice(at, 1); }
    for (let at = this.floors[2].length - 1; at >= 0; at -= 1) if (this.floors[2][at]!.sourcePartId === id) this.floors[2].splice(at, 1);
    const held = this.requiredBlightsPlaced + this.blightsRemaining;
    if (this.requiredBlights > held) this.requiredBlights = held;
    return true;
  }
  unlockSecondFloor(): void {
    if (this.secondFloor) return;
    this.secondFloor = true;
    // The bonus floor starts with no sockets or preset bumpers. Only owned
    // acquired parts form its placement pool. Floor 1 sockets are copied to
    // Floor 2's socket inventory, not onto its initially blank playfield.
    for (const part of [...this.defaultParts, ...this.acquiredParts]) this.floors[2].push({ ...part, id: this.nextId++, sourcePartId: part.id, floor: 2, x: .5, y: .5, placed: false, attachmentPointId: undefined, generatedAttachmentPointId: undefined });
    for (const point of [...this.attachmentPointsByFloor[1], ...this.removedAttachmentPointsByFloor[1]]) this.removedAttachmentPointsByFloor[2].push({ ...point });
  }
  private snapToAttachmentPoint(x: number, y: number, floor: 1 | 2, type: PinballPartType, excludingPartId?: number): { x: number; y: number; attachmentPointId?: number } {
    const occupied = new Set(this.floors[floor].filter(part => part.id !== excludingPartId && part.placed && part.attachmentPointId !== undefined && !canShareSocket(type, part)).map(part => part.attachmentPointId));
    const candidates = this.attachmentPointsByFloor[floor].filter(point => !occupied.has(point.id)).map(point => ({ point, distance: Math.hypot(point.x - x, point.y - y) })).filter(({ distance }) => distance <= SNAP_DISTANCE).sort((a,b)=>a.distance-b.distance);
    if (candidates.length) return { x: candidates[0]!.point.x, y: candidates[0]!.point.y, attachmentPointId: candidates[0]!.point.id };
    return snapPinballPoint(x, y);
  }
  place(id: number, floor: 1 | 2, x: number, y: number): boolean {
    if (floor === 2) {
      const floorPart = this.floors[2].find(part => part.id === id || part.sourcePartId === id);
      return floorPart ? this.movePlacedPart(floorPart.id, 2, x, y) : false;
    }
    const index = this.inventory.findIndex(part => part.id === id);
    if (index < 0) return false;
    const part = this.inventory[index]!;
    if (part.kind === 'BLIGHT' && floor !== 1) return false;
    if (part.type === 'ATTACHMENT_POINT') {
      if (!this.addAttachmentPoint(x, y, floor)) return false;
      this.inventory.splice(index, 1);
      return true;
    }
    const snapped = this.snapToAttachmentPoint(x, y, floor, part.type);
    if (snapped.attachmentPointId === undefined) return false;
    this.floors[floor].push({ ...part, floor, x: snapped.x, y: snapped.y, placed: true, attachmentPointId: snapped.attachmentPointId });
    this.inventory.splice(index, 1); return true;
  }
  placeSecondFloorPool(ids: readonly number[], points: Readonly<Record<number, { x: number; y: number }>> = {}): number {
    if (!this.secondFloor) return 0;
    let placed = 0;
    for (const id of ids) {
      const template = this.floors[2].find(part => part.id === id);
      if (!template) continue;
      if (this.movePlacedPart(id, 2, points[id]?.x ?? template.x, points[id]?.y ?? template.y)) placed++;
    }
    return placed;
  }
  movePlacedPart(id: number, floor: 1 | 2, x: number, y: number): boolean {
    const part = this.floors[floor].find(item => item.id === id);
    if (!part) return false;
    if (floor === 2 && part.type === 'ATTACHMENT_POINT') {
      const position = snapPinballPoint(x, y);
      const generated = part.generatedAttachmentPointId === undefined ? undefined : this.attachmentPointsByFloor[2].find(point => point.id === part.generatedAttachmentPointId);
      if (generated) { if (!this.moveAttachmentPoint(generated.id, position.x, position.y, 2)) return false; }
      else {
        const socket = this.addAttachmentPoint(position.x, position.y, 2);
        if (!socket) return false;
        part.generatedAttachmentPointId = socket.id;
      }
      part.x = position.x; part.y = position.y; part.placed = true;
      return true;
    }
    if (this.locked(part)) return false;
    const snapped = this.snapToAttachmentPoint(x, y, floor, part.type, id);
    if (snapped.attachmentPointId === undefined) return false;
    part.x = snapped.x; part.y = snapped.y; part.placed = true; part.attachmentPointId = snapped.attachmentPointId;
    return true;
  }
  pickupPlacedPart(id: number, floor: 1 | 2 = 1): PinballPart | null {
    const parts = this.floors[floor], index = parts.findIndex(part => part.id === id);
    if (index < 0 || this.locked(parts[index])) return null;
    if (floor === 2) {
      const part = parts[index]!;
      part.placed = false;
      delete part.attachmentPointId;
      return part;
    }
    const [part] = parts.splice(index, 1);
    if (!part) return null;
    part.placed = false;
    delete part.attachmentPointId;
    this.inventory.push(part);
    return part;
  }
  get blightsRemaining(): number { return this.inventory.filter(part => part.kind === 'BLIGHT').length; }
  get requiredBlightsPlaced(): number { return this.floors[1].filter(part => part.kind === 'BLIGHT').length; }
  get requiredBlightsRemaining(): number { return Math.max(0, this.requiredBlights - this.requiredBlightsPlaced); }
  toggleEditMode(): boolean { this.editing = !this.editing; return this.editing; }
  get canContinue(): boolean { return this.blightsRemaining === 0 && this.requiredBlightsRemaining === 0 && (!this.secondFloor || this.placedSecondFloorHexes >= this.secondFloorRequirement); }
  /** Half of Floor 2's Hexes, rounded up. Charms are never needed to continue. */
  get secondFloorRequirement(): number { return secondFloorPlacementRequirement(this.floors[2].filter(part => part.kind === 'BLIGHT').length); }
  get placedSecondFloorHexes(): number { return this.floors[2].filter(part => part.placed && part.kind === 'BLIGHT').length; }
  get placedSecondFloorCount(): number { return this.floors[2].filter(part => part.placed).length; }
  transform(id: number, action: 'rotate' | 'flipX' | 'flipY', floor: 1 | 2 = 1): boolean {
    const part = this.floors[floor].find(item => item.id === id);
    if (!part || this.locked(part)) return false;
    if (action === 'rotate') { part.rotationDeg = normalizeRotationDeg(pinballPartRotationDeg(part) + 90); part.rotation = part.rotationDeg; }
    else if (action === 'flipX') part.flipX = !part.flipX;
    else part.flipY = !part.flipY;
    return true;
  }
  setRotationDeg(id: number, degrees: number, floor: 1 | 2 = 1): boolean {
    const part = this.floors[floor].find(item => item.id === id);
    if (!part || this.locked(part)) return false;
    const rotationDeg = normalizeRotationDeg(degrees);
    part.rotationDeg = rotationDeg;
    part.rotation = rotationDeg;
    return true;
  }
  transitionFloor(ball: { x: number; y: number; vx: number; vy: number; ax?: number; ay?: number }, from: 1 | 2): 1 | 2 {
    const target = from === 1 ? 2 : 1;
    if (from === 1) {
      // Floor 1 feeds the Floor 2 bottom hole. Give the ball a clear upward
      // launch so even a gentle ceiling touch cannot immediately drain again.
      ball.y = FLOOR_TWO_BOTTOM_HOLE_Y;
      ball.vy = -Math.max(Math.abs(ball.vy), FLOOR_TWO_HOLE_LAUNCH_SPEED);
    } else {
      ball.y = TOP + .025;
    }
    return target;
  }
}
export function purchasePinballPart(board: PinballBoard, wallet: ISoulWallet, purchases: Map<PinballPartType, number>, type: PinballPartType): PinballPart | null {
  const cost = pinballPartCost(type, purchases.get(type) ?? 0);
  if (!wallet.spend(cost)) return null;
  purchases.set(type, (purchases.get(type) ?? 0) + 1);
  return board.addPart(type);
}
