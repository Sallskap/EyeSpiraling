import { describe, expect, it } from 'vitest';
import { CHARACTERS, W2_ENEMIES } from './data';
import { STEP, enterRoom, fire, spawnFoe, startGame, step, type Game } from './engine';
import { COLS, abilityDown, cellCenter, mostCharges, rows } from './abilities';
import { setBall } from './core';
import { inside } from './shape';
import { near } from './mina';
import { SKILLS, skillId } from './skills';
import { packRun, unpackRun } from './resume';
const fight = (seed = 'mina', skills: Record<string, number> = {}): Game => { const g = startGame({ character: 'mina', main: 0, sides: [null, null], world: 1, level: 1, seed, free: true, skills }); enterRoom(g, 1); g.foes = []; g.parts = []; g.hexes = []; g.table.board.floors[1].length = 0; g.ready = false; g.table.ballMode = 'PLAYFIELD'; setBall(g, { x: .7, y: .4, vx: .1, vy: -.6 }); return g; };
const spot = (i: number) => cellCenter(i % COLS, Math.floor(i / COLS));
const pop = (g: Game, i: number) => { g.abilityCooldown = 0; abilityDown(g, spot(i)); };
const mines = (g: Game) => g.bubbles!.cells.flatMap((c, i) => c.mine && !c.gone ? [i] : []);
const dummy = { name: 'Dummy', icon: '', type: 'Kinetic' as const, hp: 1e6, moves: [] };

describe('Mina', () => {
  it('has an ability, three main weapons and three skills, like everyone else', () => { expect(CHARACTERS.mina.mains).toHaveLength(3); expect(SKILLS.filter(s => s.who === 'mina').map(skillId)).toEqual(['mina.charge', 'mina.ribbons', 'mina.fizz']); expect(mostCharges(fight('a', { 'mina.charge': 1 }))).toBe(4); });
  it('opens safely wherever you start, with numbers that count the mines', () => {
    for (let i = 0; i < rows() * COLS; i++) { const g = fight(`open-${i}`); if (!inside(g.shape, spot(i))) continue; pop(g, i); expect(g.bubbles!.cells[i].open).toBe(true); expect(near(g.bubbles!, i)).toBe(0); expect(mines(g).length).toBeGreaterThanOrEqual(3); expect(g.charges).toBe(2); }
  });
  it('sets a found mine off on enemies and gives the pop back', () => {
    const g = fight(); pop(g, 9); const mine = mines(g)[0], foe = spawnFoe(g, dummy, spot(mine).x, spot(mine).y), had = g.charges; foe.hp = 1e6; const next = g.bubbles!.cells.findIndex((c, i) => c.open && near(g.bubbles!, i) > 0 && Math.abs(i % COLS - mine % COLS) < 2 && Math.abs(Math.floor(i / COLS) - Math.floor(mine / COLS)) < 2), was = next >= 0 ? near(g.bubbles!, next) : 0;
    pop(g, mine); expect(foe.hp).toBeLessThan(1e6); expect(g.charges).toBe(had); if (next >= 0) expect(near(g.bubbles!, next)).toBe(was - 1);
    pop(g, mine); expect(g.charges).toBe(had);
  });
  it('sweeps the board with the last mine, refills, and starts a new field', () => { const g = fight(); pop(g, 9); g.charges = 1; const foe = spawnFoe(g, dummy, .3, .2); foe.hp = 1e6; for (const mine of mines(g)) pop(g, mine); expect(g.bubbles).toBeUndefined(); expect(g.charges).toBe(mostCharges(g)); expect(foe.hp).toBeLessThan(1e6); pop(g, 9); expect(g.bubbles).toBeDefined(); });
  it('does nothing without a charge or with the ball in the launcher, and charges come back with time', () => {
    const g = fight(); g.charges = 0; pop(g, 9); expect(g.bubbles).toBeUndefined(); g.ready = true; g.charges = 2; pop(g, 9); expect(g.bubbles).toBeUndefined(); g.ready = false; g.charges = 0;
    for (let t = 0; t < 8.2; t += STEP) { setBall(g, { x: .7, y: .3, vx: 0, vy: 0 }); step(g, STEP); } expect(g.charges).toBe(1);
  });
  it('keeps the field through a save, ties a ribbon per rank, and clears it between rooms', () => {
    const g = fight('save', { 'mina.ribbons': 2 }); pop(g, 9); const tied = g.bubbles!.cells.filter(c => c.ribbon); expect([tied.length, tied.every(c => c.mine)]).toEqual([2, true]); expect(unpackRun(packRun(g)).bubbles).toEqual(g.bubbles); enterRoom(g, 2); expect(g.bubbles).toBeUndefined();
  });
  it('hits with every weapon at every tier', () => {
    for (let main = 0; main < 3; main++) for (let tier = 0; tier < 6; tier++) {
      const g = fight(`${main}${tier}`); g.main = { id: main, tier }; setBall(g, { x: .7, y: .4, vx: 0, vy: -.6 }); const foe = spawnFoe(g, { ...W2_ENEMIES[0], moves: [], hp: 1e6 }, .7, main === 1 ? .4 : .28); foe.hp = 1e6; expect(fire(g, 0)).toBe(true);
      for (let t = 0; t < 1.6; t += STEP) { g.bullets = []; step(g, STEP); } expect(foe.hp, `${CHARACTERS.mina.mains[main].name} ${tier}`).toBeLessThan(1e6);
    }
  });
  it('counts the crowd with Glitter Flag: more around it, more damage', () => { const hit = (crowd: number) => { const g = fight('flag'); g.main = { id: 2, tier: 0 }; setBall(g, { x: .7, y: .32, vx: 0, vy: 0 }); const foe = spawnFoe(g, dummy, .7, .3); foe.hp = 1e6; for (let i = 0; i < crowd; i++) spawnFoe(g, dummy, .7 + .2 * Math.cos(i), .3 + .1 * Math.sin(i)).hp = 1e6; g.rng.next = () => .99; fire(g, 0); for (let t = 0; t < 1.2; t += STEP) { setBall(g, { x: 1.2, y: .12, vx: 0, vy: 0 }); step(g, STEP); } return 1e6 - foe.hp; }; expect(hit(4)).toBeGreaterThan(hit(0) * 1.3); });
});
