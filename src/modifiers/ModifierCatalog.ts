import { CAT_NAMES, catText } from './CatNames';
import type { IBoonModifier, IHazardModifier, IModifierDefinition, IModifierRegistry, ModifierTier } from './ModifierHooks';
import { SPEC_BLIGHT_DEFINITIONS, SPEC_BOON_DEFINITIONS } from './ModifierCatalogSpecData';
import { PLAIN_DESCRIPTIONS } from './PlainDescriptions';

const tiers: ModifierTier[] = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'];

/** Nya-rcoleptic Shop's recovery item, independent of the modifier catalog roster. */
export const NYARLATHOTEP_HEART_RECOVERY = { soulCost: 10, heartsRestored: 1, maxOfferSlots: 3 } as const;
export function chainLightningProfile(stacks: number): { readonly chance: number; readonly minimumTargets: number; readonly maximumTargets: number } {
  const count = Math.min(3, Math.max(0, Math.floor(stacks)));
  return { chance: count ? 0.2 + 0.15 * (count - 1) : 0, minimumTargets: count ? count >= 3 ? 3 : 2 : 0, maximumTargets: count ? 3 + 2 * (count - 1) : 0 };
}
export function chainLightningCandidates<T>(candidates: readonly T[], profile: ReturnType<typeof chainLightningProfile>, roll: () => number): T[] {
  if (candidates.length < profile.minimumTargets || profile.maximumTargets < 2) return [];
  const maximum = Math.min(profile.maximumTargets, candidates.length);
  const linked = [candidates[0]!];
  while (linked.length < maximum) {
    if (roll() >= profile.chance) break;
    linked.push(candidates[linked.length]!);
  }
  return linked.length > 1 ? linked : [];
}
export function volatileTargetSpawnCount(baseTargetCount: number, stacks: number): number {
  const safeBase = Number.isFinite(baseTargetCount) ? Math.max(0, Math.floor(baseTargetCount)) : 0;
  const safeStacks = Number.isFinite(stacks) ? Math.max(0, Math.floor(stacks)) : 0;
  return Math.min(8, safeBase + safeStacks);
}
export function volatileSpawnMultiplier(stacks: number): number {
  return Number.isFinite(stacks) ? Math.max(1, Math.min(20, Math.floor(stacks))) : 1;
}

