import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SoulWallet } from '../core/SoulWallet';
import { BLIGHT_CATALOG, BOON_CATALOG } from '../modifiers/ModifierCatalog';
import { FirstTriggerGate } from './FirstTriggerGate';
import type { PinballPartType } from '../data/pinballParts';
import { PINBALL_BALL_RADIUS, PINBALL_FLIPPER_HINGE_Y, PINBALL_PARTS, PINBALL_SOCKET_RED_LINE_ORIGIN_Y, PINBALL_SOCKET_RED_LINE_Y, PinballBoard, canAccessPinballShop, canEditPinballBoard, clampPinballSocketPoint, isPinballSocketPositionAllowed, isPinballRunLive, pinballPartCenterLabel, pinballPartCost, pinballPartFlipperSegment, pinballPartKindLabel, pinballPartKickVector, pinballPartLinearSegment, pinballPartPointLabel, pinballPartPrice, pinballPartRotationDeg, pinballSquidFlipperAppearance, purchasePinballPart, requiredPinballBlights, rollPinballBlightParts, rollPinballBoonOffers, secondFloorPartValue, secondFloorPlacementRequirement, signedPartPoints, snapPinballPoint } from './PinballBoard';

describe('Pinball board shop and editor', () => {
  it('shows Pinball Boon and Blight parts as Charms and Hexes while retaining internal kinds', () => {
    expect(pinballPartKindLabel('BOON')).toBe('CHARM');
    expect(pinballPartKindLabel('BLIGHT')).toBe('HEX');
    expect(PINBALL_PARTS.find(part => part.type === 'BUMPER')?.kind).toBe('BOON');
    expect(PINBALL_PARTS.find(part => part.type === 'DRAIN')?.kind).toBe('BLIGHT');
  });
  it('keeps part and socket tags in standalone middle tracks, clear of non-shrinking controls', () => {
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    const styles = readFileSync(new URL('../ui/styles.css', import.meta.url), 'utf8');
    expect(app).toContain('class="pinball-part-row-name"');
    expect(app).toContain('class="pinball-part-center-badge"');
    expect(app).toContain('class="pinball-part-actions"');
    expect(app).toContain('class="pinball-socket-label"');
    expect(styles).toContain('.pinball-part-tools{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,max-content) auto');
    expect(styles).toContain('.pinball-part-actions{display:flex;align-items:center;gap:5px;min-width:max-content;flex-shrink:0}');
    expect(styles).toContain('.pinball-part-row-name>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}');
    expect(styles).toContain('.pinball-inventory-item{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,max-content)');
    expect(styles).toContain('.pinball-part-actions>button{flex-shrink:0}');
    expect(styles).toContain('.pinball-socket-row>button{flex-shrink:0');
    expect(styles).toContain('.pinball-socket-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,max-content) auto');
    expect(styles).not.toMatch(/\.pinball-socket-row[^{}]*overflow(?:-y)?:\s*(?:auto|scroll)/);
    expect(styles).toContain('.pinball-inventory-bucket{display:grid;align-content:start');
  });
  it('serializes and restores board placement, inventory, sockets, and floor unlock state', () => {
    const board = new PinballBoard();
    board.unlockSecondFloor();
    const part = board.addPart('SPEED_KICK');
    board.place(part.id, 1, .52, .61);
    board.setRequiredBlights(2);
    const saved = board.serialize();
    const resumed = new PinballBoard();
    resumed.restore(saved);
    expect(resumed.serialize()).toEqual(saved);
    expect(resumed.secondFloor).toBe(true);
    expect(resumed.getEditorState(2).floorTwoRequired).toBe(board.getEditorState(2).floorTwoRequired);
  });
  it('keeps Pinball unlock modifiers separate from editor Blight parts', () => {
    const pinballIds = ['PINBALL_BLIGHT', 'PINBALL_PARTS_BOON', 'PINBALL_SECOND_FLOOR_BOON'];
    const catalogIds = [...BOON_CATALOG, ...BLIGHT_CATALOG].map(item => item.id);
    expect(pinballIds.every(id => catalogIds.includes(id))).toBe(true);
    expect(BLIGHT_CATALOG.some(item => ['PINBALL_DRAIN_BLIGHT', 'PINBALL_PISTON_BLIGHT'].includes(item.id))).toBe(false);
    expect(PINBALL_PARTS.find(part => part.type === 'DRAIN')).toMatchObject({ kind: 'BLIGHT' });
    expect(PINBALL_PARTS.find(part => part.type === 'TWO_WAY_PISTON')).toMatchObject({ kind: 'BLIGHT' });
    expect(PINBALL_PARTS).toHaveLength(47);
  });

  it('provides centered signed values and concise movement or hazard tags for every part', () => {
    expect(PINBALL_PARTS.every(part => part.tag.length > 0)).toBe(true);
    for (const part of PINBALL_PARTS) {
      const label = pinballPartCenterLabel({ ...part, floor: 2 });
      expect(label.tag).toBe(part.tag);
      if (part.points === null) expect(label.value).toBe('');
      else expect(label.value).toMatch(/^[+-]\d+/);
    }
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    const table = readFileSync(new URL('../ui/PinballTable.tsx', import.meta.url), 'utf8');
    expect(app).toContain('pinball-part-center-badge');
    expect(table).toContain('drawPinballPartCenterLabel(ctx, part, x, y, h)');
    expect(table).toContain('ctx.translate(x, y)');
  });

  it('adds purchasable detrimental parts to both floor tiers with placed-only Blight gating', () => {
    const board = new PinballBoard(), wallet = new SoulWallet(100), purchases = new Map<PinballPartType, number>();
    const hazards = ['DRAIN_HOLE', 'NEGATIVE_BUMPER', 'SPEED_DAMPER'] as const;
    for (const type of hazards) {
      const part = purchasePinballPart(board, wallet, purchases, type)!;
      expect(part.kind).toBe('BLIGHT');
      expect(board.inventory).toContain(part);
    }
    expect(purchasePinballPart(board, wallet, purchases, 'DRAIN_HOLE')?.type).toBe('DRAIN_HOLE');
    expect(wallet.balance).toBe(82); // 4 Souls per first part of a type, then +2 for the repeat.
    expect(board.getEditorState(1).inventoryBlights).toBe(4);
    expect(board.canContinue).toBe(false);
    board.unlockSecondFloor();
    expect(board.secondFloorRequirement).toBe(2);
    for (const type of hazards) expect(board.floors[2]).toContainEqual(expect.objectContaining({ type, kind: 'BLIGHT', floor: 2, placed: false }));
  });

  it('defines separate A-left and D-right small/large squid flippers with unique visual signatures', () => {
    const flippers = PINBALL_PARTS.filter(part => part.flipperSide);
    expect(flippers.map(part => [part.type, part.flipperSide, part.flipperSize])).toEqual([
      ['FLIPPER_LEFT_SMALL', 'left', 'small'], ['FLIPPER_LEFT_LARGE', 'left', 'large'],
      ['FLIPPER_RIGHT_SMALL', 'right', 'small'], ['FLIPPER_RIGHT_LARGE', 'right', 'large'],
    ]);
    expect(new Set(PINBALL_PARTS.map(part => `${part.icon}:${part.color}`)).size).toBe(PINBALL_PARTS.length);
    for (const part of flippers) expect(pinballSquidFlipperAppearance({ ...part, id: 99, floor: 1, x: .5, y: .5, rotation: 0, flipX: false, flipY: false, placed: false })).toMatchObject({ silhouette: 'curved-squid', side: part.flipperSide, size: part.flipperSize, eyes: 2, tentacles: 5 });
    const tableSource = readFileSync(new URL('../ui/PinballTable.tsx', import.meta.url), 'utf8');
    expect(tableSource).toContain('ctx.bezierCurveTo');
    expect(tableSource).toContain('ctx.quadraticCurveTo');
    const board = new PinballBoard();
    const small = board.addPart('FLIPPER_LEFT_SMALL'), large = board.addPart('FLIPPER_RIGHT_LARGE');
    board.place(small.id, 1, .78, .4); board.place(large.id, 1, .39, .58);
    const smallPlaced = board.floors[1].find(part => part.id === small.id)!;
    const largePlaced = board.floors[1].find(part => part.id === large.id)!;
    const smallSegment = pinballPartFlipperSegment(smallPlaced, 0)!;
    const swingSegment = pinballPartFlipperSegment(smallPlaced, 1)!;
    const largeSegment = pinballPartFlipperSegment(largePlaced, 0)!;
    const length = (segment: number[]) => Math.hypot(segment[2]! - segment[0]!, segment[3]! - segment[1]!);
    expect(length(smallSegment)).toBeCloseTo(.115);
    expect(length(largeSegment)).toBeCloseTo(.19);
    expect(swingSegment).not.toEqual(smallSegment);
    expect(board.transform(large.id, 'rotate')).toBe(true);
    expect(pinballPartFlipperSegment(largePlaced, 0)).not.toEqual(largeSegment);
  });

  it('keeps flipper rendered length and pivot fixed across degree rotations within board bounds', () => {
    const pixelLength = (segment: number[]) => Math.hypot((segment[2]! - segment[0]!) * 640, (segment[3]! - segment[1]!) * 960);
    for (const type of ['FLIPPER_LEFT_SMALL', 'FLIPPER_LEFT_LARGE', 'FLIPPER_RIGHT_SMALL', 'FLIPPER_RIGHT_LARGE'] as const) {
      const board = new PinballBoard(), part = board.addPart(type);
      const socket = board.addAttachmentPoint(.5, .4)!;
      expect(board.place(part.id, 1, socket.x, socket.y)).toBe(true);
      const placed = board.floors[1].find(item => item.id === part.id)!;
      const baseline = pinballPartFlipperSegment(placed, .4)!;
      const baselineLength = pixelLength(baseline);
      for (const rotationDeg of [0, 45, 90, 135, 180, 225, 270, 315]) {
        expect(board.setRotationDeg(placed.id, rotationDeg)).toBe(true);
        const rotated = pinballPartFlipperSegment(placed, .4)!;
        expect(rotated.slice(0, 2)).toEqual([socket.x, socket.y]);
        expect(pixelLength(rotated)).toBeCloseTo(baselineLength, 8);
        expect(Math.min(rotated[1], rotated[3])).toBeGreaterThan(0);
        expect(Math.max(rotated[1], rotated[3])).toBeLessThan(PINBALL_SOCKET_RED_LINE_Y);
        expect(Math.min(rotated[0], rotated[2])).toBeGreaterThan(0);
        expect(Math.max(rotated[0], rotated[2])).toBeLessThan(1);
      }
    }
  });

  it('gives each base and added socket an unmistakable badge and color', () => {
    const board = new PinballBoard();
    board.addAttachmentPoint(.4, .4);
    expect(new Set(board.attachmentPoints.map(point => `${point.icon}:${point.color}`)).size).toBe(board.attachmentPoints.length);
    expect(board.attachmentPoints).toHaveLength(12);
    expect(board.attachmentPoints.slice(0, 11).map(point => point.icon)).toEqual(['A','B','C','D','E','F','G','H','I','J','K']);
    expect(board.attachmentPoints[11]).toMatchObject({ icon: '◆', label: '+1' });
    const table = readFileSync(new URL('../ui/PinballTable.tsx', import.meta.url), 'utf8');
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    for (const type of ['BUMPER', 'PASS_THROUGH', 'SPEED_KICK', 'BOOST_RAIL', 'DRAIN', 'POINT_REDUCER', 'TWO_WAY_PISTON', 'DRAIN_HOLE', 'NEGATIVE_BUMPER', 'SPEED_DAMPER']) expect(table).toContain(`case '${type}'`);
    expect(table).toContain('model.board.getAttachmentPoints(floor).forEach');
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
    expect(board.place(board.inventory.find(part => part.type === 'DRAIN')!.id, 1, .78, .4)).toBe(true);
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
    board.place(acquired.id, 1, .78, .4);
    expect(board.requiredBlightsPlaced).toBe(1);
    expect(board.canContinue).toBe(true);
    const testBoard = new PinballBoard(); testBoard.setRequiredBlights(requiredPinballBlights('TEST'));
    expect(testBoard.canContinue).toBe(true);
  });

  it('counts Shop 1 as the first Pinball Blight quota and increments to the configured cap', () => {
    expect(requiredPinballBlights('LILITH', 1)).toBe(1);
    expect(requiredPinballBlights('LILITH', 2)).toBe(2);
    expect(requiredPinballBlights('LILITH', 3)).toBe(3);
    expect(requiredPinballBlights('LILITH', 99)).toBe(Math.max(...[1, 2, 3, 4, 5]));
    expect(requiredPinballBlights('TEST', 5)).toBe(0);
    const board = new PinballBoard();
    const seeded = board.seedBlightsForRound('campaign:LILITH:2', requiredPinballBlights('LILITH', 2), () => .4);
    expect(seeded).toHaveLength(2);
    expect(board.requiredBlights).toBe(2);
    expect(board.getEditorState(1)).toMatchObject({ inventoryBlights: 2, requiredBlights: 2, requiredBlightsRemaining: 2 });
    const reloaded = new PinballBoard();
    reloaded.restore(board.serialize());
    expect(reloaded.requiredBlights).toBe(2);
    expect(reloaded.getEditorState(1).requiredBlightsRemaining).toBe(2);
  });

  it('seeds and restores the matching incremental Pinball Blight quota for Shops 1–3', () => {
    const board = new PinballBoard();
    for (const shopNumber of [1, 2, 3]) {
      const seeded = board.seedBlightsForRound(`campaign:LILITH:${shopNumber}`, requiredPinballBlights('LILITH', shopNumber), () => .37);
      expect(seeded).toHaveLength(shopNumber);
      expect(seeded.every(part => part.kind === 'BLIGHT')).toBe(true);
      expect(board.requiredBlights).toBe(shopNumber);
      expect(board.canContinue).toBe(false);
      const reloaded = new PinballBoard();
      reloaded.restore(board.serialize());
      expect(reloaded.requiredBlights).toBe(shopNumber);
      expect(reloaded.seedBlightsForRound(`campaign:LILITH:${shopNumber}`, shopNumber, () => .8)).toHaveLength(0);
      expect(reloaded.getEditorState(1).requiredBlightsRemaining).toBe(shopNumber);
      expect(reloaded.canContinue).toBe(false);
    }
  });

  it('rejects socket drops at or below the red line and migrates old saved sockets above it', () => {
    expect(PINBALL_SOCKET_RED_LINE_Y).toBeCloseTo(PINBALL_SOCKET_RED_LINE_ORIGIN_Y - 4 * PINBALL_BALL_RADIUS);
    expect(PINBALL_SOCKET_RED_LINE_Y).toBeLessThanOrEqual(PINBALL_FLIPPER_HINGE_Y - 4 * PINBALL_BALL_RADIUS);
    expect(isPinballSocketPositionAllowed(.5, PINBALL_SOCKET_RED_LINE_Y - .001)).toBe(true);
    expect(isPinballSocketPositionAllowed(.5, PINBALL_SOCKET_RED_LINE_Y)).toBe(false);
    expect(clampPinballSocketPoint(.5, .9).y).toBeLessThan(PINBALL_SOCKET_RED_LINE_Y);
    const board = new PinballBoard();
    expect(board.addAttachmentPoint(.5, PINBALL_SOCKET_RED_LINE_Y)).toBeNull();
    const socket = board.attachmentPoints[0]!;
    const prior = { x: socket.x, y: socket.y };
    expect(board.moveAttachmentPoint(socket.id, .5, .9)).toBe(false);
    expect(socket).toMatchObject(prior);
    expect(board.removeAttachmentPoint(socket.id)).toBe(true);
    expect(board.restoreAttachmentPoint(socket.id, .5, PINBALL_SOCKET_RED_LINE_Y)).toBeNull();
    const saved = board.serialize();
    saved.attachmentPointsByFloor[1][0]!.y = .92;
    const restored = new PinballBoard(); restored.restore(saved);
    expect(restored.attachmentPoints[0]!.y).toBeLessThan(PINBALL_SOCKET_RED_LINE_Y);
  });

  it('snaps placements to board attachment points and keeps attached parts aligned when a point moves', () => {
    const board = new PinballBoard(), part = board.addPart('BUMPER');
    expect(board.attachmentPoints).toHaveLength(11);
    board.place(part.id, 1, .781, .402);
    const placed = board.floors[1].find(item => item.id === part.id)!;
    expect(placed).toMatchObject({ x: .78, y: .4, attachmentPointId: 5 });
    board.moveAttachmentPoint(5, .15, .40);
    expect(placed).toMatchObject({ x: .15, y: .4, attachmentPointId: 5 });
    expect(board.movePlacedPart(placed.id, 1, .39, .58)).toBe(true);
    expect(placed.attachmentPointId).toBe(6);
  });

  it('doubles the Mounting Socket price after every purchase', () => {
    const wallet = new SoulWallet(30), board = new PinballBoard(), purchases = new Map();
    expect([0, 1, 2, 3].map(count => pinballPartCost('ATTACHMENT_POINT', count))).toEqual([2, 4, 8, 16]);
    const socket = purchasePinballPart(board, wallet, purchases, 'ATTACHMENT_POINT')!;
    expect(wallet.balance).toBe(28);
    expect(board.attachmentPoints).toHaveLength(11);
    expect(board.place(socket.id, 1, .78, .4)).toBe(true);
    expect(board.attachmentPoints).toHaveLength(12);
    expect(board.attachmentPoints[11]).toMatchObject({ x: .78, y: .4 });
    expect(board.inventory).toHaveLength(0);
    const resumed = new PinballBoard(); resumed.restore(board.serialize());
    const resumedPurchases = new Map<PinballPartType, number>();
    for (const part of resumed.acquiredParts) resumedPurchases.set(part.type, (resumedPurchases.get(part.type) ?? 0) + 1);
    expect(pinballPartCost('ATTACHMENT_POINT', resumedPurchases.get('ATTACHMENT_POINT') ?? 0)).toBe(4);
    purchasePinballPart(resumed, wallet, resumedPurchases, 'ATTACHMENT_POINT');
    expect(pinballPartCost('ATTACHMENT_POINT', resumedPurchases.get('ATTACHMENT_POINT') ?? 0)).toBe(8);
  });

  it('deals five random Boon parts and automatically seeds the required random Blight parts once per round', () => {
    const offers = rollPinballBoonOffers(() => .31);
    expect(offers).toHaveLength(5);
    expect(offers.every(part => part.kind === 'BOON')).toBe(true);
    expect(offers.some(part => part.type === 'ATTACHMENT_POINT')).toBe(false);
    const randomBlights = rollPinballBlightParts(() => .7, requiredPinballBlights('LILITH'));
    expect(randomBlights).toHaveLength(requiredPinballBlights('LILITH'));
    expect(randomBlights.every(type => PINBALL_PARTS.find(part => part.type === type)?.kind === 'BLIGHT')).toBe(true);
    const board = new PinballBoard();
    expect(board.seedBlightsForRound('campaign:LILITH:1', 1, () => .2)).toHaveLength(1);
    expect(board.requiredBlights).toBe(1);
    expect(board.seedBlightsForRound('campaign:LILITH:1', 1, () => .8)).toHaveLength(0);
    const resumed = new PinballBoard(); resumed.restore(board.serialize());
    expect(resumed.seedBlightsForRound('campaign:LILITH:1', 1)).toHaveLength(0);
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('setPinballShopOffers(savedPartOffersRef.current ?? rollPinballBoonOffers())');
    expect(app).toContain('pinballShopOffers.map(part =>');
    expect(app).toContain('pinball-inventory-blight');
    expect(app).toContain('pinball-inventory-socket');
    expect(app).toContain('pinball-inventory-boon');
    expect(app).toContain('HEXES · ${parts.length}');
    expect(app).toContain('CHARMS · ${parts.length}');
    expect(app).toContain('SEPARATE · ALWAYS AVAILABLE SLOT');
    expect(app).toContain("onClick={() => buyPinballPart('ATTACHMENT_POINT')}");
    expect(app).toContain('Mounting Socket is a separate slot and doubles in price');
    expect(app).toContain('requiredPinballBlights(chosen, shopRound)');
    expect(app).toContain('manager.snapshot().shopRound');
    expect(app).toContain('seedPinballShopBlights(chosen, resumedCampaign.shopRound, \'campaign\')');
    expect(app).toContain('Shop {pinballShopNumber} Hex quota: {pinballBlightQuota}');
    expect(app).toContain('pinballPartKindLabel(part.kind)');
    expect(app).toContain('pinballPartKindLabel');
    expect(app).toContain('REQUIRED HEXES {pinballEditorState.requiredBlights}');
    expect(app).toContain('seedPinballShopBlights(chosen, roundNumber, isGauntlet ? \'homecoming\' : \'campaign\')');
  });

  it('places a new mounting socket at its drop position with board bounds and rail snapping', () => {
    const board = new PinballBoard(), socket = board.addPart('ATTACHMENT_POINT');
    expect(board.place(socket.id, 1, .5, .5)).toBe(true);
    expect(board.attachmentPoints.at(-1)).toMatchObject({ x: .5, y: .5 });
    const railSocket = board.addPart('ATTACHMENT_POINT');
    expect(board.place(railSocket.id, 1, .091, .52)).toBe(true);
    expect(board.attachmentPoints.at(-1)).toMatchObject({ x: .091, y: .52 });
  });

  it('keeps Boons loose, locks Continue on Blights, and snaps dragged parts to the rails', () => {
    const board = new PinballBoard();
    const boon = board.addPart('BUMPER'), blight = board.addPart('POINT_REDUCER');
    expect(board.canContinue).toBe(false);
    expect(board.place(boon.id, 1, .78, .4)).toBe(true);
    expect(board.inventory.some(part => part.id === boon.id)).toBe(false);
    expect(board.place(blight.id, 1, .39, .58)).toBe(true);
    expect(board.floors[1].find(part => part.id === blight.id)?.x).toBeCloseTo(.39);
    expect(board.canContinue).toBe(true);
    expect(snapPinballPoint(.5, .06).snappedY).toBe(true);
    expect(snapPinballPoint(.5, .06).y).toBeCloseTo(.055);
  });

  it('rotates and flips parts, and exposes signed points or movement-only labels', () => {
    const board = new PinballBoard(), part = board.addPart('SPEED_KICK');
    expect(board.toggleEditMode()).toBe(true);
    expect(board.toggleEditMode()).toBe(false);
    board.place(part.id, 1, .78, .4);
    expect(board.transform(part.id, 'rotate')).toBe(true);
    expect(board.transform(part.id, 'flipX')).toBe(true);
    expect(board.transform(part.id, 'flipY')).toBe(true);
    expect(board.floors[1].find(item => item.id === part.id)).toMatchObject({ rotation: 90, rotationDeg: 90, flipX: true, flipY: true });
    expect(signedPartPoints(500)).toBe('+500');
    expect(signedPartPoints(-250)).toBe('-250');
    expect(signedPartPoints(null)).toBe('MOVEMENT ONLY');
    expect(pinballPartKickVector({ rotation: 90, flipX: false, flipY: false }).x).toBeCloseTo(0);
    expect(pinballPartKickVector({ rotation: 0, flipX: true, flipY: true })).toEqual({ x: -1, y: 0 });
  });

  it('persists normalized degree rotations, migrates legacy rotation, and applies degrees to segment transforms', () => {
    const board = new PinballBoard(), part = board.addPart('FLIPPER_LEFT_SMALL');
    board.addAttachmentPoint(.5, .7);
    board.place(part.id, 1, .5, .7);
    expect(board.setRotationDeg(part.id, 725)).toBe(true);
    expect(board.floors[1].find(item => item.id === part.id)?.rotationDeg).toBe(5);
    const segment = pinballPartFlipperSegment(board.floors[1].find(item => item.id === part.id)!, 0)!;
    expect(segment[2]).toBeCloseTo(.5 + .115 * Math.cos(-.08 + 5 * Math.PI / 180));
    const saved = board.serialize();
    const restored = new PinballBoard(); restored.restore(saved);
    expect(restored.floors[1].find(item => item.id === part.id)?.rotationDeg).toBe(5);
    const legacy = { ...saved, floors: { 1: saved.floors[1].map(item => { const copy = { ...item, rotation: 361 }; delete (copy as Partial<typeof copy>).rotationDeg; return copy as typeof item; }), 2: saved.floors[2] } };
    restored.restore(legacy);
    expect(restored.floors[1].find(item => item.id === part.id)).toMatchObject({ rotation: 1, rotationDeg: 1 });
    expect(pinballPartRotationDeg({ rotation: -1 })).toBe(359);
    const rail = { ...part, type: 'BOOST_RAIL' as const, rotationDeg: 90 };
    expect(pinballPartLinearSegment(rail)?.[3]).toBeGreaterThan(pinballPartLinearSegment({ ...rail, rotationDeg: 0 })![3]);
  });

  it('mirrors the purchased/acquired part pool to floor two and asks only for half of its Hexes', () => {
    const board = new PinballBoard();
    board.addPart('BUMPER'); board.addPart('DRAIN'); board.addPart('BOOST_RAIL');
    board.unlockSecondFloor();
    expect(board.floors[2]).toHaveLength(7);
    expect(board.secondFloorRequirement).toBe(1);
    board.restoreAttachmentPoint(1, .34, .25, 2);
    board.restoreAttachmentPoint(2, .66, .27, 2);
    board.restoreAttachmentPoint(3, .5, .43, 2);
    board.restoreAttachmentPoint(4, .27, .52, 2);
    const floorTwoPool = board.floors[2];
    board.movePlacedPart(floorTwoPool[0]!.id, 2, .34, .25);
    expect(board.canContinue).toBe(false);
    board.movePlacedPart(floorTwoPool[1]!.id, 2, .66, .27);
    board.movePlacedPart(floorTwoPool[2]!.id, 2, .5, .43);
    board.place(board.inventory.find(part => part.type === 'DRAIN')!.id, 1, .78, .4);
    expect(board.canContinue).toBe(false); // Charms on Floor 2 do not count towards it.
    board.movePlacedPart(floorTwoPool.find(part => part.kind === 'BLIGHT')!.id, 2, .27, .52);
    expect(board.canContinue).toBe(true);
    expect(secondFloorPlacementRequirement(5)).toBe(3);
    expect(secondFloorPartValue(PINBALL_PARTS.find(part => part.type === 'BUMPER')!)).toEqual({ points: 1000, movementKick: 1.5 });
    expect(secondFloorPartValue(PINBALL_PARTS.find(part => part.type === 'BOOST_RAIL')!)).toEqual({ points: null, movementKick: 1.5 });
    expect(secondFloorPartValue(PINBALL_PARTS.find(part => part.type === 'DRAIN')!)).toEqual({ points: -250, movementKick: 1.5 });
    const newPart = board.addPart('PASS_THROUGH');
    expect(board.inventory).toContainEqual(expect.objectContaining({ id: newPart.id, type: 'PASS_THROUGH' }));
    const secondFloorCopy = board.floors[2].find(item => item.sourcePartId === newPart.id)!;
    expect(secondFloorCopy).toMatchObject({ type: 'PASS_THROUGH', floor: 2, placed: false });
    board.restoreAttachmentPoint(5, .78, .4, 2);
    expect(board.place(newPart.id, 2, .78, .4)).toBe(true);
    expect(board.floors[2].find(item => item.id === secondFloorCopy.id)).toMatchObject({ placed: true, attachmentPointId: expect.any(Number), x: .78, y: .4 });
  });

  it('unlocks Floor 2 as a blank board without preset sockets, bumpers, or placements', () => {
    const board = new PinballBoard();
    expect(board.floors[1].filter(part => part.type === 'BUMPER')).toHaveLength(4);
    expect(board.attachmentPoints).toHaveLength(11);
    board.unlockSecondFloor();
    expect(board.getAttachmentPoints(2)).toEqual([]);
    expect(board.getRemovedAttachmentPoints(2)).toHaveLength(11);
    expect(board.floors[2]).toHaveLength(4);
    expect(board.floors[2].every(part => !part.placed)).toBe(true);
    expect(board.floors[2].every(part => part.type === 'BUMPER')).toBe(true);
    expect(board.secondFloorRequirement).toBe(0);
    expect(board.canContinue).toBe(true); // No Hexes, so nothing to place.
    expect(board.placedSecondFloorCount).toBe(0);
  });

  it('keeps Floor 2 blank while copying Floor 1 Boons, Blights, and sockets into its inventories', () => {
    const board = new PinballBoard();
    const boon = board.addPart('SPEED_KICK');
    const blight = board.addPart('DRAIN');
    expect(board.place(boon.id, 1, .78, .4)).toBe(true);
    expect(board.place(blight.id, 1, .39, .58)).toBe(true);
    board.unlockSecondFloor();
    expect(board.floors[2]).toHaveLength(6);
    expect(board.floors[2]).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'SPEED_KICK', kind: 'BOON', floor: 2, placed: false }),
      expect.objectContaining({ type: 'DRAIN', kind: 'BLIGHT', floor: 2, placed: false }),
    ]));
    expect(board.getAttachmentPoints(2)).toEqual([]);
    expect(board.getRemovedAttachmentPoints(2)).toHaveLength(11);
    expect(board.floors[2].every(part => !part.placed)).toBe(true);
    expect(board.floors[2].filter(part => part.type === 'BUMPER')).toHaveLength(4);
    expect(board.floors[2].filter(part => part.type === 'BUMPER').every(part => !part.placed)).toBe(true);
    const floorTwoSocket = board.getRemovedAttachmentPoints(2)[4]!;
    expect(board.restoreAttachmentPoint(floorTwoSocket.id, .5, .45, 2)).toMatchObject({ id: floorTwoSocket.id, x: .5, y: .45 });
    const floorTwoBoon = board.floors[2].find(part => part.type === 'SPEED_KICK')!;
    const floorTwoBlight = board.floors[2].find(part => part.type === 'DRAIN')!;
    expect(board.movePlacedPart(floorTwoBoon.id, 2, .5, .45)).toBe(true);
    expect(board.movePlacedPart(floorTwoBlight.id, 2, .5, .45)).toBe(false); // occupied socket
    const nextSocket = board.getRemovedAttachmentPoints(2)[3]!;
    board.restoreAttachmentPoint(nextSocket.id, .39, .58, 2);
    expect(board.movePlacedPart(floorTwoBlight.id, 2, .39, .58)).toBe(true);
    expect(floorTwoBoon).toMatchObject({ placed: true, x: .5, y: .45 });
    expect(floorTwoBlight).toMatchObject({ placed: true, x: .39, y: .58 });
    const laterFloorOneSocket = board.addAttachmentPoint(.24, .70, 1);
    expect(board.getRemovedAttachmentPoints(2)).toContainEqual(expect.objectContaining({ id: laterFloorOneSocket?.id, x: .24, y: .70 }));
  });

  it('keeps each floor editor summary, inventory, placed rows, scaling labels, and canvas parts in sync', () => {
    const board = new PinballBoard();
    board.setRequiredBlights(1);
    const boon = board.addPart('BUMPER'), blight = board.addPart('DRAIN');
    expect(board.place(boon.id, 1, .78, .4)).toBe(true);
    expect(board.place(blight.id, 1, .39, .58)).toBe(true);
    const floorOne = board.getEditorState(1);
    expect(floorOne).toMatchObject({ floor: 1, inventoryParts: [], inventoryBlights: 0, requiredBlights: 1, requiredBlightsRemaining: 0 });
    expect(floorOne.placedParts.map(part => part.id)).toEqual(expect.arrayContaining([boon.id, blight.id]));
    expect(pinballPartPointLabel(board.floors[1].find(part => part.id === boon.id)!)).toBe('+500');

    board.unlockSecondFloor();
    const floorTwo = board.getEditorState(2);
    expect(floorTwo).toMatchObject({ floor: 2, inventoryParts: expect.any(Array), inventoryBlights: 1, requiredBlights: 0, requiredBlightsRemaining: 0, placedParts: [], sockets: [], floorTwoPlaced: 0, floorTwoRequired: 1 });
    expect(floorTwo.inventoryParts).toHaveLength(6); // four preset bumpers plus the acquired Boon and Blight
    expect(floorTwo.inventoryParts.some(part => part.sourcePartId === blight.id && part.kind === 'BLIGHT')).toBe(true);
    const floorTwoBoon = floorTwo.inventoryParts.find(part => part.sourcePartId === boon.id)!;
    expect(pinballPartPointLabel(floorTwoBoon)).toBe('+1000 ×2');

    const socket = floorTwo.socketInventory.find(point => point.id === 5)!;
    expect(board.restoreAttachmentPoint(socket.id, .78, .4, 2)).not.toBeNull();
    expect(board.place(floorTwoBoon.id, 2, .78, .4)).toBe(true);
    board.transform(floorTwoBoon.id, 'rotate', 2);
    board.transform(floorTwoBoon.id, 'flipY', 2);
    const placedFloorTwo = board.getEditorState(2);
    expect(placedFloorTwo.inventoryParts).toHaveLength(5);
    expect(placedFloorTwo.placedParts).toContainEqual(expect.objectContaining({ id: floorTwoBoon.id, placed: true, rotation: 90, flipY: true }));
    expect(placedFloorTwo.floorTwoPlaced).toBe(0); // A Charm does not count.

    expect(board.pickupPlacedPart(floorTwoBoon.id, 2)).toMatchObject({ placed: false });
    const removedFloorTwo = board.getEditorState(2);
    expect(removedFloorTwo.inventoryParts).toHaveLength(6);
    expect(removedFloorTwo.placedParts).toHaveLength(0);
    expect(board.getEditorState(1).placedParts).toEqual(floorOne.placedParts);
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    const table = readFileSync(new URL('../ui/PinballTable.tsx', import.meta.url), 'utf8');
    expect(app).toContain('board.getEditorState(pinballRef.current.floor)');
    expect(app).toContain('pinballEditorState.placedParts.map');
    expect(app).toContain('pinballEditorState.inventoryParts.filter(part => part.kind === bucket)');
    expect(app).toContain('pinballPartCenterLabel(part)');
    expect(table).toContain('model.board.floors[floor].filter(part=>part.placed).forEach');
    expect(table).toContain('model.board.floors[2].find(item => !item.placed');
  });

  it('preserves x and horizontal acceleration across both floor transitions', () => {
    const board = new PinballBoard(); board.unlockSecondFloor();
    const ball = { x: .37, y: .5, vx: .8, vy: -.2, ax: .03, ay: 1.05 };
    expect(board.transitionFloor(ball, 1)).toBe(2);
    expect(ball).toMatchObject({ x: .37, vx: .8, vy: -.9, ax: .03, ay: 1.05 }); expect(ball.y).toBeCloseTo(.985);
    expect(board.transitionFloor(ball, 2)).toBe(1);
    expect(ball).toMatchObject({ x: .37, vx: .8, vy: -.9, ax: .03, ay: 1.05 }); expect(ball.y).toBeCloseTo(.08);
  });

  it('allows exactly the first terminal minigame trigger to resolve', () => {
    const gate = new FirstTriggerGate();
    expect(gate.claim('PINBALL_SCORE')).toBe(true);
    expect(gate.claim('POOL_WIN')).toBe(false);
    expect(gate.claim('CHESS_LOSS')).toBe(false);
    gate.reset();
    expect(gate.claim('POOL_LOSS')).toBe(true);
  });

  it('keeps four starting bumpers and eleven sockets under board management and supports pickup/removal', () => {
    const board = new PinballBoard();
    expect(board.floors[1].filter(part => part.type === 'BUMPER')).toHaveLength(4);
    expect(board.attachmentPoints).toHaveLength(11);
    const bumper = board.floors[1][0]!;
    expect(board.pickupPlacedPart(bumper.id)).toMatchObject({ type: 'BUMPER', placed: false });
    expect(board.inventory.some(part => part.id === bumper.id)).toBe(true);
    expect(board.floors[1]).toHaveLength(3);
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    expect(app).toContain("onClick={() => removePinballPart(part.id)}>REMOVE</button>");
    expect(app).toContain('onClick={() => removePinballSocket(point.id)}>REMOVE</button>');
    expect(app).toContain('onPickupPart={pickupPinballPart}');
    expect(app).toContain('onPointerDown={() => { if (pinballEditorAllowed)');
    const table = readFileSync(new URL('../ui/PinballTable.tsx', import.meta.url), 'utf8');
    expect(table).toContain("window.addEventListener('pointerup',placeOnRelease)");
    expect(table).toContain('else if(placingPartId!==undefined&&placingPartId!==null)onPlacePart?.(placingPartId,point.x,point.y)');
    expect(table.indexOf('if(socket&&socket.distance<.022)')).toBeLessThan(table.indexOf('if(nearest&&nearest.distance<.06)'));
    expect(table).toContain('finally{resetPointerSelection();}');
    expect(table).toContain('onPointerCancel={pointerCancel}');
  });

  it('returns socket-mounted parts to that floor inventory and updates placement counts independently', () => {
    const board = new PinballBoard();
    const bumper = board.floors[1].find(part => part.type === 'BUMPER')!;
    expect(board.pickupPlacedPart(bumper.id)).toMatchObject({ type: 'BUMPER', placed: false });
    expect(board.inventory).toContainEqual(expect.objectContaining({ id: bumper.id, type: 'BUMPER' }));

    const purchased = board.addPart('BOOST_RAIL');
    expect(board.place(purchased.id, 1, .78, .4)).toBe(true);
    const placed = board.floors[1].find(part => part.id === purchased.id)!;
    expect(board.pickupPlacedPart(placed.id)).toBe(placed);
    expect(board.floors[1]).not.toContain(placed);
    expect(board.inventory).toContain(placed);

    expect(board.place(placed.id, 1, .39, .58)).toBe(true);
    const attached = board.floors[1].find(part => part.id === placed.id)!;
    const attachedSocketId = attached.attachmentPointId!;
    board.unlockSecondFloor();
    const mirrored = board.floors[2].find(part => part.type === 'BOOST_RAIL' && part.sourcePartId === placed.id)!;
    const countBefore = board.attachmentPoints.length;
    expect(board.removeAttachmentPoint(attachedSocketId)).toBe(true);
    expect(board.attachmentPoints).toHaveLength(countBefore - 1);
    expect(board.floors[1]).not.toContain(attached);
    expect(board.inventory).toContainEqual(expect.objectContaining({ id: placed.id, placed: false }));
    expect(board.placedSecondFloorCount).toBe(0);
    expect(mirrored).toMatchObject({ placed: false });
    expect(mirrored.attachmentPointId).toBeUndefined();
    expect(board.place(attached.id, 1, .61, .57)).toBe(true);
    expect(board.floors[1].find(part => part.id === attached.id)?.attachmentPointId).toBeDefined();
    expect(board.removeAttachmentPoint(attachedSocketId)).toBe(false);
    expect(board.removedAttachmentPoints).toContainEqual(expect.objectContaining({ id: attachedSocketId }));
    expect(board.restoreAttachmentPoint(attachedSocketId, .31, .70)).toMatchObject({ id: attachedSocketId, x: .31, y: .70 });
    expect(board.removedAttachmentPoints.some(point => point.id === attachedSocketId)).toBe(false);
    expect(board.restoreAttachmentPoint(attachedSocketId, .31, .70, 2)).toMatchObject({ id: attachedSocketId, x: .31, y: .70 });
    expect(board.movePlacedPart(mirrored.id, 2, .31, .70)).toBe(true);
    expect(board.placedSecondFloorCount).toBe(1);
    expect(board.removeAttachmentPoint(attachedSocketId, 2)).toBe(true);
    expect(board.floors[2]).toContain(mirrored);
    expect(mirrored.placed).toBe(false);
    expect(board.placedSecondFloorCount).toBe(0);
    expect(board.getEditorState(2).inventoryParts).toContain(mirrored);
  });

  it('moves sockets freely without snapping and rejects drops at or below the red line', () => {
    const board = new PinballBoard(), part = board.addPart('SPEED_KICK');
    expect(board.place(part.id, 1, .78, .4)).toBe(true);
    const socketId = board.floors[1].find(item => item.id === part.id)!.attachmentPointId!;
    expect(board.moveAttachmentPoint(socketId, .091, .5)).toBe(true);
    expect(board.attachmentPoints.find(point => point.id === socketId)).toMatchObject({ x: .091, y: .5 });
    expect(board.floors[1].find(item => item.id === part.id)).toMatchObject({ x: .091, y: .5, attachmentPointId: socketId });
    expect(board.moveAttachmentPoint(socketId, -1, 5)).toBe(false);
    expect(board.attachmentPoints.find(point => point.id === socketId)).toMatchObject({ x: .091, y: .5 });
  });

  it('restores removed sockets at the released cursor position without auto-snapping', () => {
    const board = new PinballBoard(), socket = board.attachmentPoints[0]!;
    expect(board.removeAttachmentPoint(socket.id)).toBe(true);
    expect(board.attachmentPoints).not.toContain(socket);
    expect(board.removedAttachmentPoints).toContain(socket);
    expect(board.restoreAttachmentPoint(socket.id, .091, .523)).toBe(socket);
    expect(board.attachmentPoints).toContainEqual(expect.objectContaining({ id: socket.id, x: .091, y: .523, label: 'A' }));
  });

  it('snaps only into an open socket within range and leaves an invalid drop in inventory', () => {
    const board = new PinballBoard(), part = board.addPart('BOOST_RAIL');
    expect(board.place(part.id, 1, .34, .25)).toBe(false); // occupied by default bumper
    expect(board.inventory.some(item => item.id === part.id)).toBe(true);
    expect(board.place(part.id, 1, .78, .4)).toBe(true);
    const attached = board.floors[1].find(item => item.id === part.id)!;
    expect(board.pickupPlacedPart(attached.id)).toBe(attached);
    expect(board.place(attached.id, 1, .50, .50)).toBe(false);
    expect(board.inventory.some(item => item.id === part.id)).toBe(true);
  });

  it('uses the closest open socket for a click-release and never falls back to board center', () => {
    const board = new PinballBoard(), first = board.addPart('BOOST_RAIL');
    // A click without drag at this point is within range of open socket E.
    expect(board.place(first.id, 1, .785, .402)).toBe(true);
    expect(board.floors[1].find(item => item.id === first.id)).toMatchObject({ x: .78, y: .4, attachmentPointId: 5 });

    for (const socket of board.attachmentPoints) {
      const occupied = board.floors[1].some(part => part.placed && part.attachmentPointId === socket.id);
      if (!occupied) {
        const filler = board.addPart('BUMPER');
        expect(board.place(filler.id, 1, socket.x, socket.y)).toBe(true);
      }
    }
    const blocked = board.addPart('SPEED_KICK');
    expect(board.place(blocked.id, 1, .5, .5)).toBe(false);
    expect(board.inventory.some(item => item.id === blocked.id)).toBe(true);
    expect(board.floors[1].some(item => item.id === blocked.id && item.x === .5 && item.y === .5)).toBe(false);
  });

  it('keeps shop and editor access free outside live rounds and gates live-round editing behind Circuitwright', () => {
    expect(canAccessPinballShop(true, true, false, 'CULT_SELECT', 'READY')).toBe(true);
    expect(canAccessPinballShop(true, false, false, 'ROUND_ACTIVE', 'ACTIVE')).toBe(false);
    expect(canAccessPinballShop(true, false, true, 'ROUND_ACTIVE', 'ACTIVE')).toBe(true);
    expect(canAccessPinballShop(false, true, false, 'CULT_SELECT', 'READY')).toBe(false);
    expect(canEditPinballBoard(true, 'CULT_SELECT', 'READY')).toBe(true);
    expect(canEditPinballBoard(true, 'SHOP', 'ACTIVE')).toBe(true);
    expect(canEditPinballBoard(true, 'ROUND_ACTIVE', 'ACTIVE')).toBe(false);
    expect(canEditPinballBoard(true, 'ROUND_ACTIVE', 'ACTIVE', false, false, true)).toBe(true);
    expect(canEditPinballBoard(true, 'ROUND_ACTIVE', 'ACTIVE', true)).toBe(true);
    expect(canEditPinballBoard(true, 'ROUND_ACTIVE', 'ACTIVE', false, true)).toBe(true);
    expect(canEditPinballBoard(false, 'CULT_SELECT', 'READY')).toBe(false);
    expect(isPinballRunLive('ROUND_ACTIVE', 'ACTIVE', false, false)).toBe(true);
    expect(isPinballRunLive('SHOP', 'ACTIVE', false, false)).toBe(false);

    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('setPinballEditMode(editing => !editing)');
    expect(app).toContain('canAccessPinballShop');
    expect(app).toContain('canEditPinballBoard(!!pinballRef.current, gamePhase, round.status, paused, shopOverlayOpen, circuitwrightOwned)');
    expect(app).toContain('outsideLiveShop, circuitwrightOwned, gamePhase, round.status, paused');
    expect(app).toContain("round.status === 'READY'");
    expect(app).toContain('event.stopPropagation(); togglePinballEditor();');
    expect(app).toContain("currentPinballRailMode === 'board-editor' && pinballEditorAllowed && pinballEditorState && <div class=\"pinball-editor\"");
    expect(app).toContain("pinballShopOpen && currentPinballRailMode === 'shop-board'");
  });
});

describe('a long Brotherhood run', () => {
  it('never deals more Hexes than the board has room for', () => {
    for (let run = 0; run < 20; run += 1) {
      const board = new PinballBoard();
      for (let round = 1; round <= 6; round += 1) {
        board.seedBlightsForRound(`campaign:${round}`, requiredPinballBlights('BROTHERHOOD', round));
        for (const part of [...board.inventory]) for (const point of board.attachmentPoints) if (board.place(part.id, 1, point.x, point.y)) break;
        expect(board.canContinue, `round ${round}`).toBe(true);
      }
    }
  });
  it('frees a run that was saved while it was stuck', () => {
    const stuck = new PinballBoard();
    for (let hex = 0; hex < 12; hex += 1) stuck.addPart('DRAIN');
    const board = new PinballBoard(); board.restore(JSON.parse(JSON.stringify(stuck.serialize())));
    for (const part of [...board.inventory]) for (const point of board.attachmentPoints) if (board.place(part.id, 1, point.x, point.y)) break;
    expect(board.canContinue).toBe(true);
  });
});
