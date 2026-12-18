import { describe, expect, it } from 'vitest';
import { CampaignManager } from './CampaignManager';

describe('CampaignManager', () => {
  it('opens Shop 1 before Round 1 and resumes that first shop directly', () => {
    const campaign = new CampaignManager();
    expect(campaign.start('HASTUR', 7)).toMatchObject({ round: 1, shopRound: 1, step: 'SHOP', souls: 7 });
    expect(campaign.finishShop(9)).toMatchObject({ round: 1, step: 'ROUND', souls: 9 });
    const resumed = new CampaignManager();
    expect(resumed.resumeBeforeRound('HASTUR', 1, 7)).toMatchObject({ round: 1, shopRound: 1, step: 'SHOP', souls: 7 });
    expect(resumed.finishShop(7)).toMatchObject({ round: 1, step: 'ROUND' });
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
      expect(campaign.snapshot().draftPicks).toBe([1, 2, 3, 4, 0][round - 1]);
      const next = campaign.finishShop(7 + round);
      expect(next.round).toBe(round === 5 ? 5 : round + 1);
      expect(next.step).toBe(round === 5 ? 'BOSS' : 'ROUND');
    }
    expect(campaign.finishBoss(true).step).toBe('GOOD_END');
  });
});