// The catalog stores per-stack deltas. Runtime composition always applies these to current values.
// Runtime values are effect deltas only. Side, tier, stack cap, cost, and roster grouping come from the canonical spec data.
const RUNTIME_DELTAS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  STEADY_HAND: { graceBufferMs: 80 }, BROOD_VITALITY: { graceBufferMs: 20 }, CALIBRATION_FLASH: { scannerFlashMs: 150 },
  TIMECUNDITY: { duplicateExpirySeconds: 0.2 }, TWIN_RESONANCE: { twinExpirySeconds: 0.5 }, HELPING_BUBBLE: { ringDurationSeconds: 0.5 },
  THESPIAN_S_GRACE: { targetExpirySeconds: 0.5 }, SOUL_TITHE: { excisionCadence: -1 }, SOUL_LEDGER: { reserveSouls: 2 },
  POP_HELPER: { helperCount: 1 }, MONOCHROME_LENS: { lookalikePenaltySeconds: -0.05 }, SIGIL_SEVERANCE: { temporaryBlightNegationChance: 0.25 },
  TIDAL_WARD: { invulnerabilitySeconds: 0.75 }, COURT_CRIER: { clueWindowSeconds: 0.75 }, KELVINSECOND: { freezeSeconds: 1 },
  NYA_RN_BALL: { concurrentTethers: 1, bounceVelocityPercent: 15 },
  UNBLINKING_EYE: { watchedTargets: 1 }, THE_UNBLINKING_EYE: { watchedTargets: 1 }, VESSEL_WARD: { heartLossPrevention: 1 },
  TRUE_SIGHT_MATRIX: { scannerOpacity: 1 }, BAZAAR_EXPANSION: { boonOfferSlots: 1 }, OMEN_VARIETY: { blightOfferSlots: 1 },
  BRISK_DECAY: { targetShrinkSeconds: -0.4 }, STATIC_FLICKER: { scannerDelaySeconds: 0.2 }, LOKI_S_2_CENTS: { copies: 2 },
  ADDED_AMBIENCE: { ambientEmojis: 5 }, HEAVY_HAND: { graceBufferMs: -50 }, MIRROR_MIRAGE: { phantomCount: 1 },
  CORAL_CORRALLING: { clickRadius: -1 }, W4Y: { quadrantSplit: 1 }, SOUL_TITHE_DEBT: { soulSuppressionCadence: -1 },
  BLINDSPOT: { maskedBadges: 1 }, ADDITION: { oddOutClusters: 1 }, FLEETING_OMEN: { clueWindowSeconds: -0.5 },
  CORNER_TENDRIL: { cornerTendrilPushPx: 24 },
  POINTOUT: { pointOutArrowLifetimeSeconds: -1 },
  CLANKER_THINK: { autoclickersDisabled: 1 }, HATE_SPEECH: { emptyClickCorruption: 1 / 3 }, LINE_NOISE: { canvasBlur: 0.1 },
  FRAGILE_VESSEL: { maxHearts: -1 },
  OVERPRESSURE: { hitboxExpansionPercent: 0.15 },
  SCARCITY_CLAUSE: { boonOfferSlots: -1 }, NARROWED_FATE: { blightOfferSlots: -1 },
};
const BLIGHT_EXPIRY_BONUS_SECONDS: Readonly<Record<string, number>> = {
  INTRUDING_INTRUDERS: 1, LOKI_S_2_CENTS: 0.3, ADDED_AMBIENCE: 0.2, MIRROR_MIRAGE: 0.4, DOUBLE_BUBBLE: 0.3,
  BUBBLE_DRIFT: 0.4, THICKENED_MEMBRANE: 0.4, PLEASE_UNLOCK_RITUAL: 1.5, ADD_SPOT_DIFFERENCE_EXE: 0.5,
  DIRECTIONAL_INDICATION: 0.5, MIRROR_JITTER: 0.3, LINE_NOISE: 0.3, BLINDSPOT: 0.6, ADDITION: 1,
  EXPANDED_FLOCK: 0.3, DOUBLE_AGENT: 0.3, CORAL_CORRALLING: 0.4, POPIT_GIRL: 0.5,
};
const SPEC_ID_ALIASES: Readonly<Record<string, string>> = {
  "theunblinkingeye": "UNBLINKING_EYE", "nyarnball": "NYA_RN_BALL", "unrecundity": "UN_RE_CUNDITY",
  "harpoon": "HARPOON", "cursorpin": "CURSOR_PIN", "corralling": "CORAL_CORRALLING",
};
const MECHANIC_BY_ID: Readonly<Record<string, string>> = {
  TIMECUNDITY: 'Fecundity', TWIN_RESONANCE: 'Fecundity',
  THICKENED_MEMBRANE: 'Girly-Pop', DOUBLE_BUBBLE: 'Girly-Pop', FROM_THE_SHALLOWS: 'Girly-Pop', SOAP_NEEDLE: 'Girly-Pop',
  ADD_SPOT_DIFFERENCE_EXE: 'Spot the Difference', W4Y: 'Spot the Difference',
  ADDITION: 'OddOut', DIVISION: 'OddOut', OUTLIER_INTUITION: 'OddOut', WHISPERING_DECOY: 'OddOut', EXPANDED_FLOCK: 'OddOut',
  NARROWED_DECOY_TUNING: 'OddOut',
  EYED_SPIRAL: 'EyeSpy',
};
/** Boons that do nothing until something else is in play. `Any` minigame means Pinball, Chess, Pool or Mines. */
const PREREQUISITES_BY_ID: Readonly<Record<string, NonNullable<IModifierDefinition['prerequisites']>>> = {
  CHESTER_BACKLINE_BOON: { minigame: 'Chess' }, CHESTER_PAWN_BOON: { minigame: 'Chess' }, CHESTER_RANDOM_PROMOTION_BOON: { minigame: 'Chess' },
  POOL_DRAG_REDUCTION: { minigame: 'Pool' }, POOL_BALL_BOUNCE: { minigame: 'Pool' }, POOL_WALL_BOUNCE: { minigame: 'Pool' },
  MINA_RIBBONS: { minigame: 'Mines' }, MINA_CHAIN_POP: { minigame: 'Mines' }, MINA_FRESH_MANICURE: { minigame: 'Mines' },
  PINBALL_PARTS_BOON: { minigame: 'Pinball' }, PINBALL_SECOND_FLOOR_BOON: { minigame: 'Pinball' }, MINIGAME_TIME_DILATION: { minigame: 'Any' },
  QUADRANT_LOCK: { mechanic: 'Spot the Difference' }, MONOCHROME_LENS: { mechanic: 'Spot the Difference' },
  TIDAL_WARD: { hazard: 'TENT_SO_CRUEL', orCult: 'CTHULHU' }, R_LYEH_BENEDICTION: { hazard: 'BUBBLE_DRIFT', orCult: 'CTHULHU' },
};
/** Mechanics in this registry are introduced by these owned Blights. Modifiers tagged
 * with the mechanic genuinely consume that mechanic; polarity decides gating/grants. */
