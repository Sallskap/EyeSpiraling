import { describe, expect, it } from 'vitest';
import { SeededRng } from '../core/Rng';
import { PINBALL_PARTS, type PinballPartType } from '../data/pinballParts';
import { PINBALL_GEOMETRY, PinballWidget } from '../minigames/PinballWidget';
import { PinballBoard, type PinballPart } from './PinballBoard';
import { isExtraPart, partHeading, secondSocket } from './PinballExtraParts';

/** A bare table: sockets only where the test puts them. */
function table(...parts: [PinballPartType, number, number, number?][]): { t: PinballWidget; p: PinballPart[] } {
  const board = new PinballBoard();
  board.floors[1].length = 0; board.attachmentPoints.length = 0;
  const p = parts.map(([type, x, y, deg]) => {
    const socket = board.attachmentPoints.find(s => s.x === x && s.y === y) ?? board.addAttachmentPoint(x, y)!;
    const part = board.addPart(type);
    if (deg) { part.rotationDeg = deg; part.rotation = deg; }
    expect(board.place(part.id, 1, socket.x, socket.y)).toBe(true);
    return board.floors[1].find(q => q.id === part.id)!;
  });
  const t = new PinballWidget(0, board, new SeededRng('extra'));
  t.ballMode = 'PLAYFIELD';
  return { t, p };
}
const throwBall = (t: PinballWidget, x: number, y: number, vx: number, vy: number) => Object.assign(t.ball, { x, y, vx, vy, spin: 0, ax: 0, ay: 1.05 });
const run = (t: PinballWidget, ms: number, stop?: () => boolean) => { for (let i = 0; i < ms / 8 && !stop?.(); i++) t.tick(8); };

