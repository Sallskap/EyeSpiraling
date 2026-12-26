import { GAME_CONFIG } from '../config/GameConfig';
import { SeededRng, type ISeededRng } from '../core/Rng';
import { SoulWallet, type ISoulWallet } from '../core/SoulWallet';
import { ModifierRuntime } from './ModifierRuntime';
import { SYNERGY_CATALOG } from './SynergyCatalog';
import { BLIGHT_CATALOG, BOON_CATALOG, MECHANIC_ACTIVATOR_BY_NAME, MECHANIC_DEPENDENCY_ONLY_IDS, MODIFIER_REGISTRY, SCANNER_DISRUPTION_BLIGHT_IDS, blightNegationChance, isModifierEligible } from './ModifierCatalog';
import type { BossInventoryAction } from '../mechanics/BossRules';
import { MODIFIER_TIERS, type IHazardModifier, type IBoonModifier, type IShopDraftStub, type IModifierRegistry, type ModifierTier } from './ModifierHooks';
import type { ShopPerks } from '../events/perks';
import { blightBargainDiscount, boonStackPrice, modifierBasePrice, nyarlathotepHeartRecoveryOffers, ShopEngine, shopOfferSlots, type PricedBoonOffer, type ShopOfferSlots } from './ShopEngine';
export { bundlePrice, nyarlathotepBracketFloor } from './ShopEngine';

const PAIRED_CHESS_BLIGHT_BY_BOON: Readonly<Record<string, string>> = {
  CHESTER_BACKLINE_BOON: 'CHESTER_BACKLINE_BLIGHT',
  CHESTER_PAWN_BOON: 'CHESTER_PAWN_BLIGHT',
};
const FAVORITE_GAME_BLIGHT_BY_BLIGHT: Readonly<Record<string, string>> = {
  CHESTER_S_FAVORITE_GAME: 'CHESTER_S_FAVORITE_GAME',
  CHESTER_BACKLINE_BLIGHT: 'CHESTER_S_FAVORITE_GAME',
  CHESTER_PAWN_BLIGHT: 'CHESTER_S_FAVORITE_GAME',
  PAUL_S_FAVORITE_GAME: 'PAUL_S_FAVORITE_GAME',
  EIGHT_BALL_BLIGHT: 'PAUL_S_FAVORITE_GAME',
  OPPONENT_WHITE_BLIGHT: 'CHESTER_S_FAVORITE_GAME',
  POOL_POCKET_REMOVAL: 'PAUL_S_FAVORITE_GAME',
  POOL_OPPONENT: 'PAUL_S_FAVORITE_GAME',
  MINA_S_FAVORITE_GAME: 'MINA_S_FAVORITE_GAME',
  MINA_EXTRA_FIZZ: 'MINA_S_FAVORITE_GAME',
  MINA_SMUDGED_LIPSTICK: 'MINA_S_FAVORITE_GAME',
  MINA_BUTTERFLY_MINES: 'MINA_S_FAVORITE_GAME',
};
export function isFavoriteGameBoonUnlocked(id: string, heldBlights: readonly string[]): boolean {
  if (id.startsWith('CHESTER_') && id.endsWith('_BOON')) return heldBlights.includes('CHESTER_S_FAVORITE_GAME');
  if (id.startsWith('POOL_')) return heldBlights.includes('PAUL_S_FAVORITE_GAME');
  if (id.startsWith('MINA_')) return heldBlights.includes('MINA_S_FAVORITE_GAME');
  return true;
}

/** A shop as the player left it, so coming back to a save is not a fresh roll, a second gift or a second bill. */
/** What Draevilth's sins do to shops. */
export interface ShopSins {
  /** Added to every Boon price for each Boon owned, as a share. */ readonly perOwned?: number; readonly surcharge?: number; readonly flat?: number; readonly reroll?: number;
  /** Only Common and Uncommon until the first purchase or reroll. */ readonly plain?: boolean; /** One Boon short until a reroll. */ readonly late?: boolean; /** One offer is a copy of an owned Boon, and really a Blight. */ readonly fake?: boolean;
  readonly noDiscounts?: boolean; readonly noRebates?: boolean; readonly halfRefunds?: boolean;
}
export interface SavedShop {
  readonly sin?: { readonly plain: boolean; readonly late: boolean; readonly fake: number | null; readonly bought: number };
  /** False when the round is over but its shop has not been opened yet. */
  readonly opened: boolean;
  readonly boons: readonly string[]; readonly blights: readonly string[];
  readonly picksLeft: number; readonly rerollPrice: number; readonly freeRerolls: number; readonly freePicks: number;
  readonly empty: readonly number[]; readonly emptyPriced: readonly number[];
  readonly prices: readonly (readonly [number, number])[]; readonly frozenPrices: readonly (readonly [number, number])[];
  readonly frozen: readonly (readonly [number, string])[];
  readonly priced: readonly SavedBundle[]; readonly frozenPriced: readonly (readonly [number, SavedBundle])[];
  readonly paid: readonly (readonly [string, readonly number[]])[];
  readonly perks: ShopPerks; readonly cheap: number; readonly midnightReady: boolean;
}
interface SavedBundle { readonly id: string; readonly stacks: number; readonly price: number }