export const MECHANIC_ACTIVATOR_BY_NAME: Readonly<Record<string, { readonly id: string; readonly kind: 'BOON' | 'BLIGHT' }>> = {
  Fecundity: { id: 'LOKI_S_2_CENTS', kind: 'BLIGHT' },
  'Girly-Pop': { id: 'POPIT_GIRL', kind: 'BLIGHT' },
  'Spot the Difference': { id: 'ADD_SPOT_DIFFERENCE_EXE', kind: 'BLIGHT' },
  OddOut: { id: 'ADDITION', kind: 'BLIGHT' },
  EyeSpy: { id: 'EYED_SPIRAL', kind: 'BLIGHT' },
};
export const MECHANIC_DEPENDENCIES: Readonly<Record<string, string>> = MECHANIC_BY_ID;
/** These modifiers may consume a mechanic without acquiring its Blight activator. */
export const MECHANIC_DEPENDENCY_ONLY_IDS: ReadonlySet<string> = new Set(['DOUBLE_BUBBLE', 'W4Y']);
const CULT_FOR_MECHANIC: Readonly<Record<string, string>> = { Fecundity: 'LILITH', 'Girly-Pop': 'CTHULHU', 'Spot the Difference': 'TECH', OddOut: 'HASTUR', Pinball: 'BROTHERHOOD', EyeSpy: 'NYARLATHOTEP' };
export const SCANNER_DISRUPTION_BLIGHT_IDS: ReadonlySet<string> = new Set([
  'STATIC_FLICKER', 'BLIND_HORIZON', 'SCRAMBLED_FREQUENCIES', 'COMPLETE_ECLIPSE', 'BLINDSPOT',
  'SUB_TAG_SCRAMBLE', 'CHROMATIC_BLINDNESS', 'SEAL_BREAKER',
]);
export const SHOP_PREREQUISITE_EXEMPT_IDS: ReadonlySet<string> = new Set([
  'POP_HELPER', 'CLANKER_THINK', 'MACHINE_LEARNING', 'ATTRIBUTE_LOCK', 'SUB_TAG_TETHER',
  'EARLY_WARNING_RING', 'QUANTUM_RETICLE', 'TRUE_SIGHT_MATRIX', 'STATIC_FLICKER', 'DIRECTIONAL_INDICATION',
  'CHROMATIC_BLINDNESS', 'BLINDSPOT', 'SUB_TAG_SCRAMBLE', 'SEAL_BREAKER', 'BLIND_HORIZON',
  'SCRAMBLED_FREQUENCIES', 'COMPLETE_ECLIPSE',
]);