describe('Parts shared with Randall\'s Pinball Dungeons', () => {
  it('adds 15 Charms and 17 Hexes, and leaves the crack parts out', () => {
    const extra = PINBALL_PARTS.filter(part => isExtraPart(part.type));
    expect([extra.filter(p => p.kind === 'BOON').length, extra.filter(p => p.kind === 'BLIGHT').length]).toEqual([15, 17]);
    expect(PINBALL_PARTS.some(p => /repair|spike|fence/i.test(p.label))).toBe(false);
  });
  it('stretches a two-socket part to the nearest socket it points at', () => {
    const { t, p } = table(['LASER_TRIPWIRE', .3, .3]);
    const right = t.board.addAttachmentPoint(.6, .3)!, below = t.board.addAttachmentPoint(.3, .5)!; t.board.addAttachmentPoint(.8, .3);
    expect(secondSocket(p[0]!, t.board.attachmentPoints)?.id).toBe(right.id);
    t.board.setRotationDeg(p[0]!.id, 90);
    expect(secondSocket(p[0]!, t.board.attachmentPoints)?.id).toBe(below.id);
  });
  it('charges and pays on every wire crossing', () => {
    for (const [type, points] of [['LASER_TRIPWIRE', 150], ['DEBT_WIRE', -200], ['TOLL_GATE', -300]] as const) {
      const { t } = table([type, .4, .3]); t.board.addAttachmentPoint(.6, .3); t.score = 1000;
      throwBall(t, type === 'TOLL_GATE' ? .4 : .5, .22, 0, .4); run(t, 300);
      expect(t.score - 1000).toBe(points);
    }
  });
  it('holds the ball for 10 seconds, locks catches, and fires early on a click', () => {
    const { t, p } = table(['MAGNETIC_CATCH', .5, .4, 270], ['BUMPER', .3, .3]);
    throwBall(t, .5, .33, 0, .3); run(t, 1000, () => t.ballCaught);
    expect(t.ballCaught).toBe(true);
    expect(t.board.transform(p[0]!.id, 'rotate')).toBe(false);
    expect(t.board.pickupPlacedPart(p[0]!.id)).toBeNull();
    expect(t.board.moveAttachmentPoint(p[0]!.attachmentPointId!, .6, .6)).toBe(false);
    expect(t.board.pickupPlacedPart(p[1]!.id)).not.toBeNull();
    run(t, 9000); expect(t.ballCaught).toBe(true); expect(t.stuckTeleportCount).toBe(0);
    expect(t.releaseCatch()).toBe(true);
    expect(t.ball.vy).toBeLessThan(-1); expect(Math.abs(t.ball.vx)).toBeLessThan(.01);
    expect(t.board.transform(p[0]!.id, 'rotate')).toBe(true);
    t.extras.time += 1.3; throwBall(t, .5, .33, 0, .3); run(t, 3000, () => t.ballCaught); expect(t.ballCaught).toBe(true);
    let held = 0; while (t.ballCaught && held < 20_000) { t.tick(10); held += 10; }
    expect(held).toBeGreaterThan(9900); expect(held).toBeLessThan(10_100);
  });
  it('lets a Pocket saver cover a hole twice, then breaks until the next round', () => {
    const { t, p } = table(['DRAIN_HOLE', .5, .4], ['POCKET_SAVER', .5, .4]);
    for (let hit = 0; hit < 2; hit++) { throwBall(t, .5, .3, 0, .4); run(t, 400); expect(t.isActive).toBe(true); }
    expect(t.extras.broken(p[1]!)).toBe(true);
    throwBall(t, .5, .3, 0, .4); run(t, 1200, () => !t.isActive); expect(t.isActive).toBe(false);
    t.beginRound(); expect(t.extras.broken(p[1]!)).toBe(false);
  });
  it('wears a Decay bumper down and lets it recover', () => {
    const { t, p } = table(['DECAY_BUMPER', .5, .4]); t.score = 5000;
    const paid = [];
    for (let hit = 0; hit < 7; hit++) { const before = t.score; throwBall(t, .5, .32, 0, .5); run(t, 200); paid.push(t.score - before); }
    expect(paid).toEqual([500, 300, 100, -100, -300, -500, -500]);
    throwBall(t, .2, .2, 0, 0); t.extras.of(p[0]!.id).t = t.extras.time - 9.9; run(t, 200);
    expect(t.extras.decayValue(p[0]!)).toBe(500);
  });
  it('doubles the next 3 Charm hits after an arch, and pings linked Charms', () => {
    const arch = table(['COMBO_ARCH', .5, .3], ['BUMPER', .5, .5]);
    throwBall(arch.t, .5, .22, 0, .5); run(arch.t, 700, () => arch.t.score > 50);
    expect(arch.t.score).toBe(1050); expect(arch.t.extras.combo).toBe(2);
    const link = table(['BUMPER', .3, .4], ['BUMPER', .6, .4], ['CIRCUIT_LINK', .3, .4]);
    throwBall(link.t, .6, .3, 0, .4); run(link.t, 400, () => link.t.score > 0); expect(link.t.score).toBe(550);
  });
  it('silences Charms next to a Null zone while the ball is inside', () => {
    const { t } = table(['NULL_ZONE', .4, .4], ['BUMPER', .5, .4]);
    throwBall(t, .5, .33, 0, .4); run(t, 200); expect(t.score).toBe(0); expect(t.ball.y).toBeGreaterThan(.4);
  });
  it('holds from above once passed from below, and breaks its walls after enough hits', () => {
    const gate = table(['ONE_WAY_GATE', .5, .4]);
    throwBall(gate.t, .5, .5, 0, -.8); run(gate.t, 2500);
    expect(gate.t.ball.y).toBeLessThan(.4); expect(gate.t.score).toBeGreaterThanOrEqual(100);
    const wall = table(['FRAGILE_WALL', .5, .4]);
    for (let hit = 0; hit < 2; hit++) { throwBall(wall.t, .5, .3, 0, .4); run(wall.t, 260); wall.t.extras.time += 1; }
    expect(wall.t.extras.broken(wall.p[0]!)).toBe(true);
  });
  it('moves the ball the way each part says', () => {
    const go = (type: PinballPartType, deg: number, ms: number, vx = 0, vy = .3) => { const { t, p } = table([type, .5, .4, deg]); throwBall(t, .5, .335, vx, vy); run(t, ms); return { t, p: p[0]!, b: t.ball }; };
    expect(go('MIRROR_KICKER', 90, 200).b.vy).toBeLessThan(-.3);
    expect(go('SLINGSHOT', 0, 200).b.vy).toBeLessThan(-.3);
    expect(go('REBOUND_WALL', 0, 200).b.vy).toBeLessThan(-.4);
    expect(Math.abs(go('SPRING_FLOOR', 0, 200).b.vx)).toBeGreaterThan(.5);
    expect(Math.hypot(go('FLIPPER_JAM', 0, 64).b.vx, go('FLIPPER_JAM', 0, 64).b.vy)).toBeLessThan(.2);
    expect(go('LEAD_PAD', 0, 300).t.extras.heavy).toBeGreaterThan(1);
    const glue = go('GLUE_PATCH', 0, 500); expect(glue.b.y).toBeCloseTo(.4, 2); run(glue.t, 700); expect(glue.b.y).toBeGreaterThan(.4);
    const fan = table(['WIND_FAN', .3, .3]); throwBall(fan.t, .45, .3, 0, 0); run(fan.t, 60); expect(fan.t.ball.vx).toBeGreaterThan(.05);
    const field = table(['GRAVITY_FIELD', .5, .4, 270]); throwBall(field.t, .5, .4, 0, 0); run(field.t, 200); expect(field.t.ball.vy).toBeLessThan(-.1);
    const ghost = go('SPIRIT_GATE', 0, 200); expect(ghost.t.extras.ghosts).toHaveLength(1); ghost.t.extras.of(ghost.p.id).ready = 99; run(ghost.t, 4100); expect(ghost.t.extras.ghosts).toHaveLength(0);
    const drop = table(['DROP_TARGETS', .5, .4]); drop.t.extras.of(drop.p[0]!.id).down = [true, false, true]; throwBall(drop.t, .5, .33, 0, .4); run(drop.t, 200); expect(drop.t.score).toBe(1100);
  });
  it('carries the ball along two-socket lanes', () => {
    const pair = (type: PinballPartType) => { const q = table([type, .3, .4]); q.t.board.addAttachmentPoint(.7, .4); return q; };
    const warp = pair('MISWARP'); throwBall(warp.t, .3, .33, 0, .3); run(warp.t, 1000, () => warp.t.ball.x > .6); expect(warp.t.ball.x).toBeGreaterThan(.6);
    const vortex = pair('VORTEX_TUNNEL'); throwBall(vortex.t, .3, .33, 0, .3); run(vortex.t, 1500, () => vortex.t.ball.x > .68); expect(vortex.t.ball.x).toBeGreaterThan(.68);
    const rail = pair('TILTLESS_RAIL'); throwBall(rail.t, .32, .39, .5, 0); run(rail.t, 350); expect(Math.abs(rail.t.ball.y - .4)).toBeLessThan(.05); expect(rail.t.ball.x).toBeGreaterThan(.5);
    const net = pair('TRAMPOLINE_NET'); throwBall(net.t, .5, .3, 0, .6); run(net.t, 1500, () => net.t.ball.vy < -.8); expect(net.t.ball.vy).toBeLessThan(-.8);
    const band = pair('SLINGSHOT_BAND'); throwBall(band.t, .5, .3, 0, .4); run(band.t, 500, () => band.t.ball.vy < 0); expect(band.t.ball.vy).toBeLessThan(-.8);
    const ramp = pair('BRIDGE_RAMP'); throwBall(ramp.t, .5, .3, .1, .4); run(ramp.t, 500); expect(ramp.t.ball.y).toBeLessThan(.4);
    const tape = pair('BARRIER_TAPE'); throwBall(tape.t, .5, .3, 0, 1.4); run(tape.t, 300); expect(tape.t.extras.broken(tape.p[0]!)).toBe(true);
    const crusher = pair('CRUSHER_GATE'); while (crusher.t.extras.crusherOpen(crusher.p[0]!) > 0) crusher.t.extras.time += .05; throwBall(crusher.t, .5, .3, 0, .4); run(crusher.t, 400); expect(crusher.t.ball.y).toBeLessThan(.4);
  });
  it('throws out a ball a Gravity well has held for 4 seconds', () => {
    const { t } = table(['GRAVITY_WELL', .5, .4]); throwBall(t, .5, .4, 0, 0);
    let n = 0; while (t.stuckTeleportCount === 0 && n++ < 1200) { t.tick(8); if (Math.hypot(t.ball.x - .5, t.ball.y - .4) > .02) throwBall(t, .5, .4, 0, 0); }
    expect(t.stuckTeleportCount).toBe(1); expect(n * 8).toBeLessThan(4300);
  });
  it('clears held states when the ball is lost, and saves boards that use the new parts', () => {
    const { t, p } = table(['GLUE_PATCH', .5, .4]); throwBall(t, .5, .35, 0, .3); run(t, 300); expect(t.extras.of(p[0]!.id).armed).toBe(true);
    t.drainBall(); run(t, 60_000, () => t.isActive); expect(t.extras.of(p[0]!.id).armed).toBe(false);
    const resumed = new PinballBoard(); resumed.restore(t.board.serialize()); expect(resumed.serialize()).toEqual(t.board.serialize());
  });
  it('survives full random boards on both floors', () => {
    const rng = new SeededRng('boards'), pool = PINBALL_PARTS.filter(part => part.type !== 'ATTACHMENT_POINT');
    for (let game = 0; game < 40; game++) {
      const board = new PinballBoard();
      if (game % 2) board.unlockSecondFloor();
      for (const point of board.attachmentPoints.slice(4)) { const part = board.addPart(pool[Math.floor(rng.next() * pool.length)]!.type); board.place(part.id, 1, point.x, point.y); board.setRotationDeg(part.id, rng.next() * 360); }
      if (game % 2) for (const part of [...board.floors[2]]) { const at = board.addAttachmentPoint(.15 + rng.next() * .68, .12 + rng.next() * .55, 2)!; board.movePlacedPart(part.id, 2, at.x, at.y); }
      const t = new PinballWidget(0, board, new SeededRng(`g${game}`));
      for (let i = 0; i < 3500; i++) {
        if (i % 40 === 0) { t.pressFlipper('left'); t.pressFlipper('right'); } if (i % 40 === 20) { t.releaseFlipper('left'); t.releaseFlipper('right'); }
        t.tick(16);
        const b = t.ball;
        if (![b.x, b.y, b.vx, b.vy, t.score].every(Number.isFinite) || b.x < .05 || b.x > 1 || b.y < 0 || b.y > PINBALL_GEOMETRY.drainY + .03) throw new Error(`game ${game}, step ${i}: ${JSON.stringify(b)}`);
      }
    }
  }, 30_000);
  it('points parts where the arrow shows', () => { expect(partHeading({ rotation: 90, flipX: false, flipY: true }).y).toBeCloseTo(-1); });
});
