import { describe, expect, it } from 'vitest';
import { STEP, chooseReward, enterRoom, startGame, step, type Game } from './engine';
import { CONSUMABLES, TAB_STACK, give, stash } from './items';
import { collect } from './drops';
import { offer, pick, sells, walkAway } from './npcs';
import { packRun, unpackRun } from './resume';

const full = (): Game => { const g = startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1, seed: 'bag', free: false }); g.tab = []; CONSUMABLES.slice(0, 8).forEach(c => stash(g, c.key)); return g; };
const extra = CONSUMABLES[10], keys = (g: Game) => g.tab.map(s => s.key);
const tick = (g: Game) => step(g, STEP);

describe('a full Invocation Tab', () => {
  it('asks what to throw away when you pick one up, and swaps it in', () => {
    const g = full(), out = g.tab[2].key; collect(g, { kind: 'consumable', key: extra.key }); expect(g.dialog).toBeUndefined(); tick(g);
    expect(g.dialog?.options).toHaveLength(8); pick(g, g.dialog!.options[2]);
    expect(keys(g)).toContain(extra.key); expect(keys(g)).not.toContain(out); expect(g.tab).toHaveLength(8); expect(g.dialog).toBeUndefined(); tick(g); expect(g.dialog).toBeUndefined();
  });
  it('pays a little when you keep what you have, and asks about each one in turn', () => {
    const g = full(), had = keys(g), souls = g.souls; give(g, { kind: 'consumable', key: extra.key }); give(g, { kind: 'consumable', key: CONSUMABLES[11].key }); tick(g);
    walkAway(g); expect(g.souls).toBeGreaterThan(souls); tick(g); expect(g.dialog).toBeDefined(); walkAway(g); tick(g); expect(g.dialog).toBeUndefined(); expect(keys(g)).toEqual(had);
  });
  it('takes no Souls in a shop until there is room, and nothing if you back out', () => {
    const g = full(); g.souls = 50; const ware = { icon: '', name: extra.name, text: '', price: 20, tier: 1, x: 0, y: 0, at: 0, ...sells({ kind: 'loot', loot: { kind: 'consumable', key: extra.key } }) }; g.wares = [ware];
    offer(g, ware); pick(g, g.dialog!.options[0]); expect(g.dialog?.who).toContain('full'); expect(g.souls).toBe(50); walkAway(g); expect([g.souls, g.wares.length]).toEqual([50, 1]);
    offer(g, ware); pick(g, g.dialog!.options[0]); pick(g, g.dialog!.options[0]); expect([g.souls, g.wares.length]).toEqual([30, 0]); expect(keys(g)).toContain(extra.key); expect(g.dialog).toBeUndefined();
  });
  it('lets you go back to the other rewards', () => {
    const g = full(); enterRoom(g, 1); g.phase = 'reward'; g.picks = 1; const reward = { kind: 'loot' as const, loot: { kind: 'consumable' as const, key: extra.key } }; g.rewards = [reward];
    chooseReward(g, reward); walkAway(g); expect([g.phase, g.rewards.length]).toEqual(['reward', 1]);
    chooseReward(g, reward); pick(g, g.dialog!.options[0]); expect(g.phase).toBe('doors'); expect(keys(g)).toContain(extra.key);
  });
  it('never asks when it merges, when a stack is full, or when unused parts tidy themselves up', () => {
    const g = full(), first = g.tab[0]; expect(give(g, { kind: 'consumable', key: first.key })).toBe(''); expect(first.n).toBe(2);
    first.n = TAB_STACK; expect(give(g, { kind: 'consumable', key: first.key })).toContain('already hold'); g.supply = { bumper: 2 }; enterRoom(g, 1); tick(g); expect(g.dialog).toBeUndefined();
  });
  it('still asks after saving and coming back', () => { const g = full(); give(g, { kind: 'consumable', key: extra.key }); const back = unpackRun(packRun(g)); tick(back); expect(back.dialog?.who).toContain('full'); });
});