/** Gone from the catalog. A run saved with one carries on with its twin, which does the same. */
const RETIRED: Readonly<Record<string, string>> = { CLUE_WINDOW_FRACTION: 'FLEETING_OMEN' };
export class DraftManager implements IShopDraftStub {
  offeredBoons: IBoonModifier[] = [];
  offeredHazards: IHazardModifier[] = [];
  private readonly rng: ISeededRng;
  private readonly registry: IModifierRegistry;
  private readonly shopEngine = new ShopEngine();
  private readonly boonInventory: IBoonModifier[] = [];
  private readonly temporaryBoonInventory: { modifier: IBoonModifier; intruderId: string }[] = [];
  private readonly hazardInventory: IHazardModifier[] = [];
  private readonly temporaryHazardInventory: { modifier: IHazardModifier; intruderId: string; roundLocked?: boolean }[] = [];
  private readonly boonCounts = new Map<string, number>();
  private readonly boonPayments = new Map<string, number[]>();
  private forcedHazardPicksRemaining = 0;
  private allowedTiers: readonly ModifierTier[] = ['Common', 'Uncommon'];
  private allowedHazardTiers: readonly ModifierTier[] = ['Common', 'Uncommon'];
  private eligibilityContext: { homecoming?: boolean; cult?: string; boss?: string; mechanics?: readonly string[]; minigames?: readonly string[]; hazards?: readonly string[] } = {};
  private testCult = false;
  private sins: ShopSins = {};
  private sinShop: { plain: boolean; late: boolean; fake: number | null; bought: number } = { plain: false, late: false, fake: null, bought: 0 };
  setSins(sins: ShopSins): void { this.sins = sins; }
  /** A new shop opens: the sins that only last until you act start over. */
  openSinShop(): void {
    this.sinShop = { plain: !!this.sins.plain, late: !!this.sins.late, fake: null, bought: 0 };
    if (this.sins.plain || this.sins.late || this.sins.fake) { this.recomputeOfferSlots(); this.refreshBoonOffers(); this.stockFake(); }
  }
  get boonsBoughtHere(): number { return this.sinShop.bought; }
  get boonsLeftHere(): number { return this.offeredBoons.filter((_, index) => index < this.slots.boons && index !== this.sinShop.fake && !this.emptyBoonSlots.has(index)).length; }
  isFakeOffer(index: number): boolean { return !this.nyaRcolepticShopOpen && this.sinShop.fake === index; }
  /** An extra Blight a shop asked for, bought off. */
  dropForcedPick(): boolean { if (this.forcedHazardPicksRemaining <= 0) return false; this.forcedHazardPicksRemaining -= 1; return true; }
  private stockFake(): void {
    if (!this.sins.fake || !this.boonInventory.length) return;
    const free = Array.from({ length: Math.min(this.slots.boons, this.offeredBoons.length) }, (_, index) => index).filter(index => !this.frozenBoonSlots.has(index) && !this.frozenPricedBoonSlots.has(index));
    if (!free.length) return;
    const slot = this.rng.pick(free), item = this.rng.pick(this.boonInventory), price = this.discountedBoonPrice(boonStackPrice(modifierBasePrice(item), this.boonCounts.get(item.id) ?? 0));
    this.offeredBoons[slot] = item; this.regularBoonPrices.set(slot, price); this.pricedBoonOffers[slot] = { boon: item, stacks: 1, price }; this.sinShop.fake = slot;
  }
  private buyFake(price: number, slot: number): boolean {
    if (!this.soulWallet.spend(price)) return false;
    this.sinShop.fake = null; this.emptyBoonSlots.add(slot); this.emptyPricedBoonSlots.add(slot);
    const pool = this.usefulBlights(item => !item.temporary && item.id !== 'FOOL_S_BLIGHT');
    if (pool.length) this.addHazardToInventory(this.rng.pick(pool).id);
    this.syncOfferSlots(); this.boughtHere();
    return true;
  }
  private boughtHere(): void {
    this.sinShop.bought += 1;
    if (!this.sinShop.plain) return;
    this.sinShop.plain = false; this.sinShop.fake = null; this.refreshBoonOffers();
  }
  private sinPrice(price: number): number { const { perOwned = 0, surcharge = 0, flat = 0 } = this.sins; return perOwned || surcharge || flat ? Math.ceil(price * (1 + perOwned * this.boonInventory.length) * (1 + surcharge) - 1e-9) + flat : price; }
  private get boonTiers(): readonly ModifierTier[] { return this.sinShop.plain ? this.allowedTiers.filter(tier => tier === 'Common' || tier === 'Uncommon') : this.allowedTiers; }
  /** Bundles are priced to fit the purse. With only cheap tiers on show, a smaller purse is asked about. */
  private get bundlePurse(): number { return this.sinShop.plain ? Math.min(50, this.soulWallet.balance) : this.soulWallet.balance; }
  /** Boons and Blights of patrons this save has not opened. Nothing in a run may roll them. */
  private locked: ReadonlySet<string> = new Set();
  setLocked(ids: ReadonlySet<string>): void { this.locked = ids; }
  private slots: ShopOfferSlots = { boons: 3, blights: 3 };
  private nyaSlots: ShopOfferSlots = { boons: 3, blights: 0 };
  private nyaRcolepticShopOpen = false;
  private readonly purchasedHeartRecoverySlots = new Set<number>();
  private boonRerollPrice = 1;
  private freeBoonRerolls = 0;
  private freeBoonPicksRemaining = 0;
  private nyaBoonRerollPrice = 1;
  private nyaFreeBoonPicksRemaining = 0;
  private nyaPricedBoonOffers: PricedBoonOffer[] = [];
  private readonly emptyNyaPricedBoonSlots = new Set<number>();
  private readonly frozenNyaPricedBoonSlots = new Map<number, PricedBoonOffer>();
  private nyaShopEntered = false;
  private readonly protectedBoonIds = new Set<string>();
  private pricedBoonOffers: PricedBoonOffer[] = [];
  private readonly emptyBoonSlots = new Set<number>();
  private readonly emptyPricedBoonSlots = new Set<number>();
  private readonly frozenBoonSlots = new Map<number, IBoonModifier>();
  private readonly regularBoonPrices = new Map<number, number>();
  private readonly frozenBoonPrices = new Map<number, number>();
  private readonly frozenPricedBoonSlots = new Map<number, PricedBoonOffer>();
  private bargainRackDiscountRolls = false;
  private bargainRackFreePickPending = false;
  private bargainRackRerollPending = false;
  private temporaryBoonRefreshNudge = 0;
  private synergyHookListener?: (synergyId: string, hook: string, groupStack: number) => void;
  get offerSlots(): ShopOfferSlots { return this.testCult ? { boons: 0, blights: 0 } : this.nyaRcolepticShopOpen ? this.nyaSlots : this.slots; }
  get isNyaRcolepticShopOpen(): boolean { return this.nyaRcolepticShopOpen; }
  get heartRecoveryOffers() { return this.nyaRcolepticShopOpen ? nyarlathotepHeartRecoveryOffers(this.boonCounts.get('NYA_RCOLEPTIC_SHOP') ?? 0) : []; }
  canBuyHeartRecovery(slot: number): boolean { return this.heartRecoveryOffers.some(offer => offer.slot === slot) && !this.purchasedHeartRecoverySlots.has(slot) && this.soulWallet.balance >= (this.heartRecoveryOffers.find(offer => offer.slot === slot)?.cost ?? Number.POSITIVE_INFINITY); }
  buyHeartRecovery(slot: number): boolean {
    const offer = this.heartRecoveryOffers.find(item => item.slot === slot);
    if (!offer || this.purchasedHeartRecoverySlots.has(slot) || !this.soulWallet.spend(offer.cost)) return false;
    this.purchasedHeartRecoverySlots.add(slot);
    return true;
  }
  get hazardTiersAvailable(): readonly ModifierTier[] { return this.allowedHazardTiers; }
  get boonRerollCost(): number {
    const bankruptcyStacks = this.hazardInventory.filter(item => item.id === 'SOUL_BANKRUPTCY').length;
    const volatileMultiplier = Math.max(1, this.hazardInventory.filter(item => item.id === 'VOLATILE_DECK').length);
    const multiplier = 1 + bankruptcyStacks * volatileMultiplier;
    if (this.nyaRcolepticShopOpen) return this.nyaBoonRerollPrice * multiplier;
    if (this.freeBoonRerolls > 0) return 0;
    return this.boonRerollPrice * multiplier + (this.sins.reroll ?? 0);
  }
  get freeBoonOffersRemaining(): number { return this.nyaRcolepticShopOpen ? this.nyaFreeBoonPicksRemaining : this.freeBoonPicksRemaining; }
  boonPriceAt(index: number): number {
    if (this.testCult) return 0;
    const item = this.boonOfferAt(index);
    return item && this.freeBoonPicksRemaining > 0 ? 0 : item ? this.eventPrice(this.sinPrice(this.regularBoonPrices.get(index) ?? boonStackPrice(modifierBasePrice(item), this.boonCounts.get(item.id) ?? 0))) : 0;
  }
  protectedBoons(): readonly string[] { return [...this.protectedBoonIds]; }
  protectRandomBoon(): string | undefined {
    const candidates = this.boonInventory.map(item => item.id).filter(id => !this.protectedBoonIds.has(id));
    if (!candidates.length) return undefined;
    const id = this.rng.pick(candidates);
    this.protectedBoonIds.add(id);
    return id;
  }
  private ensureLedgerLockProtection(): void {
    const runtime = new ModifierRuntime([...this.boonInventory, ...this.hazardInventory].map(modifier => ({ modifier })));
    if (runtime.synergyActive('LEDGER_LOCK')) {
      if (this.boonInventory.some(item => item.id === 'VAULT_LOCK')) this.protectedBoonIds.add('VAULT_LOCK');
      if (this.boonInventory.some(item => item.id === 'HUMAN_MACHINE_LEARNING')) this.protectedBoonIds.add('HUMAN_MACHINE_LEARNING');
    }
  }
  setProtectedBoons(ids: readonly string[], maxCount: number): void {
    this.protectedBoonIds.clear();
    for (const id of ids) {
      if (this.protectedBoonIds.size >= Math.max(0, maxCount)) break;
      if (this.boonInventory.some(item => item.id === id)) this.protectedBoonIds.add(id);
    }
  }
  protectedBoonCapacity(): number { return this.boonInventory.filter(item => item.id === 'VAULT_LOCK').length; }
  boonOfferAt(index: number): IBoonModifier | null { return this.emptyBoonSlots.has(index) ? null : this.offeredBoons[index] ?? null; }
  nyarlathotepOfferAt(index: number): PricedBoonOffer | null {
    const offers = this.nyaRcolepticShopOpen ? this.nyaPricedBoonOffers : this.pricedBoonOffers;
    const empty = this.nyaRcolepticShopOpen ? this.emptyNyaPricedBoonSlots : this.emptyPricedBoonSlots;
    if (empty.has(index)) return null;
    return offers[index] ?? null;
  }
  canBuyNyarlathotepOffer(index: number): boolean {
    const offer = this.nyarlathotepOfferAt(index);
    const volatile = this.hazardInventory.some(item => item.id === 'VOLATILE_DECK');
    return !!offer && (this.freeBoonOffersRemaining > 0 || offer.price <= this.soulWallet.balance)
      && (volatile || this.isFakeOffer(index) || (this.boonCounts.get(offer.boon.id) ?? 0) + offer.stacks <= offer.boon.stackLimit);
  }
  isBoonSlotFrozen(index: number, priced = false): boolean {
    return priced
      ? (this.nyaRcolepticShopOpen ? this.frozenNyaPricedBoonSlots : this.frozenPricedBoonSlots).has(index)
      : this.frozenBoonSlots.has(index);
  }
  toggleBoonSlotFreeze(index: number, priced = false): boolean {
    if (priced) {
      const frozen = this.nyaRcolepticShopOpen ? this.frozenNyaPricedBoonSlots : this.frozenPricedBoonSlots;
      if (frozen.has(index)) { frozen.delete(index); return false; }
      const offer = this.nyarlathotepOfferAt(index);
      if (!offer || this.isFakeOffer(index)) return false;
      frozen.set(index, offer);
      return true;
    }
    if (this.nyaRcolepticShopOpen) return false;
    if (this.frozenBoonSlots.has(index)) { this.frozenBoonSlots.delete(index); this.frozenBoonPrices.delete(index); return false; }
    const offer = this.boonOfferAt(index);
    if (!offer || this.isFakeOffer(index)) return false;
    this.frozenBoonSlots.set(index, offer);
    this.frozenBoonPrices.set(index, this.regularBoonPrices.get(index) ?? modifierBasePrice(offer));
    return true;
  }
  constructor(seed: string | number, readonly soulWallet: ISoulWallet = new SoulWallet(GAME_CONFIG.shop.initialSouls), registry: IModifierRegistry = MODIFIER_REGISTRY) {
    this.rng = new SeededRng(seed); this.registry = registry; this.refreshAllOffers();
  }
  setSynergyHookListener(listener?: (synergyId: string, hook: string, groupStack: number) => void): void { this.synergyHookListener = listener; }
  private invokeSynergyHooks(event: string): void {
    const inventory = this.inventory();
    const runtime = new ModifierRuntime([...inventory.boons, ...inventory.hazards].map(modifier => ({ modifier })));
    if (event === 'free-shop-pick' && runtime.synergyActive('BARGAIN_RACK')) this.bargainRackFreePickPending = true;
    runtime.invokeSynergyHooks(event, active => this.synergyHookListener?.(active.synergy.id, active.hook, active.groupStack));
  }
  configureDraft(round: number, homecoming = false, context: { cult?: string; boss?: string; mechanics?: readonly string[]; minigames?: readonly string[]; hazards?: readonly string[] } = {}): void {
    this.nyaRcolepticShopOpen = false;
    this.purchasedHeartRecoverySlots.clear();
    this.resetNyaShopState();
    this.eligibilityContext = { ...context, homecoming };
    this.testCult = context.cult === 'TEST';
    if (this.testCult) this.forcedHazardPicksRemaining = 0;
    const unlocked = (homecoming ? ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'] : ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient']).slice(0, Math.max(1, Math.min(6, homecoming ? round : round + 1))) as ModifierTier[];
    this.allowedTiers = unlocked;
    // Round is the round whose shop is being prepared: shops after rounds 3 and 4
    // are rounds 4 and 5, so prune one then two lowest hazard tiers respectively.
    const prunedTiers = Math.min(2, Math.max(0, round - 3));
    this.allowedHazardTiers = unlocked.slice(prunedTiers);
    if (this.hazardInventory.some(item => item.id === 'VOLATILE_DECK')) {
      this.allowedTiers = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'];
      this.allowedHazardTiers = this.allowedTiers;
    }
    this.eventPerks = {}; this.eventCheap = 0; this.midnightReady = this.midnight;
    this.sinShop = { plain: false, late: false, fake: null, bought: 0 };
    this.boonRerollPrice = 1;
    this.freeBoonPicksRemaining = this.freeBoonPickCount();
    this.emptyBoonSlots.clear(); this.emptyPricedBoonSlots.clear();
    this.pruneRegularShopSlots();
    this.refreshAllOffers();
  }
  /** Rolls a clean Boon-only mid-run shop without inheriting intermission offers or quota. */
  openNyaRcolepticShop(): boolean {
    if (this.nyaRcolepticShopOpen) return false;
    const firstEntry = !this.nyaShopEntered;
    this.nyaShopEntered = true;
    this.nyaRcolepticShopOpen = true;
    const comboRuntime = new ModifierRuntime([...this.inventory().boons, ...this.inventory().hazards].map(modifier => ({ modifier })));
    comboRuntime.executeComboHooks('shop-refresh', combo => this.synergyHookListener?.(combo.id, combo.event, combo.g));
    this.nyaFreeBoonPicksRemaining = this.freeBoonPickCount();
    this.nyaBoonRerollPrice = 1;
    this.purchasedHeartRecoverySlots.clear();
    this.emptyNyaPricedBoonSlots.clear();
    this.frozenNyaPricedBoonSlots.clear();
    this.nyaSlots = { ...this.computeOfferSlots(), blights: 0 };
    this.refreshNyaBoonOffers();
    return firstEntry;
  }
  closeNyaRcolepticShop(): void {
    if (!this.nyaRcolepticShopOpen) return;
    this.nyaRcolepticShopOpen = false;
    this.purchasedHeartRecoverySlots.clear();
    this.nyaFreeBoonPicksRemaining = 0;
    this.syncOfferSlots();
  }
  get nyarlathotepOffers(): readonly PricedBoonOffer[] {
    return Array.from({ length: this.offerSlots.boons }, (_, index) => this.nyarlathotepOfferAt(index)).filter((offer): offer is PricedBoonOffer => !!offer);
  }
  buyNyarlathotepOffer(offer: PricedBoonOffer, slotIndex?: number): boolean {
    const offers = this.nyaRcolepticShopOpen ? this.nyaPricedBoonOffers : this.pricedBoonOffers;
    const index = slotIndex ?? offers.findIndex(candidate => candidate === offer || candidate.boon.id === offer.boon.id && candidate.stacks === offer.stacks && candidate.price === offer.price);
    const currentOffer = this.nyarlathotepOfferAt(index);
    if (!currentOffer || !isModifierEligible(currentOffer.boon, this.modifierEligibilityContext()) || currentOffer.boon.id !== offer.boon.id || currentOffer.stacks !== offer.stacks || currentOffer.price !== offer.price
      || !this.canBuyNyarlathotepOffer(index)) return false;
    const freePicks = this.freeBoonOffersRemaining;
    const effectivePrice = freePicks > 0 ? 0 : offer.price;
    if (this.isFakeOffer(index)) return this.buyFake(effectivePrice, index);
    if (!this.buyBoonBundle(offer.boon.id, offer.stacks, effectivePrice)) return false;
    if (effectivePrice === 0) {
      this.invokeSynergyHooks('free-shop-pick');
      if (this.nyaRcolepticShopOpen) this.nyaFreeBoonPicksRemaining = Math.max(0, this.nyaFreeBoonPicksRemaining - offer.stacks);
      else this.freeBoonPicksRemaining = Math.max(0, this.freeBoonPicksRemaining - offer.stacks);
    }
    const empty = this.nyaRcolepticShopOpen ? this.emptyNyaPricedBoonSlots : this.emptyPricedBoonSlots;
    const frozen = this.nyaRcolepticShopOpen ? this.frozenNyaPricedBoonSlots : this.frozenPricedBoonSlots;
    empty.add(index); frozen.delete(index);
    if (!this.nyaRcolepticShopOpen) this.boughtHere();
    return true;
  }
  draftHazardSlot(index: number): IHazardModifier {
    if (this.nyaRcolepticShopOpen || !this.forcedHazardPicksRemaining) throw new Error('No forced Blight picks remain in this shop');
    if (!Number.isInteger(index) || index < 0 || index >= this.slots.blights) throw new Error('That Blight slot is empty');
    const selected = this.offeredHazards[index] ?? null;
    if (!selected) throw new Error('No Blight offers are available');
    if (!this.testCult && !isModifierEligible(selected, this.modifierEligibilityContext())) throw new Error('That Blight offer is no longer eligible');
    this.recordHazard(selected); this.forcedHazardPicksRemaining--; this.payForBlight(); this.refreshBlightOffers(); return selected;
  }
  draftBoonSlot(index: number): IBoonModifier {
    if (this.nyaRcolepticShopOpen) throw new Error('Regular Boon slots are unavailable in the Nyarcoleptic Shop');
    if (!Number.isInteger(index) || index < 0 || index >= this.slots.boons) throw new Error('That Boon slot is empty');
    const selected = this.boonOfferAt(index);
    if (!selected || !this.testCult && !isModifierEligible(selected, this.modifierEligibilityContext())) throw new Error('That Boon offer is no longer eligible');
    const cost = this.boonPriceAt(index);
    if (this.soulWallet.balance < cost) throw new Error('Not enough Banked Souls');
    this.soulWallet.spend(cost); this.spendEventPrice(cost); this.recordBoon(selected, cost); if (cost === 0 && this.freeBoonPicksRemaining > 0) this.freeBoonPicksRemaining -= 1; this.emptyBoonSlots.add(index); this.frozenBoonSlots.delete(index); this.frozenBoonPrices.delete(index); this.syncOfferSlots(); return selected;
  }
  buyBoon(id: string, price?: number, slotIndex?: number): boolean {
    if (this.nyaRcolepticShopOpen) return false;
    if (this.testCult) return this.testAddModifier('boon', id);
    const item = this.registry.getBoon(id); const cost = price ?? (slotIndex !== undefined ? this.boonPriceAt(slotIndex) : this.freeBoonPicksRemaining > 0 ? 0 : item ? boonStackPrice(modifierBasePrice(item), this.boonCounts.get(item.id) ?? 0) : 0);
    if (slotIndex !== undefined && this.isFakeOffer(slotIndex) && this.boonOfferAt(slotIndex)?.id === id) return this.buyFake(cost, slotIndex);
    const volatile = this.hazardInventory.some(modifier => modifier.id === 'VOLATILE_DECK');
    if (!item || !isModifierEligible(item, this.modifierEligibilityContext()) || this.soulWallet.balance < cost || !volatile && (this.boonCounts.get(item.id) ?? 0) >= item.stackLimit) return false;
    const purchasedSlot = slotIndex !== undefined
      ? this.boonOfferAt(slotIndex)?.id === item.id ? slotIndex : -1
      : this.offeredBoons.findIndex((offer, index) => offer.id === item.id && !this.emptyBoonSlots.has(index));
    if (slotIndex !== undefined && purchasedSlot < 0) return false;
    this.soulWallet.spend(cost); this.spendEventPrice(cost); this.recordBoon(item, cost);
    if (cost === 0) this.invokeSynergyHooks('free-shop-pick');
    if (cost === 0 && this.freeBoonPicksRemaining > 0) this.freeBoonPicksRemaining -= 1;
    if (purchasedSlot >= 0) { this.emptyBoonSlots.add(purchasedSlot); this.frozenBoonSlots.delete(purchasedSlot); this.frozenBoonPrices.delete(purchasedSlot); }
    this.syncOfferSlots(); this.boughtHere(); return true;
  }
  private buyBoonBundle(id: string, stacks: number, price: number): boolean {
    const item = this.registry.getBoon(id);
    const volatile = this.hazardInventory.some(modifier => modifier.id === 'VOLATILE_DECK');
    if (!item || !isModifierEligible(item, this.modifierEligibilityContext()) || !Number.isInteger(stacks) || stacks < 1 || !volatile && stacks > item.stackLimit) return false;
    if (!volatile && (this.boonCounts.get(item.id) ?? 0) + stacks > item.stackLimit || this.soulWallet.balance < price) return false;
    this.soulWallet.spend(price);
    const unitCost = Math.floor(price / stacks);
    for (let i = 0; i < stacks; i++) this.recordBoon(item, i === stacks - 1 ? price - unitCost * (stacks - 1) : unitCost);
    this.syncOfferSlots();
    return true;
  }
  rerollBoons(): boolean {
    if (this.nyaRcolepticShopOpen) {
      if (!this.soulWallet.spend(this.boonRerollCost)) return false;
      this.bargainRackDiscountRolls = this.bargainRackRerollPending;
      this.nyaBoonRerollPrice += 1;
      this.emptyNyaPricedBoonSlots.clear();
      this.refreshNyaBoonOffers();
      this.invokeSynergyHooks('reroll'); this.bargainRackDiscountRolls = false; this.bargainRackRerollPending = false;
      return true;
    }
    const settleSins = () => { this.sinShop = { ...this.sinShop, plain: false, late: false, fake: null }; this.recomputeOfferSlots(); };
    if (this.freeBoonRerolls > 0) {
      this.freeBoonRerolls -= 1; settleSins();
      this.bargainRackDiscountRolls = this.bargainRackRerollPending;
      this.emptyBoonSlots.clear(); this.emptyPricedBoonSlots.clear();
      this.refreshBoonOffers(); this.midnightReroll();
      this.invokeSynergyHooks('reroll'); this.bargainRackDiscountRolls = false; this.bargainRackRerollPending = false;
      return true;
    }
    const price = this.boonRerollCost;
    if (!this.soulWallet.spend(price)) return false;
    settleSins();
    this.bargainRackDiscountRolls = this.bargainRackRerollPending;
    this.boonRerollPrice += 1;
    this.emptyBoonSlots.clear(); this.emptyPricedBoonSlots.clear();
    this.refreshBoonOffers(); this.midnightReroll();
    this.invokeSynergyHooks('reroll'); this.bargainRackDiscountRolls = false; this.bargainRackRerollPending = false;
    return true;
  }
  resolveOneShotBoon(id: string, refund: boolean, consumedCopies = 1): number {
    const indices: number[] = [];
    for (let i = this.boonInventory.length - 1; i >= 0 && indices.length < Math.max(1, consumedCopies); i -= 1) {
      if (this.boonInventory[i]?.id === id) indices.push(i);
    }
    if (!indices.length) return 0;
    const payments = this.boonPayments.get(id) ?? [];
    const paymentIndices = indices.map(index => this.boonInventory.slice(0, index).filter(item => item.id === id).length);
    const paid = Math.floor(paymentIndices.reduce((total, index) => total + (payments[index] ?? 0), 0) / (this.sins.halfRefunds ? 2 : 1));
    for (const index of indices) this.boonInventory.splice(index, 1);
    for (const index of paymentIndices.sort((a, b) => b - a)) payments.splice(index, 1);
    if (!payments.length) this.boonPayments.delete(id);
    else this.boonPayments.set(id, payments);
    const remaining = Math.max(0, (this.boonCounts.get(id) ?? indices.length) - indices.length);
    if (remaining) this.boonCounts.set(id, remaining); else this.boonCounts.delete(id);
    if (refund) {
      this.soulWallet.add(paid);
      this.emptyPricedBoonSlots.clear();
      this.frozenPricedBoonSlots.clear();
      // (Un/Re)cundity's refund is also a full shop refresh. Its pool ignores
      // round tier gates so any Boon or Blight can be offered immediately.
      this.allowedTiers = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'];
      this.allowedHazardTiers = this.allowedTiers;
      this.emptyBoonSlots.clear(); this.emptyPricedBoonSlots.clear();
      this.refreshAllOffers();
    }
    this.syncOfferSlots();
    return refund ? paid : 0;
  }

  buyHazard(id: string): boolean {
    const item = this.registry.getHazard(id);
    if (this.testCult) return this.testAddModifier('hazard', id);
    if (this.nyaRcolepticShopOpen || !item || !isModifierEligible(item, this.modifierEligibilityContext()) || this.forcedHazardPicksRemaining <= 0) return false;
    if (!this.hazardInventory.some(active => active.id === 'VOLATILE_DECK') && this.hazardInventory.filter(hazard => hazard.id === id).length >= this.hazardStackLimit(id)) return false;
    this.recordHazard(item);
    this.forcedHazardPicksRemaining--; this.payForBlight(); this.refreshBlightOffers(); return true;
  }
  setForcedHazardPicks(count: number): void { if (!Number.isInteger(count) || count < 0) throw new RangeError('Forced Blight pick count must be a non-negative integer'); this.forcedHazardPicksRemaining = this.testCult ? 0 : count; }
  addHazardToInventory(id: string): void { const item = this.registry.getHazard(id); if (item) this.recordHazard(item); }
  /** TEST cult inventory controls bypass shop slots, prices, prerequisites, and stack caps. */
  setTestCult(enabled: boolean): void { this.testCult = enabled; }
  testAddModifier(kind: 'boon' | 'hazard', id: string): boolean {
    if (!this.testCult) return false;
    if (kind === 'boon') {
      const item = this.registry.getBoon(id); if (!item) return false;
      this.boonInventory.push(item); this.boonCounts.set(id, (this.boonCounts.get(id) ?? 0) + 1);
      this.boonPayments.set(id, [...(this.boonPayments.get(id) ?? []), 0]);
      this.grantPairedChessBlight(id);
      return true;
    }
    const item = this.registry.getHazard(id); if (!item) return false;
    this.hazardInventory.push(item); return true;
  }
  restoreTestInventory(inventory: { readonly boons: readonly string[]; readonly hazards: readonly string[] }): void {
    if (!this.testCult) return;
    this.clearInventory();
    for (const id of inventory.hazards) {
      const item = this.registry.getHazard(id);
      if (item) this.hazardInventory.push(item);
    }
    for (const id of inventory.boons) {
      const item = this.registry.getBoon(id);
      if (!item) continue;
      this.boonInventory.push(item);
      this.boonCounts.set(id, (this.boonCounts.get(id) ?? 0) + 1);
      this.boonPayments.set(id, [...(this.boonPayments.get(id) ?? []), 0]);
    }
    this.refreshAllOffers();
  }
  restoreInventory(inventory: { readonly boons: readonly string[]; readonly hazards: readonly string[] }): void {
    this.clearInventory();
    for (const id of inventory.hazards) { const item = this.registry.getHazard(RETIRED[id] ?? id); if (item) this.hazardInventory.push(item); }
    for (const id of inventory.boons) {
      const item = this.registry.getBoon(id); if (!item) continue;
      this.boonInventory.push(item); this.boonCounts.set(id, (this.boonCounts.get(id) ?? 0) + 1);
      this.boonPayments.set(id, [...(this.boonPayments.get(id) ?? []), 0]);
    }
    this.refreshAllOffers();
  }
  testRemoveModifier(kind: 'boon' | 'hazard', id: string): boolean {
    if (!this.testCult) return false;
    if (kind === 'boon') {
      const index = this.boonInventory.findIndex(item => item.id === id); if (index < 0) return false;
      this.boonInventory.splice(index, 1); const count = (this.boonCounts.get(id) ?? 1) - 1;
      if (count > 0) this.boonCounts.set(id, count); else this.boonCounts.delete(id);
      const payments = this.boonPayments.get(id) ?? []; payments.shift(); if (payments.length) this.boonPayments.set(id, payments); else this.boonPayments.delete(id);
      return true;
    }
    const index = this.hazardInventory.findIndex(item => item.id === id); if (index < 0) return false;
    this.hazardInventory.splice(index, 1); return true;
  }
  get isTestCult(): boolean { return this.testCult; }
  testInventorySnapshot(): { readonly boons: readonly string[]; readonly hazards: readonly string[] } | null {
    return this.testCult ? { boons: this.boonInventory.map(item => item.id), hazards: this.hazardInventory.map(item => item.id) } : null;
  }
  addTemporaryHazardToInventory(id: string, intruderId: string): void {
    const modifier = this.registry.getHazard(id);
    const sigil = this.registry.getBoon('SIGIL_SEVERANCE');
    const inventory = this.inventory();
    const synergyRuntime = new ModifierRuntime([...inventory.boons, ...inventory.hazards].map(entry => ({ modifier: entry })));
    const chance = Math.min(1, blightNegationChance('SIGIL_SEVERANCE', this.boonCounts.get('SIGIL_SEVERANCE') ?? 0, true, sigil?.statDeltas?.temporaryBlightNegationChance ?? 0.25)
      + .1 * synergyRuntime.synergyG('SIGIL_SEVER')
      + (synergyRuntime.synergyActive('SIGIL_SEVER') ? Math.min(.5, this.temporaryBoonInventory.length * .05) : 0));
    if (!modifier || chance > 0 && this.rng.next() < chance) return;
    this.temporaryHazardInventory.push({ modifier: { ...modifier, temporary: true }, intruderId });
    const prerequisite = modifier.mechanic ? MECHANIC_ACTIVATOR_BY_NAME[modifier.mechanic] : undefined;
      if (prerequisite?.kind === modifier.kind && !MECHANIC_DEPENDENCY_ONLY_IDS.has(modifier.id) && !this.temporaryHazardInventory.some(entry => entry.intruderId === intruderId && entry.modifier.id === prerequisite.id)) {
      const activated = this.registry.getHazard(prerequisite.id);
      if (activated) this.temporaryHazardInventory.push({ modifier: { ...activated, temporary: true }, intruderId });
    }
    if (modifier.activatesMechanic || this.temporaryHazardInventory.some(entry => entry.intruderId === intruderId && entry.modifier.activatesMechanic)) this.refreshOffersForEligibilityChange();
    else if (this.hazardUnlocksOffers(id)) this.refreshBoonOffers();
  }
  addRandomTemporaryHazards(count: number, roundId: string): void {
    for (let index = 0; index < count; index += 1) {
      const pool = this.usefulBlights(item => !!item.temporary);
      if (pool.length) this.addTemporaryHazardToInventory(this.rng.pick(pool).id, roundId);
    }
  }
  addTemporarySynergies(count: number, roundId: string, tripleVolatileDeck = false): readonly string[] {
    const candidates = [...SYNERGY_CATALOG.filter(item => item.kind === 'BLIGHT' && !item.members.some(id => this.locked.has(id)))];
    const picked: string[] = [];
    for (let index = 0; index < Math.max(0, Math.floor(count)) && candidates.length; index += 1) {
      const synergy = this.rng.pick(candidates);
      candidates.splice(candidates.indexOf(synergy), 1);
      picked.push(synergy.id);
      for (const member of synergy.members) {
        const modifier = this.registry.getHazard(member);
        if (modifier) this.temporaryHazardInventory.push({ modifier: { ...modifier, temporary: true }, intruderId: roundId });
      }
    }
    if (tripleVolatileDeck) {
      const volatile = this.registry.getHazard('VOLATILE_DECK');
      if (volatile) for (let index = 0; index < 3; index += 1) this.temporaryHazardInventory.push({ modifier: { ...volatile, temporary: true }, intruderId: roundId });
    }
    if (picked.length || tripleVolatileDeck) this.refreshOffersForEligibilityChange();
    return picked;
  }
  addRandomPermanentHazards(count: number): void {
    for (let index = 0; index < count; index += 1) {
      const pool = this.usefulBlights(item => !item.temporary && item.id !== 'FOOL_S_BLIGHT');
      if (pool.length) this.addHazardToInventory(this.rng.pick(pool).id);
    }
  }
  /** Blights that can do something in this run and are not already at their limit. */
  private usefulBlights(wanted: (item: IHazardModifier) => boolean): readonly IHazardModifier[] {
    const active = this.inventory().hazards, context = this.modifierEligibilityContext();
    return BLIGHT_CATALOG.filter(item => wanted(item) && isModifierEligible(item, context) && active.filter(owned => owned.id === item.id).length < this.hazardStackLimit(item.id));
  }
  removeTemporaryHazardForIntruder(intruderId: string): void {
    let clearedCount = 0;
    let mechanicsChanged = false;
    let unlockHazardCleared = false;
    for (let i = this.temporaryHazardInventory.length - 1; i >= 0; i--) if (this.temporaryHazardInventory[i]?.intruderId === intruderId && !this.temporaryHazardInventory[i]?.roundLocked) {
      const removed = this.temporaryHazardInventory[i]!.modifier;
      mechanicsChanged ||= !!removed.activatesMechanic;
      unlockHazardCleared ||= this.hazardUnlocksOffers(removed.id);
      this.temporaryHazardInventory.splice(i, 1);
      clearedCount += 1;
    }
    if (clearedCount) {
      const inventory = this.inventory();
      const runtime = new ModifierRuntime([...inventory.boons, ...inventory.hazards].map(modifier => ({ modifier })));
      runtime.invokeSynergyHooks('temporary-blight-expire', active => this.synergyHookListener?.(active.synergy.id, active.hook, active.groupStack));
      runtime.invokeSynergyHooks('temporary-blight-cleared', active => this.synergyHookListener?.(active.synergy.id, active.hook, active.groupStack));
      const g = runtime.synergyG('SIGIL_SEVER');
      if (runtime.synergyActive('SIGIL_SEVER')) this.temporaryBoonRefreshNudge = Math.min(1, this.temporaryBoonRefreshNudge + 1);
      for (let i = 0; i < clearedCount && g > 0 && this.temporaryBoonInventory.length; i += 1) if (this.rng.next() < .05 * g) {
        const promoted = this.temporaryBoonInventory.shift()!.modifier;
        this.recordBoon(promoted, 0);
      }
      }
      if (mechanicsChanged) this.refreshOffersForEligibilityChange();
      else if (unlockHazardCleared) this.refreshBoonOffers();
  }
  addTemporaryBoonForIntruder(intruderId: string, count = 1): void {
    const pool = BOON_CATALOG.filter(item => isModifierEligible(item, this.modifierEligibilityContext()));
    const nudge = this.temporaryBoonRefreshNudge;
    this.temporaryBoonRefreshNudge = 0;
    for (let index = 0; index < count + nudge && pool.length; index += 1) this.temporaryBoonInventory.push({ modifier: this.rng.pick(pool), intruderId });
    this.invokeSynergyHooks('temporary-boon');
  }
  removeTemporaryBoonForIntruder(intruderId: string): void { for (let i = this.temporaryBoonInventory.length - 1; i >= 0; i--) if (this.temporaryBoonInventory[i]?.intruderId === intruderId) this.temporaryBoonInventory.splice(i, 1); }
  clearTemporaryBoons(): void { this.temporaryBoonInventory.splice(0); }
  temporaryHazards(): readonly { id: string; intruderId: string }[] { return this.temporaryHazardInventory.map(({ modifier, intruderId }) => ({ id: modifier.id, intruderId })); }
  lockTemporaryHazardsForRound(count: number): number {
    let locked = 0;
    for (const entry of this.temporaryHazardInventory) if (!entry.roundLocked && locked < Math.max(0, Math.floor(count))) {
      entry.roundLocked = true; locked += 1;
    }
    return locked;
  }
  clearTemporaryHazards(): void {
    const mechanicsChanged = this.temporaryHazardInventory.some(entry => !!entry.modifier.activatesMechanic);
    const unlockHazardCleared = this.temporaryHazardInventory.some(entry => this.hazardUnlocksOffers(entry.modifier.id));
    if (!this.temporaryHazardInventory.length) return;
    this.temporaryHazardInventory.splice(0);
    if (mechanicsChanged) this.refreshOffersForEligibilityChange();
    else if (unlockHazardCleared) this.refreshBoonOffers();
  }
  convertTemporaryHazardsToPermanent(count: number): number {
    const amount = Math.min(this.temporaryHazardInventory.filter(entry => !entry.roundLocked).length, Math.max(0, Math.floor(count)));
    for (let index = 0; index < amount; index += 1) {
      const entryIndex = this.temporaryHazardInventory.findIndex(entry => !entry.roundLocked);
      const entry = entryIndex < 0 ? undefined : this.temporaryHazardInventory.splice(entryIndex, 1)[0];
      if (entry) this.recordHazard({ ...entry.modifier, temporary: false });
    }
    this.refreshOffersForEligibilityChange();
    return amount;
  }
  randomizeActiveScannerBlight(): boolean {
    const scannerIds = new Set(['ATTRIBUTE_LOCK','BLINDSPOT','CHROMATIC_BLINDNESS','SUB_TAG_SCRAMBLE','SEAL_BREAKER','BLIND_HORIZON','SCRAMBLED_FREQUENCIES','COMPLETE_ECLIPSE','DIRECTIONAL_INDICATION','STATIC_FLICKER']);
    const candidates = this.hazardInventory.map((modifier, index) => ({ modifier, index })).filter(entry => scannerIds.has(entry.modifier.id));
    if (!candidates.length) return false;
    const chosen = candidates[this.rng.int(0, candidates.length)]!;
    const pool = BLIGHT_CATALOG.filter(item => scannerIds.has(item.id) && item.id !== chosen.modifier.id && !this.locked.has(item.id));
    if (!pool.length) return false;
    this.hazardInventory[chosen.index] = this.rng.pick(pool);
    this.refreshOffersForEligibilityChange();
    return true;
  }
  clearInventory(): void {
    this.boonInventory.splice(0); this.temporaryBoonInventory.splice(0); this.hazardInventory.splice(0); this.temporaryHazardInventory.splice(0);
    this.boonCounts.clear(); this.boonPayments.clear(); this.protectedBoonIds.clear();
    this.forcedHazardPicksRemaining = 0; this.freeBoonRerolls = 0; this.freeBoonPicksRemaining = 0;
    this.boonRerollPrice = 1;
    this.emptyBoonSlots.clear(); this.emptyPricedBoonSlots.clear();
    this.frozenBoonSlots.clear(); this.frozenBoonPrices.clear(); this.regularBoonPrices.clear(); this.frozenPricedBoonSlots.clear();
    this.nyaRcolepticShopOpen = false; this.purchasedHeartRecoverySlots.clear(); this.resetNyaShopState();
    this.refreshAllOffers();
  }
  refundAndClearInventory(permanentHazardIds: readonly string[] = [], preservedBoonIds: readonly string[] = []): number {
    const preservedSet = new Set(preservedBoonIds);
    const preserved = this.boonInventory.filter(item => preservedSet.has(item.id));
    const refund = Math.floor((this.boonInventory.length - preserved.length) * 5 / (this.sins.halfRefunds ? 2 : 1));
    this.clearInventory();
    for (const item of preserved) this.recordBoon(item, 0);
    for (const id of permanentHazardIds) this.addHazardToInventory(id);
    this.soulWallet.add(refund); if (this.soulWallet.balance < 5) this.soulWallet.add(5 - this.soulWallet.balance); this.refreshAllOffers(); return refund;
  }
  /** Every owned Boon and Blight becomes another of its tier, drawn from what this run can use. */
  randomizeInventory(): void {
    const boons = this.boonInventory.map(item => item.tier), blights = this.hazardInventory.map(item => item.tier);
    const context = this.modifierEligibilityContext();
    this.boonInventory.splice(0); this.hazardInventory.splice(0);
    this.boonCounts.clear(); this.boonPayments.clear(); this.protectedBoonIds.clear();
    const drawFrom = <T extends IBoonModifier | IHazardModifier>(catalog: readonly T[], tier: ModifierTier, owned: readonly T[]): T | undefined => {
      const pool = catalog.filter(item => !item.opensShopMidRound && item.id !== 'VOLATILE_DECK' && isModifierEligible(item, context) && owned.filter(other => other.id === item.id).length < item.stackLimit);
      const sameTier = pool.filter(item => item.tier === tier);
      return sameTier.length ? this.rng.pick(sameTier) : pool.length ? this.rng.pick(pool) : undefined;
    };
    for (const tier of blights) { const item = drawFrom(BLIGHT_CATALOG, tier, this.hazardInventory); if (item) this.hazardInventory.push(item); }
    for (const tier of boons) {
      const item = drawFrom(BOON_CATALOG, tier, this.boonInventory);
      if (!item) continue;
      this.boonInventory.push(item); this.boonCounts.set(item.id, (this.boonCounts.get(item.id) ?? 0) + 1);
      this.boonPayments.set(item.id, [...(this.boonPayments.get(item.id) ?? []), 0]);
    }
    this.refreshOffersForEligibilityChange();
  }
  /** Carries out what a boss rule does to the loadout. Returns how many modifiers it touched. */
  applyBossAction(action: BossInventoryAction): number {
    const context = this.modifierEligibilityContext();
    // Side games and mid-round shops never appear for a few seconds at a time.
    const brief = (item: IBoonModifier | IHazardModifier) => !item.opensShopMidRound && !item.id.includes('FAVORITE_GAME') && item.id !== 'PINBALL_BLIGHT' && item.id !== 'VOLATILE_DECK' && !item.id.startsWith('PINBALL_')
      && isModifierEligible(item, context);
    switch (action.kind) {
      case 'temp-blight': case 'temp-boon': {
        let added = 0;
        for (let index = 0; index < action.count; index += 1) {
          if (action.kind === 'temp-boon') {
            const pool = BOON_CATALOG.filter(item => brief(item) && item.roster !== action.notFrom);
            if (pool.length) { this.temporaryBoonInventory.push({ modifier: this.rng.pick(pool), intruderId: action.tag }); added += 1; }
          } else {
            const open = new Set(this.eligibleBlightIds());
            const pool = BLIGHT_CATALOG.filter(item => open.has(item.id) && brief(item) && item.roster !== action.notFrom);
            if (pool.length) { const before = this.temporaryHazardInventory.length; this.addTemporaryHazardToInventory(this.rng.pick(pool).id, action.tag); added += Number(this.temporaryHazardInventory.length > before); }
          }
        }
        return added;
      }
      case 'clear': {
        const before = this.temporaryBoonInventory.length + this.temporaryHazardInventory.length;
        this.removeTemporaryBoonForIntruder(action.tag);
        if (this.temporaryHazardInventory.some(entry => entry.intruderId === action.tag)) this.removeTemporaryHazardForIntruder(action.tag);
        return before - this.temporaryBoonInventory.length - this.temporaryHazardInventory.length;
      }
      case 'permanent-blight': {
        const weight: Record<ModifierTier, number> = { Common: 8, Uncommon: 6, Rare: 4, Mythic: 1, Legendary: .5, Ancient: .5 };
        for (let index = 0; index < action.count; index += 1) {
          const open = new Set(this.eligibleBlightIds());
          const pool = BLIGHT_CATALOG.filter(item => open.has(item.id) && brief(item));
          let roll = this.rng.next() * pool.reduce((sum, item) => sum + weight[item.tier], 0);
          const chosen = pool.find(item => (roll -= weight[item.tier]) < 0);
          if (chosen) this.addHazardToInventory(chosen.id);
        }
        return action.count;
      }
      case 'permanent-boon': {
        for (let index = 0; index < action.count; index += 1) {
          const pool = BOON_CATALOG.filter(item => brief(item) && (this.boonCounts.get(item.id) ?? 0) < item.stackLimit);
          if (pool.length) this.recordBoon(this.rng.pick(pool), 0);
        }
        return action.count;
      }
      case 'strip-blight': {
        let stripped = 0;
        for (; stripped < action.count; stripped += 1) {
          const worst = this.temporaryHazardInventory.filter(entry => !entry.roundLocked).sort((a, b) => MODIFIER_TIERS.indexOf(b.modifier.tier) - MODIFIER_TIERS.indexOf(a.modifier.tier))[0];
          if (!worst) break;
          this.temporaryHazardInventory.splice(this.temporaryHazardInventory.indexOf(worst), 1);
        }
        return stripped;
      }
      case 'grow-blight': {
        const growing = [...new Set(this.hazardInventory)].filter(item => this.hazardInventory.filter(other => other.id === item.id).length < this.hazardStackLimit(item.id));
        if (!growing.length) return 0;
        this.addHazardToInventory(this.rng.pick(growing).id); return 1;
      }
      case 'mutate-blight': return Number(this.randomizeBlightInInventory());
      case 'shuffle': this.randomizeInventory(); return 1;
    }
  }
  randomizeActiveModifierOnClick(rolls = 1): number {
    let changes = 0;
    for (let roll = 0; roll < Math.max(0, rolls); roll += 1) {
      const runtime = new ModifierRuntime([...this.boonInventory, ...this.hazardInventory].map(modifier => ({ modifier })));
      const chaotic = runtime.synergyActive('CHAOTIC_DECAY');
      const changed = chaotic
        ? Number(this.randomizeBoonInInventory()) + Number(this.randomizeBlightInInventory())
        : Number(this.rng.next() < 0.5 ? this.randomizeBoonInInventory() : this.randomizeBlightInInventory());
      if (chaotic && this.rng.next() < .1) changes += Number(this.convertBoonToBlight());
      if (chaotic && this.rng.next() < .05) changes += Number(this.convertBlightToBoon());
      changes += changed;
    }
    return changes;
  }
  get hazardsRemainingToTake(): number { return this.testCult || this.nyaRcolepticShopOpen ? 0 : this.forcedHazardPicksRemaining; }
  get temporaryHazardCount(): number { return this.temporaryHazardInventory.length; }
  eligibleBlightIds(): readonly string[] {
    const active = [...this.hazardInventory, ...this.temporaryHazardInventory.map(entry => entry.modifier)];
    // Bosses hand these out for seconds at a time; a whole side game popping in and out would be noise.
    return BLIGHT_CATALOG.filter(item => !(item.id in FAVORITE_GAME_BLIGHT_BY_BLIGHT) && item.id !== 'PINBALL_BLIGHT' && isModifierEligible(item, this.modifierEligibilityContext())
      && active.filter(existing => existing.id === item.id).length < this.hazardStackLimit(item.id)).map(item => item.id);
  }
  boonStackLimit(id: string): number { return this.registry.getBoon(id)?.stackLimit ?? 0; }
  hazardStackLimit(id: string): number {
    const limit = this.registry.getHazard(id)?.stackLimit ?? 0;
    if (this.hazardInventory.some(item => item.id === 'VOLATILE_DECK')) return Number.POSITIVE_INFINITY;
    return id === 'TENT_SO_CRUEL' && !this.fecundityActive() ? Math.min(1, limit) : limit;
  }
  inventory(): { boons: readonly IBoonModifier[]; hazards: readonly IHazardModifier[] } { return { boons: [...this.boonInventory, ...this.temporaryBoonInventory.map(e => e.modifier)], hazards: [...this.hazardInventory, ...this.temporaryHazardInventory.map(e => e.modifier)] }; }
  activeSynergies(): readonly { readonly id: string; readonly name: string; readonly groupStack: number }[] {
    const inventory = this.inventory();
    return new ModifierRuntime([...inventory.boons, ...inventory.hazards].map(modifier => ({ modifier }))).activeSynergies();
  }
  /* ---- Events: what they give, take and promise. ---- */
  private eventPerks: ShopPerks = {};
  private eventCheap = 0;
  private midnightReady = false;
  /** Midnight Reroll and Broker's Debt last the run. */
  midnight = false; soulsPerBlight = 0;
  private eventPrice(price: number): number {
    let cost = price - this.eventCheap - (this.eventPerks.minus ?? 0);
    if (this.eventPerks.half) cost = Math.ceil(cost / 2);
    return Math.min(price, Math.max(1, cost));
  }
  private spendEventPrice(cost: number): void { if (cost > 0) this.eventPerks = { ...this.eventPerks, half: undefined, minus: undefined }; }
  private payForBlight(): void { if (this.soulsPerBlight && !this.sins.noRebates) this.soulWallet.add(this.soulsPerBlight); }
  /** What is promised but not used yet, so it can wait for the next shop. */
  get unusedDiscounts(): ShopPerks { const { half, minus } = this.eventPerks; return { ...(half ? { half } : {}), ...(minus ? { minus } : {}) }; }
  /** Apply what events promised this shop. Call it once the offers and Blight picks are set. */
  applyEventPerks(perks: ShopPerks, cheaper = 0): void {
    if (this.testCult) return;
    this.eventPerks = { ...perks }; this.eventCheap = cheaper;
    if (perks.boons) this.syncOfferSlots();
    if (perks.blights) this.forcedHazardPicksRemaining = Math.max(0, this.forcedHazardPicksRemaining + perks.blights);
    this.freeBoonRerolls += perks.rerolls ?? 0;
    if (perks.fixed) for (const [index, id] of perks.fixed.entries()) { const item = this.registry.getBoon(id); if (item && index < this.slots.boons && !this.frozenBoonSlots.has(index)) this.setOffer(index, item); }
    for (let n = perks.tierUp ?? 0; n > 0; n -= 1) this.raiseOffer();
  }
  private setOffer(index: number, item: IBoonModifier): void { this.offeredBoons[index] = item; this.regularBoonPrices.set(index, this.discountedBoonPrice(boonStackPrice(modifierBasePrice(item), this.boonCounts.get(item.id) ?? 0))); }
  /** One offer becomes another, a tier higher. */
  private raiseOffer(): void {
    for (const index of this.rng.shuffle(this.offeredBoons.map((_, slot) => slot))) {
      const item = this.boonOfferAt(index);
      if (!item || this.frozenBoonSlots.has(index)) continue;
      const pool = this.drawable('boon', this.shifted(item.tier, 1)).filter(other => !this.offeredBoons.includes(other as IBoonModifier));
      if (item.tier !== 'Ancient' && pool.length) { this.setOffer(index, this.rng.pick(pool) as IBoonModifier); return; }
    }
  }
  private midnightReroll(): void { if (this.midnightReady) { this.midnightReady = false; this.raiseOffer(); } }
  private shifted(tier: ModifierTier, by: number): ModifierTier { return MODIFIER_TIERS[Math.max(0, Math.min(MODIFIER_TIERS.length - 1, MODIFIER_TIERS.indexOf(tier) + by))]!; }
  /** Modifiers of a tier that would do something in this run. */
  private drawable(kind: 'boon' | 'blight', tier: ModifierTier, not?: string): readonly (IBoonModifier | IHazardModifier)[] {
    const context = this.modifierEligibilityContext(), list: readonly (IBoonModifier | IHazardModifier)[] = kind === 'boon' ? BOON_CATALOG : BLIGHT_CATALOG;
    const blights = this.hazardInventory.map(item => item.id);
    return list.filter(item => item.tier === tier && item.id !== not && !item.opensShopMidRound && item.id !== 'VOLATILE_DECK' && !item.id.includes('FAVORITE_GAME') && !item.id.startsWith('PINBALL_') && isModifierEligible(item, context)
      && (kind === 'boon' ? isFavoriteGameBoonUnlocked(item.id, blights) && (this.boonCounts.get(item.id) ?? 0) < item.stackLimit : !(item.id in FAVORITE_GAME_BLIGHT_BY_BLIGHT) && blights.filter(id => id === item.id).length < this.hazardStackLimit(item.id)));
  }
  /** The regular shop, ready to be saved. After it closes, unused discounts have already moved on to the next one. */
  saveShop(opened: boolean, closed = false): SavedShop {
    const bundle = (offer: PricedBoonOffer): SavedBundle => ({ id: offer.boon.id, stacks: offer.stacks, price: offer.price });
    return {
      opened, boons: this.offeredBoons.map(item => item.id), blights: this.offeredHazards.map(item => item.id),
      picksLeft: this.forcedHazardPicksRemaining, rerollPrice: this.boonRerollPrice, freeRerolls: this.freeBoonRerolls, freePicks: this.freeBoonPicksRemaining,
      empty: [...this.emptyBoonSlots], emptyPriced: [...this.emptyPricedBoonSlots], prices: [...this.regularBoonPrices], frozenPrices: [...this.frozenBoonPrices],
      frozen: [...this.frozenBoonSlots].map(([slot, item]) => [slot, item.id] as const),
      priced: this.pricedBoonOffers.map(bundle), frozenPriced: [...this.frozenPricedBoonSlots].map(([slot, offer]) => [slot, bundle(offer)] as const),
      paid: [...this.boonPayments].map(([id, costs]) => [id, [...costs]] as const),
      perks: closed ? { ...this.eventPerks, half: undefined, minus: undefined } : this.eventPerks, cheap: this.eventCheap, midnightReady: this.midnightReady, sin: { ...this.sinShop },
    };
  }
  /** Put a saved shop back. Restore the inventory and configure the draft first. False leaves the fresh shop alone. */
  loadShop(raw: unknown): boolean {
    const saved = raw as SavedShop | null;
    try {
      if (!saved || typeof saved !== 'object') return false;
      const boon = (id: string) => { const item = this.registry.getBoon(id); if (!item) throw new Error(id); return item; };
      const blight = (id: string) => { const item = this.registry.getHazard(id); if (!item) throw new Error(id); return item; };
      const bundle = (offer: SavedBundle): PricedBoonOffer => ({ boon: boon(offer.id), stacks: offer.stacks, price: offer.price });
      const boons = saved.boons.map(boon), blights = saved.blights.map(blight), priced = saved.priced.map(bundle);
      const frozen = saved.frozen.map(([slot, id]) => [slot, boon(id)] as const), frozenPriced = saved.frozenPriced.map(([slot, offer]) => [slot, bundle(offer)] as const);
      const numbers = [saved.picksLeft, saved.rerollPrice, saved.freeRerolls, saved.freePicks, saved.cheap, ...saved.empty, ...saved.emptyPriced, ...saved.prices.flat(), ...saved.frozenPrices.flat(), ...saved.paid.flatMap(([, costs]) => costs)];
      if (!numbers.every(value => Number.isFinite(value) && value >= 0)) return false;
      this.eventPerks = { ...saved.perks }; this.eventCheap = saved.cheap; this.midnightReady = saved.midnightReady === true;
      this.sinShop = { plain: saved.sin?.plain === true, late: saved.sin?.late === true, fake: Number.isInteger(saved.sin?.fake) ? saved.sin!.fake : null, bought: Number(saved.sin?.bought) || 0 };
      this.recomputeOfferSlots();
      this.offeredBoons = boons; this.offeredHazards = blights; this.pricedBoonOffers = priced;
      this.forcedHazardPicksRemaining = saved.picksLeft; this.boonRerollPrice = saved.rerollPrice; this.freeBoonRerolls = saved.freeRerolls; this.freeBoonPicksRemaining = saved.freePicks;
      const refill = <K, V>(map: Map<K, V>, entries: readonly (readonly [K, V])[]) => { map.clear(); for (const [key, value] of entries) map.set(key, value); };
      this.emptyBoonSlots.clear(); saved.empty.forEach(slot => this.emptyBoonSlots.add(slot));
      this.emptyPricedBoonSlots.clear(); saved.emptyPriced.forEach(slot => this.emptyPricedBoonSlots.add(slot));
      refill(this.regularBoonPrices, saved.prices); refill(this.frozenBoonPrices, saved.frozenPrices); refill(this.frozenBoonSlots, frozen); refill(this.frozenPricedBoonSlots, frozenPriced);
      for (const [id, costs] of saved.paid) if (costs.length === this.boonCounts.get(id)) this.boonPayments.set(id, [...costs]);
      return true;
    } catch { return false; }
  }
  /** What is owned for good, without anything lent. */
  permanent(): { boons: readonly string[]; blights: readonly string[] } { return { boons: this.boonInventory.map(item => item.id), blights: this.hazardInventory.map(item => item.id) }; }
  /** A random Boon of one of these tiers, for keeps. */
  gainBoon(tiers: readonly ModifierTier[]): IBoonModifier | undefined {
    const pool = tiers.flatMap(tier => this.drawable('boon', tier)) as IBoonModifier[];
    if (!pool.length) return undefined;
    const item = this.rng.pick(pool); this.recordBoon(item, 0); this.syncOfferSlots(); return item;
  }
  /** A Boon lent for the round, random or named. It goes back with the round, or with its tag. */
  lendBoon(tag: string, from: { tier?: ModifierTier; id?: string }): IBoonModifier | undefined {
    const pool = from.id ? [this.registry.getBoon(from.id)].filter(item => !!item) : from.tier ? this.drawable('boon', from.tier) as IBoonModifier[] : MODIFIER_TIERS.slice(0, 4).flatMap(tier => this.drawable('boon', tier)) as IBoonModifier[];
    if (!pool.length) return undefined;
    const modifier = this.rng.pick(pool as IBoonModifier[]); this.temporaryBoonInventory.push({ modifier, intruderId: tag }); return modifier;
  }
  /** An owned Boon that can still take a copy. */
  growableBoon(): string | undefined { const open = this.boonInventory.filter(item => (this.boonCounts.get(item.id) ?? 0) < item.stackLimit && !item.opensShopMidRound); return open.length ? this.rng.pick(open).id : undefined; }
  addBoonCopy(id: string): boolean { const item = this.registry.getBoon(id), before = this.boonInventory.length; if (item) this.recordBoon(item, 0); this.syncOfferSlots(); return this.boonInventory.length > before; }
  removeOne(kind: 'boon' | 'blight', id: string): boolean {
    if (kind === 'boon') { if (!this.boonInventory.some(item => item.id === id)) return false; this.resolveOneShotBoon(id, false); return true; }
    const index = this.hazardInventory.findIndex(item => item.id === id);
    if (index < 0) return false;
    this.hazardInventory.splice(index, 1); this.syncOfferSlots(); this.refreshOffersForEligibilityChange(); return true;
  }
  /** Put back something an event was holding. No side effects, no price. */
  returnOne(kind: 'boon' | 'blight', id: string): void {
    if (kind === 'blight') { const item = this.registry.getHazard(id); if (item) this.hazardInventory.push(item); return; }
    const item = this.registry.getBoon(id);
    if (item) { this.boonInventory.push(item); this.boonCounts.set(id, (this.boonCounts.get(id) ?? 0) + 1); this.boonPayments.set(id, [...(this.boonPayments.get(id) ?? []), modifierBasePrice(item)]); }
  }
  others(kind: 'boon' | 'blight', id: string, count: number, shift = 0): readonly (IBoonModifier | IHazardModifier)[] {
    const item = kind === 'boon' ? this.registry.getBoon(id) : this.registry.getHazard(id);
    return item ? this.drawSlots(this.drawable(kind, this.shifted(item.tier, shift), id), count) : [];
  }
  replaceOne(kind: 'boon' | 'blight', id: string, instead: string): boolean {
    if (!this.removeOne(kind, id)) return false;
    this.returnOne(kind, instead); this.syncOfferSlots(); this.refreshOffersForEligibilityChange(); return true;
  }
  private refreshAllOffers(): void {
    this.recomputeOfferSlots();
    this.pruneRegularShopSlots();
    this.refreshBoonOffers();
    this.refreshBlightOffers();
  }
  private refreshBoonOffers(): void {
    const boons = this.boonPool();
    this.offeredBoons = this.drawSlots(boons, this.slots.boons);
    this.regularBoonPrices.clear();
    for (let index = 0; index < this.offeredBoons.length; index += 1) {
      const offer = this.offeredBoons[index]!;
      this.regularBoonPrices.set(index, this.discountedBoonPrice(boonStackPrice(modifierBasePrice(offer), this.boonCounts.get(offer.id) ?? 0)));
    }
    for (const [index, offer] of this.frozenBoonSlots) if (index < this.slots.boons) {
      this.offeredBoons[index] = offer;
      this.regularBoonPrices.set(index, this.frozenBoonPrices.get(index) ?? modifierBasePrice(offer));
    }
    this.refreshPricedBoonOffers();
  }
  private refreshNyaBoonOffers(): void {
    const maxTier = this.allowedTiers.at(-1) ?? 'Common';
    this.nyaPricedBoonOffers = this.drawSlots(
      this.shopEngine.nyarlathotepOffers(this.soulWallet.balance, maxTier, boon => isModifierEligible(boon, this.modifierEligibilityContext()), boon => this.boonCounts.get(boon.id) ?? 0),
      this.nyaSlots.boons,
    ).map(offer => ({ ...offer, price: this.discountedBoonPrice(offer.price) }));
    if (this.bargainRackFreePickPending) this.bargainRackFreePickPending = false;
    for (const [index, offer] of this.frozenNyaPricedBoonSlots) if (index < this.nyaSlots.boons) this.nyaPricedBoonOffers[index] = offer;
  }
  private refreshPricedBoonOffers(): void {
    const maxTier = this.boonTiers.at(-1) ?? 'Common';
    this.pricedBoonOffers = this.drawSlots(
      this.shopEngine.nyarlathotepOffers(this.bundlePurse, maxTier, boon => isModifierEligible(boon, this.modifierEligibilityContext()), boon => this.boonCounts.get(boon.id) ?? 0),
      this.slots.boons,
    ).map(offer => ({ ...offer, price: this.discountedBoonPrice(offer.price) }));
    if (this.bargainRackFreePickPending) this.bargainRackFreePickPending = false;
    for (const [index, offer] of this.frozenPricedBoonSlots) if (index < this.slots.boons) this.pricedBoonOffers[index] = offer;
  }
  private refreshBlightOffers(): void {
    this.offeredHazards = this.drawSlots(this.blightPool(), this.slots.blights);
  }
  private discountedBoonPrice(price: number): number {
    if (this.sins.noDiscounts) return Math.floor(price);
    const stacks = this.boonCounts.get('BLIGHT_BARGAIN') ?? 0;
    if (this.bargainRackDiscountRolls || this.bargainRackFreePickPending) {
      const inventory = this.inventory();
      const runtime = new ModifierRuntime([...inventory.boons, ...inventory.hazards].map(modifier => ({ modifier })));
      if (runtime.synergyActive('BARGAIN_RACK')) {
        const g = runtime.synergyG('BARGAIN_RACK');
        const chance = Math.min(1, stacks * .05 + .05 * g);
        const rolls = this.bargainRackDiscountRolls ? 1 + g : 1;
        for (let roll = 0; roll < rolls; roll += 1) if (this.rng.next() < chance) return Math.max(0, Math.floor(price * (1 - Math.min(1, stacks * .05))));
        return Math.floor(price);
      }
    }
    return blightBargainDiscount(price, stacks, stacks > 0 ? this.rng.next() : 1);
  }
  private refreshOffersForEligibilityChange(): void {
    this.refreshBoonOffers();
    this.refreshBlightOffers();
  }
  private hazardUnlocksOffers(id: string): boolean {
    return SCANNER_DISRUPTION_BLIGHT_IDS.has(id) || id === 'PINBALL_BLIGHT' || id in FAVORITE_GAME_BLIGHT_BY_BLIGHT || BOON_CATALOG.some(item => item.prerequisites?.hazard === id);
  }
  private modifierEligibilityContext(): { locked?: ReadonlySet<string>; homecoming?: boolean; cult?: string; boss?: string; mechanics?: readonly string[]; minigames?: readonly string[]; hazards?: readonly string[] } {
    const inventory = [...this.boonInventory, ...this.hazardInventory, ...this.temporaryBoonInventory.map(entry => entry.modifier), ...this.temporaryHazardInventory.map(entry => entry.modifier)];
    const ownedMechanics = inventory
      .map(modifier => modifier.activatesMechanic).filter((mechanic): mechanic is string => !!mechanic);
    const hazards = inventory.filter(modifier => modifier.kind === 'BLIGHT').map(modifier => modifier.id);
    const activeHazards = [...new Set([...(this.eligibilityContext.hazards ?? []), ...hazards])];
    const cultMinigames = this.eligibilityContext.cult === 'DAGON' || this.eligibilityContext.cult === 'BROTHERHOOD' ? ['Pinball'] : [];
    const inventoryMinigames = [
      ...(activeHazards.includes('PINBALL_BLIGHT') || (this.eligibilityContext.mechanics ?? []).includes('Pinball') ? ['Pinball'] : []),
      ...(activeHazards.includes('CHESTER_S_FAVORITE_GAME') ? ['Chess'] : []),
      ...(activeHazards.includes('PAUL_S_FAVORITE_GAME') ? ['Pool'] : []),
      ...(activeHazards.includes('MINA_S_FAVORITE_GAME') ? ['Mines'] : []),
    ];
    return { ...this.eligibilityContext, locked: this.locked, mechanics: [...new Set([...(this.eligibilityContext.mechanics ?? []), ...ownedMechanics])], minigames: [...new Set([...(this.eligibilityContext.minigames ?? []), ...cultMinigames, ...inventoryMinigames])], hazards: activeHazards };
  }
  private syncOfferSlots(): void {
    if (this.nyaRcolepticShopOpen) return;
    const previous = this.slots;
    this.recomputeOfferSlots();
    if (previous.boons !== this.slots.boons) {
      this.offeredBoons = this.resizeOffers(this.offeredBoons, this.boonPool(), this.slots.boons, item => item.id);
      const nyarlPool = this.shopEngine.nyarlathotepOffers(this.bundlePurse, this.boonTiers.at(-1) ?? 'Common', boon => isModifierEligible(boon, this.modifierEligibilityContext()));
      this.pricedBoonOffers = this.resizeOffers(this.pricedBoonOffers, nyarlPool, this.slots.boons, offer => `${offer.boon.id}:${offer.stacks}:${offer.price}`);
      for (const index of this.frozenBoonSlots.keys()) if (index >= this.slots.boons) this.frozenBoonSlots.delete(index);
      for (const index of this.frozenPricedBoonSlots.keys()) if (index >= this.slots.boons) this.frozenPricedBoonSlots.delete(index);
      for (const index of this.emptyBoonSlots) if (index >= this.slots.boons) this.emptyBoonSlots.delete(index);
      for (const index of this.emptyPricedBoonSlots) if (index >= this.slots.boons) this.emptyPricedBoonSlots.delete(index);
      for (let index = 0; index < this.offeredBoons.length; index += 1) {
        const offer = this.offeredBoons[index]!;
        if (!this.regularBoonPrices.has(index)) this.regularBoonPrices.set(index, this.discountedBoonPrice(boonStackPrice(modifierBasePrice(offer), this.boonCounts.get(offer.id) ?? 0)));
      }
      for (const [index, offer] of this.frozenBoonSlots) {
        this.offeredBoons[index] = offer;
        this.regularBoonPrices.set(index, this.frozenBoonPrices.get(index) ?? modifierBasePrice(offer));
      }
      for (const [index, offer] of this.frozenPricedBoonSlots) this.pricedBoonOffers[index] = offer;
      if (this.pricedBoonOffers.length === 0) this.refreshBoonOffers();
    }
    if (previous.blights !== this.slots.blights) this.offeredHazards = this.resizeOffers(this.offeredHazards, this.blightPool(), this.slots.blights, item => item.id);
    this.pruneRegularShopSlots();
  }
  private recomputeOfferSlots(): void {
    this.slots = this.computeOfferSlots();
  }
  private computeOfferSlots(): ShopOfferSlots {
    const boonStacks = (id: string) => this.boonInventory.filter(item => item.id === id).length;
    const blightStacks = (id: string) => this.hazardInventory.filter(item => item.id === id).length;
    return this.testCult ? { boons: 0, blights: 0 } : shopOfferSlots(boonStacks('BAZAAR_EXPANSION') + (this.eventPerks.boons ?? 0), boonStacks('OMEN_VARIETY'), blightStacks('SCARCITY_CLAUSE') + Number(this.sinShop.late), blightStacks('NARROWED_FATE'));
  }
  private pruneRegularShopSlots(): void {
    for (const index of this.frozenBoonSlots.keys()) if (index >= this.slots.boons) this.frozenBoonSlots.delete(index);
    for (const index of this.frozenPricedBoonSlots.keys()) if (index >= this.slots.boons) this.frozenPricedBoonSlots.delete(index);
    for (const index of this.emptyBoonSlots) if (index >= this.slots.boons) this.emptyBoonSlots.delete(index);
    for (const index of this.emptyPricedBoonSlots) if (index >= this.slots.boons) this.emptyPricedBoonSlots.delete(index);
    for (const index of this.regularBoonPrices.keys()) if (index >= this.slots.boons) this.regularBoonPrices.delete(index);
    for (const index of this.frozenBoonPrices.keys()) if (index >= this.slots.boons) this.frozenBoonPrices.delete(index);
  }
  private resetNyaShopState(): void {
    this.nyaSlots = { boons: this.computeOfferSlots().boons, blights: 0 };
    this.nyaBoonRerollPrice = 1;
    this.nyaFreeBoonPicksRemaining = 0;
    this.nyaPricedBoonOffers = [];
    this.emptyNyaPricedBoonSlots.clear();
    this.frozenNyaPricedBoonSlots.clear();
  }
  private boonPool(): IBoonModifier[] { return BOON_CATALOG.filter(x => (this.testCult || this.boonTiers.includes(x.tier) && isModifierEligible(x, this.modifierEligibilityContext()))
    && isFavoriteGameBoonUnlocked(x.id, this.hazardInventory.map(item => item.id))
    && (this.hazardInventory.some(item => item.id === 'VOLATILE_DECK') || (this.boonCounts.get(x.id) ?? 0) < x.stackLimit)); }
  private blightPool(): IHazardModifier[] { return BLIGHT_CATALOG.filter(x => (this.testCult || this.allowedHazardTiers.includes(x.tier) && isModifierEligible(x, this.modifierEligibilityContext()))
    && (this.hazardInventory.some(item => item.id === 'VOLATILE_DECK') || this.hazardInventory.filter(active => active.id === x.id).length < this.hazardStackLimit(x.id))); }
  private resizeOffers<T>(current: readonly T[], pool: readonly T[], count: number, key: (item: T) => string): T[] {
    const resized = current.slice(0, count);
    if (resized.length >= count) return resized;
    const keys = new Set(resized.map(key));
    const available = pool.filter(item => !keys.has(key(item)));
    return [...resized, ...this.drawSlots(available, count - resized.length)];
  }
  private drawSlots<T>(pool: readonly T[], count: number): T[] {
    const available = [...pool]; const offers: T[] = [];
    while (offers.length < count && available.length) offers.push(available.splice(this.rng.int(0, available.length), 1)[0]!);
    return offers;
  }
  private recordBoon(item: IBoonModifier, paid = modifierBasePrice(item)): void {
    const n = this.boonCounts.get(item.id) ?? 0;
    if (this.hazardInventory.some(modifier => modifier.id === 'VOLATILE_DECK') || n < item.stackLimit) {
      this.boonInventory.push(item); this.boonCounts.set(item.id, n + 1); this.boonPayments.set(item.id, [...(this.boonPayments.get(item.id) ?? []), paid]);
      this.ensureLedgerLockProtection();
      const prerequisite = item.mechanic ? MECHANIC_ACTIVATOR_BY_NAME[item.mechanic] : undefined;
      if (prerequisite?.kind === item.kind && !MECHANIC_DEPENDENCY_ONLY_IDS.has(item.id) && !this.boonInventory.some(active => active.id === prerequisite.id)) {
        const activated = this.registry.getBoon(prerequisite.id);
        if (activated) { this.boonInventory.push(activated); this.boonCounts.set(activated.id, (this.boonCounts.get(activated.id) ?? 0) + 1); this.boonPayments.set(activated.id, [...(this.boonPayments.get(activated.id) ?? []), 0]); }
      }
      this.grantPairedChessBlight(item.id);
    }
  }
  private grantPairedChessBlight(boonId: string): void {
    const blightId = PAIRED_CHESS_BLIGHT_BY_BOON[boonId];
    if (!blightId || this.hazardInventory.some(active => active.id === blightId)) return;
    const paired = this.registry.getHazard(blightId);
    if (!paired || this.hazardInventory.filter(active => active.id === blightId).length >= this.hazardStackLimit(blightId)) return;
    // This explicit Boon side effect is guaranteed and bypasses unrelated Blight negation.
    this.hazardInventory.push(paired);
    this.syncOfferSlots();
    this.refreshBlightOffers();
  }
  private randomizeBoonInInventory(): boolean {
    if (!this.boonInventory.length) return false;
    const index = this.rng.int(0, this.boonInventory.length);
    const original = this.boonInventory[index]!;
    const pool = BOON_CATALOG.filter(item => !this.locked.has(item.id) && item.tier === original.tier && item.id !== original.id && (this.boonCounts.get(item.id) ?? 0) < item.stackLimit);
    if (!pool.length) return false;
    const replacement = this.rng.pick(pool);
    const oldOrdinal = this.boonInventory.slice(0, index).filter(item => item.id === original.id).length;
    const oldPayments = this.boonPayments.get(original.id) ?? [];
    const payment = oldPayments.splice(oldOrdinal, 1)[0] ?? 0;
    this.boonCounts.set(original.id, Math.max(0, (this.boonCounts.get(original.id) ?? 1) - 1));
    if (this.boonCounts.get(original.id) === 0) this.boonCounts.delete(original.id);
    if (!oldPayments.length) this.boonPayments.delete(original.id);
    const newOrdinal = this.boonInventory.slice(0, index).filter(item => item.id === replacement.id).length;
    const newPayments = this.boonPayments.get(replacement.id) ?? [];
    newPayments.splice(newOrdinal, 0, payment);
    this.boonPayments.set(replacement.id, newPayments);
    this.boonCounts.set(replacement.id, (this.boonCounts.get(replacement.id) ?? 0) + 1);
    this.boonInventory[index] = replacement;
    return true;
  }
  private randomizeBlightInInventory(): boolean {
    if (!this.hazardInventory.length) return false;
    const index = this.rng.int(0, this.hazardInventory.length);
    const original = this.hazardInventory[index]!;
    const pool = BLIGHT_CATALOG.filter(item => !this.locked.has(item.id) && item.tier === original.tier && item.id !== original.id && this.hazardInventory.filter(active => active.id === item.id).length < item.stackLimit);
    if (!pool.length) return false;
    const replacement = this.rng.pick(pool);
    this.hazardInventory[index] = replacement;
    this.refreshOffersForEligibilityChange();
    return true;
  }
  private convertBoonToBlight(): boolean {
    if (!this.boonInventory.length) return false;
    const index = this.rng.int(0, this.boonInventory.length);
    const original = this.boonInventory[index]!;
    const candidates = BLIGHT_CATALOG.filter(item => !this.locked.has(item.id) && item.tier === original.tier && this.hazardInventory.filter(current => current.id === item.id).length < item.stackLimit);
    if (!candidates.length) return false;
    const replacement = this.rng.pick(candidates);
    this.boonInventory.splice(index, 1);
    this.boonCounts.set(original.id, Math.max(0, (this.boonCounts.get(original.id) ?? 1) - 1));
    if (!this.boonCounts.get(original.id)) this.boonCounts.delete(original.id);
    const payments = this.boonPayments.get(original.id) ?? []; payments.shift();
    if (payments.length) this.boonPayments.set(original.id, payments); else this.boonPayments.delete(original.id);
    this.hazardInventory.push(replacement);
    this.refreshOffersForEligibilityChange();
    return true;
  }
  private convertBlightToBoon(): boolean {
    if (!this.hazardInventory.length) return false;
    const index = this.rng.int(0, this.hazardInventory.length);
    const original = this.hazardInventory[index]!;
    const candidates = BOON_CATALOG.filter(item => !this.locked.has(item.id) && item.tier === original.tier && (this.boonCounts.get(item.id) ?? 0) < item.stackLimit);
    if (!candidates.length) return false;
    const replacement = this.rng.pick(candidates);
    this.hazardInventory.splice(index, 1);
    this.recordBoon(replacement, 0);
    this.refreshOffersForEligibilityChange();
    return true;
  }
  private recordHazard(item: IHazardModifier): void {
    const sigil = this.registry.getBoon('SIGIL_SEVERANCE');
    const beforeRuntime = new ModifierRuntime([...this.boonInventory, ...this.hazardInventory].map(modifier => ({ modifier })));
    const sigilG = beforeRuntime.synergyG('SIGIL_SEVER');
    const chance = Math.min(1, blightNegationChance('SIGIL_SEVERANCE', this.boonCounts.get('SIGIL_SEVERANCE') ?? 0, false, sigil?.statDeltas?.temporaryBlightNegationChance ?? 0.25)
      + .1 * sigilG);
    if (chance > 0 && this.rng.next() < chance) return;
    const count = this.hazardInventory.filter(x => x.id === item.id).length;
    if (this.hazardInventory.some(active => active.id === 'VOLATILE_DECK') || count < this.hazardStackLimit(item.id)) {
      const activatesBargain = this.boonInventory.some(boon => boon.id === 'BLIGHT_BARGAIN') && this.boonInventory.some(boon => boon.id === 'DEMAND_OF_KAREN_S');
      this.hazardInventory.push(item);
      if (activatesBargain) { this.bargainRackRerollPending = true; this.invokeSynergyHooks('blight-acquired'); }
      this.freeBoonRerolls += this.boonInventory.filter(boon => boon.id === 'BLIGHT_BARGAIN').length;
      if (item.id === 'VOLATILE_DECK') {
        this.allowedTiers = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'];
        this.allowedHazardTiers = this.allowedTiers;
      }
      const prerequisite = item.mechanic ? MECHANIC_ACTIVATOR_BY_NAME[item.mechanic] : undefined;
      const autoGrant = prerequisite?.kind === item.kind && !MECHANIC_DEPENDENCY_ONLY_IDS.has(item.id) ? prerequisite.id
        : item.id === 'ABYSSAL_SWARM' ? 'TENT_SO_CRUEL'
          // However a side-game Blight arrives, its game comes with it, so it is never dead weight.
          : FAVORITE_GAME_BLIGHT_BY_BLIGHT[item.id] !== item.id ? FAVORITE_GAME_BLIGHT_BY_BLIGHT[item.id] : undefined;
      if (autoGrant && !this.hazardInventory.some(active => active.id === autoGrant)) {
        const activated = this.registry.getHazard(autoGrant);
        if (activated) this.hazardInventory.push(activated);
      }
      this.syncOfferSlots();
      if (item.activatesMechanic || autoGrant) this.refreshOffersForEligibilityChange();
      else if (this.hazardUnlocksOffers(item.id)) this.refreshBoonOffers();
      if (item.id === 'VOLATILE_DECK') this.refreshAllOffers();
    }
  }
  private fecundityActive(): boolean {
    return this.eligibilityContext.cult === 'LILITH' || this.modifierEligibilityContext().mechanics?.includes('Fecundity') === true
      || [...this.hazardInventory, ...this.temporaryHazardInventory.map(entry => entry.modifier)].some(hazard => hazard.id === 'LOKI_S_2_CENTS');
  }
  private freeBoonPickCount(): number {
    const demandStacks = this.boonInventory.filter(item => item.id === 'DEMAND_OF_KAREN_S').length;
    const volatileStacks = this.hazardInventory.filter(item => item.id === 'VOLATILE_DECK').length;
    return demandStacks * Math.max(1, volatileStacks);
  }
}
export type DraftSession = IShopDraftStub;
