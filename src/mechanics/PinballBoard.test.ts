import { describe, expect, it } from 'vitest';
import { SoulWallet } from '../core/SoulWallet';
import { BLIGHT_CATALOG, BOON_CATALOG } from '../modifiers/ModifierCatalog';
import { FirstTriggerGate } from './FirstTriggerGate';
import { PINBALL_PARTS, PinballBoard, pinballPartKickVector, pinballPartPrice, purchasePinballPart, secondFloorPartValue, secondFloorPlacementRequirement, signedPartPoints, snapPinballPoint } from './PinballBoard';

describe('Pinball board shop and editor', () => {
  it('offers five customization Boons and Blights across the main modifier catalog', () => {
    const pinballIds = ['PINBALL_BLIGHT', 'PINBALL_PARTS_BOON', 'PINBALL_SECOND_FLOOR_BOON', 'PINBALL_DRAIN_BLIGHT', 'PINBALL_PISTON_BLIGHT'];
    const catalogIds = [...BOON_CATALOG, ...BLIGHT_CATALOG].map(item => item.id);
    expect(pinballIds.every(id => catalogIds.includes(id))).toBe(true);
    expect(pinballIds).toHaveLength(5);
    expect(PINBALL_PARTS).toHaveLength(8);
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
