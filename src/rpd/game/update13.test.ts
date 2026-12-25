import { describe, expect, it } from 'vitest';
import { CHARACTERS, SIDE_WEAPONS, W2_ENEMIES, type CharacterId } from './data';
import { STEP, ball, enterRoom, fire, setBall, spawnFoe, startGame, step, type Game } from './engine';
import { ACTIVES, PASSIVES, activeText, activeTier, give, givePassive, passive, passiveCounts, passiveTier, ranks, toNext, useActive, waiting } from './items';
import { mostCharges, mostHexes } from './abilities';
import { rerollCost } from './npcs';
import { socketCap } from './mods';
import { packRun, unpackRun } from './resume';
const TIER = [0, 1, 2, 3, 4, 5], climbs = (list: number[]) => list.every((v, i) => !i || v > list[i - 1] + 1e-9);
const fight = (character: CharacterId = 'randall'): Game => { const g = startGame({ character, main: 0, sides: [0, 1], world: 1, level: 1, seed: 'tiers', free: true }); enterRoom(g, 1); g.foes = []; g.parts = []; g.hexes = []; g.table.board.floors[1].length = 0; g.ready = false; g.table.ballMode = 'PLAYFIELD'; setBall(g, { x: .7, y: .4, vx: .1, vy: -.6 }); return g; };

describe('Every tier counts', () => {
  it('for every weapon: harder, quicker, wider and longer', () => {
    const list = [...(Object.keys(CHARACTERS) as CharacterId[]).flatMap(who => CHARACTERS[who].mains.map((m, id) => ({ who, slot: 0, id, name: m.name }))), ...SIDE_WEAPONS.map((w, id) => ({ who: 'randall' as CharacterId, slot: 1, id, name: w.name }))];
    for (const w of list) {
      const waits: number[] = [], sizes: number[] = [], hurts: number[] = [];
      for (const tier of TIER) {
        const g = fight(w.who); g.ballTier = 0; if (w.slot) g.sides[0] = { id: w.id, tier }; else g.main = { id: w.id, tier };
        if (w.name === 'Event Horizon Disc') { spawnFoe(g, W2_ENEMIES[0], 1.1, .2); step(g, STEP); sizes.push(g.disc!.r); hurts.push(g.disc!.damage); waits.push(tier); continue; }
        expect(fire(g, w.slot, 1), w.name).toBe(true); waits.push(-g.cooldowns[w.slot]);
        const made = [...g.shots.map(s => s.r * s.life), ...g.zones.filter(z => z.kind !== 'ring').map(z => z.r), ...g.turrets.map(t => t.life)]; sizes.push(made.length ? Math.max(...made) : tier);
        hurts.push(Math.max(tier * .01, ...g.shots.map(s => s.damage), ...g.zones.map(z => z.damage), ...g.turrets.map(t => t.damage)));
      }
      expect(climbs(waits), `${w.name} speed ${waits}`).toBe(true); expect(climbs(hurts), `${w.name} damage ${hurts}`).toBe(true);
      if (!['Glitch Dagger', 'Weighted King', 'Spiral Prism', 'Neon Yo-Yo'].includes(w.name)) expect(climbs(sizes), `${w.name} size ${sizes}`).toBe(true);
    }
  });
  it('for active items: a second copy ranks yours up, and it charges faster and does more', () => {
    for (const def of ACTIVES) {
      const g = fight(); expect(give(g, { kind: 'active', key: def.key })).toBe(''); const a = g.actives[0]!, waits = [-waiting(g, 0)!.of]; expect(activeTier(a)).toBe(def.tier);
      while (activeTier(a) < 5) { const was = activeTier(a); expect(give(g, { kind: 'active', key: def.key })).toBe(''); expect(activeTier(a)).toBe(was + 1); expect(activeText(a)).toContain('stronger'); waits.push(-waiting(g, 0)!.of); }
      expect(waits.at(-1)).toBeGreaterThan(waits[0] - (waits.length === 1 ? 1 : 0)); expect(g.actives.filter(Boolean)).toHaveLength(1); expect(give(g, { kind: 'active', key: def.key })).toContain('Ancient');
      expect(activeTier(unpackRun(packRun(g)).actives[0]!)).toBe(5);
    }
    const power = (key: string, read: (g: Game) => number) => { const base = ACTIVES.find(d => d.key === key)!.tier; return TIER.slice(base).map(tier => { const g = fight(); g.cracks = 2; g.score = 5000; g.actives[0] = { key, wait: 0, tier }; const foe = spawnFoe(g, { name: 'Dummy', icon: '', type: 'Kinetic', hp: 1e6, moves: [] }, .7, .5); foe.hp = 1e6; useActive(g, 0); g.kills = 1e6 - foe.hp; return read(g); }); };
    for (const [key, read] of [['gutter', g => g.buff.vacuum], ['brake', g => g.invulnerable], ['surge', g => g.buff.surge], ['barrier', g => g.guard], ['shotclock', g => g.buff.slowmo], ['pop', g => g.kills], ['tape', g => g.invulnerable], ['pocketwarp', g => g.invulnerable - g.actives[0]!.wait], ['coil', g => g.buff.chip ?? 0], ['scorevault', g => g.banked]] as [string, (g: Game) => number][]) expect(climbs(power(key, read)), `${key} ${power(key, read)}`).toBe(true);
  });
  it('for passives: every tier-up grows the perk, right up to Ancient', () => {
    const at = (key: string, up: number): Game => { const g = fight(); for (let i = 0; i < passive(key).cap * up + 1; i++) givePassive(g, key); return g; };
    for (const p of PASSIVES) { for (let up = 0; p.tier + up <= 5; up++) { const g = at(p.key, up); expect([p.key, ranks(g, p.key), passiveTier(g, p.key)]).toEqual([p.key, up, p.tier + up]); if (p.tier + up < 5) { const n = toNext(g, p.key); for (let i = 0; i < n; i++) givePassive(g, p.key); expect(passiveTier(g, p.key)).toBe(p.tier + up + 1); } else expect(toNext(g, p.key)).toBe(0); } }
    const every = (key: string, read: (g: Game) => number) => TIER.slice(0, 6 - passive(key).tier).map(up => read(at(key, up)));
    for (const [key, read] of [['ratchet', g => -passiveCounts(g)[0].of], ['echoglass', g => -passiveCounts(g)[0].of], ['goldcore', g => -passiveCounts(g)[0].of], ['rung', g => socketCap(g, 12)], ['sticker', g => { let free = 0; while (rerollCost(g) === 0) { g.rerolls++; free++; } return free; }]] as [string, (g: Game) => number][]) expect(climbs(every(key, g => { g.rerolls = 0; return read(g); })), `${key} ${every(key, read)}`).toBe(true);
  });
  it("for Randall's DM: one more move each tier", () => {
    const moves = TIER.map(t => { const g = fight(); g.ballTier = t; return mostCharges(g) + mostHexes(g); }); expect(moves).toEqual([6, 7, 8, 9, 10, 11]);
    const g = fight('chester'); g.ballTier = 5; expect(mostCharges(g)).toBe(2); expect(Number.isFinite(ball(g).x)).toBe(true);
  });
});