const canonicalName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
function addRuntimeDeltas<T extends IModifierDefinition>(items: readonly T[]): readonly T[] {
  return items.map(item => {
    const alias = SPEC_ID_ALIASES[canonicalName(item.name)];
    const id = alias ?? item.id;
    const runtimeDeltas = RUNTIME_DELTAS[id] ?? {};
    const expiryDeltaSeconds = item.expiryDeltaSeconds ?? BLIGHT_EXPIRY_BONUS_SECONDS[id];
    const roundTimerDeltaSeconds = item.roundTimerDeltaSeconds ?? BLIGHT_EXPIRY_BONUS_SECONDS[id];
    return {
      ...item, id,
      ...(item.mechanic || !MECHANIC_BY_ID[id] ? {} : { mechanic: MECHANIC_BY_ID[id], thematic: false }),
      ...(PREREQUISITES_BY_ID[id] ? { prerequisites: PREREQUISITES_BY_ID[id] } : {}),
      statDeltas: { ...item.statDeltas, ...runtimeDeltas },
      ...(expiryDeltaSeconds !== undefined ? { expiryDeltaSeconds } : {}),
      ...(roundTimerDeltaSeconds !== undefined ? { roundTimerDeltaSeconds } : {}),
    } as T;
  });
}
function cleanPlayerDescription(source: string): string {
  const lines = source.split('\n');
  const behavior = lines.flatMap(line => {
    const text = line.trim();
    if (!text || /What (?:Does Not )?Stacks:|^---$|Scope:|Tier:|Max Stack:/.test(text)) return [];
    if (text.startsWith('- **') && text.includes('):')) {
      const afterHeader = text.slice(text.indexOf('):') + 2).trim();
      return afterHeader ? [afterHeader] : [];
    }
    if (text.startsWith('- **')) return [];
    return [text.replace(/^[-*]\s*/, '')];
  }).join(' ');
  return behavior.replace(/\*\*/g, '').replace(/[*`]/g, '').replace(/\[([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim();
}
const MODIFIER_EMOJI: Readonly<Record<string, string>> = {
  TWIN_RESONANCE: '💞', BROOD_VITALITY: '🌱', SIGIL_SEVERANCE: '🗡️', SOAP_NEEDLE: '🧼', TIDAL_WARD: '🌊', R_LYEH_BENEDICTION: '🐙',
  CALIBRATION_FLASH: '⚡', MONOCHROME_LENS: '🌑', OUTLIER_INTUITION: '🔎', THESPIAN_S_GRACE: '🎭', COURT_CRIER: '📣', LUCID_ANCHOR: '⚓',
  BLACK_PHARAOH_FAVOR: '👑', VAULT_LOCK: '🔐', WILD_PROLIFERATION: '🌿', LINGERING_CURSE: '🕯️', THICKENED_MEMBRANE: '🛡️',
  ABYSSAL_SWARM: '🦑', MIRROR_JITTER: '🪞', LINE_NOISE: '📺', EXPANDED_FLOCK: '🕊️', FLEETING_OMEN: '🔮', FEVERED_WHISPERS: '💬',
  VOLATILE_DECK: '🃏', FOOL_S_BLIGHT: '🎭', RUMPEL_S_BARGAIN: '💰', TENT_SO_CRUEL: '🐙', CORNER_TENDRIL: '🦑',
  HARPOON: '🏳️‍🌈', CURSOR_PIN: '📌', RECAPTCHA: '🔍', W4Y: '↔️', POINTOUT: '📍', IMPOSTER_IMPASTA: '🍝', CHAIN_LIGHTNING: '⚡', NYA_RCOLEPTIC_SHOP: '😴',
  POOL_DRAG_REDUCTION: '🟣', POOL_BALL_BOUNCE: '🟠', POOL_WALL_BOUNCE: '🟦', MINIGAME_TIME_DILATION: '⏳', OPPONENT_WHITE_BLIGHT: '♟️', PINBALL_BLIGHT: '🎰',
  PINBALL_PARTS_BOON: '🛠️', PINBALL_SECOND_FLOOR_BOON: '🏢',
  HELPING_BUBBLE: '🫧', POP_HELPER: '🫧', KELVINSECOND: '❄️', TRUE_SIGHT_MATRIX: '👁️', STATIC_FLICKER: '📺',
  SUB_TAG_TETHER: '🔖', SEAL_BREAKER: '🔓', NARROWED_DECOY_TUNING: '🧵',
  ADDED_AMBIENCE: '🎶', SOUL_TITHE_DEBT: '💸', BLINDSPOT: '🙈', ADDITION: '➕', CLANKER_THINK: '🤖', HATE_SPEECH: '🗯️',
  UNBLINKING_EYE_BLIGHT: '👁️', BAZAAR_EXPANSION: '🛍️', OMEN_VARIETY: '⚖️', SCARCITY_CLAUSE: '🔒', NARROWED_FATE: '🫣',
  SCORCHED_GROUND: '🔥',
  PLEASE_HOLD: '✋',
  EYED_SPIRAL: '🌀',
  CHESTER_S_FAVORITE_GAME: '♟️', PAUL_S_FAVORITE_GAME: '🎱', EIGHT_BALL_BLIGHT: '🎱', POOL_POCKET_REMOVAL: '🕳️', POOL_OPPONENT: '🎱',
  CHESTER_RANDOM_PROMOTION_BOON: '♟️',
  MINA_S_FAVORITE_GAME: '💣', MINA_EXTRA_FIZZ: '🫧', MINA_SMUDGED_LIPSTICK: '💄', MINA_BUTTERFLY_MINES: '🦋', MINA_RIBBONS: '🎀', MINA_CHAIN_POP: '🧼', MINA_FRESH_MANICURE: '💅',
  CHESTER_BACKLINE_BOON: '🏰', CHESTER_PAWN_BOON: '🐣', CHESTER_BACKLINE_BLIGHT: '🏯', CHESTER_PAWN_BLIGHT: '🐥',
};
const ACTIVATED_MECHANIC_BY_ID: Readonly<Record<string, string>> = {
  LOKI_S_2_CENTS: 'Fecundity', POPIT_GIRL: 'Girly-Pop', ADD_SPOT_DIFFERENCE_EXE: 'Spot the Difference', ADDITION: 'OddOut',
};
/** Their own text already gives the exact time. */
const TIME_ALREADY_TOLD: ReadonlySet<string> = new Set(['TWIN_RESONANCE', 'THESPIAN_S_GRACE', 'BRISK_DECAY']);
/** Many modifiers quietly lengthen targets and rounds. Say so, from the same numbers the round uses. */
export function timeBonusText(item: IModifierDefinition): string {
  if (TIME_ALREADY_TOLD.has(item.id)) return '';
  const target = (item.statDeltas?.targetExpirySeconds ?? 0) + (item.statDeltas?.expirySeconds ?? 0) + (item.statDeltas?.targetShrinkSeconds ?? 0) + (item.expiryDeltaSeconds ?? 0);
  const round = item.roundTimerDeltaSeconds ?? 0;
  if (!target && !round) return '';
  const time = (seconds: number) => `${Number(Math.abs(seconds).toFixed(2))} ${Math.abs(seconds) === 1 ? 'second' : 'seconds'}`;
  const each = item.stackLimit > 1 ? ' per copy' : '';
  const verb = (target || round) > 0 ? 'Adds' : 'Takes';
  if (target === round) return ` ${verb} ${time(target)}${each} to every target and to the round.`;
  return ` ${verb} ${[target ? `${time(target)}${each} to every target` : '', round ? `${time(round)}${each} to the round` : ''].filter(Boolean).join(' and ')}.`;
}
function addModifierEmoji<T extends IModifierDefinition>(items: readonly T[]): readonly T[] {
  return items.map(item => {
    const activatesMechanic = item.activatesMechanic ?? ACTIVATED_MECHANIC_BY_ID[item.id];
    const description = catText(PLAIN_DESCRIPTIONS[item.id] ?? (cleanPlayerDescription(item.description ?? '') || item.name)) + timeBonusText(item);
    const cat = CAT_NAMES[item.id];
    const withActivation = { ...item, name: cat ? item.name.replace(cat.was, cat.now) : catText(item.name), description, summary: description, ...(activatesMechanic ? { activatesMechanic } : {}) };
    if (/^\p{Extended_Pictographic}/u.test(item.name)) return withActivation;
    const emoji = MODIFIER_EMOJI[item.id];
    if (!emoji) throw new Error(`Modifier ${item.id} is missing its explicit emoji icon`);
    return { ...withActivation, name: `${emoji} ${withActivation.name}` };
  });
}
export const BOON_CATALOG: readonly IBoonModifier[] = addModifierEmoji(addRuntimeDeltas(SPEC_BOON_DEFINITIONS.map(item => ({ ...item, kind: 'BOON' as const }))));
export const BLIGHT_CATALOG: readonly IHazardModifier[] = addModifierEmoji(addRuntimeDeltas(SPEC_BLIGHT_DEFINITIONS.map(item => ({ ...item, kind: 'BLIGHT' as const }))));
export const RESERVED_MODIFIER_SLOTS = [
  { kind: 'BOON', owner: 'Dagon & Brotherhood', group: 'Main', status: 'reserved' },
  { kind: 'BOON', owner: 'Dagon & Brotherhood', group: 'Other', status: 'reserved' },
  { kind: 'BLIGHT', owner: 'Dagon & Brotherhood', group: 'Main', status: 'reserved' },
  { kind: 'BLIGHT', owner: 'Dagon & Brotherhood', group: 'Other', status: 'reserved' },
] as const;

const byId = <T extends IModifierDefinition>(items: readonly T[]) => new Map(items.flatMap(item => [[item.id, item] as const, [canonicalName(item.id), item] as const, [canonicalName(item.name), item] as const]));
const boons = byId(BOON_CATALOG), blights = byId(BLIGHT_CATALOG);
export const MODIFIER_REGISTRY: IModifierRegistry = {
  getBoon: id => boons.get(id) ?? boons.get(canonicalName(id)), getHazard: id => blights.get(id) ?? blights.get(canonicalName(id)),
};
export function modifierDelta(definition: IModifierDefinition, stacks: number, key: string): number {
  return (definition.statDeltas?.[key] ?? 0) * Math.max(0, stacks);
}
export function applyModifierDelta(current: number, delta: number, minimum = Number.NEGATIVE_INFINITY, maximum = Number.POSITIVE_INFINITY): number {
  return Math.min(maximum, Math.max(minimum, current + delta));
}
export function blightNegationChance(boonId: string, stacks: number, temporary: boolean, perStackChance = 0.25): number {
  if (boonId !== 'SIGIL_SEVERANCE') return 0;
  const capped = Math.min(3, Math.max(0, stacks));
  return temporary ? Math.min(1, capped * perStackChance) : capped === 3 ? perStackChance : 0;
}
export function unlockedModifierTiers(round: number, homecoming = false): readonly ModifierTier[] {
  const count = Math.max(1, Math.min(6, homecoming ? round : round + 1));
  return tiers.slice(0, count);
}
export function isModifierEligible(modifier: IModifierDefinition, context: { homecoming?: boolean; cult?: string; boss?: string; mechanics?: readonly string[]; minigames?: readonly string[]; hazards?: readonly string[]; /** Not open in this save yet. */ locked?: ReadonlySet<string> }): boolean {
  if (context.locked?.has(modifier.id)) return false;
  if (modifier.id === 'COURT_CRIER') {
    const nativeTimedClueCult = ['TECH', 'HASTUR', 'NYARLATHOTEP'].includes(context.cult ?? '')
      || ['The God-Machine', 'Hastur', 'Nyarlathotep'].includes(context.boss ?? '');
    return nativeTimedClueCult || (context.hazards ?? []).some(id => SCANNER_DISRUPTION_BLIGHT_IDS.has(id));
  }
  if (modifier.scope === 'SCANNER' || SHOP_PREREQUISITE_EXEMPT_IDS.has(modifier.id) || modifier.thematic) return true;
  const requirements = modifier.prerequisites;
  if (requirements && !(requirements.orCult && requirements.orCult === context.cult)) {
    if (requirements.mechanic && !(context.mechanics ?? []).includes(requirements.mechanic)
      && CULT_FOR_MECHANIC[requirements.mechanic] !== context.cult
      && !(modifier.scope === 'GOD_SPECIFIC' && requirements.mechanic === context.boss)) return false;
    const games = context.minigames ?? [];
    if (requirements.minigame && (requirements.minigame === 'Any' ? !games.length : !games.includes(requirements.minigame))) return false;
    if (requirements.boss && context.boss !== requirements.boss && CULT_FOR_MECHANIC[requirements.boss] !== context.cult) return false;
    if (requirements.hazard && !(context.hazards ?? []).includes(requirements.hazard)) return false;
  }
  if (!modifier.mechanic) return true;
  // A Blight that introduces its own mechanic must be available to activate it.
  if (modifier.kind === 'BLIGHT' && modifier.activatesMechanic === modifier.mechanic) return true;
  const active = context.mechanics ?? [];
  const activator = MECHANIC_ACTIVATOR_BY_NAME[modifier.mechanic];
  // Same-polarity dependencies are normally offered with their activator grant.
  // Dependency-only modifiers require the mechanic to already be active.
  if (activator && modifier.kind === activator.kind && !MECHANIC_DEPENDENCY_ONLY_IDS.has(modifier.id)) return true;
  return active.includes(modifier.mechanic)
    || CULT_FOR_MECHANIC[modifier.mechanic] === context.cult
    || modifier.scope === 'GOD_SPECIFIC' && modifier.mechanic === context.boss;
}
