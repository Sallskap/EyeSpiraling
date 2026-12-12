import { GAME_CONFIG } from '../config/GameConfig';
import { SeededRng, type ISeededRng } from '../core/Rng';
import { SoulWallet, type ISoulWallet } from '../core/SoulWallet';
import { BLIGHT_CATALOG, BOON_CATALOG, MODIFIER_REGISTRY, blightNegationChance, isModifierEligible } from './ModifierCatalog';
import type { IHazardModifier, IBoonModifier, IShopDraftStub, IModifierRegistry, ModifierTier } from './ModifierHooks';
import { modifierBasePrice, nyarlathotepHeartRecoveryOffers, ShopEngine, shopOfferSlots, type PricedBoonOffer, type ShopOfferSlots } from './ShopEngine';
export { bundlePrice, nyarlathotepBracketFloor } from './ShopEngine';

export class DraftManager implements IShopDraftStub {
  offeredBoons: IBoonModifier[] = [];
  offeredHazards: IHazardModifier[] = [];
  private readonly rng: ISeededRng;
  private readonly registry: IModifierRegistry;
  private readonly shopEngine = new ShopEngine();
  private readonly boonInventory: IBoonModifier[] = [];
  private readonly temporaryBoonInventory: { modifier: IBoonModifier; intruderId: string }[] = [];
  private readonly hazardInventory: IHazardModifier[] = [];
  private readonly temporaryHazardInventory: { modifier: IHazardModifier; intruderId: string }[] = [];
  private readonly boonCounts = new Map<string, number>();
  private readonly boonPayments = new Map<string, number[]>();
  private forcedHazardPicksRemaining = 0;
  private allowedTiers: readonly ModifierTier[] = ['Common', 'Uncommon'];
  private allowedHazardTiers: readonly ModifierTier[] = ['Common', 'Uncommon'];
  private eligibilityContext: { homecoming?: boolean; cult?: string; boss?: string; mechanics?: readonly string[] } = {};
  private slots: ShopOfferSlots = { boons: 3, blights: 3 };
  private nyaRcolepticShopOpen = false;
  private readonly purchasedHeartRecoverySlots = new Set<number>();
  private boonRerollPrice = 1;
  private pricedBoonOffers: PricedBoonOffer[] = [];
  private readonly emptyBoonSlots = new Set<number>();
  private readonly emptyPricedBoonSlots = new Set<number>();
  private readonly frozenBoonSlots = new Map<number, IBoonModifier>();
  private readonly frozenPricedBoonSlots = new Map<number, PricedBoonOffer>();
  get offerSlots(): ShopOfferSlots { return this.slots; }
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
  get boonRerollCost(): number { return this.boonRerollPrice; }
  boonOfferAt(index: number): IBoonModifier | null { return this.emptyBoonSlots.has(index) ? null : this.offeredBoons[index] ?? null; }
  nyarlathotepOfferAt(index: number): PricedBoonOffer | null {
    if (this.emptyPricedBoonSlots.has(index)) return null;
    return this.pricedBoonOffers[index] ?? null;
  }
  canBuyNyarlathotepOffer(index: number): boolean {
    const offer = this.nyarlathotepOfferAt(index);
    return !!offer && offer.price <= this.soulWallet.balance
      && (this.boonCounts.get(offer.boon.id) ?? 0) + offer.stacks <= offer.boon.stackLimit;
  }
  isBoonSlotFrozen(index: number, priced = false): boolean { return priced ? this.frozenPricedBoonSlots.has(index) : this.frozenBoonSlots.has(index); }
  toggleBoonSlotFreeze(index: number, priced = false): boolean {
    if (priced) {
      if (this.frozenPricedBoonSlots.has(index)) { this.frozenPricedBoonSlots.delete(index); return false; }
      const offer = this.nyarlathotepOfferAt(index);
      if (!offer) return false;
      this.frozenPricedBoonSlots.set(index, offer);
      return true;
    }
    if (this.frozenBoonSlots.has(index)) { this.frozenBoonSlots.delete(index); return false; }
    const offer = this.boonOfferAt(index);
    if (!offer) return false;
    this.frozenBoonSlots.set(index, offer);
    return true;
  }
  constructor(seed: string | number, readonly soulWallet: ISoulWallet = new SoulWallet(GAME_CONFIG.shop.initialSouls), registry: IModifierRegistry = MODIFIER_REGISTRY) {
    this.rng = new SeededRng(seed); this.registry = registry; this.refreshAllOffers();
  }
  configureDraft(round: number, homecoming = false, context: { cult?: string; boss?: string; mechanics?: readonly string[] } = {}): void {
    this.nyaRcolepticShopOpen = false;
    this.eligibilityContext = { ...context, homecoming };
    const unlocked = (homecoming ? ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'] : ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient']).slice(0, Math.max(1, Math.min(6, homecoming ? round : round + 1))) as ModifierTier[];
    this.allowedTiers = unlocked;
    // Round is the round whose shop is being prepared: shops after rounds 3 and 4
    // are rounds 4 and 5, so prune one then two lowest hazard tiers respectively.
    const prunedTiers = Math.min(2, Math.max(0, round - 3));
    this.allowedHazardTiers = unlocked.slice(prunedTiers);
    this.boonRerollPrice = 1;
    this.emptyBoonSlots.clear(); this.emptyPricedBoonSlots.clear();
    this.refreshAllOffers();
  }
  /** Rolls a clean Boon-only mid-run shop without inheriting intermission offers or quota. */
  openNyaRcolepticShop(): void {
    this.nyaRcolepticShopOpen = true;
    this.purchasedHeartRecoverySlots.clear();
    this.forcedHazardPicksRemaining = 0;
    this.emptyBoonSlots.clear(); this.emptyPricedBoonSlots.clear();
    this.frozenBoonSlots.clear(); this.frozenPricedBoonSlots.clear();
    this.recomputeOfferSlots();
    this.refreshBoonOffers();
    this.offeredHazards = [];
  }
  closeNyaRcolepticShop(): void { if (!this.nyaRcolepticShopOpen) return; this.nyaRcolepticShopOpen = false; this.purchasedHeartRecoverySlots.clear(); this.recomputeOfferSlots(); this.refreshAllOffers(); }
  get nyarlathotepOffers(): readonly PricedBoonOffer[] {
    return Array.from({ length: this.slots.boons }, (_, index) => this.nyarlathotepOfferAt(index)).filter((offer): offer is PricedBoonOffer => !!offer);
  }
  buyNyarlathotepOffer(offer: PricedBoonOffer, slotIndex?: number): boolean {
    const index = slotIndex ?? this.pricedBoonOffers.findIndex(candidate => candidate === offer || candidate.boon.id === offer.boon.id && candidate.stacks === offer.stacks && candidate.price === offer.price);
    const currentOffer = this.nyarlathotepOfferAt(index);
    if (!currentOffer || currentOffer.boon.id !== offer.boon.id || currentOffer.stacks !== offer.stacks || currentOffer.price !== offer.price
      || !this.canBuyNyarlathotepOffer(index)) return false;
    if (!this.buyBoonBundle(offer.boon.id, offer.stacks, offer.price)) return false;
    this.emptyPricedBoonSlots.add(index); this.frozenPricedBoonSlots.delete(index);
    return true;
  }
  draftHazardSlot(index: number): IHazardModifier {
    if (!this.forcedHazardPicksRemaining) throw new Error('No forced Blight picks remain in this shop');
    const selected = this.offeredHazards[index] ?? (this.offeredHazards.length ? this.rng.pick(this.offeredHazards) : null);
    if (!selected) throw new Error('No Blight offers are available');
    this.recordHazard(selected); this.forcedHazardPicksRemaining--; this.refreshBlightOffers(); return selected;
  }
  draftBoonSlot(index: number): IBoonModifier {
    const selected = this.boonOfferAt(index) ?? (index < 0 || index >= this.slots.boons
      ? this.offeredBoons.length ? this.rng.pick(this.offeredBoons) : null : null);
    if (!selected) throw new Error('That Boon slot is empty');
    const cost = modifierBasePrice(selected);
    if (this.soulWallet.balance < cost) throw new Error('Not enough Banked Souls');
    this.soulWallet.spend(cost); this.recordBoon(selected, cost); this.emptyBoonSlots.add(index); this.frozenBoonSlots.delete(index); this.syncOfferSlots(); return selected;
  }
  buyBoon(id: string, price?: number, slotIndex?: number): boolean {
    const item = this.registry.getBoon(id); const cost = price ?? (item ? modifierBasePrice(item) : 0);
    if (!item || this.soulWallet.balance < cost || (this.boonCounts.get(item.id) ?? 0) >= item.stackLimit) return false;
    const purchasedSlot = slotIndex !== undefined
      ? this.boonOfferAt(slotIndex)?.id === item.id ? slotIndex : -1
      : this.offeredBoons.findIndex((offer, index) => offer.id === item.id && !this.emptyBoonSlots.has(index));
    if (slotIndex !== undefined && purchasedSlot < 0) return false;
    this.soulWallet.spend(cost); this.recordBoon(item, cost);
    if (purchasedSlot >= 0) { this.emptyBoonSlots.add(purchasedSlot); this.frozenBoonSlots.delete(purchasedSlot); }
    this.syncOfferSlots(); return true;
  }
  buyBoonBundle(id: string, stacks: number, price: number): boolean {
    const item = this.registry.getBoon(id);
    if (!item || !Number.isInteger(stacks) || stacks < 1 || stacks > item.stackLimit) return false;
    if ((this.boonCounts.get(item.id) ?? 0) + stacks > item.stackLimit || this.soulWallet.balance < price) return false;
    this.soulWallet.spend(price);
    const unitCost = Math.floor(price / stacks);
    for (let i = 0; i < stacks; i++) this.recordBoon(item, i === stacks - 1 ? price - unitCost * (stacks - 1) : unitCost);
    this.syncOfferSlots();
    return true;
  }
  rerollBoons(): boolean {
    const price = this.boonRerollPrice;
    if (!this.soulWallet.spend(price)) return false;
    this.boonRerollPrice += 1;
    this.emptyBoonSlots.clear(); this.emptyPricedBoonSlots.clear();
    this.refreshBoonOffers();
    return true;
  }
  resolveOneShotBoon(id: string, refund: boolean): number {
    let index = -1;
    for (let i = this.boonInventory.length - 1; i >= 0; i -= 1) if (this.boonInventory[i]?.id === id) { index = i; break; }
    if (index < 0) return 0;
    const paymentIndex = this.boonInventory.slice(0, index).filter(item => item.id === id).length;
    this.boonInventory.splice(index, 1);
    const payments = this.boonPayments.get(id) ?? [];
    const paid = payments.splice(paymentIndex, 1)[0] ?? 0;
    if (!payments.length) this.boonPayments.delete(id);
    else this.boonPayments.set(id, payments);
    const remaining = Math.max(0, (this.boonCounts.get(id) ?? 1) - 1);
    if (remaining) this.boonCounts.set(id, remaining); else this.boonCounts.delete(id);
    if (refund) {
      this.soulWallet.add(paid);
      this.emptyPricedBoonSlots.clear();
      this.frozenPricedBoonSlots.clear();
      this.refreshPricedBoonOffers();
    }
    this.syncOfferSlots();
    return refund ? paid : 0;
  }
  buyHazard(id: string): boolean {
    const item = this.registry.getHazard(id);
    if (!item || this.forcedHazardPicksRemaining <= 0) return false;
    if (this.hazardInventory.filter(hazard => hazard.id === id).length >= this.hazardStackLimit(id)) return false;
    this.recordHazard(item); this.forcedHazardPicksRemaining--; this.refreshBlightOffers(); return true;
  }
  setForcedHazardPicks(count: number): void { if (!Number.isInteger(count) || count < 0) throw new RangeError('Forced Blight pick count must be a non-negative integer'); this.forcedHazardPicksRemaining = count; }
  addHazardToInventory(id: string): void { const item = this.registry.getHazard(id); if (item) this.recordHazard(item); }
  addTemporaryHazardToInventory(id: string, intruderId: string): void {
    const modifier = this.registry.getHazard(id);
    const sigil = this.registry.getBoon('SIGIL_SEVERANCE');
    const chance = blightNegationChance('SIGIL_SEVERANCE', this.boonCounts.get('SIGIL_SEVERANCE') ?? 0, true, sigil?.statDeltas?.temporaryBlightNegationChance ?? 0.25);
    if (!modifier || chance > 0 && this.rng.next() < chance) return;
    this.temporaryHazardInventory.push({ modifier: { ...modifier, temporary: true }, intruderId });
    if (modifier.activatesMechanic) this.refreshOffersForEligibilityChange();
  }
  addRandomTemporaryHazards(count: number, roundId: string): void {
    const pool = BLIGHT_CATALOG.filter(item => item.temporary);
    for (let index = 0; index < count && pool.length; index += 1) this.addTemporaryHazardToInventory(this.rng.pick(pool).id, roundId);
  }
  addRandomPermanentHazards(count: number): void {
    const pool = BLIGHT_CATALOG.filter(item => !item.temporary && item.id !== 'FOOL_S_BLIGHT');
    for (let index = 0; index < count && pool.length; index += 1) this.addHazardToInventory(this.rng.pick(pool).id);
  }
  removeTemporaryHazardForIntruder(intruderId: string): void {
    let mechanicsChanged = false;
    for (let i = this.temporaryHazardInventory.length - 1; i >= 0; i--) if (this.temporaryHazardInventory[i]?.intruderId === intruderId) {
      mechanicsChanged ||= !!this.temporaryHazardInventory[i]?.modifier.activatesMechanic;
      this.temporaryHazardInventory.splice(i, 1);
    }
    if (mechanicsChanged) this.refreshOffersForEligibilityChange();
  }
  addTemporaryBoonForIntruder(intruderId: string, count = 1): void {
    const pool = BOON_CATALOG.filter(item => isModifierEligible(item, this.modifierEligibilityContext()));
    for (let index = 0; index < count && pool.length; index += 1) this.temporaryBoonInventory.push({ modifier: this.rng.pick(pool), intruderId });
  }
  removeTemporaryBoonForIntruder(intruderId: string): void { for (let i = this.temporaryBoonInventory.length - 1; i >= 0; i--) if (this.temporaryBoonInventory[i]?.intruderId === intruderId) this.temporaryBoonInventory.splice(i, 1); }
  clearTemporaryBoons(): void { this.temporaryBoonInventory.splice(0); }
  temporaryHazards(): readonly { id: string; intruderId: string }[] { return this.temporaryHazardInventory.map(({ modifier, intruderId }) => ({ id: modifier.id, intruderId })); }
  clearTemporaryHazards(): void {
    const mechanicsChanged = this.temporaryHazardInventory.some(entry => !!entry.modifier.activatesMechanic);
    if (!this.temporaryHazardInventory.length) return;
    this.temporaryHazardInventory.splice(0);
    if (mechanicsChanged) this.refreshOffersForEligibilityChange();
  }
  clearInventory(): void { this.boonInventory.splice(0); this.temporaryBoonInventory.splice(0); this.hazardInventory.splice(0); this.temporaryHazardInventory.splice(0); this.boonCounts.clear(); this.boonPayments.clear(); this.refreshAllOffers(); }
  refundAndClearInventory(permanentHazardIds: readonly string[] = [], preservedBoonIds: readonly string[] = []): number {
    const preservedSet = new Set(preservedBoonIds);
    const preserved = this.boonInventory.filter(item => preservedSet.has(item.id));
    const refund = (this.boonInventory.length - preserved.length) * 5;
    this.clearInventory();
    for (const item of preserved) this.recordBoon(item, 0);
    for (const id of permanentHazardIds) this.addHazardToInventory(id);
    this.soulWallet.add(refund); if (this.soulWallet.balance < 5) this.soulWallet.add(5 - this.soulWallet.balance); this.refreshAllOffers(); return refund;
  }
  randomizeInventory(): void { for (let i = 0; i < this.boonInventory.length; i++) if (this.offeredBoons.length) this.boonInventory[i] = this.rng.pick(this.offeredBoons); for (let i = 0; i < this.hazardInventory.length; i++) if (this.offeredHazards.length) this.hazardInventory[i] = this.rng.pick(this.offeredHazards); this.refreshOffersForEligibilityChange(); }
  randomizeActiveModifierOnClick(rolls = 1): number {
    let changes = 0;
    for (let roll = 0; roll < Math.max(0, rolls); roll += 1) {
      const changed = this.rng.next() < 0.5 ? this.randomizeBoonInInventory() : this.randomizeBlightInInventory();
      if (changed) changes += 1;
    }
    return changes;
  }
  get hazardsRemainingToTake(): number { return this.forcedHazardPicksRemaining; }
  get temporaryHazardCount(): number { return this.temporaryHazardInventory.length; }
  boonStackLimit(id: string): number { return this.registry.getBoon(id)?.stackLimit ?? 0; }
  hazardStackLimit(id: string): number {
    const limit = this.registry.getHazard(id)?.stackLimit ?? 0;
    return id === 'TENT_SO_CRUEL' && !this.fecundityActive() ? Math.min(1, limit) : limit;
  }
  inventory(): { boons: readonly IBoonModifier[]; hazards: readonly IHazardModifier[] } { return { boons: [...this.boonInventory, ...this.temporaryBoonInventory.map(e => e.modifier)], hazards: [...this.hazardInventory, ...this.temporaryHazardInventory.map(e => e.modifier)] }; }
  private refreshAllOffers(): void {
    this.recomputeOfferSlots();
    this.refreshBoonOffers();
    this.refreshBlightOffers();
  }
  private refreshBoonOffers(): void {
    const boons = this.boonPool();
    this.offeredBoons = this.drawSlots(boons, this.slots.boons);
    for (const [index, offer] of this.frozenBoonSlots) if (index < this.slots.boons) this.offeredBoons[index] = offer;
    this.refreshPricedBoonOffers();
  }
  private refreshPricedBoonOffers(): void {
    const maxTier = this.allowedTiers.at(-1) ?? 'Common';
    this.pricedBoonOffers = this.drawSlots(
      this.shopEngine.nyarlathotepOffers(this.soulWallet.balance, maxTier, boon => isModifierEligible(boon, this.modifierEligibilityContext())),
      this.slots.boons,
    );
    for (const [index, offer] of this.frozenPricedBoonSlots) if (index < this.slots.boons) this.pricedBoonOffers[index] = offer;
  }
  private refreshBlightOffers(): void {
    this.offeredHazards = this.drawSlots(this.blightPool(), this.slots.blights);
  }
  private refreshOffersForEligibilityChange(): void {
    this.refreshBoonOffers();
    this.refreshBlightOffers();
  }
  private modifierEligibilityContext(): { homecoming?: boolean; cult?: string; boss?: string; mechanics?: readonly string[] } {
    const activeBlightMechanics = [...this.hazardInventory, ...this.temporaryHazardInventory.map(entry => entry.modifier)]
      .map(modifier => modifier.activatesMechanic).filter((mechanic): mechanic is string => !!mechanic);
    return { ...this.eligibilityContext, mechanics: [...new Set([...(this.eligibilityContext.mechanics ?? []), ...activeBlightMechanics])] };
  }
  private syncOfferSlots(): void {
    const previous = this.slots;
    this.recomputeOfferSlots();
    if (previous.boons !== this.slots.boons) {
    this.offeredBoons = this.resizeOffers(this.offeredBoons, this.boonPool(), this.slots.boons, item => item.id);
      const nyarlPool = this.shopEngine.nyarlathotepOffers(this.soulWallet.balance, this.allowedTiers.at(-1) ?? 'Common', boon => isModifierEligible(boon, this.modifierEligibilityContext()));
      this.pricedBoonOffers = this.resizeOffers(this.pricedBoonOffers, nyarlPool, this.slots.boons, offer => `${offer.boon.id}:${offer.stacks}:${offer.price}`);
      for (const index of this.frozenBoonSlots.keys()) if (index >= this.slots.boons) this.frozenBoonSlots.delete(index);
      for (const index of this.frozenPricedBoonSlots.keys()) if (index >= this.slots.boons) this.frozenPricedBoonSlots.delete(index);
      for (const index of this.emptyBoonSlots) if (index >= this.slots.boons) this.emptyBoonSlots.delete(index);
      for (const index of this.emptyPricedBoonSlots) if (index >= this.slots.boons) this.emptyPricedBoonSlots.delete(index);
      for (const [index, offer] of this.frozenBoonSlots) this.offeredBoons[index] = offer;
      for (const [index, offer] of this.frozenPricedBoonSlots) this.pricedBoonOffers[index] = offer;
      if (this.pricedBoonOffers.length === 0) this.refreshBoonOffers();
    }
    if (previous.blights !== this.slots.blights) this.offeredHazards = this.resizeOffers(this.offeredHazards, this.blightPool(), this.slots.blights, item => item.id);
  }
  private recomputeOfferSlots(): void {
    const boonStacks = (id: string) => this.boonInventory.filter(item => item.id === id).length;
    const blightStacks = (id: string) => this.hazardInventory.filter(item => item.id === id).length;
    this.slots = shopOfferSlots(boonStacks('BAZAAR_EXPANSION'), boonStacks('OMEN_VARIETY'), blightStacks('SCARCITY_CLAUSE'), blightStacks('NARROWED_FATE'));
    if (this.nyaRcolepticShopOpen) this.slots = { ...this.slots, blights: 0 };
  }
  private boonPool(): IBoonModifier[] { return BOON_CATALOG.filter(x => this.allowedTiers.includes(x.tier) && isModifierEligible(x, this.modifierEligibilityContext())); }
  private blightPool(): IHazardModifier[] { return BLIGHT_CATALOG.filter(x => this.allowedHazardTiers.includes(x.tier) && isModifierEligible(x, this.modifierEligibilityContext())
    && this.hazardInventory.filter(active => active.id === x.id).length < this.hazardStackLimit(x.id)); }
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
  private recordBoon(item: IBoonModifier, paid = modifierBasePrice(item)): void { const n = this.boonCounts.get(item.id) ?? 0; if (n < item.stackLimit) { this.boonInventory.push(item); this.boonCounts.set(item.id, n + 1); this.boonPayments.set(item.id, [...(this.boonPayments.get(item.id) ?? []), paid]); } }
  private randomizeBoonInInventory(): boolean {
    if (!this.boonInventory.length) return false;
    const index = this.rng.int(0, this.boonInventory.length);
    const original = this.boonInventory[index]!;
    const pool = BOON_CATALOG.filter(item => item.tier === original.tier && item.id !== original.id && (this.boonCounts.get(item.id) ?? 0) < item.stackLimit);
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
    const pool = BLIGHT_CATALOG.filter(item => item.tier === original.tier && item.id !== original.id && this.hazardInventory.filter(active => active.id === item.id).length < item.stackLimit);
    if (!pool.length) return false;
    const replacement = this.rng.pick(pool);
    this.hazardInventory[index] = replacement;
    this.refreshOffersForEligibilityChange();
    return true;
  }
  private recordHazard(item: IHazardModifier): void {
    const sigil = this.registry.getBoon('SIGIL_SEVERANCE');
    const chance = blightNegationChance('SIGIL_SEVERANCE', this.boonCounts.get('SIGIL_SEVERANCE') ?? 0, false, sigil?.statDeltas?.temporaryBlightNegationChance ?? 0.25);
    if (chance > 0 && this.rng.next() < chance) return;
    const count = this.hazardInventory.filter(x => x.id === item.id).length;
    if (count < this.hazardStackLimit(item.id)) {
      this.hazardInventory.push(item);
      this.syncOfferSlots();
      if (item.activatesMechanic) this.refreshOffersForEligibilityChange();
    }
  }
  private fecundityActive(): boolean {
    return this.eligibilityContext.cult === 'LILITH' || this.modifierEligibilityContext().mechanics?.includes('Fecundity') === true
      || [...this.hazardInventory, ...this.temporaryHazardInventory.map(entry => entry.modifier)].some(hazard => hazard.id === 'LOKI_S_2_CENTS');
  }
}
export type DraftSession = IShopDraftStub;
