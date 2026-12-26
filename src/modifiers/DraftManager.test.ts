import { describe, expect, it, vi } from 'vitest';
import { PINBALL_PARTS } from '../data/pinballParts';
import { DraftManager, bundlePrice, isFavoriteGameBoonUnlocked, nyarlathotepBracketFloor } from './DraftManager';
import { SCANNER_DISRUPTION_BLIGHT_IDS, timeBonusText, BOON_CATALOG, BLIGHT_CATALOG, MECHANIC_ACTIVATOR_BY_NAME, MECHANIC_DEPENDENCIES, MECHANIC_DEPENDENCY_ONLY_IDS, chainLightningProfile, NYARLATHOTEP_HEART_RECOVERY, RESERVED_MODIFIER_SLOTS, applyModifierDelta, blightNegationChance, isModifierEligible, modifierDelta, unlockedModifierTiers } from './ModifierCatalog';
import { blightBargainDiscount, boonBundlePrice, boonStackPrice, modifierBasePrice, nyarlathotepHeartRecoveryOffers, ShopEngine, shopOfferSlots } from './ShopEngine';
import { SoulWallet } from '../core/SoulWallet';
import { formatHazards } from '../ui/vitalSigns';
import { PLAIN_DESCRIPTIONS } from './PlainDescriptions';
import { CATEGORY_MODE_BLIGHT_IDS } from '../ui/BottomScanner';

