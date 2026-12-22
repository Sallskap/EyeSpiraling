import { describe, expect, it } from 'vitest';
import { PINBALL_PARTS } from '../data/pinballParts';
import { PINBALL_BALL_RADIUS, PINBALL_SOCKET_RED_LINE_ORIGIN_Y, PINBALL_SOCKET_RED_LINE_Y, PinballBoard, pinballPartFlipperSegment } from '../mechanics/PinballBoard';
import { PinballWidget } from '../minigames/PinballWidget';
import { pinballCanvasPoint, pinballFlipperCanvasMetrics } from './PinballTable';
import { readFileSync } from 'node:fs';

describe('Pinball board rendering and model persistence', () => {
  it('keeps squid artwork inside each side and size variant instead of expanding strokes across the canvas', () => {
    const board = new PinballBoard();
    for (const spec of PINBALL_PARTS.filter(part => part.flipperSide)) {
      const part = board.addPart(spec.type);
      const segment = pinballPartFlipperSegment({ ...part, x: spec.flipperSide === 'left' ? .24 : .76, y: .8 }, .7)!;
      const metrics = pinballFlipperCanvasMetrics(640, 960, segment);
      expect(metrics.scale).toBeGreaterThan(0);
      expect(metrics.bodyStrokeWidth * metrics.scale).toBeLessThan(3);
      expect(metrics.tentacleStrokeWidth * metrics.scale).toBeLessThan(3);
      expect(metrics.shadowBlur * metrics.scale).toBeLessThan(5);
      expect(.226 * metrics.scale).toBeLessThan(metrics.length * 1.04);
    }
    const source = readFileSync(new URL('./PinballTable.tsx', import.meta.url), 'utf8');
    expect(source.match(/drawSquidSilhouette\(ctx,w,h/g)).toHaveLength(2);
    expect(source).toContain('ctx.lineWidth=metrics.bodyStrokeWidth');
    expect(source).toContain('ctx.lineWidth=metrics.tentacleStrokeWidth');
  });

  it('draws launcher/background layers before board parts, sockets, squid flippers, and the ball', () => {
    const source = readFileSync(new URL('./PinballTable.tsx', import.meta.url), 'utf8');
    const launcherFill = source.indexOf("ctx.fillStyle='#07131a';ctx.fillRect");
    const boardParts = source.indexOf('model.board.floors[floor].filter(part=>part.placed).forEach');
    const sockets = source.indexOf('model.board.getAttachmentPoints(floor).forEach');
    const flippers = source.indexOf("drawSquidFlipper(ctx,w,h,'left'");
    const ball = source.indexOf('ctx.translate(bx,by)');
    expect(launcherFill).toBeGreaterThan(-1);
    expect(launcherFill).toBeLessThan(boardParts);
    expect(boardParts).toBeLessThan(sockets);
    expect(sockets).toBeLessThan(flippers);
    expect(flippers).toBeLessThan(ball);
    expect(source.indexOf("ctx.fillStyle='#07151b';ctx.fillRect")).toBeLessThan(boardParts);
  });

  it('retains board parts and sockets as the same Pinball instance is paused and moved between floors', () => {
    const game = new PinballWidget();
    const board = game.board;
    expect(board.floors[1].filter(part => part.type === 'BUMPER')).toHaveLength(4);
    expect(board.attachmentPoints).toHaveLength(11);
    const flipper = board.addPart('FLIPPER_LEFT_SMALL');
    expect(board.place(flipper.id, 1, .78, .4)).toBe(true);
    board.unlockSecondFloor();
    game.setEnabled(false); // shop pause
    game.setEnabled(true); // resume
    const ball = { ...game.ball };
    expect(board.transitionFloor(ball, 1)).toBe(2);
    expect(board.transitionFloor(ball, 2)).toBe(1);
    expect(game.board).toBe(board);
    expect(board.floors[1]).toContainEqual(expect.objectContaining({ id: flipper.id, placed: true, attachmentPointId: 5 }));
    expect(board.floors[2]).toContainEqual(expect.objectContaining({ type: 'FLIPPER_LEFT_SMALL', floor: 2, placed: false }));
    expect(board.floors[1].filter(part => part.type === 'BUMPER')).toHaveLength(4);
    expect(board.attachmentPoints).toHaveLength(11);
    expect(board.floors[2].filter(part => part.type === 'BUMPER')).toHaveLength(4);
    expect(board.floors[2].filter(part => part.type === 'BUMPER').every(part => !part.placed)).toBe(true);
    expect(board.getAttachmentPoints(2)).toEqual([]);
  });

  it('preserves independent Floor 1 and Floor 2 socket/part positions and transforms across rounds', () => {
    const firstRound = new PinballWidget();
    const board = firstRound.board;
    board.moveAttachmentPoint(5, .745, .415);
    const part = board.addPart('BOOST_RAIL');
    expect(board.place(part.id, 1, .745, .415)).toBe(true);
    board.transform(part.id, 'rotate');
    board.transform(part.id, 'flipY');
    board.unlockSecondFloor();
    const floorTwoSocketId = board.getRemovedAttachmentPoints(2).find(point => point.id === 5)!.id;
    board.restoreAttachmentPoint(floorTwoSocketId, .66, .27, 2);
    const floorTwoPart = board.floors[2].find(item => item.type === 'BOOST_RAIL')!;
    expect(board.movePlacedPart(floorTwoPart.id, 2, .66, .27)).toBe(true);
    board.transform(floorTwoPart.id, 'rotate', 2);
    board.transform(floorTwoPart.id, 'flipX', 2);

    firstRound.setEnabled(false); // round transition / shop pause
    const nextRound = new PinballWidget(0, board);
    nextRound.setEnabled(true);
    expect(nextRound.board).toBe(board);
    expect(board.attachmentPoints.find(point => point.id === 5)).toMatchObject({ x: .745, y: .415 });
    expect(board.floors[1].find(item => item.id === part.id)).toMatchObject({
      x: .745, y: .415, attachmentPointId: 5, rotation: 90, flipY: true, placed: true,
    });
    expect(board.floors[2].find(item => item.id === floorTwoPart.id)).toMatchObject({
      x: .66, y: .27, attachmentPointId: expect.any(Number), placed: true, rotation: 90, flipX: true,
    });
    expect(board.getAttachmentPoints(2).find(point => point.id === floorTwoSocketId)).toMatchObject({ x: .66, y: .27 });
    expect(board.secondFloor).toBe(true);

    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('new PinballWidget(startingScore, board)');
    expect(app).toContain('const board = pinballBoardRef.current ?? (pinballBoardRef.current = new PinballBoard())');
    expect(app).toContain('board.getEditorState(pinballRef.current.floor)');
    expect(app).toContain('pinballEditorState.placedParts.map');
    expect(app).toContain('pinballEditorState.inventoryParts.filter(part => part.kind === bucket)');
    expect(app).toContain('pinball-inventory-socket');
    expect(app).toContain('pinball-inventory-blight');
    expect(app).toContain('pinball-inventory-boon');
    expect(app).toContain("if (boons.includes('PINBALL_SECOND_FLOOR_BOON')) pinball.board.unlockSecondFloor()");
    expect(app).toContain('pinballBoardRef.current = null');
  });

  it('keeps Floor 2 selected while choosing inventory parts and renders the active floor tier', () => {
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    const table = readFileSync(new URL('./PinballTable.tsx', import.meta.url), 'utf8');
    expect(app).toContain('pinball.floor = floor; setMinigameVersion');
    expect(app).toContain("onClick={() => setPinballFloor(2)}>FLOOR 2");
    expect(app).toContain('aria-pressed={pinballEditorState.floor === 2}');
    expect(app).toContain('floor={pinballRef.current.floor}');
    expect(app).not.toContain('setPinballFloor(1); setPlacingPinballPart(part.id)');
    expect(table).toContain('model.board.floors[floor].filter(part=>part.placed).forEach');
  });

  it('keeps socket scrolling on the editor rail and lets socket rows stretch with readable labels', () => {
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    expect(app).toContain('class="pinball-socket-row"');
    expect(app).toContain('pinball-inventory-bucket pinball-inventory-socket');
    expect(css).toMatch(/\.pinball-editor\{[^}]*overflow-y:auto/);
    expect(css).toMatch(/\.pinball-inventory-bucket\{[^}]*min-height:max-content/);
    expect(css).toMatch(/\.pinball-socket-row>\.pinball-socket-label\{[^}]*min-width:0/);
    expect(css).toMatch(/\.pinball-socket-row>small\{[^}]*min-width:0/);
    expect(css).toMatch(/\.pinball-socket-row>button\{[^}]*flex-shrink:0/);
    const rowRule = css.match(/\.pinball-socket-row\{([^}]*)\}/)?.[1] ?? '';
    expect(rowRule).not.toMatch(/overflow|(?:max|min)-height/);
    expect(css).not.toContain('.pinball-socket-tools');
  });

  it('keeps displayed Pinball score separate from Ritual Souls', () => {
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(source).toContain('score: pinball.score');
    expect(source).toContain('pinball.consumeSoulMilestones()');
    expect(source).toContain('setRound(current => ({ ...current, souls: soulWalletRef.current.balance }))');
  });

  it('highlights the restricted socket zone below the red boundary and wires it into the board canvas', async () => {
    const { drawPinballSocketRestrictedZone } = await import('./PinballTable');
    const calls: Array<[string, ...unknown[]]> = [];
    const ctx = {
      save: () => calls.push(['save']), restore: () => calls.push(['restore']), fillRect: (...args: unknown[]) => calls.push(['fillRect', ...args]),
      beginPath: () => calls.push(['beginPath']), moveTo: (...args: unknown[]) => calls.push(['moveTo', ...args]), lineTo: (...args: unknown[]) => calls.push(['lineTo', ...args]),
      stroke: () => calls.push(['stroke']), fillText: (...args: unknown[]) => calls.push(['fillText', ...args]),
    } as unknown as CanvasRenderingContext2D;
    drawPinballSocketRestrictedZone(ctx, 640, 960);
    expect(PINBALL_SOCKET_RED_LINE_Y).toBeCloseTo(PINBALL_SOCKET_RED_LINE_ORIGIN_Y - 4 * PINBALL_BALL_RADIUS);
    expect(calls).toContainEqual(['fillText', 'NO SOCKETS BELOW RED LINE', expect.any(Number), expect.any(Number)]);
    expect(calls.some(([name, _x, y]) => name === 'moveTo' && typeof y === 'number' && Math.abs(y - 960 * PINBALL_SOCKET_RED_LINE_Y) < .001)).toBe(true);
    const source = readFileSync(new URL('./PinballTable.tsx', import.meta.url), 'utf8');
    expect(source).toContain('drawPinballSocketRestrictedZone(ctx,w,h,g.leftWall,g.rightWall)');
  });

  it('supports free socket restoration and cursor-follow previews, while parts resolve only on release', () => {
    const table = readFileSync(new URL('./PinballTable.tsx', import.meta.url), 'utf8');
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(table).toContain('placingSocketId');
    expect(table).toContain("window.addEventListener('pointermove',follow)");
    expect(table).toContain('dragPreview.current={id,x:point.x,y:point.y,socket:placingSocketId!==undefined&&placingSocketId!==null}');
    expect(table).toContain('onRestoreSocket?.(placingSocketId,point.x,point.y)');
    expect(table).toContain('onPlacePart?.(picked,point.x,point.y)');
    expect(table).toContain('onPlacePart?.(placingPartId,point.x,point.y)');
    expect(table).not.toContain('x: .5, y: .5');
    expect(table).toContain('pinballCanvasPoint(event.clientX,event.clientY,rect)');
    expect(app).toContain('pinballEditorState.socketInventory.map');
    expect(app).toContain('onRestoreSocket={restorePinballSocket}');
  });

  it('maps releases to actual canvas coordinates and rejects events outside its bounds', () => {
    const rect = { left: 120, top: 60, width: 640, height: 960 };
    expect(pinballCanvasPoint(440, 540, rect)).toEqual({ x: .5, y: .5 });
    expect(pinballCanvasPoint(120 + 640 * .78, 60 + 960 * .4, rect)).toMatchObject({ x: .78, y: .4 });
    expect(pinballCanvasPoint(119, 540, rect)).toBeNull();
    expect(pinballCanvasPoint(120, 60, { ...rect, width: 0 })).toBeNull();
  });

  it('keeps the Pinball shop header and Edit Board available while its dropdown body collapses', () => {
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    expect(app).toContain("pinballShopExpanded ? '▾' : '▴'");
    expect(app).toContain('aria-expanded={pinballShopExpanded}');
    expect(app).toContain('{pinballShopExpanded && <><small>');
    expect(app).toContain('class="pinball-edit-board-button"');
    expect(css).toContain('.pinball-shop-toggle');
    expect(css).toContain('.pinball-machine-shop-list');
  });
});
