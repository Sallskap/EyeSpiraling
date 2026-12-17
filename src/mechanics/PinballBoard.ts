import type { ISoulWallet } from '../core/SoulWallet';
import { PINBALL_PARTS, type PinballPartSpec, type PinballPartType } from '../data/pinballParts';
export { PINBALL_PARTS, signedPartPoints } from '../data/pinballParts';
export type { PinballPartKind, PinballPartSpec, PinballPartType } from '../data/pinballParts';
export interface PinballPart extends PinballPartSpec { id: number; floor: 1 | 2; x: number; y: number; rotation: number; flipX: boolean; flipY: boolean; placed: boolean; attachmentPointId?: number; sourcePartId?: number; }
export interface PinballAttachmentPoint { id: number; x: number; y: number; label: string; icon: string; color: string; }
const SNAP_DISTANCE = .0125;
const MIN = .09, MAX = .89, TOP = .055, BOTTOM = .94;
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
export function secondFloorPlacementRequirement(count: number): number { return Math.ceil(Math.max(0, count) / 2); }
export function secondFloorPartValue(part: PinballPartSpec): { points: number | null; movementKick: number } { return { points: part.points === null ? null : part.points * 2, movementKick: part.movement === null ? 0 : 1.5 }; }
export function pinballPartKickVector(part: Pick<PinballPart, 'rotation' | 'flipX' | 'flipY'>): { x: number; y: number } {
  const angle = part.rotation * Math.PI / 180, x = Math.cos(angle) * (part.flipX ? -1 : 1), y = Math.sin(angle) * (part.flipY ? -1 : 1);
  return { x: Math.abs(x) < 1e-12 ? 0 : x, y: Math.abs(y) < 1e-12 ? 0 : y };
}
export function pinballPartPrice(previousPurchases: number): number { return 4 + Math.max(0, Math.floor(previousPurchases)) * 2; }
export function pinballPartCost(type: PinballPartType, previousPurchases: number): number { return type === 'ATTACHMENT_POINT' ? 2 : pinballPartPrice(previousPurchases); }
export function requiredPinballBlights(cult: string): number { return cult === 'TEST' ? 0 : 1; }
const LIVE_PINBALL_PHASES = new Set(['ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND', 'AZATHOTH']);
export function isPinballRunLive(phase: string, roundStatus: string, paused: boolean, shopOverlayOpen: boolean): boolean {
  return !paused && !shopOverlayOpen && roundStatus === 'ACTIVE' && LIVE_PINBALL_PHASES.has(phase);
}
export function canEditPinballBoard(hasPinball: boolean, phase: string, roundStatus: string, paused = false, shopOverlayOpen = false): boolean {
  return hasPinball && !isPinballRunLive(phase, roundStatus, paused, shopOverlayOpen);
}
export function pinballPartFlipperSegment(part: PinballPart, progress: number): [number, number, number, number] | null {
  if (!part.flipperSide || !part.flipperSize) return null;
  const length = part.flipperSize === 'large' ? .19 : .115;
  const localAngle = part.flipperSide === 'left' ? -.08 - .46 * Math.max(0, Math.min(1, progress)) : Math.PI + .08 + .46 * Math.max(0, Math.min(1, progress));
  const localX = Math.cos(localAngle) * (part.flipX ? -1 : 1) * length;
  const localY = Math.sin(localAngle) * (part.flipY ? -1 : 1) * length;
  const cosine = Math.cos(part.rotation * Math.PI / 180), sine = Math.sin(part.rotation * Math.PI / 180);
  return [part.x, part.y, part.x + localX * cosine - localY * sine, part.y + localX * sine + localY * cosine];
}
export function pinballSquidFlipperAppearance(part: PinballPart): { silhouette: 'curved-squid'; side: 'left' | 'right'; size: 'small' | 'large'; length: number; eyes: 2; tentacles: 5 } | null {
  if (!part.flipperSide || !part.flipperSize) return null;
  return { silhouette: 'curved-squid', side: part.flipperSide, size: part.flipperSize, length: part.flipperSize === 'large' ? .19 : .115, eyes: 2, tentacles: 5 };
}