describe('modifier catalog and draft lifecycle', () => {
  it('refunds all consumed Un/Re-cundity copies and refreshes offers in one resolution', () => {
    const wallet = new SoulWallet(30);
    const manager = new DraftManager('un-recundity-shop-refresh', wallet);
    manager.configureDraft(1, false, { cult: 'LILITH' });
    expect(manager.buyBoon('UN_RE_CUNDITY')).toBe(true);
    expect(manager.buyBoon('UN_RE_CUNDITY')).toBe(true);
    const refresh = vi.spyOn(manager as unknown as { refreshAllOffers: () => void }, 'refreshAllOffers');
    const returned = manager.resolveOneShotBoon('UN_RE_CUNDITY', true, 2);
    expect(returned).toBe(12);
    expect(wallet.balance).toBe(30);
    expect(manager.inventory().boons.some(item => item.id === 'UN_RE_CUNDITY')).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it('scales Boon prices by owned stacks and sums bundle copies at their successive rates', () => {
    expect([0, 1, 2].map(owned => boonStackPrice(7, owned))).toEqual([7, 14, 21]);
    expect(boonBundlePrice(7, 1, 2)).toBe(35);
    expect(boonStackPrice(Number.NaN, Number.NaN)).toBe(1);
  });
  it('lets TEST cult add and remove arbitrary modifiers without spending Souls or enforcing stack caps', () => {
    const wallet = new SoulWallet(3);
    const manager = new DraftManager('test-cult-shop', wallet);
    manager.configureDraft(1, false, { cult: 'TEST' });
    expect(manager.isTestCult).toBe(true);
    expect(manager.offerSlots).toEqual({ boons: 0, blights: 0 });
    expect(manager.offeredBoons).toHaveLength(0);
    expect(manager.offeredHazards).toHaveLength(0);
    manager.setForcedHazardPicks(3);
    expect(manager.hazardsRemainingToTake).toBe(0);
    expect(manager.testAddModifier('boon', 'CHAIN_LIGHTNING')).toBe(true);
    expect(manager.testAddModifier('boon', 'CHAIN_LIGHTNING')).toBe(true);
    expect(manager.inventory().boons.filter(item => item.id === 'CHAIN_LIGHTNING')).toHaveLength(2);
    expect(wallet.balance).toBe(3);
    expect(manager.testAddModifier('hazard', 'PLEASE_HOLD')).toBe(true);
    expect(manager.testRemoveModifier('hazard', 'PLEASE_HOLD')).toBe(true);
    expect(manager.inventory().hazards.some(item => item.id === 'PLEASE_HOLD')).toBe(false);
  });
  it("registers Randall's Favorite Game as a free-to-TEST Pinball-enabling Blight", () => {
    expect(BLIGHT_CATALOG.find(item => item.id === 'PINBALL_BLIGHT')).toMatchObject({ tier: 'Uncommon', stackLimit: 1, kind: 'BLIGHT' });
    const manager = new DraftManager('pinball-blight-test', new SoulWallet(0));
    manager.configureDraft(1, false, { cult: 'TEST' });
    expect(manager.testAddModifier('hazard', 'PINBALL_BLIGHT')).toBe(true);
    expect(manager.inventory().hazards.map(item => item.id)).toEqual(['PINBALL_BLIGHT']);
  });

  it('keeps Circuitwright tiered and stack-capped', () => {
    expect(BOON_CATALOG.find(item => item.id === 'PINBALL_PARTS_BOON')).toMatchObject({ tier: 'Uncommon', stackLimit: 1, kind: 'BOON' });
  });

  it('registers pool physics Boons, Borrowed Seconds, and opponent White with their intended tiers and caps', () => {
    expect(BOON_CATALOG.find(item => item.id === 'POOL_DRAG_REDUCTION')).toMatchObject({ tier: 'Common', stackLimit: 5 });
    expect(BOON_CATALOG.find(item => item.id === 'POOL_BALL_BOUNCE')).toMatchObject({ tier: 'Uncommon', stackLimit: 5 });
    expect(BOON_CATALOG.find(item => item.id === 'POOL_WALL_BOUNCE')).toMatchObject({ tier: 'Mythic', stackLimit: 5 });
    expect(BOON_CATALOG.find(item => item.id === 'MINIGAME_TIME_DILATION')).toMatchObject({ tier: 'Legendary', stackLimit: 3 });
    expect(BLIGHT_CATALOG.find(item => item.id === 'OPPONENT_WHITE_BLIGHT')).toMatchObject({ tier: 'Legendary', stackLimit: 1 });
    expect(BLIGHT_CATALOG.find(item => item.id === 'PINBALL_BLIGHT')?.name).toContain("Randall's Favorite Game");
  });
  it('keeps every TEST round shop slot-free and clears required Blight picks', () => {
    for (const round of [1, 2, 6, 12]) {
      const manager = new DraftManager(`test-shop-round-${round}`, new SoulWallet(100));
      manager.configureDraft(round, false, { cult: 'TEST' });
      manager.setForcedHazardPicks(5);
      expect(manager.offerSlots).toEqual({ boons: 0, blights: 0 });
      expect(manager.offeredBoons).toHaveLength(0);
      expect(manager.offeredHazards).toHaveLength(0);
      expect(manager.hazardsRemainingToTake).toBe(0);
    }
  });
  it('auto-grants the paired Chess Blight from either matching Boon, but never grants a Boon from a Blight', () => {
    const normal = new DraftManager('paired-chess-boon-draft', new SoulWallet(500));
    normal.configureDraft(4, false, { cult: 'LILITH' });
    expect(normal.buyBoon('CHESTER_BACKLINE_BOON', 0)).toBe(false); // No Chess board yet.
    normal.addHazardToInventory('CHESTER_S_FAVORITE_GAME');
    expect(normal.buyBoon('CHESTER_BACKLINE_BOON', 0)).toBe(true);
    expect(normal.inventory().hazards.map(item => item.id)).toContain('CHESTER_BACKLINE_BLIGHT');
    expect(normal.inventory().boons.map(item => item.id)).toContain('CHESTER_BACKLINE_BOON');

    const test = new DraftManager('paired-chess-test-shop', new SoulWallet(1));
    test.configureDraft(1, false, { cult: 'TEST' });
    expect(test.testAddModifier('boon', 'CHESTER_PAWN_BOON')).toBe(true);
    expect(test.inventory().hazards.filter(item => item.id === 'CHESTER_PAWN_BLIGHT')).toHaveLength(1);
    expect(test.testAddModifier('boon', 'CHESTER_PAWN_BOON')).toBe(true);
    expect(test.inventory().hazards.filter(item => item.id === 'CHESTER_PAWN_BLIGHT')).toHaveLength(1);
    expect(test.testRemoveModifier('boon', 'CHESTER_PAWN_BOON')).toBe(true);
    expect(test.inventory().hazards.some(item => item.id === 'CHESTER_PAWN_BLIGHT')).toBe(true);

    const blightOnly = new DraftManager('paired-chess-blight-only', new SoulWallet(1));
    blightOnly.configureDraft(1, false, { cult: 'TEST' });
    expect(blightOnly.testAddModifier('hazard', 'CHESTER_BACKLINE_BLIGHT')).toBe(true);
    expect(blightOnly.inventory().boons.some(item => item.id === 'CHESTER_BACKLINE_BOON')).toBe(false);
  });
  it('gates Chess and Pool Boons behind favorite-game Blights and grants the favorite on Blight purchase', () => {
    expect(isFavoriteGameBoonUnlocked('CHESTER_BACKLINE_BOON', [])).toBe(false);
    expect(isFavoriteGameBoonUnlocked('POOL_DRAG_REDUCTION', [])).toBe(false);
    expect(isFavoriteGameBoonUnlocked('CHESTER_BACKLINE_BOON', ['CHESTER_S_FAVORITE_GAME'])).toBe(true);
    expect(isFavoriteGameBoonUnlocked('POOL_DRAG_REDUCTION', ['PAUL_S_FAVORITE_GAME'])).toBe(true);
    expect([[], ['PAUL_S_FAVORITE_GAME'], ['MINA_S_FAVORITE_GAME']].map(held => isFavoriteGameBoonUnlocked('MINA_RIBBONS', held))).toEqual([false, false, true]);
    const chester = new DraftManager('chess-blight-purchase', new SoulWallet(100));
    chester.configureDraft(5, false, { cult: 'LILITH' });
    chester.setForcedHazardPicks(1);
    expect(chester.buyHazard('CHESTER_BACKLINE_BLIGHT')).toBe(true);
    expect(chester.inventory().hazards.map(item => item.id)).toEqual(expect.arrayContaining(['CHESTER_BACKLINE_BLIGHT', 'CHESTER_S_FAVORITE_GAME']));
    const paul = new DraftManager('pool-blight-purchase', new SoulWallet(100));
    paul.configureDraft(5, false, { cult: 'LILITH' });
    paul.setForcedHazardPicks(1);
    expect(paul.buyHazard('POOL_POCKET_REMOVAL')).toBe(true);
    expect(paul.inventory().hazards.map(item => item.id)).toEqual(expect.arrayContaining(['POOL_POCKET_REMOVAL', 'PAUL_S_FAVORITE_GAME']));
  });
  it('provides clear in-game copy for every Boon and Blight and describes key stack-scaled behaviors', () => {
    for (const item of [...BOON_CATALOG, ...BLIGHT_CATALOG]) {
      expect(PLAIN_DESCRIPTIONS[item.id], `${item.id} needs reviewed player-facing copy`).toBeDefined();
      expect(item.description).toBe(PLAIN_DESCRIPTIONS[item.id] + timeBonusText(item));
      expect(item.summary).toBe(item.description);
      expect(item.description).not.toMatch(/\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b|\b(?:Scope|Tier|Max Stack|What Stacks):/);
    }
    expect(BOON_CATALOG.find(item => item.id === 'VAULT_LOCK')?.description).toMatch(/round start.*protect.*Boon.*25 Souls.*50 Souls.*100 Souls/i);
    expect(BOON_CATALOG.find(item => item.id === 'OMNISCIENT_LENS')?.description).toMatch(/one copy.*main category.*two.*subcategory.*three.*color/i);
    expect(BOON_CATALOG.find(item => item.id === 'EARLY_WARNING_RING')?.description).toMatch(/every emoji once.*yellow.*blue.*half-second/i);
    expect(BLIGHT_CATALOG.find(item => item.id === 'LEAKING_LIFE')?.description).toMatch(/one-second minimum.*eight minus.*overflow/i);
    expect(BLIGHT_CATALOG.find(item => item.id === 'VOLATILE_DECK')?.description).toMatch(/unlocks every shop tier.*shop offer counts stay unchanged.*numeric.*special triggers/i);
    expect(BLIGHT_CATALOG.find(item => item.id === 'BLINDSPOT')?.description).toMatch(/switches the scanner to category mode/i);
    expect(BLIGHT_CATALOG.find(item => item.id === 'CORAL_CORRALLING')?.description).toMatch(/horizontally or vertically.*three copies.*diagonally/i);
    for (const id of CATEGORY_MODE_BLIGHT_IDS) expect(PLAIN_DESCRIPTIONS[id], `${id} must explain category mode`).toMatch(/switches the scanner to category mode/i);
  });
  it('matches the canonical v2.0 rosters with strict modifier kinds, clean copy, and explicit emoji icons', () => {
    const canonicalBoons = `TIMECUNDITY FOOL_S_BOON UN_RE_CUNDITY RUMPEL_S_BARGAIN TWIN_RESONANCE BROOD_VITALITY SIGIL_SEVERANCE HELPING_BUBBLE HARPOON POP_HELPER FROM_THE_SHALLOWS SOAP_NEEDLE TIDAL_WARD R_LYEH_BENEDICTION ECHO_POP OVERPRESSURE TEST RECAPTCHA HUMAN_MACHINE_LEARNING KELVINSECOND CALIBRATION_FLASH MONOCHROME_LENS QUADRANT_LOCK HOME_WARD SPOTOUT DIVISION CHAIN_LIGHTNING OUTLIER_INTUITION THESPIAN_S_GRACE COURT_CRIER WHISPERING_DECOY DEMAND_OF_KAREN_S GROUP_MENTALITY NYA_RN_BALL LUCID_ANCHOR BLACK_PHARAOH_FAVOR VAULT_LOCK UNBLINKING_EYE BAZAAR_EXPANSION OMEN_VARIETY NYA_RCOLEPTIC_SHOP STEADY_HAND SOUL_TITHE SOUL_LEDGER TRANSFUSION_PACT COSMIC_DIVIDEND VESSEL_WARD CRISP_TELEMETRY EARLY_WARNING_RING ATTRIBUTE_LOCK SUB_TAG_TETHER OMNISCIENT_LENS QUANTUM_RETICLE TRUE_SIGHT_MATRIX BLIGHT_BARGAIN CHESTER_BACKLINE_BOON CHESTER_PAWN_BOON CHESTER_RANDOM_PROMOTION_BOON POOL_DRAG_REDUCTION POOL_BALL_BOUNCE POOL_WALL_BOUNCE MINIGAME_TIME_DILATION PINBALL_PARTS_BOON PINBALL_SECOND_FLOOR_BOON MINA_RIBBONS MINA_CHAIN_POP MINA_FRESH_MANICURE`.split(' ');
    const canonicalBlights = `INTRUDING_INTRUDERS FOOL_S_BLIGHT LOKI_S_2_CENTS HALIA_S_HAZY_BLIGHTS ADDED_AMBIENCE WILD_PROLIFERATION LINGERING_CURSE MIRROR_MIRAGE POPIT_GIRL TENT_SO_CRUEL CORNER_TENDRIL DOUBLE_BUBBLE CORAL_CORRALLING BUBBLE_DRIFT THICKENED_MEMBRANE ABYSSAL_SWARM PLEASE_UNLOCK_RITUAL PLEASE_HOLD CHESTER_S_FAVORITE_GAME PAUL_S_FAVORITE_GAME POOL_POCKET_REMOVAL POOL_OPPONENT EIGHT_BALL_BLIGHT CHESTER_BACKLINE_BLIGHT CHESTER_PAWN_BLIGHT PINBALL_BLIGHT OPPONENT_WHITE_BLIGHT W4Y ADD_SPOT_DIFFERENCE_EXE DIRECTIONAL_INDICATION THE_MACHINE_IS_A_DEADLY_LASER MACHINE_LEARNING MIRROR_JITTER LINE_NOISE CURSOR_PIN BLINDSPOT IMPOSTER_IMPASTA DOUBLE_AGENT EXPANDED_FLOCK FLEETING_OMEN SCORCHED_GROUND INVERSION ADDITION POINTOUT CLANKER_THINK RA_NYA_OMIZER_RUN HATE_SPEECH THE_LAZING_CHAOS FEVERED_WHISPERS VOLATILE_DECK SCARCITY_CLAUSE NARROWED_FATE BRISK_DECAY HEAVY_HAND SOUL_TITHE_DEBT LEAKING_LIFE SOUL_BANKRUPTCY FRAGILE_VESSEL STATIC_FLICKER CHROMATIC_BLINDNESS SUB_TAG_SCRAMBLE SEAL_BREAKER BLIND_HORIZON SCRAMBLED_FREQUENCIES COMPLETE_ECLIPSE NARROWED_DECOY_TUNING EYED_SPIRAL MINA_S_FAVORITE_GAME MINA_EXTRA_FIZZ MINA_SMUDGED_LIPSTICK MINA_BUTTERFLY_MINES`.split(' ');
    expect(BOON_CATALOG.map(item => item.id).sort()).toEqual([...canonicalBoons].sort());
    expect(BLIGHT_CATALOG.map(item => item.id).sort()).toEqual([...canonicalBlights].sort());
    expect([...BOON_CATALOG, ...BLIGHT_CATALOG].some(item => /(?:BOON|BLIGHT)_DUD|\bDUD\b/i.test(item.id))).toBe(false);
    expect(BLIGHT_CATALOG.some(item => /Amorphous Chain Lightning|Puzzle Gate/i.test(item.name))).toBe(false);
    expect(BOON_CATALOG.some(boon => BLIGHT_CATALOG.some(blight => blight.id === boon.id))).toBe(false);
    const normalizedBoonNames = new Set(BOON_CATALOG.map(item => item.name.replace(/\p{Extended_Pictographic}/gu, '').replace(/[^a-z]/gi, '').toLowerCase()));
    expect(BLIGHT_CATALOG.some(item => normalizedBoonNames.has(item.name.replace(/\p{Extended_Pictographic}/gu, '').replace(/[^a-z]/gi, '').toLowerCase()))).toBe(false);
    for (const [items, kind] of [[BOON_CATALOG, 'BOON'], [BLIGHT_CATALOG, 'BLIGHT']] as const) {
      for (const item of items) {
        expect(item.kind).toBe(kind);
        expect(item.name).toMatch(/^\p{Extended_Pictographic}/u);
        expect(item.name).not.toMatch(/^(?:⚠️|▲)/u);
        expect(item.description).not.toMatch(/\*\*|Scope:|Tier:|What Stacks:|What Does Not Stack:/);
      }
    }
  });
  it('registers Chain Lightning only as a Hastur Mythic Boon with the canonical scales and clean copy', () => {
    expect(BOON_CATALOG.find(item => item.id === 'CHAIN_LIGHTNING')).toMatchObject({ kind: 'BOON', name: '⚡ Chain Lightning', roster: 'Hastur', scope: 'GOD_SPECIFIC', tier: 'Mythic', cost: 17, stackLimit: 3, description: expect.stringMatching(/each connection independently.*20%.*35%.*50%.*up to 3.*5.*7/i) });
    expect(BLIGHT_CATALOG.some(item => item.name.includes('Chain Lightning'))).toBe(false);
    for (const [stacks, chance, minimumTargets, maximumTargets] of [[1, .2, 2, 3], [2, .35, 2, 5], [3, .5, 3, 7]] as const) {
      expect(chainLightningProfile(stacks)).toEqual({ chance, minimumTargets, maximumTargets });
    }
    const manager = Array.from({ length: 100 }, (_, seed) => {
      const candidate = new DraftManager(`chain-lightning-boon-offer-${seed}`, new SoulWallet(100));
      candidate.configureDraft(5, false, { cult: 'HASTUR' });
      return candidate;
    }).find(candidate => candidate.offeredBoons.some(item => item.id === 'CHAIN_LIGHTNING'));
    expect(manager).toBeDefined();
    expect(manager!.offeredHazards.some(item => item.name.includes('Chain Lightning'))).toBe(false);
  });
  it('defines Nya-rcoleptic Heart Recovery at 10 Souls for one Heart and up to three slots', () => {
    expect(NYARLATHOTEP_HEART_RECOVERY).toEqual({ soulCost: 10, heartsRestored: 1, maxOfferSlots: 3 });
  });
  it('starts with three offers per category and applies additive slot modifiers with a one-slot minimum', () => {
    expect(shopOfferSlots()).toEqual({ boons: 3, blights: 3 });
    expect(shopOfferSlots(3, 2, 1, 0)).toEqual({ boons: 5, blights: 5 });
    expect(shopOfferSlots(0, 0, 2, 2)).toEqual({ boons: 1, blights: 1 });
    expect(shopOfferSlots(99, 99)).toEqual({ boons: 6, blights: 6 });
    expect(shopOfferSlots(1.9, 0, 0.9, -2)).toEqual({ boons: 4, blights: 3 });
    expect(shopOfferSlots(Number.NaN, Number.POSITIVE_INFINITY)).toEqual({ boons: 3, blights: 3 });
    const manager = new DraftManager('three-slots', new SoulWallet(100));
    expect(manager.offerSlots).toEqual({ boons: 3, blights: 3 });
    expect(manager.offeredBoons).toHaveLength(3);
    expect(manager.offeredHazards).toHaveLength(3);
  });
  it('grants a free reroll per Blight only while Blight Bargain is owned', () => {
    const withoutBoon = new DraftManager('no-blight-bargain', new SoulWallet(100));
    withoutBoon.addHazardToInventory('SOUL_BANKRUPTCY');
    expect(withoutBoon.boonRerollCost).toBeGreaterThan(0);
    const manager = new DraftManager('blight-bargain', new SoulWallet(100));
    expect(manager.buyBoon('BLIGHT_BARGAIN', 0)).toBe(true);
    expect(manager.buyBoon('BLIGHT_BARGAIN', 0)).toBe(true);
    const before = manager.soulWallet.balance;
    manager.addHazardToInventory('SOUL_BANKRUPTCY');
    expect(manager.boonRerollCost).toBe(0);
    expect(manager.rerollBoons()).toBe(true);
    expect(manager.soulWallet.balance).toBe(before);
    expect(manager.boonRerollCost).toBe(0);
    expect(manager.rerollBoons()).toBe(true);
    expect(manager.boonRerollCost).toBeGreaterThan(0);
  });
  it('rolls Blight Bargain discounts at 5% chance and 5% price reduction per stack', () => {
    expect(blightBargainDiscount(100, 1, 0.049)).toBe(95);
    expect(blightBargainDiscount(100, 1, 0.05)).toBe(100);
    expect(blightBargainDiscount(100, 3, 0.149)).toBe(85);
    expect(blightBargainDiscount(100, 3, 0.15)).toBe(100);
    expect(blightBargainDiscount(100, 0, 0)).toBe(100);
    expect(blightBargainDiscount(Number.NaN, 3, 0)).toBe(0);
    expect(blightBargainDiscount(100, 3, Number.NaN)).toBe(100);
  });
  it('keeps Blight Bargain prices scoped to the generated regular and Nya shop offers', () => {
    let regular: { manager: DraftManager; index: number; id: string; price: number } | undefined;
    let nya: { manager: DraftManager; index: number; offer: NonNullable<ReturnType<DraftManager['nyarlathotepOfferAt']>> } | undefined;
    for (let seed = 0; seed < 60 && !regular; seed += 1) {
      const manager = new DraftManager(`blight-bargain-shop-regular-${seed}`, new SoulWallet(100));
      for (let stack = 0; stack < 3; stack += 1) manager.buyBoon('BLIGHT_BARGAIN', 0);
      manager.configureDraft(5);
      for (let index = 0; index < manager.offerSlots.boons; index += 1) {
        const offer = manager.boonOfferAt(index);
        if (offer && manager.boonPriceAt(index) < modifierBasePrice(offer)) { regular = { manager, index, id: offer.id, price: manager.boonPriceAt(index) }; break; }
      }
    }
    for (let seed = 0; seed < 60 && !nya; seed += 1) {
      const manager = new DraftManager(`blight-bargain-shop-nya-${seed}`, new SoulWallet(100));
      for (let stack = 0; stack < 3; stack += 1) manager.buyBoon('BLIGHT_BARGAIN', 0);
      manager.configureDraft(5);
      manager.openNyaRcolepticShop();
      for (let index = 0; index < manager.offerSlots.boons; index += 1) {
        const offer = manager.nyarlathotepOfferAt(index);
        if (offer && offer.price < boonBundlePrice(modifierBasePrice(offer.boon), 0, offer.stacks)) { nya = { manager, index, offer }; break; }
      }
    }
    expect(regular).toBeDefined();
    expect(nya).toBeDefined();
    const regularBalance = regular!.manager.soulWallet.balance;
    expect(regular!.manager.buyBoon(regular!.id, undefined, regular!.index)).toBe(true);
    expect(regular!.manager.soulWallet.balance).toBe(regularBalance - regular!.price);
    const nyaBalance = nya!.manager.soulWallet.balance;
    expect(nya!.manager.buyNyarlathotepOffer(nya!.offer, nya!.index)).toBe(true);
    expect(nya!.manager.soulWallet.balance).toBe(nyaBalance - nya!.offer.price);
  });
  it('grants Demand of Karen free Boon picks in each generated shop', () => {
    const manager = new DraftManager('demand-of-karens-free-pick', new SoulWallet(100));
    for (let stack = 0; stack < 3; stack += 1) expect(manager.buyBoon('DEMAND_OF_KAREN_S', 0)).toBe(true);
    manager.configureDraft(5);
    expect(manager.freeBoonOffersRemaining).toBe(3);
    expect(manager.boonPriceAt(0)).toBe(0);
    manager.draftBoonSlot(0);
    expect(manager.freeBoonOffersRemaining).toBe(2);
  });
  it('stores the chosen Vault Lock Boon protection set for the boss reset', () => {
    const manager = new DraftManager('vault-protection', new SoulWallet(100));
    manager.configureDraft(1, false, { cult: 'LILITH' });
    for (let stack = 0; stack < 3; stack += 1) expect(manager.buyBoon('VAULT_LOCK', 0)).toBe(true);
    expect(manager.buyBoon('TWIN_RESONANCE', 0)).toBe(true);
    manager.setProtectedBoons(['TWIN_RESONANCE'], manager.protectedBoonCapacity());
    expect(manager.protectedBoons()).toEqual(['TWIN_RESONANCE']);
    manager.refundAndClearInventory([], manager.protectedBoons());
    expect(manager.inventory().boons.map(item => item.id)).toEqual(['TWIN_RESONANCE']);
  });
  it('Volatile Deck opens all shop tiers, preserves offer count, and removes inventory stack caps', () => {
    const manager = new DraftManager('volatile-deck-shop-limits', new SoulWallet(10_000));
    manager.addHazardToInventory('VOLATILE_DECK');
    manager.configureDraft(1);
    expect(manager.offerSlots.boons).toBe(3);
    expect(manager.offeredBoons).toHaveLength(3);
    expect(manager.hazardStackLimit('VOLATILE_DECK')).toBe(Number.POSITIVE_INFINITY);
    for (let stack = 0; stack < 5; stack += 1) expect(manager.buyBoon('STEADY_HAND', 0)).toBe(true);
    expect(manager.inventory().boons.filter(item => item.id === 'STEADY_HAND')).toHaveLength(5);
    for (let stack = 0; stack < 5; stack += 1) manager.addHazardToInventory('SCARCITY_CLAUSE');
    expect(manager.inventory().hazards.filter(item => item.id === 'SCARCITY_CLAUSE')).toHaveLength(5);
    manager.addHazardToInventory('VOLATILE_DECK');
    manager.addHazardToInventory('SOUL_BANKRUPTCY');
    expect(manager.buyBoon('DEMAND_OF_KAREN_S', 0)).toBe(true);
    manager.configureDraft(1);
    expect(manager.freeBoonOffersRemaining).toBe(2);
    expect(manager.boonRerollCost).toBe(3);
  });
  it('prunes only the lowest Blight tiers after rounds 3 and 4, independently of unlocks and quotas', () => {
    const manager = new DraftManager('hazard-tier-pruning', new SoulWallet(100));
    manager.configureDraft(3);
    expect(manager.hazardTiersAvailable).toEqual(['Common', 'Uncommon', 'Rare', 'Mythic']);
    manager.configureDraft(4);
    expect(manager.hazardTiersAvailable).toEqual(['Uncommon', 'Rare', 'Mythic', 'Legendary']);
    manager.setForcedHazardPicks(3);
    expect(manager.hazardsRemainingToTake).toBe(3);
    manager.configureDraft(5);
    expect(manager.hazardTiersAvailable).toEqual(['Rare', 'Mythic', 'Legendary', 'Ancient']);
    expect(manager.hazardsRemainingToTake).toBe(3);
    manager.configureDraft(6);
    expect(manager.hazardTiersAvailable).toEqual(['Rare', 'Mythic', 'Legendary', 'Ancient']);
  });
  it('applies the same two-step Blight pruning to Homecoming while preserving round tier unlocks', () => {
    const manager = new DraftManager('homecoming-hazard-pruning', new SoulWallet(100));
    manager.configureDraft(4, true);
    expect(manager.hazardTiersAvailable).toEqual(['Uncommon', 'Rare', 'Mythic']);
    manager.configureDraft(5, true);
    expect(manager.hazardTiersAvailable).toEqual(['Rare', 'Mythic', 'Legendary']);
    manager.configureDraft(6, true);
    expect(manager.hazardTiersAvailable).toEqual(['Rare', 'Mythic', 'Legendary', 'Ancient']);
  });
  it('refreshes only Blight offers after a Blight pick and keeps Boon offers until an explicit reroll', () => {
    const manager = new DraftManager('separate-offer-refresh', new SoulWallet(100));
    manager.configureDraft(5);
    manager.setForcedHazardPicks(1);
    const boons = manager.offeredBoons;
    const blights = manager.offeredHazards;
    const selectedBlight = blights.find(item => !item.activatesMechanic && !item.mechanic && !['CHESTER_S_FAVORITE_GAME', 'PAUL_S_FAVORITE_GAME', 'CHESTER_BACKLINE_BLIGHT', 'CHESTER_PAWN_BLIGHT', 'EIGHT_BALL_BLIGHT', 'OPPONENT_WHITE_BLIGHT', 'POOL_POCKET_REMOVAL', 'POOL_OPPONENT'].includes(item.id) && !item.id.startsWith('MINA_') && !SCANNER_DISRUPTION_BLIGHT_IDS.has(item.id))!;
    expect(selectedBlight).toBeDefined();
    expect(manager.buyHazard(selectedBlight.id)).toBe(true);
    expect(manager.offeredBoons).toBe(boons);
    expect(manager.offeredHazards).not.toBe(blights);
  });
  it('charges 1 Soul then increases the Boon reroll cost by 1, resetting on each fresh round shop', () => {
    const wallet = new SoulWallet(10);
    const manager = new DraftManager('boon-reroll-price', wallet);
    manager.configureDraft(3);
    const blights = manager.offeredHazards;
    const firstBoons = manager.offeredBoons;
    expect(manager.boonRerollCost).toBe(1);
    expect(manager.rerollBoons()).toBe(true);
    expect(wallet.balance).toBe(9);
    expect(manager.boonRerollCost).toBe(2);
    expect(manager.offeredBoons).not.toBe(firstBoons);
    expect(manager.offeredHazards).toBe(blights);
    expect(manager.rerollBoons()).toBe(true);
    expect(wallet.balance).toBe(7);
    expect(manager.boonRerollCost).toBe(3);
    const priorRoundBoons = manager.offeredBoons;
    const priorRoundBlights = manager.offeredHazards;
    manager.configureDraft(3);
    expect(manager.boonRerollCost).toBe(1);
    expect(manager.offeredBoons).not.toBe(priorRoundBoons);
    expect(manager.offeredHazards).not.toBe(priorRoundBlights);
    wallet.set(0);
    expect(manager.rerollBoons()).toBe(false);
    expect(manager.boonRerollCost).toBe(1);
  });
  it('opens Nya-rcoleptic Shop without mutating the regular shop offers, quota, or slot counts', () => {
    const manager = new DraftManager('nya-rcoleptic-fresh-shop', new SoulWallet(100));
    manager.configureDraft(5);
    manager.setForcedHazardPicks(3);
    const regularBoons = manager.offeredBoons;
    const regularBlights = manager.offeredHazards;
    const regularSlots = manager.offerSlots;
    manager.openNyaRcolepticShop();
    expect(manager.offeredBoons).toBe(regularBoons);
    expect(manager.offeredHazards).toBe(regularBlights);
    expect(manager.offerSlots.blights).toBe(0);
    expect(manager.hazardsRemainingToTake).toBe(0);
    expect(manager.isNyaRcolepticShopOpen).toBe(true);
    expect(manager.openNyaRcolepticShop()).toBe(false);
    expect(() => manager.draftBoonSlot(0)).toThrow('Regular Boon slots are unavailable in the Nyarcoleptic Shop');
    expect(() => manager.draftHazardSlot(0)).toThrow('No forced Blight picks remain in this shop');
    manager.closeNyaRcolepticShop();
    expect(manager.offerSlots).toEqual(regularSlots);
    expect(manager.hazardsRemainingToTake).toBe(3);
    expect(manager.offeredBoons).toBe(regularBoons);
    expect(manager.offeredHazards).toBe(regularBlights);
  });
  it('keeps regular and Nya-rcoleptic frozen Boon pools independent', () => {
    const manager = new DraftManager('nya-freeze-isolation', new SoulWallet(100));
    manager.configureDraft(5);
    expect(manager.toggleBoonSlotFreeze(1)).toBe(true);
    manager.openNyaRcolepticShop();
    const nyaIndex = Array.from({ length: manager.offerSlots.boons }, (_, index) => index).find(index => manager.nyarlathotepOfferAt(index));
    expect(nyaIndex).toBeDefined();
    expect(manager.toggleBoonSlotFreeze(nyaIndex!, true)).toBe(true);
    expect(manager.isBoonSlotFrozen(1)).toBe(true);
    expect(manager.toggleBoonSlotFreeze(1)).toBe(false);
    expect(manager.isBoonSlotFrozen(1)).toBe(true);
    manager.closeNyaRcolepticShop();
    expect(manager.isBoonSlotFrozen(1)).toBe(true);
    expect(manager.isBoonSlotFrozen(nyaIndex!, true)).toBe(false);
  });
  it('keeps paid reroll pricing and Blight-granted free rerolls isolated between shops', () => {
    const wallet = new SoulWallet(100);
    const manager = new DraftManager('nya-reroll-isolation', wallet);
    manager.configureDraft(5);
    expect(manager.buyBoon('BLIGHT_BARGAIN')).toBe(true);
    manager.setForcedHazardPicks(1);
    expect(manager.buyHazard('BRISK_DECAY')).toBe(true);
    expect(manager.boonRerollCost).toBe(0);
    const regularBoons = manager.offeredBoons;
    const regularHazards = manager.offeredHazards;
    manager.openNyaRcolepticShop();
    expect(manager.boonRerollCost).toBe(1);
    const balance = wallet.balance;
    expect(manager.rerollBoons()).toBe(true);
    expect(wallet.balance).toBe(balance - 1);
    expect(manager.boonRerollCost).toBe(2);
    expect(manager.offeredBoons).toBe(regularBoons);
    expect(manager.offeredHazards).toBe(regularHazards);
    expect(manager.buyHazard('BRISK_DECAY')).toBe(false);
    manager.closeNyaRcolepticShop();
    expect(manager.boonRerollCost).toBe(0);
    const afterNya = wallet.balance;
    expect(manager.rerollBoons()).toBe(true);
    expect(wallet.balance).toBe(afterNya);
  });
  it('dispatches Bargain Rack Blight-acquired and reroll hooks from actual shop actions', () => {
    const manager = new DraftManager('bargain-rack-hook-dispatch', new SoulWallet(100));
    manager.configureDraft(5);
    manager.restoreInventory({ boons: ['BLIGHT_BARGAIN', 'DEMAND_OF_KAREN_S'], hazards: [] });
    const hooks: string[] = [];
    manager.setSynergyHookListener((id, hook) => hooks.push(`${id}:${hook}`));
    manager.addHazardToInventory('BRISK_DECAY');
    expect(hooks).toContain('BARGAIN_RACK:blight-acquired');
    expect(manager.rerollBoons()).toBe(true);
    expect(hooks).toContain('BARGAIN_RACK:reroll');
  });
  it('keeps Fracture Echo round-locked temporary Blights through intruder resolution and promotes only unlocked entries', () => {
    const manager = new DraftManager('fracture-echo-round-lock', new SoulWallet(0));
    manager.addTemporaryHazardToInventory('BRISK_DECAY', 'locked');
    manager.addTemporaryHazardToInventory('DOUBLE_BUBBLE', 'promoted');
    expect(manager.lockTemporaryHazardsForRound(1)).toBe(1);
    manager.removeTemporaryHazardForIntruder('locked');
    expect(manager.temporaryHazards()).toHaveLength(2);
    expect(manager.convertTemporaryHazardsToPermanent(2)).toBe(1);
    expect(manager.temporaryHazards()).toHaveLength(1);
    manager.clearTemporaryHazards();
    expect(manager.temporaryHazards()).toHaveLength(0);
  });
  it('uses Sigil Sever temporary Boons for mitigation and carries a severed-Blight refresh nudge into the next Fool grant', () => {
    const manager = new DraftManager('sigil-sever-refresh-nudge', new SoulWallet(0));
    manager.restoreInventory({ boons: ['SIGIL_SEVERANCE', 'FOOL_S_BOON'], hazards: [] });
    manager.addTemporaryBoonForIntruder('boon-a', 2);
    for (let attempt = 0; attempt < 20 && !manager.temporaryHazards().length; attempt += 1)
      manager.addTemporaryHazardToInventory('BRISK_DECAY', `sever-${attempt}`);
    const severed = manager.temporaryHazards()[0];
    expect(severed).toBeDefined();
    manager.removeTemporaryHazardForIntruder(severed!.intruderId);
    const before = manager.inventory().boons.length;
    manager.addTemporaryBoonForIntruder('boon-next', 1);
    expect(manager.inventory().boons.length).toBe(before + 2);
  });
  it('clears stale purchased and frozen slot markers so the next shop opens complete without a recovery reroll', () => {
    const manager = new DraftManager('clean-shop-after-clear', new SoulWallet(100));
    manager.configureDraft(5);
    expect(manager.buyBoon(manager.boonOfferAt(0)!.id, undefined, 0)).toBe(true);
    expect(manager.boonOfferAt(0)).toBeNull();
    expect(manager.toggleBoonSlotFreeze(1)).toBe(true);
    manager.setForcedHazardPicks(2);
    manager.clearInventory();
    manager.configureDraft(5);
    expect(manager.offerSlots).toEqual({ boons: 3, blights: 3 });
    expect(Array.from({ length: 3 }, (_, index) => manager.boonOfferAt(index)).every(Boolean)).toBe(true);
    expect(manager.offeredHazards).toHaveLength(3);
    expect(manager.isBoonSlotFrozen(1)).toBe(false);
    expect(manager.hazardsRemainingToTake).toBe(0);
  });
  it('prices Heart Recovery at 10 Souls and allows one purchase per slot per shop opening', () => {
    const wallet = new SoulWallet(100);
    const manager = new DraftManager('nya-heart-slots', wallet);
    expect(manager.buyBoon('NYA_RCOLEPTIC_SHOP')).toBe(true);
    manager.openNyaRcolepticShop();
    expect(nyarlathotepHeartRecoveryOffers(1)).toEqual([{ slot: 0, cost: 10, heartsRestored: 1 }]);
    expect(manager.heartRecoveryOffers).toHaveLength(1);
    expect(manager.canBuyHeartRecovery(0)).toBe(true);
    expect(manager.buyHeartRecovery(0)).toBe(true);
    expect(wallet.balance).toBe(78);
    expect(manager.canBuyHeartRecovery(0)).toBe(false);
    expect(manager.buyHeartRecovery(0)).toBe(false);
    manager.closeNyaRcolepticShop();
    manager.openNyaRcolepticShop();
    expect(manager.canBuyHeartRecovery(0)).toBe(true);
    expect(manager.buyHeartRecovery(0)).toBe(true);
    expect(wallet.balance).toBe(68);
  });
  it('offers one Heart slot per Nya-rcoleptic Shop stack and blocks purchases below the Soul price', () => {
    const wallet = new SoulWallet(100);
    const manager = new DraftManager('nya-heart-slots-scaled', wallet);
    for (let stack = 0; stack < 3; stack += 1) expect(manager.buyBoon('NYA_RCOLEPTIC_SHOP')).toBe(true);
    manager.openNyaRcolepticShop();
    expect(manager.heartRecoveryOffers).toHaveLength(3);
    wallet.set(9);
    expect(manager.canBuyHeartRecovery(0)).toBe(false);
    expect(manager.buyHeartRecovery(0)).toBe(false);
    expect(wallet.balance).toBe(9);
  });
  it('leaves purchased Boon slots empty until reroll and carries frozen Boons through rerolls and into the next shop', () => {
    const manager = new DraftManager('frozen-boon-slots', new SoulWallet(100));
    manager.configureDraft(4);
    const purchased = manager.boonOfferAt(0)!;
    const frozen = manager.boonOfferAt(1)!;
    expect(manager.buyBoon(purchased.id, undefined, 0)).toBe(true);
    expect(manager.boonOfferAt(0)).toBeNull();
    expect(manager.boonOfferAt(1)?.id).toBe(frozen.id);
    expect(manager.toggleBoonSlotFreeze(1)).toBe(true);
    expect(manager.rerollBoons()).toBe(true);
    expect(manager.boonOfferAt(0)).not.toBeNull();
    expect(manager.boonOfferAt(1)?.id).toBe(frozen.id);
    expect(manager.isBoonSlotFrozen(1)).toBe(true);
    manager.configureDraft(4);
    expect(manager.boonOfferAt(1)?.id).toBe(frozen.id);
    expect(manager.isBoonSlotFrozen(1)).toBe(true);
  });
  it('empties only the clicked regular Boon slot and rejects stale repeat purchases', () => {
    const manager = new DraftManager('single-boon-slot-purchase', new SoulWallet(100));
    manager.configureDraft(4);
    const offers = Array.from({ length: manager.offerSlots.boons }, (_, index) => manager.boonOfferAt(index));
    const chosen = offers[1]!;
    expect(manager.buyBoon(chosen.id, undefined, 1)).toBe(true);
    expect(manager.boonOfferAt(1)).toBeNull();
    for (let index = 0; index < offers.length; index += 1) {
      if (index !== 1) expect(manager.boonOfferAt(index)?.id).toBe(offers[index]?.id);
    }
    const balance = manager.soulWallet.balance;
    expect(manager.buyBoon(chosen.id, undefined, 1)).toBe(false);
    expect(manager.soulWallet.balance).toBe(balance);
    expect(manager.boonOfferAt(0)?.id).toBe(offers[0]?.id);
    expect(manager.boonOfferAt(2)?.id).toBe(offers[2]?.id);
  });
  it('keeps unpurchased Nyarlathotep bundle slots stable after balance and stack eligibility change', () => {
    const wallet = new SoulWallet(100);
    const manager = new DraftManager('stable-priced-boon-slots', wallet);
    manager.configureDraft(5, false, { cult: 'NYARLATHOTEP', boss: 'NYARLATHOTEP' });
    manager.openNyaRcolepticShop();
    const offers = Array.from({ length: manager.offerSlots.boons }, (_, index) => manager.nyarlathotepOfferAt(index));
    const chosenIndex = offers.findIndex(offer => !!offer && offer.price > 50);
    expect(chosenIndex).toBeGreaterThanOrEqual(0);
    const chosen = offers[chosenIndex]!;
    expect(manager.buyNyarlathotepOffer(chosen, chosenIndex)).toBe(true);
    expect(manager.nyarlathotepOfferAt(chosenIndex)).toBeNull();
    for (let index = 0; index < offers.length; index += 1) {
      if (index === chosenIndex) continue;
      expect(manager.nyarlathotepOfferAt(index)).toEqual(offers[index]);
      expect(manager.canBuyNyarlathotepOffer(index)).toBe(false);
    }
    const balance = wallet.balance;
    expect(manager.buyNyarlathotepOffer(chosen, chosenIndex)).toBe(false);
    expect(wallet.balance).toBe(balance);
  });
  it('rerolls priced Nyarlathotep Boon bundle offers as well as ordinary Boon cards', () => {
    const manager = new DraftManager('nyarlathotep-reroll', new SoulWallet(50));
    manager.configureDraft(5, false, { cult: 'NYARLATHOTEP', boss: 'NYARLATHOTEP' });
    const before = manager.nyarlathotepOffers.map(offer => `${offer.boon.id}:${offer.stacks}:${offer.price}`);
    expect(manager.rerollBoons()).toBe(true);
    const after = manager.nyarlathotepOffers.map(offer => `${offer.boon.id}:${offer.stacks}:${offer.price}`);
    expect(after).not.toEqual(before);
  });
  it('defines the four requested slot modifiers with their specified tiers, costs and stack caps', () => {
    expect(BOON_CATALOG.find(item => item.id === 'BAZAAR_EXPANSION')).toMatchObject({ tier: 'Rare', cost: 12, stackLimit: 3, statDeltas: { boonOfferSlots: 1 } });
    expect(BOON_CATALOG.find(item => item.id === 'OMEN_VARIETY')).toMatchObject({ tier: 'Uncommon', cost: 8, stackLimit: 3, statDeltas: { blightOfferSlots: 1 } });
    expect(BLIGHT_CATALOG.find(item => item.id === 'SCARCITY_CLAUSE')).toMatchObject({ tier: 'Rare', stackLimit: 2, statDeltas: { boonOfferSlots: -1 } });
    expect(BLIGHT_CATALOG.find(item => item.id === 'NARROWED_FATE')).toMatchObject({ tier: 'Rare', stackLimit: 2, statDeltas: { blightOfferSlots: -1 } });
  });
  it('keeps Pop Helper unique at Legendary tier while retaining its explicit price', () => {
    expect(BOON_CATALOG.find(item => item.id === 'POP_HELPER')).toMatchObject({ tier: 'Legendary', cost: 11, stackLimit: 1, statDeltas: { helperCount: 1 } });
    expect(BOON_CATALOG.find(item => item.id === 'POP_HELPER')?.name).toContain('Pop Helper');
  });
  it('wires owned slot modifiers additively into offers without changing forced Blight quotas', () => {
    const wallet = new SoulWallet(100);
    const manager = new DraftManager('slot-wiring', wallet);
    manager.configureDraft(5);
    expect(manager.buyBoon('BAZAAR_EXPANSION')).toBe(true);
    expect(manager.buyBoon('BAZAAR_EXPANSION')).toBe(true);
    expect(manager.offerSlots.boons).toBe(5);
    expect(manager.buyBoon('OMEN_VARIETY')).toBe(true);
    expect(manager.offerSlots.blights).toBe(4);
    manager.setForcedHazardPicks(4);
    expect(manager.buyHazard('SCARCITY_CLAUSE')).toBe(true);
    expect(manager.buyHazard('SCARCITY_CLAUSE')).toBe(true);
    expect(manager.offerSlots.boons).toBe(3);
    expect(manager.hazardsRemainingToTake).toBe(2);
    expect(manager.buyHazard('NARROWED_FATE')).toBe(true);
    expect(manager.buyHazard('NARROWED_FATE')).toBe(true);
    expect(manager.offerSlots.blights).toBe(2);
    expect(manager.hazardsRemainingToTake).toBe(0);
    const clamped = new DraftManager('slot-clamp', new SoulWallet(100));
    clamped.configureDraft(5);
    clamped.setForcedHazardPicks(4);
    clamped.buyHazard('SCARCITY_CLAUSE');
    clamped.buyHazard('SCARCITY_CLAUSE');
    clamped.buyHazard('NARROWED_FATE');
    clamped.buyHazard('NARROWED_FATE');
    expect(clamped.offerSlots).toEqual({ boons: 1, blights: 1 });
  });
  it('keeps doubled pre-boss pick quotas independent from Omen Variety, Narrowed Fate, and Volatile Deck slots', () => {
    const manager = new DraftManager('pre-boss-slot-modifiers', new SoulWallet(100));
    manager.restoreInventory({ boons: ['OMEN_VARIETY', 'OMEN_VARIETY'], hazards: ['NARROWED_FATE', 'NARROWED_FATE', 'VOLATILE_DECK'] });
    manager.configureDraft(6);
    manager.setForcedHazardPicks(8);
    expect(manager.offerSlots.blights).toBe(3);
    expect(manager.hazardsRemainingToTake).toBe(8);
    const expanded = new DraftManager('pre-boss-slot-expanded', new SoulWallet(100));
    expanded.restoreInventory({ boons: ['OMEN_VARIETY'], hazards: ['VOLATILE_DECK'] });
    expanded.configureDraft(6);
    expanded.setForcedHazardPicks(8);
    expect(expanded.offerSlots.blights).toBe(4);
    expect(expanded.hazardsRemainingToTake).toBe(8);
  });
  it('has no inert entries and exposes the complete six tier ladder', () => {
    const validTiers = new Set(['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient']);
    expect(new Set([...BOON_CATALOG, ...BLIGHT_CATALOG].map(m => m.tier))).toEqual(new Set(['Common','Uncommon','Rare','Mythic','Legendary','Ancient']));
    expect([...BOON_CATALOG, ...BLIGHT_CATALOG].every(m => m.name && validTiers.has(m.tier)
      && Number.isSafeInteger(m.stackLimit) && m.stackLimit > 0)).toBe(true);
    expect([...BOON_CATALOG, ...BLIGHT_CATALOG].some(m => /dud/i.test(`${m.id} ${m.name}`))).toBe(false);
    expect(new Set([...BOON_CATALOG, ...BLIGHT_CATALOG].map(m => m.scope))).toEqual(new Set(['GLOBAL', 'CULT_SPECIFIC', 'GOD_SPECIFIC', 'SCANNER']));
    expect(BOON_CATALOG.every(item => item.kind === 'BOON' && Number.isSafeInteger(item.cost) && item.cost! > 0)).toBe(true);
    expect(BLIGHT_CATALOG.every(item => item.kind === 'BLIGHT' && item.cost === undefined)).toBe(true);
    expect([...BOON_CATALOG, ...BLIGHT_CATALOG].every(item => !/\*\*|Scope:|Tier:|What Stacks:|What Does Not Stack:/.test(item.description ?? ''))).toBe(true);
    expect(RESERVED_MODIFIER_SLOTS).toHaveLength(4);
    expect(BOON_CATALOG).toHaveLength(67);
    expect(BLIGHT_CATALOG).toHaveLength(71);
    expect([...BOON_CATALOG, ...BLIGHT_CATALOG].every(modifier => /^\p{Extended_Pictographic}/u.test(modifier.name))).toBe(true);
    expect(BLIGHT_CATALOG.find(modifier => modifier.id === 'CORAL_CORRALLING')?.name).toBe('🪸 Corralling');
    expect(BOON_CATALOG.find(modifier => modifier.id === 'SUB_TAG_TETHER')).toMatchObject({ tier: 'Rare', stackLimit: 3, cost: 12, kind: 'BOON' });
    expect(BLIGHT_CATALOG.find(modifier => modifier.id === 'SEAL_BREAKER')).toMatchObject({ tier: 'Rare', stackLimit: 1, kind: 'BLIGHT' });
    expect(BLIGHT_CATALOG.find(modifier => modifier.id === 'SEAL_BREAKER')?.stackLimit).toBe(BOON_CATALOG.find(modifier => modifier.id === 'ATTRIBUTE_LOCK')?.stackLimit);
    expect(BLIGHT_CATALOG.find(modifier => modifier.id === 'NARROWED_DECOY_TUNING')).toMatchObject({ tier: 'Rare', stackLimit: 1, kind: 'BLIGHT', mechanic: 'OddOut' });
  });

  it('assigns every regular Boon and Blight a valid tier while pinball board parts stay tierless', () => {
    const validTiers = new Set(['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient']);
    const modifiers = [...BOON_CATALOG, ...BLIGHT_CATALOG];
    expect(modifiers.length).toBeGreaterThan(0);
    expect(modifiers.every(item => validTiers.has(item.tier))).toBe(true);
    expect(PINBALL_PARTS.length).toBeGreaterThan(0);
    expect(PINBALL_PARTS.every(part => !('tier' in part))).toBe(true);
  });
  it('keeps Drain Trap and Two-Way Pistons as Pinball Blight parts, outside regular Blight offers', () => {
    const regularBlightIds = new Set(BLIGHT_CATALOG.map(item => item.id));
    expect(regularBlightIds.has('PINBALL_DRAIN_BLIGHT')).toBe(false);
    expect(regularBlightIds.has('PINBALL_PISTON_BLIGHT')).toBe(false);
    expect(PINBALL_PARTS.find(part => part.type === 'DRAIN')).toMatchObject({ kind: 'BLIGHT', label: 'Drain trap' });
    expect(PINBALL_PARTS.find(part => part.type === 'TWO_WAY_PISTON')).toMatchObject({ kind: 'BLIGHT', label: 'Two-way piston' });
    const manager = new DraftManager('pinball-parts-not-shop-blights', new SoulWallet(0));
    manager.restoreInventory({ boons: [], hazards: ['PINBALL_DRAIN_BLIGHT', 'PINBALL_PISTON_BLIGHT', 'PINBALL_BLIGHT'] });
    expect(manager.inventory().hazards.map(item => item.id)).toEqual(['PINBALL_BLIGHT']);
    manager.configureDraft(5);
    expect(manager.eligibleBlightIds()).not.toContain('PINBALL_DRAIN_BLIGHT');
    expect(manager.eligibleBlightIds()).not.toContain('PINBALL_PISTON_BLIGHT');
  });
  it('keeps each canonical modifier on exactly one side with its roster metadata', () => {
    const boonIds = BOON_CATALOG.map(item => item.id);
    const blightIds = BLIGHT_CATALOG.map(item => item.id);
    expect(new Set(boonIds).size).toBe(boonIds.length);
    expect(new Set(blightIds).size).toBe(blightIds.length);
    expect(boonIds).toContain('HARPOON');
    expect(blightIds).not.toContain('HARPOON');
    expect(blightIds).toContain('CURSOR_PIN');
    expect(boonIds).not.toContain('CURSOR_PIN');
    expect(BOON_CATALOG.find(item => item.id === 'HARPOON')).toMatchObject({ tier: 'Rare', cost: 12, stackLimit: 3, scope: 'CULT_SPECIFIC', group: 'Other' });
    expect(BLIGHT_CATALOG.find(item => item.id === 'CURSOR_PIN')).toMatchObject({ tier: 'Rare', stackLimit: 3, scope: 'CULT_SPECIFIC', group: 'Other', roster: 'The God-Machine' });
    expect(BOON_CATALOG.find(item => item.id === 'RUMPEL_S_BARGAIN')).toMatchObject({ tier: 'Legendary', cost: 20, stackLimit: 3 });
    expect(BLIGHT_CATALOG.find(item => item.id === 'FOOL_S_BLIGHT')).toMatchObject({ tier: 'Mythic', stackLimit: 3 });
    expect(BLIGHT_CATALOG.find(item => item.id === 'CORAL_CORRALLING')).toMatchObject({ tier: 'Rare', stackLimit: 3 });
    expect(BOON_CATALOG.find(item => item.id === 'RECAPTCHA')).toMatchObject({ tier: 'Uncommon', cost: 8, stackLimit: 3 });
    expect(BOON_CATALOG.find(item => item.id === 'NYA_RCOLEPTIC_SHOP')).toMatchObject({ tier: 'Rare', cost: 12, stackLimit: 3 });
    expect(BLIGHT_CATALOG.some(item => item.id === 'NYA_RCOLEPTIC_SHOP' || /Nyarcoleptic Shop/i.test(item.name))).toBe(false);
    expect(BLIGHT_CATALOG.some(item => /ReCaptcha|Harpoon|Nyarcoleptic Shop/i.test(item.name))).toBe(false);
  });
  it('applies modifier values as additive per-stack deltas', () => {
    const lineNoise = BLIGHT_CATALOG.find(m => m.id === 'LINE_NOISE')!;
    const steadyHand = BOON_CATALOG.find(m => m.id === 'STEADY_HAND')!;
    const current = 1200;
    expect(applyModifierDelta(current, modifierDelta(lineNoise, 2, 'canvasBlur') * 100)).toBe(1220);
    expect(applyModifierDelta(200, modifierDelta(steadyHand, 2, 'graceBufferMs'))).toBe(360);
    expect(applyModifierDelta(20, -50, 0)).toBe(0);
    expect(applyModifierDelta(1, -2, 0.5)).toBe(0.5);
  });
  it('keeps Blight expiry additions equal to round timer additions', () => {
    for (const blight of BLIGHT_CATALOG.filter(item => item.expiryDeltaSeconds)) {
      expect(blight.roundTimerDeltaSeconds).toBe(blight.expiryDeltaSeconds);
    }
  });
  it('prices Nyarlathotep brackets and pre-stacked bundles within their discount rule', () => {
    expect(nyarlathotepBracketFloor(14)).toBe(10);
    expect(nyarlathotepBracketFloor(50)).toBe(10);
    expect(bundlePrice(4, 2)).toBe(7);
    expect(bundlePrice(4, 5)).toBe(12);
    const offers = new ShopEngine().nyarlathotepOffers(14, 'Legendary');
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every(offer => 10 < offer.price && offer.price <= 14)).toBe(true);
    expect(offers.some(offer => offer.stacks >= 2)).toBe(true);
  });
  it('unlocks tiers progressively and formats temporary/permanent Blights separately', () => {
    expect(unlockedModifierTiers(1)).toEqual(['Common','Uncommon']);
    expect(unlockedModifierTiers(1, true)).toEqual(['Common']);
    expect(formatHazards(['MIRROR_MIRAGE','MIRROR_MIRAGE'], ['MIRROR_MIRAGE'])).toBe('[🪞 Mirror Mirage], (🪞 Mirror Mirage)');
  });
  it('gates mechanic-tied entries but opens cult and god pools in Homecoming', () => {
    const timecundity = BOON_CATALOG.find(item => item.id === 'TIMECUNDITY')!;
    expect(isModifierEligible(timecundity, { cult: 'HASTUR' })).toBe(false);
    expect(isModifierEligible(timecundity, { cult: 'LILITH' })).toBe(true);
    expect(isModifierEligible(timecundity, { mechanics: ['Fecundity'] })).toBe(true);
    expect(isModifierEligible(timecundity, { homecoming: true, mechanics: ['Fecundity'] })).toBe(true);
    const fromTheShallows = BOON_CATALOG.find(item => item.id === 'FROM_THE_SHALLOWS')!;
    expect(isModifierEligible(fromTheShallows, { cult: 'LILITH' })).toBe(false);
    expect(isModifierEligible(fromTheShallows, { homecoming: true, mechanics: ['Girly-Pop'] })).toBe(true);
    const doubleBubble = BLIGHT_CATALOG.find(item => item.id === 'DOUBLE_BUBBLE')!;
    expect(isModifierEligible(doubleBubble, { cult: 'LILITH' })).toBe(false);
    expect(isModifierEligible(doubleBubble, { cult: 'CTHULHU' })).toBe(true);
    expect(isModifierEligible(doubleBubble, { mechanics: ['Girly-Pop'] })).toBe(true);
    const wildProliferation = BLIGHT_CATALOG.find(item => item.id === 'WILD_PROLIFERATION')!;
    expect(isModifierEligible(wildProliferation, { cult: 'HASTUR' })).toBe(true);
    expect(isModifierEligible(wildProliferation, { mechanics: ['Fecundity'] })).toBe(true);
    expect(BLIGHT_CATALOG.find(item => item.id === 'POPIT_GIRL')?.activatesMechanic).toBe('Girly-Pop');
    const w4y = BLIGHT_CATALOG.find(item => item.id === 'W4Y')!;
    expect(isModifierEligible(w4y, { cult: 'LILITH' })).toBe(false);
    expect(isModifierEligible(w4y, { cult: 'TECH' })).toBe(true);
    expect(isModifierEligible(w4y, { mechanics: ['Spot the Difference'] })).toBe(true);
    const addition = BLIGHT_CATALOG.find(item => item.id === 'ADDITION')!;
    expect(addition.mechanic).toBe('OddOut');
    expect(addition.activatesMechanic).toBe('OddOut');
    expect(isModifierEligible(addition, { cult: 'LILITH' })).toBe(true);
    expect(isModifierEligible(BOON_CATALOG.find(item => item.id === 'DIVISION')!, { cult: 'LILITH' })).toBe(false);
    expect(isModifierEligible(BOON_CATALOG.find(item => item.id === 'STEADY_HAND')!, {})).toBe(true);
  });
  it('treats w4y and Double Bubble as dependency-only without granting their activating Blights', () => {
    expect(MECHANIC_DEPENDENCY_ONLY_IDS).toEqual(new Set(['DOUBLE_BUBBLE', 'W4Y']));
    const manager = new DraftManager('dependency-only-blights', new SoulWallet(1_000));
    manager.addHazardToInventory('DOUBLE_BUBBLE');
    manager.addHazardToInventory('W4Y');
    expect(manager.inventory().hazards.map(item => item.id)).toEqual(['DOUBLE_BUBBLE', 'W4Y']);
    const temporary = new DraftManager('dependency-only-temporary-blight', new SoulWallet(0));
    temporary.addTemporaryHazardToInventory('DOUBLE_BUBBLE', 'bubble-intruder');
    expect(temporary.inventory().hazards.map(item => item.id)).toEqual(['DOUBLE_BUBBLE']);
    expect(isModifierEligible(BLIGHT_CATALOG.find(item => item.id === 'DOUBLE_BUBBLE')!, { cult: 'LILITH' })).toBe(false);
    expect(isModifierEligible(BLIGHT_CATALOG.find(item => item.id === 'W4Y')!, { cult: 'LILITH' })).toBe(false);
    const priced = new ShopEngine().nyarlathotepOffers(1_000, 'Ancient', item => isModifierEligible(item, { cult: 'LILITH' }));
    expect(priced.some(offer => offer.boon.id === 'FROM_THE_SHALLOWS')).toBe(false);
  });
  it('gates explicit mechanic, minigame, boss, and hazard prerequisites while preserving exemptions and Court Crier unlocks', () => {
    const dependent = { id: 'DEPENDENT_TEST', name: 'Dependent', scope: 'GLOBAL' as const, tier: 'Common' as const, group: 'Other' as const, stackLimit: 1, kind: 'BOON' as const, prerequisites: { mechanic: 'Pinball', minigame: 'Pool', boss: 'Hastur', hazard: 'STATIC_FLICKER' } };
    expect(isModifierEligible(dependent, {})).toBe(false);
    expect(isModifierEligible(dependent, { mechanics: ['Pinball'], minigames: ['Pool'], boss: 'Hastur', hazards: ['STATIC_FLICKER'] })).toBe(true);
    for (const id of ['POP_HELPER','CLANKER_THINK','MACHINE_LEARNING','STATIC_FLICKER','BLIND_HORIZON','SCRAMBLED_FREQUENCIES','COMPLETE_ECLIPSE','BLINDSPOT','SUB_TAG_SCRAMBLE','CHROMATIC_BLINDNESS','SEAL_BREAKER','ATTRIBUTE_LOCK','SUB_TAG_TETHER','EARLY_WARNING_RING','QUANTUM_RETICLE','TRUE_SIGHT_MATRIX','DIRECTIONAL_INDICATION']) {
      const item = [...BOON_CATALOG, ...BLIGHT_CATALOG].find(modifier => modifier.id === id)!;
      expect(isModifierEligible(item, { cult: 'LILITH' }), id).toBe(true);
    }
    const crier = BOON_CATALOG.find(item => item.id === 'COURT_CRIER')!;
    expect(isModifierEligible(crier, { cult: 'LILITH' })).toBe(false);
    for (const id of ['STATIC_FLICKER','BLIND_HORIZON','SCRAMBLED_FREQUENCIES','COMPLETE_ECLIPSE','BLINDSPOT','SUB_TAG_SCRAMBLE','CHROMATIC_BLINDNESS','SEAL_BREAKER']) {
      expect(isModifierEligible(crier, { cult: 'LILITH', hazards: [id] }), id).toBe(true);
    }
    expect(isModifierEligible(crier, { cult: 'HASTUR' })).toBe(true);
  });
  it('offers side-game and mechanic Boons only once they would do something', () => {
    const boon = (id: string) => BOON_CATALOG.find(item => item.id === id)!;
    const cases: [string, Parameters<typeof isModifierEligible>[1]][] = [
      ['CHESTER_PAWN_BOON', { minigames: ['Chess'] }], ['POOL_WALL_BOUNCE', { minigames: ['Pool'] }], ['MINA_RIBBONS', { minigames: ['Mines'] }], ['MINA_CHAIN_POP', { minigames: ['Mines'] }], ['MINA_FRESH_MANICURE', { minigames: ['Mines'] }], ['PINBALL_PARTS_BOON', { minigames: ['Pinball'] }], ['PINBALL_SECOND_FLOOR_BOON', { minigames: ['Pinball'] }],
      ['MINIGAME_TIME_DILATION', { minigames: ['Pool'] }], ['QUADRANT_LOCK', { mechanics: ['Spot the Difference'] }], ['MONOCHROME_LENS', { cult: 'TECH' }],
      ['TIDAL_WARD', { hazards: ['TENT_SO_CRUEL'] }], ['TIDAL_WARD', { cult: 'CTHULHU' }], ['R_LYEH_BENEDICTION', { hazards: ['BUBBLE_DRIFT'] }],
    ];
    for (const [id, context] of cases) { expect(isModifierEligible(boon(id), { cult: 'LILITH' }), id).toBe(false); expect(isModifierEligible(boon(id), context), id).toBe(true); }
    const homecoming = new DraftManager('pinball-by-cult-stack'); homecoming.configureDraft(5, true, { cult: 'BROTHERHOOD', mechanics: ['Fecundity', 'Pinball'] });
    expect(homecoming.buyBoon('PINBALL_PARTS_BOON', 0)).toBe(true);
  });
  it('brings the side game along with any of its Blights, however the Blight arrives', () => {
    for (const [id, game] of [['OPPONENT_WHITE_BLIGHT', 'CHESTER_S_FAVORITE_GAME'], ['EIGHT_BALL_BLIGHT', 'PAUL_S_FAVORITE_GAME'], ['POOL_OPPONENT', 'PAUL_S_FAVORITE_GAME'], ['MINA_EXTRA_FIZZ', 'MINA_S_FAVORITE_GAME'], ['MINA_SMUDGED_LIPSTICK', 'MINA_S_FAVORITE_GAME'], ['MINA_BUTTERFLY_MINES', 'MINA_S_FAVORITE_GAME']] as const) {
      const manager = new DraftManager(`side-game-${id}`); manager.addHazardToInventory(id);
      expect(manager.inventory().hazards.map(item => item.id)).toEqual([id, game]);
    }
  });
  it('shuffles the loadout into same-tier modifiers from the whole pool and keeps its counts true', () => {
    const manager = new DraftManager('nyarlathotep-shuffle'); manager.configureDraft(5, false, { cult: 'NYARLATHOTEP' });
    for (const id of ['BRISK_DECAY', 'BRISK_DECAY', 'MIRROR_MIRAGE']) manager.addHazardToInventory(id);
    for (const id of ['STEADY_HAND', 'SOUL_LEDGER', 'LUCID_ANCHOR']) manager.applyBossAction({ kind: 'permanent-boon', count: id ? 1 : 0 });
    const before = manager.inventory(), offered = new Set(manager.offeredBoons.map(item => item.id));
    let fresh = false;
    for (let shuffle = 0; shuffle < 12; shuffle += 1) {
      manager.randomizeInventory(); const after = manager.inventory();
      expect(after.boons.map(item => item.tier).sort()).toEqual(before.boons.map(item => item.tier).sort());
      expect(after.hazards).toHaveLength(before.hazards.length);
      for (const item of after.boons) expect(after.boons.filter(other => other.id === item.id).length).toBeLessThanOrEqual(item.stackLimit);
      fresh ||= after.boons.some(item => !offered.has(item.id));
    }
    expect(fresh).toBe(true);
  });
  it('carries out boss loadout rules without handing out side games or leaving borrowed modifiers behind', () => {
    const manager = new DraftManager('boss-actions'); manager.configureDraft(5, false, { cult: 'LILITH' });
    for (let index = 0; index < 40; index += 1) {
      manager.applyBossAction({ kind: 'temp-blight', count: 1, tag: 'x', notFrom: 'Lilith' }); manager.applyBossAction({ kind: 'temp-boon', count: 1, tag: 'x', notFrom: 'Lilith' });
      for (const item of [...manager.inventory().boons, ...manager.inventory().hazards]) { expect(item.id).not.toMatch(/FAVORITE_GAME|PINBALL/); expect(item.opensShopMidRound).toBeFalsy(); }
      manager.applyBossAction({ kind: 'clear', tag: 'x' });
      expect(manager.inventory().boons).toHaveLength(0); expect(manager.inventory().hazards).toHaveLength(0);
    }
    manager.applyBossAction({ kind: 'permanent-blight', count: 1 }); const owned = manager.inventory().hazards.length;
    expect(owned).toBeGreaterThan(0);
    manager.applyBossAction({ kind: 'mutate-blight', count: 1 }); expect(manager.inventory().hazards).toHaveLength(owned);
  });
  it('keeps EyedSpiral directly offerable and activates EyeSpy without a Soul price', () => {
    const blight = BLIGHT_CATALOG.find(item => item.id === 'EYED_SPIRAL')!;
    expect(blight).toMatchObject({ kind: 'BLIGHT', tier: 'Rare', stackLimit: 3, activatesMechanic: 'EyeSpy', mechanic: 'EyeSpy' });
    expect(blight.cost).toBeUndefined();
    expect(isModifierEligible(blight, { cult: 'LILITH' })).toBe(true);
    expect(PLAIN_DESCRIPTIONS.EYED_SPIRAL).toMatch(/main category.*subcategory.*color/i);
    expect(MECHANIC_ACTIVATOR_BY_NAME.EyeSpy).toEqual({ id: 'EYED_SPIRAL', kind: 'BLIGHT' });
  });
  it('refreshes Court Crier offers when an eligible scanner-disruption Blight enters inventory', () => {
    const manager = new DraftManager('court-crier-scanner-unlock', new SoulWallet(1_000_000));
    manager.configureDraft(5, false, { cult: 'LILITH' });
    expect(manager.offeredBoons.some(item => item.id === 'COURT_CRIER')).toBe(false);
    manager.addHazardToInventory('STATIC_FLICKER');
    for (let i = 0; i < 300 && !manager.offeredBoons.some(item => item.id === 'COURT_CRIER'); i += 1) expect(manager.rerollBoons()).toBe(true);
    expect(manager.offeredBoons.some(item => item.id === 'COURT_CRIER')).toBe(true);
  });
  it('reveals mechanic-dependent offers only when a cult or an active Blight enables their mechanic', () => {
    const manager = new DraftManager('blight-mechanic-shop-unlock', new SoulWallet(1_000_000));
    manager.configureDraft(5, false, { cult: 'LILITH' });
    const fromTheShallows = BOON_CATALOG.find(item => item.id === 'FROM_THE_SHALLOWS')!;
    expect(fromTheShallows.mechanic).toBe('Girly-Pop');
    expect(manager.offeredBoons.some(item => item.id === fromTheShallows.id)).toBe(false);
    manager.addTemporaryHazardToInventory('POPIT_GIRL', 'temporary-activator');
    for (let reroll = 0; reroll < 300 && !manager.offeredBoons.some(item => item.id === fromTheShallows.id); reroll += 1) {
      expect(manager.rerollBoons()).toBe(true);
    }
    expect(manager.offeredBoons.some(item => item.id === fromTheShallows.id)).toBe(true);
    manager.removeTemporaryHazardForIntruder('temporary-activator');
    expect(manager.offeredBoons.some(item => item.mechanic === 'Girly-Pop')).toBe(false);
    manager.configureDraft(5, false, { cult: 'CTHULHU' });
    for (let reroll = 0; reroll < 300 && !manager.offeredBoons.some(item => item.mechanic === 'Girly-Pop'); reroll += 1) {
      expect(manager.rerollBoons()).toBe(true);
    }
    expect(manager.offeredBoons.some(item => item.mechanic === 'Girly-Pop')).toBe(true);
  });
  it('audits every tagged mechanic dependency and gates cross-polarity offers until the mechanic is active', () => {
    for (const [id, mechanic] of Object.entries(MECHANIC_DEPENDENCIES)) {
      const modifier = [...BOON_CATALOG, ...BLIGHT_CATALOG].find(item => item.id === id)!;
      expect(modifier, `${id} must remain in a catalog`).toBeDefined();
      expect(modifier.mechanic).toBe(mechanic);
      expect(MECHANIC_ACTIVATOR_BY_NAME[mechanic], `${mechanic} needs an explicit activator`).toBeDefined();
    }
    const dependentBoon = BOON_CATALOG.find(item => item.id === 'FROM_THE_SHALLOWS')!;
    expect(isModifierEligible(dependentBoon, { cult: 'LILITH' })).toBe(false);
    expect(isModifierEligible(dependentBoon, { cult: 'CTHULHU' })).toBe(true);
    expect(isModifierEligible(dependentBoon, { mechanics: ['Girly-Pop'] })).toBe(true);
  });
  it('gives Wild Proliferation alone, for good or for a while', () => {
    const manager = new DraftManager('wild-alone', new SoulWallet(0)); manager.addHazardToInventory('WILD_PROLIFERATION'); expect(manager.inventory().hazards.map(item => item.id)).toEqual(['WILD_PROLIFERATION']);
    const brief = new DraftManager('wild-brief', new SoulWallet(0)); brief.addTemporaryHazardToInventory('WILD_PROLIFERATION', 'x'); expect(brief.inventory().hazards.map(item => item.id)).toEqual(['WILD_PROLIFERATION']);
  });
  it('auto-grants a same-polarity prerequisite and refreshes cross-polarity offers', () => {
    const manager = new DraftManager('dependency-same-polarity', new SoulWallet(1_000_000));
    manager.addHazardToInventory('THICKENED_MEMBRANE');
    expect(manager.inventory().hazards.some(item => item.id === 'POPIT_GIRL')).toBe(true);
    expect(manager.inventory().hazards.some(item => item.activatesMechanic === 'Girly-Pop')).toBe(true);
    const cross = new DraftManager('dependency-cross-polarity', new SoulWallet(1_000_000));
    cross.configureDraft(5, false, { cult: 'LILITH' });
    expect(cross.offeredBoons.some(item => item.id === 'FROM_THE_SHALLOWS')).toBe(false);
    cross.addHazardToInventory('POPIT_GIRL');
    for (let reroll = 0; reroll < 300 && !cross.offeredBoons.some(item => item.id === 'FROM_THE_SHALLOWS'); reroll += 1) cross.rerollBoons();
    expect(cross.offeredBoons.some(item => item.id === 'FROM_THE_SHALLOWS')).toBe(true);
  });
  it('preserves the specified interactions for named high impact modifiers', () => {
    expect(blightNegationChance('SIGIL_SEVERANCE', 2, true)).toBe(0.5);
    expect(blightNegationChance('SIGIL_SEVERANCE', 3, false)).toBe(0.25);
    expect(blightNegationChance('SIGIL_SEVERANCE', 2, false)).toBe(0);
    expect(BOON_CATALOG.find(item => item.id === 'NYA_RN_BALL')?.statDeltas).toMatchObject({ concurrentTethers: 1, bounceVelocityPercent: 15 });
    expect(BLIGHT_CATALOG.find(item => item.id === 'MIRROR_MIRAGE')).toMatchObject({ expiryDeltaSeconds: 0.4, roundTimerDeltaSeconds: 0.4 });
    expect(BOON_CATALOG.find(item => item.id === 'UNBLINKING_EYE')?.statDeltas?.watchedTargets).toBe(1);
  });
  it('keeps Hastur SpotOut in the Boon pool and PointOut in the Blight pool with canonical tiers and caps', () => {
    const spotOut = BOON_CATALOG.find(item => item.id === 'SPOTOUT');
    const pointOut = BLIGHT_CATALOG.find(item => item.id === 'POINTOUT');
    expect(spotOut).toMatchObject({ name: '🏹 SpotOut', scope: 'CULT_SPECIFIC', tier: 'Uncommon', cost: 8, stackLimit: 3, roster: 'Hastur' });
    expect(pointOut).toMatchObject({ name: '🏹 PointOut', scope: 'CULT_SPECIFIC', tier: 'Rare', stackLimit: 3, roster: 'Hastur' });
    expect(BLIGHT_CATALOG.some(item => item.id === 'SPOTOUT')).toBe(false);
    expect(BOON_CATALOG.some(item => item.id === 'POINTOUT')).toBe(false);
  });
  it('limits Tent-So-Cruel to one stack without Fecundity and opens its second stack with Fecundity', () => {
    const manager = new DraftManager('tent-so-cruel-dynamic-cap');
    manager.configureDraft(2, false, { cult: 'TECH' });
    expect(manager.hazardStackLimit('TENT_SO_CRUEL')).toBe(1);
    manager.addHazardToInventory('TENT_SO_CRUEL');
    manager.addHazardToInventory('TENT_SO_CRUEL');
    expect(manager.inventory().hazards.filter(item => item.id === 'TENT_SO_CRUEL')).toHaveLength(1);
    manager.configureDraft(2, false, { cult: 'LILITH' });
    expect(manager.hazardStackLimit('TENT_SO_CRUEL')).toBe(2);
    manager.addHazardToInventory('TENT_SO_CRUEL');
    manager.addHazardToInventory('TENT_SO_CRUEL');
    expect(manager.inventory().hazards.filter(item => item.id === 'TENT_SO_CRUEL')).toHaveLength(2);
  });
  it('automatically activates ABYSSAL_SWARM through TENT_SO_CRUEL', () => {
    const manager = new DraftManager('activation-abyssal-swarm');
    manager.addHazardToInventory('ABYSSAL_SWARM');
    expect(manager.inventory().hazards.map(item => item.id)).toContain('TENT_SO_CRUEL');
  });
  it('provides the boss with only Blights that remain eligible under current stack caps', () => {
    const manager = new DraftManager('boss-eligible-blight-pool', new SoulWallet(1_000));
    expect(manager.eligibleBlightIds()).toContain('BRISK_DECAY');
    for (let stack = 0; stack < manager.hazardStackLimit('BRISK_DECAY'); stack += 1) manager.addHazardToInventory('BRISK_DECAY');
    expect(manager.eligibleBlightIds()).not.toContain('BRISK_DECAY');
  });
  it('guards empty shop candidate lists before attempting random selection', () => {
    const manager = new DraftManager('empty-shop-offers');
    manager.setForcedHazardPicks(1);
    manager.offeredHazards = [];
    expect(() => manager.draftHazardSlot(0)).toThrow('No Blight offers are available');
    manager.offeredBoons = [];
    expect(() => manager.draftBoonSlot(-1)).toThrow('That Boon slot is empty');
  });
  it('rejects out-of-range draft indices instead of drawing overflow offers', () => {
    const manager = new DraftManager('no-draft-overflow');
    manager.setForcedHazardPicks(2);
    expect(manager.offeredBoons.length).toBeGreaterThan(0);
    expect(manager.offeredHazards.length).toBeGreaterThan(0);
    expect(() => manager.draftBoonSlot(manager.offerSlots.boons)).toThrow('That Boon slot is empty');
    expect(() => manager.draftBoonSlot(-1)).toThrow('That Boon slot is empty');
    expect(() => manager.draftHazardSlot(manager.offerSlots.blights)).toThrow('That Blight slot is empty');
    expect(() => manager.draftHazardSlot(-1)).toThrow('That Blight slot is empty');
    expect(manager.inventory().boons).toHaveLength(0);
    expect(manager.inventory().hazards).toHaveLength(0);
    expect(manager.hazardsRemainingToTake).toBe(2);
  });
  it('multiplies the increasing Boon reroll price by Soul Bankruptcy stacks', () => {
    const wallet = new SoulWallet(100);
    const manager = new DraftManager('soul-bankruptcy-reroll', wallet);
    manager.addHazardToInventory('SOUL_BANKRUPTCY');
    manager.addHazardToInventory('SOUL_BANKRUPTCY');
    expect(manager.boonRerollCost).toBe(3);
    expect(manager.rerollBoons()).toBe(true);
    expect(wallet.balance).toBe(97);
    expect(manager.boonRerollCost).toBe(6);
    const single = new DraftManager('soul-bankruptcy-one-copy', new SoulWallet(100));
    single.addHazardToInventory('SOUL_BANKRUPTCY');
    expect(single.boonRerollCost).toBe(2); // One copy has to cost something.
  });
  it('catalogs Tent-So-Cruel and Corner Tendril as distinct Blights with separate descriptions', () => {
    const tent = BLIGHT_CATALOG.find(item => item.id === 'TENT_SO_CRUEL')!;
    const corner = BLIGHT_CATALOG.find(item => item.id === 'CORNER_TENDRIL')!;
    expect(tent).toMatchObject({ name: '🐙 Tent-So-Cruel', scope: 'GOD_SPECIFIC', tier: 'Mythic', stackLimit: 2 });
    expect(tent.summary).toContain('Squid/Octopus overlays');
    expect(tent.summary).not.toContain('pushes field emojis toward the corners');
    expect(corner).toMatchObject({ name: '🦑 Corner Tendril', scope: 'CULT_SPECIFIC', tier: 'Rare', stackLimit: 3, expiryDeltaSeconds: 0.3, roundTimerDeltaSeconds: 0.3 });
    expect(corner.statDeltas?.cornerTendrilPushPx).toBe(24);
    expect(BOON_CATALOG.some(item => item.id === 'TENT_SO_CRUEL' || item.id === 'CORNER_TENDRIL')).toBe(false);
  });
  it('enforces stack caps and required picks without synthesizing inventory entries', () => {
    const manager = new DraftManager('catalog', new SoulWallet(100));
    manager.setForcedHazardPicks(1);
    // A side game's own Blights bring the game with them, so take one that stands alone.
    const selected = manager.offeredHazards.find(item => !/^(CHESTER|POOL|MINA|EIGHT_BALL|OPPONENT_WHITE)_/.test(item.id))!;
    expect(manager.buyHazard(selected.id)).toBe(true);
    expect(manager.hazardsRemainingToTake).toBe(0);
    expect(manager.inventory().hazards.map(x => x.id)).toEqual([selected.id]);
  });
  it('purchases a discounted Nyarlathotep bundle from the active bracket and debits Souls once', () => {
    let manager: DraftManager | undefined;
    let wallet: SoulWallet | undefined;
    let offer: ReturnType<DraftManager['nyarlathotepOfferAt']> = null;
    for (let seed = 0; seed < 100 && !offer; seed += 1) {
      wallet = new SoulWallet(14);
      manager = new DraftManager(`priced-purchase-${seed}`, wallet);
      manager.configureDraft(5, false, { cult: 'NYARLATHOTEP', boss: 'NYARLATHOTEP' });
      offer = manager.nyarlathotepOffers.find(candidate => candidate.stacks === 2 && candidate.price > 10 && candidate.price <= 14) ?? null;
    }
    expect(offer).toBeDefined();
    expect(manager).toBeDefined();
    expect(wallet).toBeDefined();
    expect(manager!.buyNyarlathotepOffer(offer!)).toBe(true);
    expect(wallet!.balance).toBe(14 - offer!.price);
    expect(manager!.inventory().boons.filter(item => item.id === offer!.boon.id)).toHaveLength(2);
  });
  it('uses Sigil Severance stacks to probabilistically reject temporary Blights', () => {
    const manager = new DraftManager('sigil-negation', new SoulWallet(100));
    expect(manager.buyBoon('SIGIL_SEVERANCE')).toBe(true);
    expect(manager.buyBoon('SIGIL_SEVERANCE')).toBe(true);
    expect(manager.buyBoon('SIGIL_SEVERANCE')).toBe(true);
    for (let index = 0; index < 20; index++) manager.addTemporaryHazardToInventory('MIRROR_MIRAGE', `spawn-${index}`);
    expect(manager.temporaryHazardCount).toBeLessThan(20);
    expect(manager.temporaryHazardCount).toBeGreaterThan(0);
  });
  it('adds and removes temporary Boons per intruder without changing purchased stacks', () => {
    const manager = new DraftManager('temporary-boons', new SoulWallet(100));
    const before = manager.inventory().boons.length;
    manager.addTemporaryBoonForIntruder('target-a', 2);
    expect(manager.inventory().boons).toHaveLength(before + 2);
    manager.removeTemporaryBoonForIntruder('target-a');
    expect(manager.inventory().boons).toHaveLength(before);
  });
  it('randomizes live inventory entries without changing side, rarity, or stack count', () => {
    const manager = new DraftManager('ra-nya-omizer-live', new SoulWallet(200));
    manager.configureDraft(5, false, { cult: 'NYARLATHOTEP' });
    expect(manager.buyBoon('RUMPEL_S_BARGAIN')).toBe(true);
    manager.addHazardToInventory('RA_NYA_OMIZER_RUN');
    const before = manager.inventory();
    const changed = manager.randomizeActiveModifierOnClick(100);
    const after = manager.inventory();
    expect(changed).toBeGreaterThan(0);
    expect(after.boons).toHaveLength(before.boons.length);
    expect(after.hazards).toHaveLength(before.hazards.length);
    expect(after.boons.every(item => item.tier === 'Legendary')).toBe(true);
    expect(after.hazards.every(item => item.tier === 'Mythic')).toBe(true);
  });
  it('adds the requested number of round-scoped temporary Blights', () => {
    const manager = new DraftManager('hazy-blights', new SoulWallet(100));
    manager.addRandomTemporaryHazards(2, 'round-1');
    expect(manager.inventory().hazards).toHaveLength(2);
    expect(manager.inventory().hazards.every(item => item.temporary)).toBe(true);
    manager.clearTemporaryHazards();
    expect(manager.inventory().hazards).toHaveLength(0);
  });
  it('grants G temporary Blight synergies and the x3 Volatile Deck when Chaotic Decay is at G=3', () => {
    const manager = new DraftManager('chaotic-decay-temp-synergies', new SoulWallet(100));
    const synergies = manager.addTemporarySynergies(3, 'chaotic-round', true);
    const temporary = manager.temporaryHazards().filter(item => item.intruderId === 'chaotic-round');
    expect(synergies).toHaveLength(3);
    expect(new Set(synergies).size).toBe(3);
    expect(temporary.filter(item => item.id === 'VOLATILE_DECK')).toHaveLength(3);
    manager.removeTemporaryHazardForIntruder('chaotic-round');
    expect(manager.temporaryHazards()).toHaveLength(0);
  });
  it('turns a retired Blight from an old save into its twin', () => {
    const shop = new DraftManager('old-save', new SoulWallet(0)); shop.restoreInventory({ boons: [], hazards: ['CLUE_WINDOW_FRACTION', 'BRISK_DECAY'] });
    expect(shop.inventory().hazards.map(item => item.id)).toEqual(['FLEETING_OMEN', 'BRISK_DECAY']);
  });
});
