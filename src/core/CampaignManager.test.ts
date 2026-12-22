import { describe, expect, it } from 'vitest';
import { CampaignManager, preBossBlightPicks } from './CampaignManager';

describe('CampaignManager', () => {
  it.each(['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'BROTHERHOOD', 'NYARLATHOTEP'] as const)('gives %s fresh campaigns 10 Souls and refuses TEST routing', cult => {
    const campaign = new CampaignManager();
    expect(campaign.start(cult).souls).toBe(10);
    expect(() => campaign.start('TEST')).toThrow(/sandbox-only/);
    expect(() => campaign.resumeBeforeRound('TEST', 2, 10)).toThrow(/TEST saves/);
  });
  it('doubles a non-negative integer previous-round Blight quota for the pre-boss shop', () => {
    expect(preBossBlightPicks(0)).toBe(0);
    expect(preBossBlightPicks(3)).toBe(6);
    expect(preBossBlightPicks(4)).toBe(8);
    expect(preBossBlightPicks(-2)).toBe(0);
    expect(preBossBlightPicks(2.9)).toBe(4);
    expect(preBossBlightPicks(Number.NaN)).toBe(0);
  });
  it('opens Shop 1 before Round 1 and resumes that first shop directly', () => {
    const campaign = new CampaignManager();
    expect(campaign.start('HASTUR', 7)).toMatchObject({ round: 1, shopRound: 1, step: 'SHOP', draftPicks: 1, souls: 7 });
    expect(campaign.finishShop(9)).toMatchObject({ round: 1, step: 'ROUND', souls: 9 });
    const resumed = new CampaignManager();
    expect(resumed.resumeBeforeRound('HASTUR', 1, 7)).toMatchObject({ round: 1, shopRound: 1, step: 'SHOP', draftPicks: 1, souls: 7 });
    expect(resumed.finishShop(7)).toMatchObject({ round: 1, step: 'ROUND' });
  });
  it('counts the opening shop in the one-per-shop Pinball Blight quota progression', () => {
    const campaign = new CampaignManager();
    const openingShop = campaign.start('LILITH');
    expect(openingShop.shopRound).toBe(1);
    expect(campaign.finishShop(openingShop.souls).round).toBe(1);
    const secondShop = campaign.finishRound(openingShop.souls);
    expect(secondShop.shopRound).toBe(2);
    expect(secondShop.draftPicks).toBe(2);
    expect(secondShop.step).toBe('SHOP');
    const reloaded = new CampaignManager();
    expect(reloaded.resumeBeforeRound('LILITH', secondShop.shopRound, secondShop.souls)).toMatchObject({ shopRound: 2, draftPicks: 2 });
  });
  it('resumes in the shop immediately before a saved Round 2+ and continues into that round', () => {
    const campaign = new CampaignManager();
    expect(campaign.resumeBeforeRound('HASTUR', 3, 42)).toMatchObject({ cult: 'HASTUR', round: 2, step: 'SHOP', souls: 42 });
    expect(campaign.finishShop(42)).toMatchObject({ cult: 'HASTUR', round: 3, step: 'ROUND', souls: 42 });
  });
  it('runs five rounds through shops, preserves Souls, and ends with the cult boss', () => {
    const campaign = new CampaignManager();
    expect(campaign.start('HASTUR', 7)).toMatchObject({ round: 1, step: 'SHOP', souls: 7 });
    campaign.finishShop(7);
    for (let round = 1; round <= 5; round += 1) {
      expect(campaign.finishRound(7 + round)).toMatchObject({ round, step: 'SHOP' });
      expect(campaign.snapshot().draftPicks).toBe([2, 3, 4, 5, 10][round - 1]);
      const next = campaign.finishShop(7 + round);
      expect(next.round).toBe(round === 5 ? 5 : round + 1);
      expect(next.step).toBe(round === 5 ? 'BOSS' : 'ROUND');
    }
    expect(campaign.finishBoss(true).step).toBe('GOOD_END');
  });
});
