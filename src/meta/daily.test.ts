import { describe, expect, it } from 'vitest';
import { DAILY_BLIGHTS, DAILY_BOONS, dailyKit, dailyLabel, dailyOf, dateKeyOf } from './daily';
import { PATRONS } from './progress';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { DraftManager } from '../modifiers/DraftManager';
import { SoulWallet } from '../core/SoulWallet';
const days = Array.from({ length: 366 }, (_, index) => dateKeyOf(new Date(2026, 11, 25 + index)));
describe('Daily Runs', () => {
  it('gives everyone the same run on the same date, and another the next day', () => { expect(dailyOf('2026-12-25')).toEqual(dailyOf('2026-12-25')); expect(dailyOf('2026-12-25')).not.toEqual(dailyOf('2026-12-26')); expect(dailyLabel('2026-12-05')).toBe('Dec 5, 2026'); });
  it('hands over a full set every round, all year, within every stack limit', () => {
    for (const day of days) {
      const daily = dailyOf(day); expect(daily.rounds.map(round => round.boons.length), day).toEqual([...DAILY_BOONS]); expect(daily.rounds.map(round => round.blights.length), day).toEqual([...DAILY_BLIGHTS]);
      const kit = dailyKit(daily, 6);
      for (const id of new Set(kit.boons)) expect(kit.boons.filter(other => other === id).length, id).toBeLessThanOrEqual(MODIFIER_REGISTRY.getBoon(id)!.stackLimit);
      for (const id of new Set(kit.hazards)) expect(kit.hazards.filter(other => other === id).length, id).toBeLessThanOrEqual(MODIFIER_REGISTRY.getHazard(id)!.stackLimit);
      if (kit.hazards.some(id => id.startsWith('POOL_') || id === 'EIGHT_BALL_BLIGHT')) expect(kit.hazards, day).toContain('PAUL_S_FAVORITE_GAME');
      if ([...kit.hazards, ...kit.boons].some(id => id.startsWith('MINA_'))) expect(kit.hazards, day).toContain('MINA_S_FAVORITE_GAME');
      if (kit.hazards.some(id => id.startsWith('CHESTER_') || id === 'OPPONENT_WHITE_BLIGHT')) expect(kit.hazards, day).toContain('CHESTER_S_FAVORITE_GAME');
      const shop = new DraftManager(day, new SoulWallet(0)); shop.restoreInventory(kit); shop.restoreInventory(kit); expect([shop.permanent().boons.length, shop.permanent().blights.length]).toEqual([10, 11]);
    }
  });
  it('shows all six patrons every six days', () => { const first = days.findIndex(day => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000) % 6 === 0); expect(days.slice(first, first + 6).map(day => dailyOf(day).cult).sort()).toEqual([...PATRONS].sort()); });
});
