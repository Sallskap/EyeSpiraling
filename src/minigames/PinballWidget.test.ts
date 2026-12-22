import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { GAME_CONFIG } from '../config/GameConfig';
import { PINBALL_BUMPERS, PINBALL_GEOMETRY, PINBALL_SCORE_AFTER_CLEAR, PINBALL_SCORE_CLEAR_THRESHOLD, PINBALL_STUCK_WINDOW_MS, PinballWidget, pinballFlipperSegment, pinballFlipperSurfaceVelocity, pinballNeedsCenterRescue } from './PinballWidget';
import { canPinballAdvance } from './pinballAvailability';
import { PINBALL_PARTS } from '../data/pinballParts';
import { PinballBoard } from '../mechanics/PinballBoard';
import { SeededRng } from '../core/Rng';

describe('PinballWidget', () => {
  it('resets the Pinball score and score payout state at every round start', () => {
    const pinball = new PinballWidget(200);
    pinball.addScore(99_800);
    expect(pinball.score).toBe(PINBALL_SCORE_AFTER_CLEAR);
    expect(pinball.consumeScoreThreshold()).toBe(true);
    pinball.addScore(120);
    pinball.beginRound();
    expect(pinball.score).toBe(200); // Keep Dagon's configured round-start balance.
    expect(pinball.consumeScoreThreshold()).toBe(false);
    expect(pinball.consumeSoulMilestones()).toBe(0);
    const regular = new PinballWidget();
    regular.addScore(600);
    regular.beginRound();
    expect(regular.score).toBe(0);
  });

  it('teleports a nearly stationary playfield ball after the stuck window and resets its tracking', () => {
    const pinball = new PinballWidget(0, new PinballBoard(), new SeededRng('stuck-ball-test'));
    pinball.ballMode = 'PLAYFIELD';
    pinball.ball = { x: .50, y: .12, vx: 0, vy: 0, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
    pinball.tick(PINBALL_STUCK_WINDOW_MS - 1);
    expect(pinball.stuckTeleportCount).toBe(0);
    pinball.tick(1);
    expect(pinball.stuckTeleportCount).toBe(1);
    expect(pinball.ball.x).not.toBe(.50);
    expect(pinball.ball.y).not.toBe(.12);
    expect(pinball.ball.x).toBeGreaterThan(PINBALL_GEOMETRY.leftWall + pinball.ball.radius);
    expect(pinball.ball.x).toBeLessThan(PINBALL_GEOMETRY.rightWall - pinball.ball.radius);
    expect(pinball.ball.y).toBeGreaterThan(PINBALL_GEOMETRY.topWall + pinball.ball.radius);
    expect(pinball.ball.y).toBeLessThan(PINBALL_GEOMETRY.lowerWallY);
    expect(Number.isFinite(pinball.ball.vx) && Number.isFinite(pinball.ball.vy)).toBe(true);
    expect(Math.hypot(pinball.ball.vx, pinball.ball.vy)).toBeGreaterThan(0);
    expect(pinball.stuckTrackingElapsedMs).toBe(0);
    pinball.tick(100);
    expect(pinball.stuckTeleportCount).toBe(1);
  });

  it('does not expose a manual drain button or Space-to-drain control', () => {
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    expect(app).not.toMatch(/DRAIN BALL|Space drains|Space.*drain/i);
  });
  it('scores bumper flips and awards each 1,000-point Soul milestone once', () => {
    const pinball = new PinballWidget();
    for (let hit = 0; hit < 10; hit += 1) expect(pinball.flip()).toBe(true);
    expect(pinball.score).toBe(10 * GAME_CONFIG.pinball.bumperPoints);
    expect(pinball.consumeSoulMilestones()).toBe(1);
    expect(pinball.consumeSoulMilestones()).toBe(0);
    pinball.addScore(GAME_CONFIG.pinball.pointsPerSoul);
    expect(pinball.consumeSoulMilestones()).toBe(1);
  });
  it('clears immediately at 99,999 points and resets its score to 45,454 exactly once', () => {
    const pinball = new PinballWidget(PINBALL_SCORE_CLEAR_THRESHOLD - 500);
    pinball.addScore(500);
    expect(pinball.score).toBe(PINBALL_SCORE_AFTER_CLEAR);
    expect(pinball.consumeScoreThreshold()).toBe(true);
    expect(pinball.consumeScoreThreshold()).toBe(false);
  });
  it('charges a Heart when drained, cools down for three seconds, and buffers 400 points at zero', () => {
    const pinball = new PinballWidget();
    pinball.addScore(50);
    expect(pinball.drainBall()).toBe(true);
    expect(pinball.consumeHeartLosses()).toBe(GAME_CONFIG.pinball.drainHeartPenalty);
    expect(pinball.flip()).toBe(false);
    pinball.tick(GAME_CONFIG.pinball.drainCooldownMs - 1);
    expect(pinball.isActive).toBe(false);
    pinball.tick(1);
    expect(pinball.isActive).toBe(true);
    pinball.score = 1;
    pinball.baseDrainRatePerSecond = 1_000;
    pinball.tick(1_000);
    expect(pinball.score).toBe(GAME_CONFIG.pinball.scoreBufferAfterHeartLoss);
    expect(pinball.consumeHeartLosses()).toBe(GAME_CONFIG.pinball.zeroScoreHeartLoss);
  });

  it('freezes ball movement, cooldowns, and passive drain when disabled', () => {
    const pinball = new PinballWidget(100);
    pinball.baseDrainRatePerSecond = 100;
    expect(pinball.drainBall()).toBe(true);
    const ball = { ...pinball.ball };
    const score = pinball.score;
    const cooldown = pinball.cooldownRemainingMs;

    pinball.setEnabled(false);
    pinball.pressFlipper('left');
    pinball.tick(5_000);

    expect(pinball.ball).toEqual(ball);
    expect(pinball.score).toBe(score);
    expect(pinball.cooldownRemainingMs).toBe(cooldown);
    expect(pinball.leftFlipper).toBe(false);
    expect(pinball.drainBall()).toBe(false);
    expect(pinball.flip()).toBe(false);
  });

  it('blocks advancement for pause, zero Hearts, and bad ending phases', () => {
    expect(canPinballAdvance(true, 3, 'ACTIVE', 'ROUND_ACTIVE')).toBe(false);
    expect(canPinballAdvance(false, 0, 'ACTIVE', 'ROUND_ACTIVE')).toBe(false);
    expect(canPinballAdvance(false, 0, 'BAD_END', 'TRUE_BAD_END')).toBe(false);
    expect(canPinballAdvance(false, 2, 'ACTIVE', 'ROUND_ACTIVE')).toBe(true);
    expect(canPinballAdvance(false, 2, 'READY', 'ROUND_ACTIVE')).toBe(false);
    expect(canPinballAdvance(false, 2, 'COMPLETE', 'ROUND_ENDING')).toBe(false);
    expect(canPinballAdvance(false, 2, 'ACTIVE', 'SHOP')).toBe(false);
    expect(canPinballAdvance(false, 2, 'ACTIVE', 'ROUND_ACTIVE', true)).toBe(false); // Settings, shop overlays, and modal gates.
    expect(canPinballAdvance(false, 2, 'ACTIVE', 'GAUNTLET_ROUND')).toBe(true);
  });

  it('shares squid flipper pivots and endpoints with the collision geometry', () => {
    const left = pinballFlipperSegment('left', true);
    const right = pinballFlipperSegment('right', true);
    expect(left[0]).toBeCloseTo(.24);
    expect(left[1]).toBeCloseTo(.8);
    expect(left[2]).toBeGreaterThan(left[0]);
    expect(left[3]).toBeLessThan(left[1]);
    expect(right[0]).toBeCloseTo(.76);
    expect(right[2]).toBeLessThan(right[0]);
    expect(right[3]).toBeLessThan(right[1]);
  });

  it('binds small and large left/right flipper parts to the matching A/D swing controls', () => {
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    expect(PINBALL_PARTS.filter(part => part.flipperSide === 'left').map(part => part.flipperSize)).toEqual(['small', 'large']);
    expect(PINBALL_PARTS.filter(part => part.flipperSide === 'right').map(part => part.flipperSize)).toEqual(['small', 'large']);
    expect(PINBALL_PARTS.filter(part => part.flipperSide === 'left').every(part => part.movement?.includes('A / left'))).toBe(true);
    expect(PINBALL_PARTS.filter(part => part.flipperSide === 'right').every(part => part.movement?.includes('D / right'))).toBe(true);
    expect(app).toContain("['a', 'A'].includes(event.key)");
    expect(app).toContain("pinball.pressFlipper('left')");
    expect(app).toContain("['d', 'D'].includes(event.key)");
    expect(app).toContain("pinball.pressFlipper('right')");
    const pinball = new PinballWidget();
    pinball.ballMode = 'PLAYFIELD';
    pinball.pressFlipper('left'); pinball.pressFlipper('right'); pinball.tick(30);
    expect(pinball.leftFlipperProgress).toBeGreaterThan(0);
    expect(pinball.rightFlipperProgress).toBeGreaterThan(0);
  });

  it('raises the ball inside the separate side launcher before releasing it into play', () => {
    const pinball = new PinballWidget();
    expect(pinball.ballMode).toBe('LAUNCHER');
    expect(pinball.ball.x).toBe(PINBALL_GEOMETRY.launcherX);
    expect(pinball.ball.x).toBeGreaterThan(PINBALL_GEOMETRY.rightWall);
    pinball.tick(500);
    expect(pinball.ballMode).toBe('LAUNCHER');
    expect(pinball.ball.y).toBeLessThan(PINBALL_GEOMETRY.launcherStartY);
    pinball.tick(500);
    expect(pinball.ballMode).toBe('PLAYFIELD');
    expect(pinball.ball.x).toBeLessThan(PINBALL_GEOMETRY.rightWall);
  });

  it('uses compact bumpers and gives flipper launch energy only while swinging', () => {
    expect(PINBALL_BUMPERS.every(bumper => bumper.radius < .035)).toBe(true);
    expect(pinballFlipperSurfaceVelocity('left', 1, 0)).toEqual({ x: 0, y: 0 });
    expect(Math.hypot(...Object.values(pinballFlipperSurfaceVelocity('left', .5, -4)))).toBeGreaterThan(0);
    const pinball = new PinballWidget();
    pinball.ballMode = 'PLAYFIELD';
    expect(pinball.leftFlipperProgress).toBe(0);
    pinball.pressFlipper('left');
    pinball.tick(30);
    expect(pinball.leftFlipperProgress).toBeGreaterThan(0);
    expect(pinball.leftFlipperProgress).toBeLessThan(1);
  });

  it('adds spin to the emoji ball when it strikes a bumper', () => {
    const pinball = new PinballWidget();
    pinball.ballMode = 'PLAYFIELD';
    pinball.ball = { x: PINBALL_BUMPERS[0].x, y: PINBALL_BUMPERS[0].y + .037, vx: .1, vy: -.2, radius: .021, angle: 0, spin: 0 };
    pinball.tick(32);
    expect(pinball.ball.spin).not.toBe(0);
    expect(pinball.ball.angle).not.toBe(0);
  });

  it('routes a Floor 2 bottom drain to the top of Floor 1 without a Heart loss', () => {
    const board = new PinballBoard(); board.unlockSecondFloor();
    const pinball = new PinballWidget(0, board);
    pinball.floor = 2;
    pinball.ballMode = 'PLAYFIELD';
    pinball.ball = { x: .4, y: PINBALL_GEOMETRY.drainY - .001, vx: .2, vy: .5, ax: .03, ay: .2, radius: .021, angle: 0, spin: 0 };
    pinball.tick(3);
    expect(pinball.floor).toBe(1);
    expect(pinball.ball).toMatchObject({ x: expect.closeTo(.4006, 4), y: expect.closeTo(PINBALL_GEOMETRY.topWall + .025, 4), vx: expect.closeTo(.20009, 4), vy: expect.closeTo(.5006, 4), ax: .03, ay: .2 });
    expect(pinball.consumeHeartLosses()).toBe(0);
  });

  it('launches from the Floor 2 bottom hole when Floor 1 ceiling is touched', () => {
    const board = new PinballBoard(); board.unlockSecondFloor();
    const pinball = new PinballWidget(0, board);
    pinball.ballMode = 'PLAYFIELD';
    pinball.ball = { x: .4, y: PINBALL_GEOMETRY.topWall + .021 + .001, vx: .2, vy: -1.2, ax: .03, ay: 0, radius: .021, angle: 0, spin: 0 };
    pinball.tick(3);
    expect(pinball.floor).toBe(2);
    expect(pinball.ball).toMatchObject({ x: expect.closeTo(.4006, 4), y: expect.closeTo(.985, 4), vx: expect.closeTo(.20009, 4), vy: -1.2, ax: .03, ay: 0 });

    const gentleBoard = new PinballBoard(); gentleBoard.unlockSecondFloor();
    const gentle = new PinballWidget(0, gentleBoard);
    gentle.ballMode = 'PLAYFIELD';
    gentle.ball = { x: .6, y: PINBALL_GEOMETRY.topWall + .021 + .0005, vx: 0, vy: -.3, ax: -.02, ay: .1, radius: .021, angle: 0, spin: 0 };
    gentle.tick(3);
    expect(gentle.floor).toBe(2);
    expect(gentle.ball).toMatchObject({ x: expect.closeTo(.6, 4), y: expect.closeTo(.985, 4), vx: expect.closeTo(0, 3), vy: -0.9, ax: -.02, ay: .1 });
    expect(gentle.ball.y).toBeLessThan(PINBALL_GEOMETRY.drainY);

    const slow = new PinballWidget(0, new PinballBoard());
    slow.ballMode = 'PLAYFIELD';
    slow.ball = { x: .4, y: PINBALL_GEOMETRY.topWall + .021 + .001, vx: 0, vy: -.8, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
    slow.tick(3);
    expect(slow.floor).toBe(1);
  });

  it('starts each ritual on Floor 1 without resetting saved floor layouts', () => {
    const board = new PinballBoard(); board.unlockSecondFloor();
    const savedPart = board.floors[2].find(part => !part.placed)!;
    board.addAttachmentPoint(.72, .42, 2);
    expect(board.place(savedPart.id, 2, .72, .42)).toBe(true);
    const pinball = new PinballWidget(0, board);
    pinball.floor = 2;
    pinball.beginRound();
    expect(pinball.floor).toBe(1);
    expect(pinball.ballMode).toBe('LAUNCHER');
    expect(pinball.board.floors[2]).toContainEqual(expect.objectContaining({ id: savedPart.id, placed: true, x: .72, y: .42 }));
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('pinball?.beginRound()');
  });

  it('rescues balls outside either wall or below the yellow guide rails to center x, preserving y', () => {
    expect(pinballNeedsCenterRescue(PINBALL_GEOMETRY.leftWall - .001, .4)).toBe(true);
    expect(pinballNeedsCenterRescue(PINBALL_GEOMETRY.rightWall + .001, .4)).toBe(true);
    expect(pinballNeedsCenterRescue(.12, .7)).toBe(true);
    expect(pinballNeedsCenterRescue(.49, .7)).toBe(false);

    for (const x of [PINBALL_GEOMETRY.leftWall - .001, PINBALL_GEOMETRY.rightWall + .001, .12]) {
      const pinball = new PinballWidget();
      pinball.ballMode = 'PLAYFIELD';
      pinball.ball = { x, y: x === .12 ? .7 : .3, vx: 0, vy: 0, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
      const y = pinball.ball.y;
      pinball.tick(3);
      expect(pinball.ball.x).toBe(PINBALL_GEOMETRY.playfieldCenterX);
      expect(pinball.ball.y).toBe(y);
    }
  });

  it('boosts pass-through Speed Kick along current travel and redirects through rotated rails', () => {
    const speedBoard = new PinballBoard(), speedPart = speedBoard.addPart('SPEED_KICK');
    expect(speedBoard.place(speedPart.id, 1, .78, .4)).toBe(true);
    const speedGame = new PinballWidget(0, speedBoard);
    speedGame.ballMode = 'PLAYFIELD';
    speedGame.ball = { x: .80, y: .4, vx: -.4, vy: 0, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
    speedGame.tick(3);
    expect(speedGame.ball.x).toBeLessThan(.80);
    expect(speedGame.ball.vx).toBeLessThan(-.4);
    expect(speedGame.ball.vy).toBeCloseTo(0);

    const railBoard = new PinballBoard(), rail = railBoard.addPart('BOOST_RAIL');
    expect(railBoard.place(rail.id, 1, .78, .4)).toBe(true);
    const placedRail = railBoard.floors[1].find(part => part.id === rail.id)!;
    placedRail.rotationDeg = 90;
    const railGame = new PinballWidget(0, railBoard);
    railGame.ballMode = 'PLAYFIELD';
    railGame.ball = { x: .78, y: .4, vx: -.2, vy: 0, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
    railGame.tick(3);
    expect(railGame.ball.x).toBeCloseTo(.78);
    expect(railGame.ball.vx).toBeCloseTo(0);
    expect(railGame.ball.vy).toBeGreaterThan(.2);
    expect(Math.hypot(railGame.ball.vx * 1.5, railGame.ball.vy)).toBeCloseTo(.48, 1);
  });

  it('runs the added Blight hazards as drain, negative bumper and pass-through speed reduction', () => {
    const drainBoard = new PinballBoard(), drainHole = drainBoard.addPart('DRAIN_HOLE');
    expect(drainBoard.place(drainHole.id, 1, .78, .4)).toBe(true);
    const drainGame = new PinballWidget(500, drainBoard);
    drainGame.ballMode = 'PLAYFIELD';
    drainGame.ball = { x: .78, y: .4, vx: 0, vy: 0, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
    drainGame.tick(3);
    expect(drainGame.score).toBe(100);
    expect(drainGame.consumeHeartLosses()).toBe(1);

    const bumperBoard = new PinballBoard(), cursedBumper = bumperBoard.addPart('NEGATIVE_BUMPER');
    expect(bumperBoard.place(cursedBumper.id, 1, .78, .4)).toBe(true);
    const bumperGame = new PinballWidget(1_000, bumperBoard);
    bumperGame.ballMode = 'PLAYFIELD';
    bumperGame.ball = { x: .78, y: .437, vx: .1, vy: -.2, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
    bumperGame.tick(3);
    expect(bumperGame.score).toBe(650);

    const damperBoard = new PinballBoard(), damper = damperBoard.addPart('SPEED_DAMPER');
    expect(damperBoard.place(damper.id, 1, .78, .4)).toBe(true);
    const damperGame = new PinballWidget(500, damperBoard);
    damperGame.ballMode = 'PLAYFIELD';
    damperGame.ball = { x: .78, y: .4, vx: .4, vy: 0, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
    damperGame.tick(3);
    expect(damperGame.score).toBe(400);
    expect(damperGame.ball.vx).toBeCloseTo(.22);
    expect(damperGame.ball.x).toBeGreaterThan(.78);
  });

  it('keeps solid hazard collisions active and detects a fast pass-through crossing', () => {
    for (const type of ['DRAIN', 'POINT_REDUCER', 'TWO_WAY_PISTON'] as const) {
      const board = new PinballBoard(), part = board.addPart(type);
      expect(board.place(part.id, 1, .78, .4)).toBe(true);
      const pinball = new PinballWidget(0, board);
      pinball.ballMode = 'PLAYFIELD';
      pinball.ball = { x: .78 + .045 / 1.5, y: .4, vx: -.4, vy: 0, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
      pinball.tick(3);
      expect(pinball.ball.x, `${type} should resolve solid contact`).toBeGreaterThan(.78);
    }

    const board = new PinballBoard(), gate = board.addPart('PASS_THROUGH');
    expect(board.place(gate.id, 1, .78, .4)).toBe(true);
    board.unlockSecondFloor();
    const pinball = new PinballWidget(0, board);
    pinball.ballMode = 'PLAYFIELD';
    pinball.ball = { x: .72, y: .4, vx: 20, vy: 0, ax: 0, ay: 0, radius: .021, angle: 0, spin: 0 };
    pinball.tick(3);
    expect(pinball.score).toBe(250);
    expect(pinball.floor).toBe(2);
  });

  it('provides readable effect descriptions for every Pinball part and routes hover previews to Scanner 1', () => {
    expect(PINBALL_PARTS.every(part => part.description.trim().length > 20)).toBe(true);
    const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');
    const scanner = readFileSync(new URL('../ui/BottomScanner.tsx', import.meta.url), 'utf8');
    expect(app).toContain('const previewPinballPart = (part: PinballPartSpec & Partial<Pick<PinballPart');
    expect(app).toContain('onMouseEnter={() => previewPinballPart(part)}');
    expect(app).toContain('title={part.description}');
    expect(scanner).toContain('{modifierPreview && <div class="scanner-modifier-description"');
  });
});