/** Owns board editor state, loose inventory, attachment sockets, and the mirrored second-floor tier. */
export class PinballBoard {
  readonly inventory: PinballPart[] = [];
  readonly floors: Record<1 | 2, PinballPart[]> = { 1: [], 2: [] };
  readonly attachmentPoints: PinballAttachmentPoint[] = BASE_ATTACHMENT_POINTS.map(([x,y,label],index)=>({id:index+1,x,y,label,icon:String.fromCharCode(65+index),color:['#22d3ee','#a78bfa','#34d399','#fbbf24','#fb7185','#60a5fa','#e879f9','#4ade80','#f97316','#e879f9','#38bdf8'][index]!}));
  readonly removedAttachmentPoints: PinballAttachmentPoint[] = [];
  secondFloor = false;
  editing = false;
  requiredBlights = 0;
  private nextId = 1;
  private nextPointId = 12;
  constructor() {
    for (let index = 0; index < 4; index++) {
      const spec = PINBALL_PARTS.find(part => part.type === 'BUMPER')!;
      const point = this.attachmentPoints[index]!;
      this.floors[1].push({ ...spec, id: this.nextId++, floor: 1, x: point.x, y: point.y, rotation: 0, flipX: false, flipY: false, placed: true, attachmentPointId: point.id });
    }
  }
  setRequiredBlights(count: number): void { this.requiredBlights = Math.max(0, Math.floor(count)); }
  addAttachmentPoint(x: number, y: number): PinballAttachmentPoint {
    const position = clampPinballPoint(x, y), sequence = this.nextPointId - 11;
    const point = { id: this.nextPointId++, ...position, label: `+${sequence}`, icon: '◆', color: `hsl(${(sequence * 47) % 360} 85% 65%)` };
    this.attachmentPoints.push(point); return point;
  }
  moveAttachmentPoint(id: number, x: number, y: number): boolean {
    const point = this.attachmentPoints.find(item => item.id === id);
    if (!point) return false;
    const position = clampPinballPoint(x, y); point.x = position.x; point.y = position.y;
    for (const part of [...this.floors[1], ...this.floors[2]]) if (part.attachmentPointId === id) { part.x = point.x; part.y = point.y; }
    return true;
  }
  removeAttachmentPoint(id: number): boolean {
    const index = this.attachmentPoints.findIndex(point => point.id === id);
    if (index < 0) return false;
    for (const part of [...this.floors[1], ...this.floors[2]]) {
      if (part.attachmentPointId === id) delete part.attachmentPointId;
    }
    const [removed] = this.attachmentPoints.splice(index, 1);
    if (removed) this.removedAttachmentPoints.push(removed);
    return true;
  }
  restoreAttachmentPoint(id: number, x: number, y: number): PinballAttachmentPoint | null {
    const index = this.removedAttachmentPoints.findIndex(point => point.id === id);
    if (index < 0) return null;
    const [point] = this.removedAttachmentPoints.splice(index, 1);
    if (!point) return null;
    Object.assign(point, clampPinballPoint(x, y));
    this.attachmentPoints.push(point);
    return point;
  }
  addPart(type: PinballPartType): PinballPart {
    const spec = PINBALL_PARTS.find(part => part.type === type);
    if (!spec) throw new Error(`Unknown pinball part: ${type}`);
    const part: PinballPart = { ...spec, id: this.nextId++, floor: 1, x: .5, y: .5, rotation: 0, flipX: false, flipY: false, placed: false };
    this.inventory.push(part);
    if (this.secondFloor) this.floors[2].push({ ...part, id: this.nextId++, sourcePartId: part.id, floor: 2, x: .5, y: .5, placed: false });
    return part;
  }
  unlockSecondFloor(): void {
    if (this.secondFloor) return;
    this.secondFloor = true;
    for (const part of [...this.inventory, ...this.floors[1]]) this.floors[2].push({ ...part, id: this.nextId++, sourcePartId: part.id, floor: 2, x: .5, y: .5, placed: false });
  }
  private snapToAttachmentPoint(x: number, y: number, floor: 1 | 2, excludingPartId?: number): { x: number; y: number; attachmentPointId?: number } {
    const occupied = new Set(this.floors[floor].filter(part => part.id !== excludingPartId && part.placed && part.attachmentPointId !== undefined).map(part => part.attachmentPointId));
    const candidates = this.attachmentPoints.filter(point => !occupied.has(point.id)).map(point => ({ point, distance: Math.hypot(point.x - x, point.y - y) })).filter(({ distance }) => distance <= SNAP_DISTANCE).sort((a,b)=>a.distance-b.distance);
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
      this.addAttachmentPoint(x, y);
      this.inventory.splice(index, 1);
      return true;
    }
    const snapped = this.snapToAttachmentPoint(x, y, floor);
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
      const snapped = this.snapToAttachmentPoint(points[id]?.x ?? template.x, points[id]?.y ?? template.y, 2, id);
      if (snapped.attachmentPointId === undefined) continue;
      this.floors[2] = this.floors[2].map(part => part.id === id ? { ...part, x: snapped.x, y: snapped.y, attachmentPointId: snapped.attachmentPointId, placed: true } : part);
      placed++;
    }
    return placed;
  }
  movePlacedPart(id: number, floor: 1 | 2, x: number, y: number): boolean {
    const part = this.floors[floor].find(item => item.id === id);
    if (!part) return false;
    const snapped = this.snapToAttachmentPoint(x, y, floor, id);
    if (snapped.attachmentPointId === undefined) return false;
    part.x = snapped.x; part.y = snapped.y; part.placed = true; part.attachmentPointId = snapped.attachmentPointId;
    return true;
  }
  pickupPlacedPart(id: number, floor: 1 | 2 = 1): PinballPart | null {
    const parts = this.floors[floor], index = parts.findIndex(part => part.id === id);
    if (index < 0) return null;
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
  get canContinue(): boolean { return this.blightsRemaining === 0 && this.requiredBlightsRemaining === 0 && (!this.secondFloor || this.placedSecondFloorCount >= this.secondFloorRequirement); }
  get secondFloorRequirement(): number { return secondFloorPlacementRequirement(this.floors[2].length); }
  get placedSecondFloorCount(): number { return this.floors[2].filter(part => part.placed).length; }
  transform(id: number, action: 'rotate' | 'flipX' | 'flipY', floor: 1 | 2 = 1): boolean {
    const part = this.floors[floor].find(item => item.id === id);
    if (!part) return false;
    if (action === 'rotate') part.rotation = (part.rotation + 90) % 360;
    else if (action === 'flipX') part.flipX = !part.flipX;
    else part.flipY = !part.flipY;
    return true;
  }
  transitionFloor(ball: { x: number; y: number; vx: number; vy: number; ax?: number; ay?: number }, from: 1 | 2): 1 | 2 {
    const target = from === 1 ? 2 : 1; ball.y = from === 1 ? BOTTOM - .025 : TOP + .025; return target;
  }
}
export function purchasePinballPart(board: PinballBoard, wallet: ISoulWallet, purchases: Map<PinballPartType, number>, type: PinballPartType): PinballPart | null {
  const cost = pinballPartCost(type, purchases.get(type) ?? 0);
  if (!wallet.spend(cost)) return null;
  purchases.set(type, (purchases.get(type) ?? 0) + 1);
  return board.addPart(type);
}
