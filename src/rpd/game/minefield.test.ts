import { describe, expect, it } from 'vitest';
import { STEP, loseHeart, pressLaunch, startGame, step, type Game } from './engine';
import { abilityDown } from './abilities';
import { ball, live, setBall } from './core';
import { MINES, TRIES, bubbleAt, minePay, pace, tieRibbon } from './minefield';
import { near } from './mina';
import { costsHeart, packRun, unpackRun } from './resume';
import { enterNode } from './rooms';
import type { CharacterId } from './data';
const run = (seed: string, character: CharacterId = 'mina', world = 1): Game => startGame({ character, main: 0, sides: [null, null], world: world as 1, level: 1, seed, free: false });
const play = (seed = 'field', character: CharacterId = 'mina'): Game => { const g = run(seed, character), n = g.dungeon.nodes.find(o => o.id !== g.dungeon.start && o.id !== g.dungeon.boss && o.kind !== 'hidden')!; n.kind = 'game'; n.variant = 2; enterNode(g, n.id); g.dialog = undefined; pressLaunch(g); for (let t = 0; t < 3 && !live(g); t += STEP) step(g); return g; };
/** Put the ball on one bubble for one step. */
const hit = (g: Game, i: number) => { if (g.ready) pressLaunch(g); g.table.ballMode = 'PLAYFIELD'; setBall(g, { ...bubbleAt(i), vx: 0, vy: .01 }); step(g); };
const cells = (g: Game, fits: (c: NonNullable<Game['minefield']>['cells'][number], i: number) => boolean) => g.minefield!.cells.flatMap((c, i) => !c.gone && !c.open && fits(c, i) ? [i] : []);
const fresh = (seed?: string, who?: CharacterId) => { const g = play(seed, who); if (!g.minefield!.laid) hit(g, 19); return g; };

describe('Bubble Minefield', () => {
  it('puts a Game Room on Mina’s map until they have played their own game, which always comes first', () => {
    for (let i = 0; i < 40; i++) for (const world of [1, 4, 6]) { const g = run(`map${i}`, 'mina', world), rooms = g.dungeon.nodes.filter(n => n.kind === 'game'); expect(rooms.length).toBeGreaterThan(0); enterNode(g, rooms[0].id); expect(g.goal!.kind).toBe('mines'); expect(g.hosted).toBe(true); }
  });
  it('turns up for everyone, a third of the time', () => { for (const who of ['randall', 'chester', 'paul'] as const) { const kinds = [0, 1, 2].map(variant => { const g = run('v', who), n = g.dungeon.nodes.find(o => o.kind === 'objective')!; n.kind = 'game'; n.variant = variant; enterNode(g, n.id); return g.goal!.kind; }); expect(kinds).toEqual(['pool', 'king', 'mines']); } });
  it('never hides a mine in the first bubble or beside it, wherever the ball lands', () => {
    for (let n = 0; n < 30; n++) { const g = run(`first${n}`), room = g.dungeon.nodes.find(o => o.kind === 'game')!; enterNode(g, room.id); const all = cells(g, () => true); expect(all).toHaveLength(30); hit(g, all[n]); expect(g.minefield!.cells[all[n]].open).toBe(true); expect(near(g.minefield!, all[n])).toBe(0); expect(g.minefield!.cells.filter(c => c.mine)).toHaveLength(MINES); expect(g.minefield!.tries).toBe(TRIES); }
  });
  it('pays in full for a sweep and never touches your Hearts', () => {
    const g = fresh(), hearts = g.hearts, souls = g.souls; for (let i = 0; i < 40 && g.phase === 'fight'; i++) { const next = cells(g, c => !c.mine)[0]; if (next !== undefined) hit(g, next); else step(g); }
    expect(g.phase).toBe('doors'); expect(g.minefield).toBeUndefined(); expect(g.hearts).toBe(hearts); expect(g.souls - souls).toBeGreaterThanOrEqual(40); expect(g.note).toContain('Swept clean'); expect(g.here.cleared).toBe(true);
  });
  it('gives three tries: mines and lost balls each take one, and the last ends it with part of the pay', () => {
    const g = fresh('tries'), hearts = g.hearts, cracks = g.cracks; hit(g, cells(g, c => c.mine)[0]); expect(g.minefield!.tries).toBe(2); expect(g.goal!.text).toContain('2 tries left');
    loseHeart(g, 'Drained'); expect([g.minefield!.tries, g.ready, g.phase]).toEqual([1, true, 'fight']); const pay = minePay(g); expect(pay).toBeLessThan(18); hit(g, cells(g, c => c.mine)[0]);
    expect([g.phase, g.hearts, g.cracks]).toEqual(['doors', hearts, cracks]); expect(g.note).not.toContain('Swept');
  });
  it('lets the ball through a bubble with a ribbon, and stops doing so without it', () => {
    const g = fresh('ribbon'), mine = cells(g, c => c.mine)[0]; expect(tieRibbon(g, bubbleAt(mine))).toBe(true); hit(g, mine); expect([g.minefield!.tries, g.minefield!.cells[mine].gone]).toEqual([3, false]);
    tieRibbon(g, bubbleAt(mine)); hit(g, mine); expect(g.minefield!.tries).toBe(2); expect(tieRibbon(g, { x: .7, y: .66 })).toBe(false);
  });
  it('lets Mina check a bubble with Bubble Sweep: a ribbon on a mine, a pop for the rest', () => {
    const g = fresh('check'), mine = cells(g, c => c.mine)[0]; setBall(g, { x: .7, y: .64, vx: 0, vy: 0 }); g.charges = 3; g.abilityCooldown = 0; abilityDown(g, bubbleAt(mine)); expect([g.minefield!.cells[mine].ribbon, g.charges, g.minefield!.tries]).toEqual([true, 2, 3]);
    const safe = cells(g, c => !c.mine)[0]; g.abilityCooldown = 0; abilityDown(g, bubbleAt(safe)); expect([g.minefield!.cells[safe].open, g.charges]).toEqual([true, 1]); g.abilityCooldown = 0; abilityDown(g, bubbleAt(safe)); expect(g.charges).toBe(1); expect(g.bubbles).toBeUndefined();
  });
  it('slows time for a moment after a pop, and saves without costing a Heart', () => {
    const g = fresh('save'); expect(pace(g)).toBe(.35); setBall(g, { x: .7, y: .64, vx: 0, vy: -.1 }); for (let t = 0; t < .5; t += STEP) { setBall(g, { x: .7, y: .64, vx: 0, vy: 0 }); step(g); } expect(pace(g)).toBe(1);
    expect(costsHeart(g)).toBe(false); const back = unpackRun(packRun(g)); expect(back.hearts).toBe(g.hearts); expect(back.minefield!.cells).toEqual(g.minefield!.cells); expect(back.minefield!.tries).toBe(2);
  });
  it('can be played out by the ball alone', () => {
    for (let n = 0; n < 6; n++) { const g = play(`auto${n}`, 'randall'); let up = -1; for (let t = 0; t < 240 && g.phase === 'fight'; t += STEP) { if (g.ready) pressLaunch(g); const b = ball(g); if (b.y > .74 && b.vy > 0 && t - up > .3) up = t; g.table.leftFlipper = t - up < .12 && b.x < .75; g.table.rightFlipper = t - up < .12 && b.x >= .75; step(g); } expect(g.phase, `auto${n}`).toBe('doors'); }
  }, 60_000);
});
