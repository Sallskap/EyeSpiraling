import { describe, expect, it } from 'vitest';
import { STEP, fire, pressLaunch, slotDef, step } from './engine';
import { useActive, useConsumable } from './items';
import { ENTRIES, carried, entryById, practiceTick, startPractice } from './practice';
describe('practice rooms', () => {
  it('has a room for every weapon, ball and item, with something to say', () => { expect(new Set(ENTRIES.map(e => e.id)).size).toBe(ENTRIES.length); for (const e of ENTRIES) { expect(e.text, e.id).toBeTruthy(); expect(entryById(e.id)).toBe(e); } });
  it('can be finished with everything, and never ends the room', () => {
    const stuck: string[] = [];
    for (const e of ENTRIES) {
      let ok = false;
      for (let seed = 0; seed < 3 && !ok; seed++) {
        const { g, p } = startPractice(e, `${e.id}-${seed}`); expect(carried(g), e.id).toContain(e.id);
        for (let t = 0, n = 0; t < 120 && !p.over; t += STEP, n++) {
          if (g.dialog) g.dialog = undefined;
          if (g.ready && n % 40 === 0) pressLaunch(g);
          if (n % 30 === 0) { g.table.pressFlipper('left'); g.table.pressFlipper('right'); } if (n % 30 === 12) { g.table.releaseFlipper('left'); g.table.releaseFlipper('right'); }
          const slot = e.kind === 'side' ? 1 : 0, trigger = slotDef(g, slot)?.trigger;
          if (n % 25 === 0 && !g.ready) { if ((e.kind === 'main' || e.kind === 'side') && ['click', 'e', 'q', 'f', 'qe', 'space'].includes(trigger!)) fire(g, slot); if (e.kind === 'active') useActive(g, 0); if (e.kind === 'consumable') useConsumable(g, e.key!); }
          step(g, STEP); if (!practiceTick(g, p, STEP)) { if (!p.over) stuck.push(`${e.id} left early`); break; } if (g.phase !== 'fight' || g.hearts < 2) stuck.push(`${e.id} broke the room`);
        }
        ok = p.over;
      }
      if (!ok) stuck.push(e.id);
    }
    expect([...new Set(stuck)]).toEqual([]);
  }, 180_000);
});
