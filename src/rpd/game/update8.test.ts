import { describe, expect, it } from 'vitest';
import { STEP, live, pressLaunch, setBall, startGame, step, type Game } from './engine';
import { CHARMS, HEXES, addPart, at, buildDown, buildMove, buildUp, canTurn, fits, handleAt, isPermanent, partSpec, ringAct, ringActions, setHeading, socketsText, type Part } from './parts';
import { alias, clue, priceIn } from './clues';
import { offer, type Dialog } from './npcs';

const start = () => startGame({ character: 'randall', main: 0, sides: [0, 2], world: 1, level: 1, seed: 'u8' });
/** A live ball on an empty board with one part in the middle. */
function one(key: string, deg?: number): { g: Game; p: Part } {
  const g = start(); pressLaunch(g); for (let i = 0; i < 500 && !live(g); i++) step(g);
  g.parts = []; g.table.board.floors[1].length = 0; g.table.board.attachmentPoints.length = 0; g.wares = []; g.npcs = [];
  const s = [[.5, .35], [.7, .35], [.5, .5], [.3, .35]].map(([x, y]) => g.table.board.addAttachmentPoint(x, y)!);
  const p = addPart(g, key, partSpec(key).span === 2 ? [s[0], s[1]] : [s[0]], true);
  if (deg !== undefined) setHeading(p, deg);
  return { g, p };
}
const roll = (g: Game, seconds: number, stop: () => boolean = () => false) => { for (let t = 0; t < seconds && !stop(); t += STEP) step(g); };
const drop = (g: Game, p: Part) => setBall(g, { x: at(p).x, y: at(p).y - .08, vx: 0, vy: .5 });

describe('Parts that turn', () => {
  it('lets every part with a direction turn, and every two-socket part swing its far end', () => {
    for (const key of ['gate', 'flipper', 'kicker', 'pad', 'catch', 'arch', 'oneway', 'rebound', 'targets', 'spirit', 'spring', 'saver', 'piston', 'sweeper', 'toll', 'fragile', 'fan', 'field', 'mirror', 'glue']) expect(partSpec(key).turns, key).toBe(true);
    for (const s of [...CHARMS, ...HEXES].filter(q => q.span === 2)) expect(canTurn(one(s.key).p), s.key).toBe(true);
  });
  it('sends the ball the way the arrow points', () => {
    for (const [key, deg] of [['saver', 0], ['saver', 180], ['glue', 0], ['glue', 180]] as const) {
      const { g, p } = one(key, deg); drop(g, p); roll(g, 1.4, () => Math.abs(g.table.ball.vx) > .15);
      expect(Math.sign(g.table.ball.vx), `${key} ${deg}`).toBe(deg ? -1 : 1);
    }
  });
  it('points a fresh saver up and fresh glue down', () => { expect([one('saver').p.rot < 0, one('spirit').p.rot < 0, one('glue').p.rot > 0]).toEqual([true, true, true]); });
  it('fires the ghost along the arrow and shoves along the piston', () => {
    const s = one('spirit', 0); drop(s.g, s.p); roll(s.g, .6, () => s.g.echoes.length > 0); expect(s.g.echoes[0].vx).toBeGreaterThan(.5);
    const p = one('piston', 90); setBall(p.g, { x: at(p.p).x + .01, y: at(p.p).y - .07, vx: 0, vy: .5 }); roll(p.g, .3, () => p.g.table.ball.vy < 0); expect(p.g.table.ball.vy).toBeLessThan(-.5);
  });
  it('swings the far end of a span to another socket by dragging it', () => {
    const g = start(), free = g.table.board.attachmentPoints.filter(s => isPermanent(s) && fits(g, partSpec('laser'), s));
    const p = addPart(g, 'laser', [free[0], free[1]], true); g.build = { pick: p };
    buildDown(g, handleAt(p)); expect(g.build.drag?.turn).toBe(p);
    buildMove(g, at(free[2])); buildUp(g, at(free[2])); expect(p.socks).toEqual([free[0], free[2]]);
  });
  it('flips a vortex end for end, and hides flip where it would do nothing', () => {
    const { g, p } = one('vortex'), ends = [...p.socks]; g.ready = true; g.phase = 'fight'; g.build = { pick: p }; ringAct(g, 'flip'); expect(p.socks).toEqual(ends.reverse());
    expect(ringActions(one('saver').p)).toEqual(['remove']);
  });
  it('says how many sockets each part takes', () => { expect(['bumper', 'laser', 'circuit', 'mount'].map(k => socketsText(partSpec(k)))).toEqual(['1 socket', '2 sockets', '2 or 3 sockets', 'makes a socket']); });
});

describe('Riddles', () => {
  it('says the same thing every time, in full sentences', () => {
    const lines = new Set<string>();
    for (let i = 0; i < 200; i++) { const a = clue(`s${i}`, 'Mends 1 crack'); expect(a).toBe(clue(`s${i}`, 'Mends 1 crack')); expect(a).not.toMatch(/undefined|[{}]/); lines.add(a); }
    expect(lines.size).toBeGreaterThan(180); expect(alias('a', '+15 Souls').split(' ')).toHaveLength(2);
  });
  it('leaks words from what the thing does', () => { const said = Array.from({ length: 40 }, (_, i) => clue(`k${i}`, 'Mends 1 crack')).join(' '); expect(said).toMatch(/bandage|stitch|rib|nurse|teacup/); });
  it('keeps prices readable', () => { expect([priceIn('Thick Lacquer: 17 Souls'), priceIn('Orb: 1 max Heart'), priceIn('Spin for 24 or nothing'), priceIn('Touch it')]).toEqual(['17 Souls', '1 max Heart', '', '']); });
  it('hides what a ware is, and holds the truth ready', () => {
    const g = start(); offer(g, { x: .5, y: .3, at: 0, icon: '1F381', name: 'Thick Lacquer', text: '10% crack resist', price: 5, tier: 1, buy: () => '' });
    const d = g.dialog as Dialog; expect(`${d.who} ${d.line}`).not.toContain('Lacquer'); expect(d.secret).toEqual({ name: 'Thick Lacquer', text: 'Uncommon. 10% crack resist' });
  });
});
