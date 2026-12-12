import { describe, expect, it } from 'vitest';
import { CampaignManager } from './CampaignManager';

describe('CampaignManager', () => {
  it('runs five rounds through shops, preserves Souls, and ends with the cult boss', () => {
    const campaign = new CampaignManager();
    expect(campaign.start('HASTUR', 7)).toMatchObject({ round: 1, step: 'ROUND', souls: 7 });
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
