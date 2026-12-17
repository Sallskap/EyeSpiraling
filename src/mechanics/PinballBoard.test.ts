import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SoulWallet } from '../core/SoulWallet';
import { BLIGHT_CATALOG, BOON_CATALOG } from '../modifiers/ModifierCatalog';
import { FirstTriggerGate } from './FirstTriggerGate';
import { PINBALL_PARTS, PinballBoard, pinballPartCost, pinballPartFlipperSegment, pinballPartKickVector, pinballPartPrice, purchasePinballPart, requiredPinballBlights, secondFloorPartValue, secondFloorPlacementRequirement, signedPartPoints, snapPinballPoint } from './PinballBoard';

describe('Pinball board shop and editor', () => {
  it('offers five customization Boons and Blights across the main modifier catalog', () => {
    const pinballIds = ['PINBALL_BLIGHT', 'PINBALL_PARTS_BOON', 'PINBALL_SECOND_FLOOR_BOON', 'PINBALL_DRAIN_BLIGHT', 'PINBALL_PISTON_BLIGHT'];
    const catalogIds = [...BOON_CATALOG, ...BLIGHT_CATALOG].map(item => item.id);
    expect(pinballIds.every(id => catalogIds.includes(id))).toBe(true);
    expect(pinballIds).toHaveLength(5);
    expect(PINBALL_PARTS).toHaveLength(12);
  });

  it('defines separate A-left and D-right small/large squid flippers with unique visual signatures', () => {
    const flippers = PINBALL_PARTS.filter(part => part.flipperSide);
    expect(flippers.map(part => [part.type, part.flipperSide, part.flipperSize])).toEqual([
      ['FLIPPER_LEFT_SMALL', 'left', 'small'], ['FLIPPER_LEFT_LARGE', 'left', 'large'],
      ['FLIPPER_RIGHT_SMALL', 'right', 'small'], ['FLIPPER_RIGHT_LARGE', 'right', 'large'],
    ]);
    expect(new Set(PINBALL_PARTS.map(part => `${part.icon}:${part.color}`)).size).toBe(PINBALL_PARTS.length);
    const board = new PinballBoard();
    const small = board.addPart('FLIPPER_LEFT_SMALL'), large = board.addPart('FLIPPER_RIGHT_LARGE');
    board.place(small.id, 1, .4, .4); board.place(large.id, 1, .7, .6);
    const smallSegment = pinballPartFlipperSegment(board.floors[1][0]!, 0)!;
    const swingSegment = pinballPartFlipperSegment(board.floors[1][0]!, 1)!;
    const largeSegment = pinballPartFlipperSegment(board.floors[1][1]!, 0)!;
    const length = (segment: number[]) => Math.hypot(segment[2]! - segment[0]!, segment[3]! - segment[1]!);
    expect(length(smallSegment)).toBeCloseTo(.115);
    expect(length(largeSegment)).toBeCloseTo(.19);
    expect(swingSegment).not.toEqual(smallSegment);
    expect(board.transform(large.id, 'rotate')).toBe(true);
    expect(pinballPartFlipperSegment(board.floors[1][1]!, 0)).not.toEqual(largeSegment);
  });

  it('gives each base and added socket an unmistakable badge and color', () => {
    const board = new PinballBoard();
    board.addAttachmentPoint(.4, .4);
    expect(new Set(board.attachmentPoints.map(point => `${point.icon}:${point.color}`)).size).toBe(board.attachmentPoints.length);
    expect(board.attachmentPoints.slice(0, 8).map(point => point.icon)).toEqual(['A','B','C','D','E','F','G','H']);
    expect(board.attachmentPoints[8]).toMatchObject({ icon: '◆', label: '+1' });
    const table = readFileSync(new URL('../ui/PinballTable.tsx', import.meta.url), 'utf8');
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    for (const type of ['BUMPER', 'PASS_THROUGH', 'SPEED_KICK', 'GUIDE', 'DRAIN', 'POINT_REDUCER', 'TWO_WAY_PISTON']) expect(table).toContain(`case '${type}'`);
    expect(table).toContain('model.board.attachmentPoints.forEach');
    expect(table).toContain("icon==='◆'");
    expect(app).toContain('part.color }}>{part.icon}');
  });

  it('uses the shared Soul wallet and incremental part prices', () => {
    const wallet = new SoulWallet(20), board = new PinballBoard(), purchases = new Map();
    expect(pinballPartPrice(0)).toBe(4);
    expect(purchasePinballPart(board, wallet, purchases, 'BUMPER')?.kind).toBe('BOON');
    expect(wallet.balance).toBe(16);
    expect(pinballPartPrice(purchases.get('BUMPER'))).toBe(6);
    expect(purchasePinballPart(board, wallet, purchases, 'DRAIN')?.kind).toBe('BLIGHT');
    expect(board.inventory).toHaveLength(2);
    expect(board.canContinue).toBe(false);
    expect(board.place(board.inventory.find(part => part.type === 'DRAIN')!.id, 1, .49, .5)).toBe(true);
    expect(board.canContinue).toBe(true);
  });

  it('requires one placed Blight in normal cult and boss encounters while TEST is exempt', () => {
    expect(requiredPinballBlights('BROTHERHOOD')).toBe(1);
    expect(requiredPinballBlights('NYARLATHOTEP')).toBe(1);
    expect(requiredPinballBlights('TEST')).toBe(0);
    const board = new PinballBoard(); board.setRequiredBlights(requiredPinballBlights('BROTHERHOOD'));
    expect(board.canContinue).toBe(false);
    const acquired = board.addPart('DRAIN');
    expect(board.canContinue).toBe(false);
    board.place(acquired.id, 1, .22, .36);
    expect(board.requiredBlightsPlaced).toBe(1);
    expect(board.canContinue).toBe(true);
    const testBoard = new PinballBoard(); testBoard.setRequiredBlights(requiredPinballBlights('TEST'));
    expect(testBoard.canContinue).toBe(true);
  });

  it('snaps placements to board attachment points and keeps attached parts aligned when a point moves', () => {
    const board = new PinballBoard(), part = board.addPart('BUMPER');
    expect(board.attachmentPoints).toHaveLength(8);
    board.place(part.id, 1, .223, .362);
    const placed = board.floors[1][0]!;
    expect(placed).toMatchObject({ x: .22, y: .36, attachmentPointId: 1 });
    board.moveAttachmentPoint(1, .15, .40);
    expect(placed).toMatchObject({ x: .15, y: .40, attachmentPointId: 1 });
    expect(board.movePlacedPart(placed.id, 1, .1, .5)).toBe(true);
    expect(placed.attachmentPointId).toBeUndefined();
  });

  it('purchases and places the two-Soul mounting socket Boon', () => {
    const wallet = new SoulWallet(2), board = new PinballBoard(), purchases = new Map();
    expect(pinballPartCost('ATTACHMENT_POINT', 6)).toBe(2);
    const socket = purchasePinballPart(board, wallet, purchases, 'ATTACHMENT_POINT')!;
    expect(wallet.balance).toBe(0);
    expect(board.attachmentPoints).toHaveLength(8);
    expect(board.place(socket.id, 1, .10, .50)).toBe(true);
    expect(board.attachmentPoints).toHaveLength(9);
    expect(board.attachmentPoints[8]).toMatchObject({ x: .09, y: .5 });
    expect(board.inventory).toHaveLength(0);
  });

  it('keeps Boons loose, locks Continue on Blights, and snaps dragged parts to the rails', () => {
    const board = new PinballBoard();
    const boon = board.addPart('BUMPER'), blight = board.addPart('POINT_REDUCER');
    expect(board.canContinue).toBe(false);
    expect(board.place(boon.id, 1, .51, .52)).toBe(true);
    expect(board.inventory.some(part => part.id === boon.id)).toBe(false);
    expect(board.place(blight.id, 1, .10, .5)).toBe(true);
    expect(board.floors[1].find(part => part.id === blight.id)?.x).toBeCloseTo(.09);
    expect(board.canContinue).toBe(true);
    expect(snapPinballPoint(.5, .06).snappedY).toBe(true);
    expect(snapPinballPoint(.5, .06).y).toBeCloseTo(.055);
  });

  it('rotates and flips parts, and exposes signed points or movement-only labels', () => {
    const board = new PinballBoard(), part = board.addPart('SPEED_KICK');
    expect(board.toggleEditMode()).toBe(true);
    expect(board.toggleEditMode()).toBe(false);
    board.place(part.id, 1, .4, .4);
    expect(board.transform(part.id, 'rotate')).toBe(true);
    expect(board.transform(part.id, 'flipX')).toBe(true);
    expect(board.transform(part.id, 'flipY')).toBe(true);
    expect(board.floors[1][0]).toMatchObject({ rotation: 90, flipX: true, flipY: true });
    expect(signedPartPoints(500)).toBe('+500');
    expect(signedPartPoints(-250)).toBe('-250');
    expect(signedPartPoints(null)).toBe('MOVEMENT ONLY');
    expect(pinballPartKickVector({ rotation: 90, flipX: false, flipY: false }).x).toBeCloseTo(0);
    expect(pinballPartKickVector({ rotation: 0, flipX: true, flipY: true })).toEqual({ x: -1, y: 0 });
  });

  it('mirrors the purchased/acquired part pool to floor two and enforces ceil(N/2) placement', () => {
    const board = new PinballBoard();
    board.addPart('BUMPER'); board.addPart('DRAIN'); board.addPart('GUIDE');
    board.unlockSecondFloor();
    expect(board.floors[2]).toHaveLength(3);
    expect(board.secondFloorRequirement).toBe(2);
    const [a,b] = board.floors[2];
    board.movePlacedPart(a!.id, 2, .25, .3);
    expect(board.canContinue).toBe(false);
    board.movePlacedPart(b!.id, 2, .7, .7);
    expect(board.canContinue).toBe(false); // the Blight still needs floor-one placement
    board.place(board.inventory.find(part => part.type === 'DRAIN')!.id, 1, .4, .4);
    expect(board.canContinue).toBe(true);
    expect(secondFloorPlacementRequirement(5)).toBe(3);
    expect(secondFloorPartValue(PINBALL_PARTS.find(part => part.type === 'BUMPER')!)).toEqual({ points: 1000, movementKick: 1.5 });
    expect(secondFloorPartValue(PINBALL_PARTS.find(part => part.type === 'GUIDE')!)).toEqual({ points: null, movementKick: 1.5 });
    const newPart = board.addPart('PASS_THROUGH');
    expect(board.inventory).toContainEqual(expect.objectContaining({ id: newPart.id, type: 'PASS_THROUGH' }));
    expect(board.floors[2]).toContainEqual(expect.objectContaining({ type: 'PASS_THROUGH', floor: 2, placed: false }));
  });

  it('preserves x and horizontal acceleration across both floor transitions', () => {
    const board = new PinballBoard(); board.unlockSecondFloor();
    const ball = { x: .37, y: .5, vx: .8, vy: -.2, ax: .03, ay: 1.05 };
    expect(board.transitionFloor(ball, 1)).toBe(2);
    expect(ball).toMatchObject({ x: .37, vx: .8, vy: -.2, ax: .03, ay: 1.05 }); expect(ball.y).toBeCloseTo(.915);
    expect(board.transitionFloor(ball, 2)).toBe(1);
    expect(ball).toMatchObject({ x: .37, vx: .8, vy: -.2, ax: .03, ay: 1.05 }); expect(ball.y).toBeCloseTo(.08);
  });

  it('allows exactly the first terminal minigame trigger to resolve', () => {
    const gate = new FirstTriggerGate();
    expect(gate.claim('PINBALL_SCORE')).toBe(true);
    expect(gate.claim('POOL_WIN')).toBe(false);
    expect(gate.claim('CHESS_LOSS')).toBe(false);
    gate.reset();
    expect(gate.claim('POOL_LOSS')).toBe(true);
  });
});
