import { describe, expect, it } from 'vitest';
import { DraftManager } from './DraftManager';
import { SoulWallet } from '../core/SoulWallet';

const open = (souls: number, seed: string) => { const wallet = new SoulWallet(souls); const shop = new DraftManager(seed, wallet); shop.configureDraft(3, false, { cult: 'LILITH' }); shop.setForcedHazardPicks(1); return { wallet, shop }; };
const shown = (shop: DraftManager) => ({ boons: shop.offeredBoons.map(item => item.id), prices: shop.offeredBoons.map((_, slot) => shop.boonPriceAt(slot)), slots: shop.offeredBoons.map((_, slot) => shop.boonOfferAt(slot)?.id ?? null), blights: shop.offeredHazards.map(item => item.id), owed: shop.hazardsRemainingToTake, reroll: shop.boonRerollCost, frozen: shop.offeredBoons.map((_, slot) => shop.isBoonSlotFrozen(slot)) });
const comeBack = (shop: DraftManager, souls: number) => {
  const saved = JSON.parse(JSON.stringify(shop.saveShop(true))), next = open(souls, 'another-seed'), owned = shop.permanent();
  next.shop.restoreInventory({ boons: owned.boons, hazards: owned.blights }); next.shop.configureDraft(3, false, { cult: 'LILITH' }); next.shop.setForcedHazardPicks(1);
  return { ...next, loaded: next.shop.loadShop(saved) };
};

describe('a shop saved and reopened', () => {
  it('is the shop you left: bought slots empty, the Blight taken, the reroll price up, the freeze kept', () => {
    for (let n = 0; n < 40; n += 1) {
      const { shop, wallet } = open(500, `shop-${n}`);
      shop.rerollBoons(); shop.toggleBoonSlotFreeze(1); shop.draftBoonSlot(0);
      if (n % 2) shop.buyHazard(shop.offeredHazards[0]!.id);
      const back = comeBack(shop, wallet.balance);
      expect(back.loaded).toBe(true);
      expect(shown(back.shop)).toEqual(shown(shop));
      expect(back.shop.permanent()).toEqual(shop.permanent());
      expect(back.wallet.balance).toBe(wallet.balance);
    }
  });
  it('hands unused discounts on once, not twice', () => {
    const { shop } = open(50, 'discount'); shop.applyEventPerks({ half: 1 });
    expect(shop.saveShop(true).perks.half).toBeTruthy();
    expect(shop.saveShop(true, true).perks.half).toBeUndefined();
  });
  it('leaves the fresh shop alone when the save is missing or damaged', () => {
    const { shop } = open(50, 'fresh'), before = shown(shop);
    for (const bad of [null, {}, { ...shop.saveShop(true), boons: ['NOT_A_BOON'] }, { ...shop.saveShop(true), picksLeft: -3 }]) expect(shop.loadShop(bad)).toBe(false);
    expect(shown(shop)).toEqual(before);
  });
});
