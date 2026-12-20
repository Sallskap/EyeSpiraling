import { BOON_CATALOG, NYARLATHOTEP_HEART_RECOVERY } from './ModifierCatalog';
import type { IBoonModifier } from './ModifierHooks';

export function nyarlathotepBracketFloor(balance: number): number {
  const floors = [1, 5, 10, 50, 100, 500, 1_000, 5_000, 10_000];
  return floors.filter(floor => floor < balance).at(-1) ?? 1;
}
export function bundlePrice(unitPrice: number, count: number): number {
  return Math.max(1, Math.floor(unitPrice * count * (1 - 0.1 * (count - 1))));
}
export function modifierBasePrice(item: IBoonModifier): number {
  return item.cost ?? ({ Common: 4, Uncommon: 7, Rare: 11, Mythic: 16, Legendary: 21, Ancient: 28 } as const)[item.tier];
}
/** Price one additional copy, rounded to a clean positive integer. */
export function boonStackPrice(baseCost: number, ownedStacks: number): number {
  const base = Number.isFinite(baseCost) ? Math.max(1, Math.round(baseCost)) : 1;
  const owned = Number.isFinite(ownedStacks) ? Math.max(0, Math.floor(ownedStacks)) : 0;
  return Math.max(1, Math.round(base * (owned + 1)));
}
export function boonBundlePrice(baseCost: number, ownedStacks: number, count: number): number {
  const copies = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return Array.from({ length: copies }, (_, index) => boonStackPrice(baseCost, ownedStacks + index)).reduce((sum, cost) => sum + cost, 0);
}
export function blightBargainDiscount(price: number, stacks: number, roll: number): number {
  const safePrice = Number.isFinite(price) ? Math.max(0, price) : 0;
  const count = Number.isFinite(stacks) ? Math.max(0, Math.floor(stacks)) : 0;
  const rate = Math.min(1, count * 5 / 100);
  if (count === 0 || !Number.isFinite(roll) || roll < 0 || roll >= rate) return Math.floor(safePrice);
  return Math.max(0, Math.floor(safePrice * (1 - rate)));
}

export interface PricedBoonOffer { readonly boon: IBoonModifier; readonly stacks: number; readonly price: number; }
export interface ShopOfferSlots { readonly boons: number; readonly blights: number; }
export interface HeartRecoveryOffer { readonly slot: number; readonly cost: number; readonly heartsRestored: number; }
export function nyarlathotepHeartRecoveryOffers(stacks: number): HeartRecoveryOffer[] {
  const count = Math.min(NYARLATHOTEP_HEART_RECOVERY.maxOfferSlots, Math.max(0, Math.floor(stacks)));
  return Array.from({ length: count }, (_, slot) => ({ slot, cost: NYARLATHOTEP_HEART_RECOVERY.soulCost, heartsRestored: NYARLATHOTEP_HEART_RECOVERY.heartsRestored }));
}
export function shopOfferSlots(boonExpansionStacks = 0, blightVarietyStacks = 0, boonScarcityStacks = 0, blightNarrowingStacks = 0): ShopOfferSlots {
  const stacks = (count: number) => Number.isFinite(count) ? Math.floor(count) : 0;
  return {
    boons: Math.min(6, Math.max(1, 3 + Math.max(0, stacks(boonExpansionStacks)) - Math.max(0, stacks(boonScarcityStacks)))),
    blights: Math.min(6, Math.max(1, 3 + Math.max(0, stacks(blightVarietyStacks)) - Math.max(0, stacks(blightNarrowingStacks)))),
  };
}
/** Creates Nyarlathotep offers whose final prices fit the active Soul bracket. */
export class ShopEngine {
  nyarlathotepOffers(bankedSouls: number, maxTier: IBoonModifier['tier'] = 'Ancient', eligible: (modifier: IBoonModifier) => boolean = () => true, ownedStacks: (modifier: IBoonModifier) => number = () => 0): PricedBoonOffer[] {
    if (bankedSouls <= 1) return [];
    const floor = nyarlathotepBracketFloor(bankedSouls);
    const order = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'];
    const pool = BOON_CATALOG.filter(item => order.indexOf(item.tier) <= order.indexOf(maxTier) && eligible(item));
    const offers: PricedBoonOffer[] = [];
    for (const boon of pool) {
      const maxStacks = Math.min(boon.stackLimit, boon.tier === 'Common' ? 5 : 3);
      for (let stacks = 1; stacks <= maxStacks; stacks++) {
        const price = boonBundlePrice(modifierBasePrice(boon), ownedStacks(boon), stacks);
        if (floor < price && price <= bankedSouls) offers.push({ boon, stacks, price });
      }
    }
    return offers;
  }
}
