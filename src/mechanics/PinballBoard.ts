import type { ISoulWallet } from '../core/SoulWallet';
import { PINBALL_PARTS, type PinballPartSpec, type PinballPartType } from '../data/pinballParts';
export { PINBALL_PARTS, signedPartPoints } from '../data/pinballParts';
export type { PinballPartKind, PinballPartSpec, PinballPartType } from '../data/pinballParts';
export interface PinballPart extends PinballPartSpec { id: number; floor: 1 | 2; x: number; y: number; rotation: number; flipX: boolean; flipY: boolean; placed: boolean; }
const SNAP_DISTANCE = .0125;
const MIN = .09, MAX = .89, TOP = .055, BOTTOM = .94;
export function snapPinballPoint(x: number, y: number, threshold = SNAP_DISTANCE): { x: number; y: number; snappedX: boolean; snappedY: boolean } {
  const clampedX = Math.max(MIN, Math.min(MAX, x));
  const clampedY = Math.max(TOP, Math.min(BOTTOM, y));
  const left = Math.abs(clampedX - MIN) <= threshold;
  const right = Math.abs(clampedX - MAX) <= threshold;
  const top = Math.abs(clampedY - TOP) <= threshold;
  const bottom = Math.abs(clampedY - BOTTOM) <= threshold;
  return { x: left ? MIN : right ? MAX : clampedX, y: top ? TOP : bottom ? BOTTOM : clampedY, snappedX: left || right, snappedY: top || bottom };
}
export function secondFloorPlacementRequirement(count: number): number { return Math.ceil(Math.max(0, count) / 2); }
export function secondFloorPartValue(part: PinballPartSpec): { points: number | null; movementKick: number } { return { points: part.points === null ? null : part.points * 2, movementKick: part.movement === null ? 0 : 1.5 }; }
export function pinballPartKickVector(part: Pick<PinballPart, 'rotation' | 'flipX' | 'flipY'>): { x: number; y: number } {
  const angle = part.rotation * Math.PI / 180;
  const x = Math.cos(angle) * (part.flipX ? -1 : 1), y = Math.sin(angle) * (part.flipY ? -1 : 1);
  return { x: Math.abs(x) < 1e-12 ? 0 : x, y: Math.abs(y) < 1e-12 ? 0 : y };
}
export function pinballPartPrice(previousPurchases: number): number { return 4 + Math.max(0, Math.floor(previousPurchases)) * 2; }

/** Owns board editor state, loose inventory, and the mirrored second-floor tier. */
export class PinballBoard {
  readonly inventory: PinballPart[] = [];
  readonly floors: Record<1 | 2, PinballPart[]> = { 1: [], 2: [] };
  secondFloor = false;
  editing = false;
  private nextId = 1;
  addPart(type: PinballPartType): PinballPart {
    const spec = PINBALL_PARTS.find(part => part.type === type);
    if (!spec) throw new Error(`Unknown pinball part: ${type}`);
    const part: PinballPart = { ...spec, id: this.nextId++, floor: 1, x: .5, y: .5, rotation: 0, flipX: false, flipY: false, placed: false };
    this.inventory.push(part);
    if (this.secondFloor) this.floors[2].push({ ...part, id: this.nextId++, floor: 2, x: .5, y: .5, placed: false });
    return part;
  }
  unlockSecondFloor(): void {
    if (this.secondFloor) return;
    this.secondFloor = true;
    for (const part of [...this.inventory, ...this.floors[1]]) this.floors[2].push({ ...part, id: this.nextId++, floor: 2, x: .5, y: .5, placed: false });
  }
  place(id: number, floor: 1 | 2, x: number, y: number): boolean {
    if (floor === 2) return this.movePlacedPart(id, 2, x, y);
    const index = this.inventory.findIndex(part => part.id === id);
    if (index < 0) return false;
    const part = this.inventory[index]!;
    if (part.kind === 'BLIGHT' && floor !== 1) return false;
    const snapped = snapPinballPoint(x, y);
    this.floors[floor].push({ ...part, floor, x: snapped.x, y: snapped.y, placed: true });
    this.inventory.splice(index, 1);
    return true;
  }
  placeSecondFloorPool(ids: readonly number[], points: Readonly<Record<number, { x: number; y: number }>> = {}): number {
    if (!this.secondFloor) return 0;
    let placed = 0;
    for (const id of ids) {
      const template = this.floors[2].find(part => part.id === id);
      if (!template) continue;
      const snapped = snapPinballPoint(points[id]?.x ?? template.x, points[id]?.y ?? template.y);
      this.floors[2] = this.floors[2].map(part => part.id === id ? { ...part, x: snapped.x, y: snapped.y, placed: true } : part);
      placed++;
    }
    return placed;
  }
  movePlacedPart(id: number, floor: 1 | 2, x: number, y: number): boolean {
    const part = this.floors[floor].find(item => item.id === id);
    if (!part) return false;
    const snapped = snapPinballPoint(x, y);
    part.x = snapped.x; part.y = snapped.y; part.placed = true;
    return true;
  }
  get blightsRemaining(): number { return this.inventory.filter(part => part.kind === 'BLIGHT').length; }
  toggleEditMode(): boolean { this.editing = !this.editing; return this.editing; }
  get canContinue(): boolean { return this.blightsRemaining === 0 && (!this.secondFloor || this.placedSecondFloorCount >= this.secondFloorRequirement); }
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
    const target = from === 1 ? 2 : 1;
    ball.y = from === 1 ? BOTTOM - .025 : TOP + .025;
    return target;
  }
}
export function purchasePinballPart(board: PinballBoard, wallet: ISoulWallet, purchases: Map<PinballPartType, number>, type: PinballPartType): PinballPart | null {
  const cost = pinballPartPrice(purchases.get(type) ?? 0);
  if (!wallet.spend(cost)) return null;
  purchases.set(type, (purchases.get(type) ?? 0) + 1);
  return board.addPart(type);
}
