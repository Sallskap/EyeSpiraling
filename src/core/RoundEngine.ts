import { bounce, heading } from './edges';
import { GAME_CONFIG, type GameConfig } from '../config/GameConfig';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { EventBus } from './EventBus';
import { HitboxManager, type HitboxRole, type ISpawnHitbox } from './HitboxManager';
import { SeededRng, type ISeededRng } from './Rng';
import { TimerManager } from './TimerManager';
import { CultMechanicRuntime } from '../mechanics/CultMechanics';
import { scannerFlashWindowMs } from '../mechanics/CultMechanics';
import { buildOddOutCluster, pickOddOutDecoy, type OddOutCategories } from '../mechanics/CultMechanics';
import { SoulWallet, type ISoulWallet } from './SoulWallet';
import { BLIGHT_CATALOG, BOON_CATALOG, chainLightningCandidates, chainLightningProfile, MODIFIER_REGISTRY, volatileSpawnMultiplier, volatileTargetSpawnCount } from '../modifiers/ModifierCatalog';
import type { IModifierDefinition } from '../modifiers/ModifierHooks';
import { ModifierRuntime, NyaRnballRuntime, resolveActiveModeComposition, type ActiveModeComposition, type ModifierLoadoutEntry, type YarnballSnapshot } from '../modifiers/ModifierRuntime';
import { BossRules, type BossBoardAction, type BossInventoryAction, type BossRulesState, type BossView, type EntityFx } from '../mechanics/BossRules';
import { EventRules, type EventRulesOptions, type EventView } from '../events/EventRules';
import { SinRules, type SinOptions, type SinView } from '../events/SinRules';
import type { Clue } from '../events/perks';
import { blindCompassMaskedCategory } from '../modifiers/SynergyCatalog';

export type RoundStatus = 'READY' | 'ACTIVE' | 'COMPLETE' | 'BAD_END';
export type CultId = 'LILITH' | 'CTHULHU' | 'TECH' | 'HASTUR' | 'BROTHERHOOD' | 'NYARLATHOTEP' | 'TEST';
export type SplitSide = 'LEFT' | 'RIGHT';
export type UnlockDirection = SplitSide | 'UP' | 'DOWN';
export type CoralLineOrientation = 'HORIZONTAL' | 'VERTICAL' | 'DIAGONAL';
export type LearningClickKind = 'CLICK' | 'MISS' | null;
export const UNLOCK_SWIPE_VERTICAL_TOLERANCE_PX = 24;
export const UNLOCK_SWIPE_HANDLE_HIT_RADIUS_PX = 36;
const RITUAL_GRID_COLUMNS = 20;
const RITUAL_GRID_ROWS = 10;
export function unlockSliderHitboxRadius(stacks: number): number {
  const safeStacks = Number.isFinite(stacks) ? Math.max(1, stacks) : 1;
  return Math.max(14, UNLOCK_SWIPE_HANDLE_HIT_RADIUS_PX / Math.sqrt(safeStacks));
}
export function unlockSliderPositions(direction: UnlockDirection, width: number, height: number, progress = 0): { start: { x: number; y: number }; handle: { x: number; y: number }; target: { x: number; y: number } } {
  let start: { x: number; y: number }, target: { x: number; y: number };
  if (direction === 'LEFT' || direction === 'RIGHT') {
    const y = height / 2;
    start = { x: width * (direction === 'LEFT' ? .8 : .2), y };
    target = { x: width * (direction === 'LEFT' ? .2 : .8), y };
  } else {
    const x = width / 2;
    start = { x, y: height * (direction === 'UP' ? .8 : .2) };
    target = { x, y: height * (direction === 'UP' ? .2 : .8) };
  }
  const fraction = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  return { start, target, handle: { x: start.x + (target.x - start.x) * fraction, y: start.y + (target.y - start.y) * fraction } };
}
export function unlockSliderSwipeCompletes(direction: UnlockDirection, end: { x: number; y: number }, width: number, height: number): boolean {
  const { target } = unlockSliderPositions(direction, width, height);
  const tolerance = UNLOCK_SWIPE_VERTICAL_TOLERANCE_PX;
  if (direction === 'LEFT') return end.x <= target.x + tolerance && Math.abs(end.y - target.y) <= tolerance;
  if (direction === 'RIGHT') return end.x >= target.x - tolerance && Math.abs(end.y - target.y) <= tolerance;
  if (direction === 'UP') return end.y <= target.y + tolerance && Math.abs(end.x - target.x) <= tolerance;
  return end.y >= target.y - tolerance && Math.abs(end.x - target.x) <= tolerance;
}
export function isChamberEdgeClick(x: number, y: number, width: number, height: number, tolerance = 6): boolean {
  if (![x, y, width, height, tolerance].every(Number.isFinite) || width <= 0 || height <= 0 || tolerance < 0) return false;
  if (x < 0 || y < 0 || x > width || y > height) return false;
  return x <= tolerance || y <= tolerance || x >= width - tolerance || y >= height - tolerance;
}
export function scannerClueDisplayDurationMs(targetDurationMs: number, baseTargetDurationMs: number, fleetingStacks: number): number {
  const safe = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
  const targetDuration = safe(targetDurationMs), baseDuration = safe(baseTargetDurationMs);
  const fleeting = safe(fleetingStacks);
  const fleetingCap = fleeting > 0 ? baseDuration / (fleeting + 1) : Number.POSITIVE_INFINITY;
  return Math.max(500, Math.min(targetDuration, fleetingCap));
}
export function machineLearningClickKind(hitKind: 'TARGET' | 'AMBIENT' | 'ABSORBED' | 'MISS', edgeHit: boolean): LearningClickKind {
  if (hitKind === 'TARGET') return 'CLICK';
  if (hitKind === 'AMBIENT' || hitKind === 'MISS' && edgeHit) return 'MISS';
  return null;
}

export function ambientPopulationCap(baseCap: number, addedAmbience: number, quantumReticleStacks: number): number {
  const safeBase = Number.isFinite(baseCap) ? Math.max(0, baseCap) : 0;
  const safeAdded = Number.isFinite(addedAmbience) ? Math.max(0, addedAmbience) : 0;
  const safeReduction = Number.isFinite(quantumReticleStacks) ? Math.max(0, quantumReticleStacks) * 3 : 0;
  return Math.max(0, Math.floor(safeBase + safeAdded - safeReduction));
}
export interface CoralLineSnapshot {
  readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number;
  readonly orientation: CoralLineOrientation; readonly telegraphing: boolean; readonly active: boolean; readonly opacity: number;
}

export interface FieldEntity {
  readonly id: string;
  readonly emoji: EmojiEntity;
  readonly role: HitboxRole;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly visualScale: number;
  readonly bubble?: boolean;
  readonly bubbleOpacity?: number;
  readonly holdProgress?: { readonly elapsedMs: number; readonly requiredMs: number; readonly active: boolean; readonly always?: boolean };
  readonly modifierMarker?: 'UNBLINKING_EYE' | 'IMPOSTER_IMPASTA' | 'MIRROR_MIRAGE' | 'SPOTOUT_ARROW' | 'POINTOUT_ARROW' | 'DOUBLE_AGENT_TARGET' | 'ODDOUT_DECOY';
  readonly arrowTargetId?: string;
  readonly arrowTargetX?: number;
  readonly arrowTargetY?: number;
  readonly arrowRemainingMs?: number;
  readonly opacity?: number;
  readonly side?: SplitSide;
  readonly tentacled?: boolean;
  readonly tentacledUntilMs?: number;
  readonly tentacleImmuneUntilMs?: number;
  readonly telegraphing?: boolean;
  readonly tentacleTelegraphing?: boolean;
  readonly ambientCopyOfEntityId?: string;
  readonly frozen?: boolean;
  readonly helpingRing?: boolean;
  readonly chainLightningGroup?: string;
  readonly highlightUntilMs?: number;
  /** A mark a Draevilth sin leaves on it. */
  readonly sin?: 'firstborn' | 'phantom';
  readonly warningPulse?: 'yellow' | 'blue';
  /** Scanner-only mechanics assigned to this target card. */
  readonly scannerMechanics?: readonly ScannerMechanicId[];
  readonly oddOutDecoy?: boolean;
  /** Boss state the field draws on top of this emoji. */
  readonly fx?: { readonly layers: number; readonly inverted: boolean; readonly ambush?: 'target' | 'trap'; readonly aura?: 'gold' | 'sick'; readonly burning: boolean };
}

export type ScannerMechanicId = 'OddOut' | 'EyeSpy';

/** Scorched Ground: how far a burning patch reaches, and how long one lasts at one copy and for each after it. */
const SCORCH_RADIUS = 40, SCORCH_MS = 2_000, SCORCH_EXTRA_MS = 1_000;
/** How long the field stays red after a laser hit. */
const LASER_BURN_MS = 700;
export interface RoundSnapshot {
  readonly modeComposition: ActiveModeComposition;
  readonly status: RoundStatus;
  readonly cult: CultId;
  readonly roundNumber: number;
  readonly hearts: number;
  readonly maximumHearts: number;
  readonly souls: number;
  readonly roundRemainingMs: number;
  readonly roundDurationMs: number;
  readonly targetRemainingMs: number;
  readonly intrudingSpawnRemainingMs: number;
  readonly oddOutSpawnRemainingMs: number;
  readonly doubleAgentSpawnRemainingMs: number;
  readonly target: FieldEntity | null;
  readonly additionalTargets: readonly FieldEntity[];
  readonly scannerAdditionalTargets: readonly FieldEntity[];
  readonly targets: readonly FieldEntity[];
  readonly ambient: readonly FieldEntity[];
  readonly lastOutcome: string;
  readonly scannerClue: 'MAIN' | 'SUB' | 'COLOR';
  readonly scannerVisible: boolean;
  readonly scannerOddOutVisible: boolean;
  readonly scannerOpacity: number;
  readonly corruption: number;
  readonly scannerHint: string;
  readonly synergyMaskedBadges: readonly ('MAIN' | 'SUB' | 'COLOR')[];
  readonly directionalClueMasked: boolean;
  readonly scannerUsesTaxonomy: boolean;
  readonly scannerOddOutClues: OddOutCategories | null;
  readonly splitField: boolean;
  readonly quadrantSplit: boolean;
  readonly cursorLocked: boolean;
  /** Something in play reads the cursor, or needs a drag. On a touch screen the field then keeps the finger instead of scrolling the page. */
  readonly cursorMatters?: boolean;
  /** Touch screens: where the finger was last. It counts as the cursor, and stays when the finger lifts. */
  readonly fingerMark?: { readonly x: number; readonly y: number; readonly danger: boolean } | null;
  readonly laserX: number | null;
  readonly laserTelegraphing: boolean;
  /** Scorched Ground: patches still burning. `left` runs from 1 to 0. */
  readonly scorches?: readonly { readonly x: number; readonly y: number; readonly radius: number; readonly left: number }[];
  /** 1 the moment a laser burns you, fading to 0. The field flashes red with it. */
  readonly laserBurn?: number;
  readonly laserHalf: 'UPPER' | 'LOWER';
  /** Static Flicker's beat: whether this instant is blank, and when the next blank starts. */
  readonly scannerFlicker: { readonly blank: boolean; readonly periodMs: number; readonly nextInMs: number } | null;
  /** How close to coral a click has to be to count as touching it. */
  readonly coralReachPx: number;
  readonly unlockDirection: UnlockDirection | null;
  readonly unlockProgress: number;
  readonly unlockHandleRadiusPx: number;
  readonly canvasBlur: number;
  readonly heartTentacled: boolean;
  readonly coralLineY: number | null;
  readonly coralLine: CoralLineSnapshot | null;
  readonly cornerTendrilProgress: number | null;
  readonly cornerTendrilTelegraph: boolean;
  readonly scannerEmoji: EmojiEntity | null;
  readonly yarnball?: YarnballSnapshot;
  readonly prideFlag?: { readonly x: number; readonly y: number; readonly size: number; readonly angle: number };
  readonly leakingLife?: { readonly heartIndex: number; readonly count: number; readonly maximum: number; readonly cadenceMs: number; readonly cadenceProgress: number };
  readonly testActiveRegion?: { readonly axis: 'vertical' | 'horizontal' | 'quadrant'; readonly index: number };
  readonly activeSynergies: readonly { readonly id: string; readonly name: string; readonly groupStack: number }[];
  readonly fortuneCooldowns?: { readonly healMs: number; readonly freezeMs: number; readonly freezeCost: number };
  readonly comboWhiteout?: number;
  /** Omniscient Sightline: a scanner that shows tags shows the picture instead, for a second. */
  readonly comboScannerFlip?: boolean;
  readonly comboMonochrome?: boolean;
  readonly blueHeartShields?: number;
  readonly boss?: BossView;
  /** What events and omens put on screen. */
  readonly sins?: SinView;
  readonly events?: EventView & { readonly guarded?: string; readonly clueHidden: boolean };
}

export interface RoundEngineOptions {
  readonly config?: GameConfig;
  readonly rng?: ISeededRng;
  readonly eventBus?: EventBus;
  readonly onEnding?: (ending: 'BAD_END' | 'ROUND_ENDING') => void;
  readonly initialSouls?: number;
  readonly initialHearts?: number;
  /** Shared run-level Vessel Ward charge. */
  readonly vesselWardState?: { spent: boolean };
  readonly roundNumber?: number;
  readonly onTargetExcised?: (entityId: string) => void;
  readonly onIntruderSpawned?: (intruderId: string, primary: boolean) => void;
  readonly onIntruderResolved?: (intruderId: string) => void;
  readonly onTemporaryBoonGranted?: (intruderId: string, count: number) => void;
  readonly onPermanentBlightGenerated?: (count: number) => void;
  /** Boss rules that hand out, disable or strip modifiers. Returns how many were changed. */
  readonly onBossInventory?: (action: BossInventoryAction) => number;
  readonly onBossBoard?: (action: BossBoardAction) => void;
  readonly onPlayerClick?: () => void;
  readonly onOneShotBoonResolved?: (id: string, refund: boolean, consumedCopies?: number) => void;
  readonly onScannerRefresh?: () => void;
  readonly onTemporaryBlightsConverted?: (count: number) => void;
  readonly onTemporaryBlightsLocked?: (count: number) => void;
  readonly onLedgerLockProtection?: () => void;
  readonly onNyaRcolepticShop?: () => void;
  readonly onTemporaryBlightSynergies?: (count: number, tripleVolatileDeck: boolean) => void;
  readonly onTemporaryBlightSynergiesExpire?: () => void;
  readonly soulWallet?: ISoulWallet;
  readonly roundDurationMs?: number;
  readonly initialRemainingMs?: number;
  readonly shrinkDurationMs?: number;
  readonly cultStack?: readonly CultId[];
  readonly cthulhuTentaclesActive?: () => boolean;
  readonly bossPhase?: () => number;
  readonly advanceBossPhase?: () => number | null;
  readonly isGodMachineBoss?: () => boolean;
  readonly hasturBossEncounter?: boolean;
  readonly homecoming?: boolean;
  readonly modifiers?: readonly ModifierLoadoutEntry[];
  readonly deferInitialSpawns?: boolean;
  /** What this run's events and omens change about the round. */
  readonly events?: EventRulesOptions;
  /** Draevilth's sins for this round. */
  readonly sins?: SinOptions;
}

export interface MutableFieldEntity {
  fx?: EntityFx;
  id: string;
  emoji: EmojiEntity;
  role: HitboxRole;
  x: number;
  y: number;
  size: number;
  visualScale: number;
  bubble?: boolean;
  bubbleOpacity?: number;
  modifierMarker?: 'UNBLINKING_EYE' | 'IMPOSTER_IMPASTA' | 'MIRROR_MIRAGE' | 'SPOTOUT_ARROW' | 'POINTOUT_ARROW' | 'DOUBLE_AGENT_TARGET' | 'ODDOUT_DECOY';
  arrowTargetId?: string;
  arrowTargetX?: number;
  arrowTargetY?: number;
  arrowRemainingMs?: number;
  arrowTotalMs?: number;
  telegraphUntilMs?: number;
  tentacleTelegraphing?: boolean;
  opacity?: number;
  side?: SplitSide;
  tentacled?: boolean;
  tentacledUntilMs?: number;
  tentacleImmuneUntilMs?: number;
  ambientCopyOfEntityId?: string;
  frozen?: boolean;
  helpingRing?: boolean;
  chainLightningGroup?: string;
  highlightUntilMs?: number;
  wobbleUntilMs?: number;
  sin?: 'firstborn' | 'phantom'; falseBubble?: boolean; badgeUntilMs?: number;
  mirrorId?: string;
  mirrorIds?: string[];
  scannerMechanics?: ScannerMechanicId[];
  normalizedX: number;
  normalizedY: number;
  ambientElapsedMs: number;
  ambientLifetimeMs: number;
  driftX: number;
  driftY: number;
}

/** Standard, no-cult round loop. Cult effects are layered in Milestone 5. */
export class RoundEngine {
  private readonly config: GameConfig;
  private readonly rng: ISeededRng;
  private readonly deckRng: ISeededRng;
  private readonly layoutRng: ISeededRng;
  private readonly ambientLifetimeRng: ISeededRng;
  private readonly ambientLayoutRng: ISeededRng;
  private readonly fecundityAmbientRng: ISeededRng;
  private readonly untiedAmbientRng: ISeededRng;
  private readonly mirrorMirageRng: ISeededRng;
  private readonly imposterImpastaRng: ISeededRng;
  private readonly timers = new TimerManager();
  private readonly hitboxes = new HitboxManager();
  private readonly events: EventBus;
  private readonly listeners = new Set<(snapshot: RoundSnapshot) => void>();
  private readonly onEnding?: RoundEngineOptions['onEnding'];
  private readonly onTargetExcised?: RoundEngineOptions['onTargetExcised'];
  private readonly onIntruderSpawned?: RoundEngineOptions['onIntruderSpawned'];
  private readonly onIntruderResolved?: RoundEngineOptions['onIntruderResolved'];
  private readonly onTemporaryBoonGranted?: RoundEngineOptions['onTemporaryBoonGranted'];
  private readonly onPermanentBlightGenerated?: RoundEngineOptions['onPermanentBlightGenerated'];
  private readonly onPlayerClick?: RoundEngineOptions['onPlayerClick'];
  private readonly onOneShotBoonResolved?: RoundEngineOptions['onOneShotBoonResolved'];
  private readonly onScannerRefresh?: RoundEngineOptions['onScannerRefresh'];
  private readonly onTemporaryBlightsConverted?: RoundEngineOptions['onTemporaryBlightsConverted'];
  private readonly onTemporaryBlightsLocked?: RoundEngineOptions['onTemporaryBlightsLocked'];
  private readonly onLedgerLockProtection?: RoundEngineOptions['onLedgerLockProtection'];
  private readonly onNyaRcolepticShop?: RoundEngineOptions['onNyaRcolepticShop'];
  private readonly onTemporaryBlightSynergies?: RoundEngineOptions['onTemporaryBlightSynergies'];
  private readonly onTemporaryBlightSynergiesExpire?: RoundEngineOptions['onTemporaryBlightSynergiesExpire'];
  /** (Un/Re)cundity stacks that have already taken a target out of this wave. */
  private unRecundityUsed = 0;
  /** Stacks already refunded that the owner has not taken out of the loadout yet. */
  private unRecundityRefunded = 0;
  /** A wave is still being dealt, or a stack is being worked out: do not count targets yet. */
  private unRecundityHeld = false;
  private readonly soulWallet: ISoulWallet;
  private readonly roundNumber: number;
  private roundDurationMs: number;
  private readonly baseRoundDurationMs: number;
  private readonly initialRemainingMs?: number;
  private shrinkDurationMs: number;
  private readonly baseShrinkDurationMs: number;
  private readonly cthulhuTentaclesActive?: () => boolean;
  private readonly bossPhase?: () => number;
  private readonly advanceBossPhase?: () => number | null;
  private readonly isGodMachineBoss: () => boolean;
  private readonly hasturBossEncounter: boolean;
  private readonly homecoming: boolean;
  private modifierRuntime: ModifierRuntime;
  private readonly yarnballRuntime = new NyaRnballRuntime();
  private prideFlagProjectile: { x: number; y: number; vx: number; vy: number; size: number; angle: number; hitIds: Set<string>; hitCount: number; hitLimit: number } | null = null;
  private nextPrideFlagAtMs: number | null = null;
  private nextCursorPinAtMs: number | null = null;
  private cursorPinLockUntilMs = 0;
  private machineLaserExpiresAtMs = 0;
  private machineLaserWarningUntilMs = 0;
  private nextMachineLaserAtMs = 0;
  private machineLaserContactAtMs = 0;
  /** The laser swaps halves every sweep, so there is always somewhere to put the cursor. */
  private machineLaserUpperHalf = false;
  private mousePosition: { x: number; y: number } | null = null;
  private laserBurnAtMs = -Infinity;
  private scorches: { nx: number; ny: number; until: number; lasts: number }[] = [];
  /** The button went down to hold a target, so letting go is not a click. */
  private pressIsHold = false;
  private graceAbsorbed = false;
  /** The last pointer was a finger. */
  private touching = false;
  private lastMachineLaserX: number | null = null;
  private nextUnlockAtMs = 0;
  private unlockDirection: UnlockDirection | null = null;
  private unlockDragActive = false;
  private unlockProgress = 0;
  private unlockDragInvalid = false;
  private chamberClockPaused = false;
  private bossModalPaused = false;
  private dagonPoolPaused = false;
  private readonly bossRules: BossRules;
  private readonly eventRules: EventRules;
  private readonly sinRules: SinRules;
  private settling = false;
  private oddOutGroupIds: readonly string[] = [];
  private ownedModifiers: readonly ModifierLoadoutEntry[] = [];
  private baseCultIds: readonly CultId[] = [];
  private automaticClick = false;
  private bossAmbientAllowance = 0;
  private corruptionDepth = 0;
  private payingExtraDamage = false;
  private graceBufferMs: number;
  private mechanics: CultMechanicRuntime[] = [new CultMechanicRuntime('LILITH')];
  private activeCultIds: readonly CultId[] = ['LILITH'];
  private readonly requestedCultStack: readonly CultId[];
  private readonly cultStackWasProvided: boolean;
  private deferredInitialSpawn: boolean;
  private deck: EmojiEntity[];
  private nextId = 1;
  private fieldWidth = 1;
  private fieldHeight = 1;
  private currentTarget: MutableFieldEntity | null = null;
  private fecundityCopy: MutableFieldEntity | null = null;
  private intrudingTargets: MutableFieldEntity[] = [];
  private fecundityGroupId = '';
  private ambientEntities: MutableFieldEntity[] = [];
  private status: RoundStatus = 'READY';
  private cult: CultId = 'LILITH';
  private hearts: number;
  private get souls(): number { return this.soulWallet.balance; }
  private lastOutcome = '';
  private absorberSequence = 0;
  private simulationTimeMs = 0;
  private scannerHint = '';
  private scannerHintRemainingMs = 0;
  private blindCompassMask: 'MAIN' | 'COLOR' | null = null;
  private blindCompassMaskRemainingMs = 0;
  private oddOutSharedCategories: OddOutCategories | null = null;
  private ambientSpawnRemainingMs = 0;
  private intrudingSpawnRemainingMs = 0;
  private oddOutSpawnRemainingMs = 0;
  private doubleAgentSpawnRemainingMs = 0;
  private heartTentacled = false;
  private modifierCorruptionThirds = 0;
  private readonly vesselWardState: { spent: boolean };
  private vesselWardStabilizeMs = 0;
  private successfulExcisions = 0;
  private hairTriggerConvertedThisWave = 0;
  private soulLedgerProgress = 0;
  private soulLedgerReserve = 0;
  private soulTitheSkippedProgress = 0;
  private nextPopHelperAtMs = 0;
  private nextMachineLearningAtMs = 0;
  private nextLazingChaosAtMs = 0;
  private humanClickCount = 0;
  private missedClickCount = 0;
  private pendingRumpelBoonGrants = 0;
  private readonly rumpelResolvedEntityIds = new Set<string>();
  private kelvinFreezeRemainingMs = 0;
  private kelvinCooldownUntilMs = 0;
  private hoveredTargetId: string | null = null;
  private hoveredSinceMs = 0;
  private readonly targetPasses = new Map<string, number>();
  private readonly volatileTargetTimerIds = new Map<string, string>();
  private readonly helpingRingUntilMs = new Map<string, number>();
  private readonly shallowSoulBonus = new Map<string, number>();
  private readonly eyeMarkerTargets = new Map<string, string>();
  private cthulhuTargetSpawns = 0;
  private scannerEmoji: EmojiEntity | null = null;
  private scannerEmojiRemainingMs = 0;
  private hasturScannerPhase: number | undefined;
  private coralLine: { x1: number; y1: number; x2: number; y2: number; orientation: CoralLineOrientation; warningUntilMs: number; activeUntilMs: number } | null = null;
  private nextCoralLineAtMs = 0;
  private nextCornerTendrilAtMs = 0;
  private cornerTendrilWarningUntilMs = 0;
  private cornerTendrilPendingPositions = new Map<string, { x: number; y: number }>();
  private cornerTendrilExpiresAtMs = 0;
  private humanMachineLearningCooldownUntilMs = 0;
  private homeWardBelowHalf = false;
  private homeWardTriggersUsed = 0;
  private resolvingEchoClicks = false;
  private heldTargetId: string | null = null;
  private heldEchoTargetIds: string[] = [];
  private holdElapsedMs = new Map<string, number>();
  private holdCompletionInProgress = false;
  private blindHorizonRemainingMs = 0;
  private clueVisibleUntilMs = Number.POSITIVE_INFINITY;
  private nextWarningPulseAtMs = 0;
  private warningPulseIds = new Map<string, { color: 'yellow' | 'blue'; until: number }>();
  private leakingLifeRemainingMs = 0;
  private leakingLifeHeart = 0;
  private leakingLifeCount = 0;
  private shallowedThisSpawn = 0;
  private testActiveRegion: { axis: 'vertical' | 'horizontal' | 'quadrant'; index: number } | null = null;
  private nextTestRegionSwitchAtMs = 0;
  private nextHallOfMirrorsSwapAtMs = 0;
  private nextSectorBeaconAtMs = 0;
  private counterPulseClicks = 0;
  private ashVeilRemainingMs = 0;
  private readonly fadedCrowdTargets = new Set<string>();
  private razorStrobe = false;
  private harpoonRippleTriggers = 0;
  private missedPointOutArrowCarryover = 0;
  private temporaryWhiteHearts = 0;
  private membraneSynergyRerolls = 0;
  private proliferatingTwinGraceRemainingMs = 0;
  private proliferationRerollBonus = 0;
  private eyeLockResonancePending = false;
  private eyeLockNextPenaltyReduction = 0;
  private readonly mirrorSnareTeleported = new Set<string>();
  private readonly arcingExpansionWaves = new Set<string>();
  private fortuneHealUses = 0;
  private fortuneHealCooldownMs = 0;
  private fortuneFreezeCooldownMs = 0;
  private fortuneFreezeCasts = 0;
  private fortuneFreezeCost = 1_000;
  private comboVisualFlip = false;
  private comboMonochromeRemainingMs = 0;
  private blueHeartShields = 0;
  /** Thirds healed with nothing to heal. Three make a blue Heart in Anchored Sanctuary. */
  private spareThirds = 0;
  private counterPulseDueG = 0;
  private mirageNextRoundIntruders = 0;
  private comboManualClicks = 0;
  private comboWhiteoutRemainingMs = 0;

  constructor(private readonly catalog: readonly EmojiEntity[], seed: string | number, options: RoundEngineOptions = {}) {
    if (catalog.length === 0) throw new Error('RoundEngine requires a non-empty emoji catalog');
    this.config = options.config ?? GAME_CONFIG;
    this.rng = options.rng ?? new SeededRng(seed);
    this.deckRng = this.rng.fork('round-deck');
    this.layoutRng = this.rng.fork('round-layout');
    this.ambientLayoutRng = this.rng.fork('ambient-layout');
    this.ambientLifetimeRng = this.rng.fork('ambient-lifetime');
    this.fecundityAmbientRng = this.rng.fork('fecundity-ambient-copy');
    this.untiedAmbientRng = this.rng.fork('untied-ambient-spawn');
    this.mirrorMirageRng = this.rng.fork('mirror-mirage-copy-emoji');
    this.imposterImpastaRng = this.rng.fork('imposter-impasta-copy-emoji');
    this.events = options.eventBus ?? new EventBus();
    this.onEnding = options.onEnding;
    this.onTargetExcised = options.onTargetExcised;
    this.onIntruderSpawned = options.onIntruderSpawned;
    this.onIntruderResolved = options.onIntruderResolved;
    this.onTemporaryBoonGranted = options.onTemporaryBoonGranted && ((id, count) => { const granted = this.bossRules.adjustBoonGrant(count); if (granted > 0) options.onTemporaryBoonGranted?.(id, granted); });
    this.onPermanentBlightGenerated = options.onPermanentBlightGenerated;
    this.onPlayerClick = options.onPlayerClick;
    this.onOneShotBoonResolved = options.onOneShotBoonResolved;
    this.onScannerRefresh = options.onScannerRefresh;
    this.onTemporaryBlightsConverted = options.onTemporaryBlightsConverted;
    this.onTemporaryBlightsLocked = options.onTemporaryBlightsLocked;
    this.onLedgerLockProtection = options.onLedgerLockProtection;
    this.onNyaRcolepticShop = options.onNyaRcolepticShop;
    this.onTemporaryBlightSynergies = options.onTemporaryBlightSynergies;
    this.onTemporaryBlightSynergiesExpire = options.onTemporaryBlightSynergiesExpire;
    this.roundNumber = options.roundNumber ?? 1;
    this.requestedCultStack = options.cultStack ?? [];
    this.cultStackWasProvided = options.cultStack !== undefined;
    this.deferredInitialSpawn = options.deferInitialSpawns ?? false;
    this.ownedModifiers = options.modifiers ?? [];
    this.modifierRuntime = new ModifierRuntime(options.modifiers);
    this.bossRules = this.createBossRules(options);
    this.eventRules = this.createEventRules(options.events ?? { perks: {}, omens: [] });
    this.sinRules = this.createSinRules(options.sins ?? { active: [] });
    this.syncArcingBarrageGrants();
    this.vesselWardState = options.vesselWardState ?? { spent: false };
    this.baseRoundDurationMs = options.roundDurationMs ?? this.config.standardRound.durationMs;
    this.roundDurationMs = Math.max(1, this.baseRoundDurationMs + this.modifierRuntime.roundTimerDeltaMs(this.baseRoundDurationMs));
    this.initialRemainingMs = options.initialRemainingMs;
    this.baseShrinkDurationMs = options.shrinkDurationMs ?? this.config.standardRound.intruderShrinkMs;
    const usualShrinkMs = this.modifierRuntime.targetShrinkDurationMs(this.baseShrinkDurationMs);
    this.shrinkDurationMs = this.sinRules.targetMs(Math.max(Math.min(1_000, usualShrinkMs), usualShrinkMs + this.eventRules.targetMs));
    this.graceBufferMs = this.modifierRuntime.add(this.config.input.graceBufferMs, 'graceBufferMs', 0);
    this.cthulhuTentaclesActive = options.cthulhuTentaclesActive;
    this.bossPhase = options.bossPhase;
    this.advanceBossPhase = options.advanceBossPhase;
    this.isGodMachineBoss = options.isGodMachineBoss ?? (() => false);
    this.hasturBossEncounter = options.hasturBossEncounter ?? false;
    this.homecoming = options.homecoming ?? false;
    this.hearts = Math.max(0, Math.min(this.config.hearts.max + this.modifierRuntime.value('maxHearts'), options.initialHearts ?? this.config.hearts.max + this.modifierRuntime.value('maxHearts')));
    // A round picked up again partway keeps the Hearts it had.
    if (options.initialHearts === undefined) { const gifts = this.sinRules.eventHearts, white = gifts ? this.eventRules.whiteHearts : 0; this.temporaryWhiteHearts += white; this.hearts = Math.max(1, this.hearts + (gifts ? this.eventRules.hearts : Math.min(0, this.eventRules.hearts)) + white); }
    this.homeWardBelowHalf = this.hearts < Math.ceil(this.maximumHearts / 2);
    this.homeWardTriggersUsed = 0;
    this.soulWallet = options.soulWallet ?? new SoulWallet(options.initialSouls ?? this.config.shop.initialSouls);
    this.deck = this.deckRng.shuffle(catalog);
  }

  subscribe(listener: (snapshot: RoundSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  setModifiers(entries: readonly ModifierLoadoutEntry[]): void {
    this.ownedModifiers = entries;
    const next = new ModifierRuntime(this.bossRules.applyToLoadout(entries));
    const previousIntruders = this.modifierRuntime.active('INTRUDING_INTRUDERS');
    const previousOddOut = this.modifierRuntime.active('ADDITION');
    const previousDoubleAgent = this.modifierRuntime.active('DOUBLE_AGENT');
    const previousPrideFlagStacks = this.modifierRuntime.count('HARPOON');
    const hadPrideFlag = this.modifierRuntime.active('HARPOON');
    const hadUnlockSlider = this.modifierRuntime.active('PLEASE_UNLOCK_RITUAL');
    const hadCursorPin = this.modifierRuntime.active('CURSOR_PIN');
    const roundDelta = next.roundTimerDeltaMs(this.baseRoundDurationMs) - this.modifierRuntime.roundTimerDeltaMs(this.baseRoundDurationMs);
    const shrinkDelta = next.targetShrinkDurationMs(this.baseShrinkDurationMs) - this.modifierRuntime.targetShrinkDurationMs(this.baseShrinkDurationMs);
    this.unRecundityRefunded = Math.max(0, this.unRecundityRefunded - Math.max(0, this.modifierRuntime.baseCount('UN_RE_CUNDITY') - next.baseCount('UN_RE_CUNDITY')));
    this.modifierRuntime = next;
    this.syncArcingBarrageGrants();
    const spawnCadence = Math.max(1_000, this.shrinkDurationMs);
    if (this.status === 'ACTIVE') {
      if (!next.active('INTRUDING_INTRUDERS')) this.intrudingSpawnRemainingMs = 0;
      else if (!previousIntruders) this.intrudingSpawnRemainingMs = spawnCadence;
      if (!next.active('ADDITION')) this.oddOutSpawnRemainingMs = 0;
      else if (!previousOddOut) this.oddOutSpawnRemainingMs = spawnCadence;
      if (!next.active('DOUBLE_AGENT')) this.doubleAgentSpawnRemainingMs = 0;
      else if (!previousDoubleAgent) this.doubleAgentSpawnRemainingMs = spawnCadence;
    }
    if (this.status === 'ACTIVE' && next.active('PLEASE_UNLOCK_RITUAL') && !hadUnlockSlider) this.nextUnlockAtMs = this.simulationTimeMs + this.nextUnlockIntervalMs();
    else if (!next.active('PLEASE_UNLOCK_RITUAL')) { this.unlockDirection = null; this.unlockDragActive = false; this.unlockProgress = 0; this.unlockDragInvalid = false; this.nextUnlockAtMs = 0; this.syncChamberClockFreeze(); }
    if (this.status === 'ACTIVE' && next.active('HARPOON') && (!hadPrideFlag || previousPrideFlagStacks !== next.count('HARPOON'))) {
      this.nextPrideFlagAtMs = this.simulationTimeMs + this.prideFlagIntervalMs(next.count('HARPOON'));
    } else if (!next.active('HARPOON')) {
      this.prideFlagProjectile = null;
      this.nextPrideFlagAtMs = null;
    }
    if (this.status === 'ACTIVE' && next.active('CURSOR_PIN') && !hadCursorPin) {
      this.nextCursorPinAtMs = this.simulationTimeMs + 5_000;
    } else if (!next.active('CURSOR_PIN')) {
      this.nextCursorPinAtMs = null;
      this.cursorPinLockUntilMs = 0;
    }
    this.graceBufferMs = next.add(this.config.input.graceBufferMs, 'graceBufferMs', 0);
    this.roundDurationMs = Math.max(1, this.roundDurationMs + roundDelta);
    const roundTimer = this.timers.getChannel('round');
    if (roundTimer && roundDelta) {
      roundTimer.remainingMs = Math.max(1, roundTimer.remainingMs + roundDelta);
      roundTimer.totalDurationMs = Math.max(1, roundTimer.totalDurationMs + roundDelta);
    }
    this.shrinkDurationMs = Math.max(500, this.shrinkDurationMs + shrinkDelta);
    const targetTimer = this.timers.getChannel('target-shrink');
    if (targetTimer && shrinkDelta) {
      targetTimer.remainingMs = Math.max(1, targetTimer.remainingMs + shrinkDelta);
      targetTimer.totalDurationMs = Math.max(500, targetTimer.totalDurationMs + shrinkDelta);
    }
    this.notify();
    if (this.status === 'ACTIVE' && this.currentTarget) this.resolveUnRecundity();
  }

  private syncArcingBarrageGrants(): void {
    const runtime = this.modifierRuntime;
    const canceled = runtime.synergyActive('SIGIL_SEVER') || runtime.synergyActive('PROLIFERATING_SWARM');
    if (!runtime.synergyActive('ARCING_BARRAGE') || canceled) return;
    for (const id of ['THICKENED_MEMBRANE', 'DOUBLE_BUBBLE', 'POPIT_GIRL']) {
      const modifier = MODIFIER_REGISTRY.getHazard(id);
      if (modifier) runtime.grantTemporary(modifier, 1);
    }
  }

  snapshot(): RoundSnapshot {
    const remaining = this.timers.getChannel('round')?.remainingMs ?? 0;
    const targetRemaining = this.timers.getChannel('target-shrink')?.remainingMs ?? 0;
    const sins = this.sinRules.view(), { noHints } = sins;
    const makeSnapshot = (entity: MutableFieldEntity | null): FieldEntity | null => entity ? ({
      id: entity.id, emoji: entity.emoji, role: entity.role,
      x: entity.x + ((entity.wobbleUntilMs ?? 0) > this.simulationTimeMs ? Math.sin(this.simulationTimeMs / 35) * 4 : 0), y: entity.y, size: entity.size, visualScale: (sins.jerky && entity.role === 'TARGET' ? Math.floor(entity.visualScale * 5) / 5 : entity.visualScale) * (entity.fx?.bloom ?? 1),
      bubble: entity.bubble || entity.falseBubble, bubbleOpacity: entity.falseBubble ? undefined : entity.bubbleOpacity, sin: entity.sin, modifierMarker: entity.modifierMarker, side: entity.side, tentacled: entity.tentacled,
      holdProgress: this.holdRequiredMs(entity) > 0 ? { elapsedMs: this.holdElapsedMs.get(entity.id) ?? 0, requiredMs: this.holdRequiredMs(entity), active: this.heldTargetId === entity.id, always: !!entity.fx?.holdMs } : undefined,
      arrowTargetId: entity.arrowTargetId, arrowTargetX: entity.arrowTargetX, arrowTargetY: entity.arrowTargetY, arrowRemainingMs: entity.arrowRemainingMs,
      tentacledUntilMs: entity.tentacledUntilMs,
      tentacleImmuneUntilMs: entity.tentacleImmuneUntilMs,
      telegraphing: (entity.telegraphUntilMs ?? 0) > this.simulationTimeMs,
      tentacleTelegraphing: !!entity.tentacleTelegraphing && (entity.telegraphUntilMs ?? 0) > this.simulationTimeMs,
      opacity: (entity.telegraphUntilMs ?? 0) > this.simulationTimeMs ? Math.min(entity.opacity ?? 1, .3) : entity.fx?.flicker ? .35 + .65 * Math.abs(Math.sin(this.simulationTimeMs / 120)) : this.sinRules.dark(entity) ? .4 * (entity.opacity ?? 1) : entity.opacity,
      ambientCopyOfEntityId: entity.ambientCopyOfEntityId,
      frozen: entity.frozen,
      helpingRing: !noHints && (this.helpingRingUntilMs.get(entity.id) ?? 0) > this.simulationTimeMs,
      chainLightningGroup: entity.chainLightningGroup,
      highlightUntilMs: (entity.badgeUntilMs ?? 0) > this.simulationTimeMs ? entity.badgeUntilMs : !noHints && entity.highlightUntilMs && entity.highlightUntilMs > this.simulationTimeMs ? entity.highlightUntilMs : undefined,
      warningPulse: !noHints && (this.warningPulseIds.get(entity.id)?.until ?? 0) > this.simulationTimeMs ? this.warningPulseIds.get(entity.id)?.color : undefined,
      scannerMechanics: entity.scannerMechanics ?? [],
      oddOutDecoy: entity.modifierMarker === 'ODDOUT_DECOY',
      fx: entity.fx ? { layers: entity.fx.layers ?? 0, inverted: !!entity.fx.inverted, ambush: entity.fx.ambush, aura: entity.fx.aura, burning: (entity.fx.burnUntil ?? 0) > this.simulationTimeMs } : undefined,
    }) : null;
    const clueShown = !this.eventRules.clueHidden && !this.sinRules.clueHidden && !this.scannerFlicker()?.blank && this.simulationTimeMs <= this.clueVisibleUntilMs && (this.blindHorizonRemainingMs <= 0 || this.modifierRuntime.active('CRISP_TELEMETRY')) && (this.mechanics.find((effect) => effect.cult === 'TECH')?.scannerVisible(
      this.roundDurationMs - remaining,
      Math.max(0, this.modifierRuntime.value('scannerFlashMs')) + this.courtCrierMs + this.eventRules.flashMs,
      Math.max(0, this.modifierRuntime.value('scannerDelaySeconds') * 1000) + this.sinRules.flashDelayMs,
      this.scannerCategoryFlashMode(),
    ) ?? true);
    const events = this.eventRules.view(clueShown), fade = this.eventRules.ambientOpacity;
    return {
      modeComposition: this.modeComposition(),
      status: this.status, cult: this.cult, roundNumber: this.roundNumber,
      hearts: this.hearts, maximumHearts: this.maximumHearts, souls: this.souls, roundRemainingMs: remaining, roundDurationMs: this.roundDurationMs, targetRemainingMs: targetRemaining,
      intrudingSpawnRemainingMs: this.intrudingSpawnRemainingMs,
      oddOutSpawnRemainingMs: this.oddOutSpawnRemainingMs,
      doubleAgentSpawnRemainingMs: this.doubleAgentSpawnRemainingMs,
      target: makeSnapshot(this.currentTarget),
      additionalTargets: this.activeTargetEntities().slice(1).map(entity => makeSnapshot(entity) as FieldEntity),
      scannerAdditionalTargets: this.ambientEntities
        .filter(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET')
        .map(entity => makeSnapshot(entity) as FieldEntity),
      targets: this.activeTargetEntities().map(entity => makeSnapshot(entity) as FieldEntity),
      ambient: this.ambientEntities.map((entity) => makeSnapshot(entity) as FieldEntity).map(entity => fade < 1 ? { ...entity, opacity: (entity.opacity ?? 1) * fade } : entity),
      events: { ...events, guarded: events.guard ? this.guardedClue(events.guard) : undefined, clueHidden: this.eventRules.clueHidden },
      sins,
      activeSynergies: this.modifierRuntime.activeSynergies(),
      fortuneCooldowns: { healMs: this.fortuneHealCooldownMs, freezeMs: this.fortuneFreezeCooldownMs, freezeCost: this.fortuneFreezeCost },
      comboWhiteout: this.comboWhiteoutRemainingMs,
      comboScannerFlip: this.comboVisualFlip && this.modifierRuntime.synergyActive('OMNISCIENT_SIGHTLINE'),
      comboMonochrome: this.comboMonochromeRemainingMs > 0,
      blueHeartShields: this.blueHeartShields,
      boss: this.bossRules.view(),
      lastOutcome: this.lastOutcome,
      scannerClue: this.mechanics.find((effect) => effect.cult === 'NYARLATHOTEP')?.scannerClue() ?? 'COLOR',
      scannerVisible: clueShown,
      scannerOddOutVisible: !this.hasturEncounterBlank() && (!this.hasturBossEncounter || this.scannerEmojiRemainingMs > 0),
      scannerOpacity: Math.max(0, Math.min(1, this.modifierRuntime.value('scannerOpacity'))),
      corruption: (this.mechanics.find((effect) => effect.cult === 'NYARLATHOTEP')?.corruption ?? 0) + this.modifierCorruptionThirds / 3,
      scannerHint: this.scannerHintRemainingMs > 0 ? this.scannerHint : this.activeCultIds.includes('NYARLATHOTEP') ? '' : this.scannerHint,
      synergyMaskedBadges: [...(this.blindCompassMaskRemainingMs > 0 && this.blindCompassMask ? [this.blindCompassMask] : []), ...(sins.tags < 2 ? ['SUB' as const] : []), ...(sins.tags < 3 ? ['COLOR' as const] : [])],
      directionalClueMasked: this.blindHorizonRemainingMs > 0 && !this.modifierRuntime.active('CRISP_TELEMETRY'),
      scannerUsesTaxonomy: this.activeCultIds.includes('NYARLATHOTEP') || (this.activeCultIds.includes('HASTUR') && !this.hasturBossEncounter),
      scannerOddOutClues: this.activeCultIds.includes('HASTUR') && !this.hasturBossEncounter ? this.oddOutSharedCategories : null,
      splitField: this.isSpotDifferenceSplit() || this.modifierRuntime.value('quadrantSplit') > 0,
      quadrantSplit: this.modifierRuntime.value('quadrantSplit') > 0,
      cursorLocked: this.simulationTimeMs < this.cursorPinLockUntilMs,
      cursorMatters: this.cursorMatters, fingerMark: this.touching && this.cursorMatters && this.mousePosition ? { ...this.mousePosition, danger: this.machineLaserX() !== null && this.mousePosition.y <= this.fieldHeight / 2 === this.machineLaserUpperHalf } : null,
      laserX: this.machineLaserX(),
      scorches: this.liveScorches().map(one => ({ x: one.nx * this.fieldWidth, y: one.ny * this.fieldHeight, radius: SCORCH_RADIUS, left: (one.until - this.simulationTimeMs) / one.lasts })),
      laserTelegraphing: this.machineLaserWarningUntilMs > this.simulationTimeMs,
      laserHalf: this.machineLaserUpperHalf ? 'UPPER' : 'LOWER',
      laserBurn: Math.max(0, 1 - (this.simulationTimeMs - Math.max(this.laserBurnAtMs, this.bossRules.sunBurnAt)) / LASER_BURN_MS),
      scannerFlicker: this.scannerFlicker(),
      coralReachPx: this.coralReachPx,
      unlockDirection: this.unlockDirection,
      unlockProgress: this.unlockProgress,
      unlockHandleRadiusPx: unlockSliderHitboxRadius(this.modifierRuntime.count('PLEASE_UNLOCK_RITUAL')),
      canvasBlur: Math.max(this.ashVeilRemainingMs > 0 ? 1 : 0, this.modifierRuntime.value('canvasBlur')),
      heartTentacled: this.status === 'ACTIVE' && this.heartTentacled,
      coralLineY: this.coralLine && this.simulationTimeMs < this.coralLine.activeUntilMs && this.coralLine.orientation === 'HORIZONTAL' ? this.coralLine.y1 : null,
      coralLine: this.coralLine && this.simulationTimeMs < this.coralLine.activeUntilMs ? {
        x1: this.coralLine.x1, y1: this.coralLine.y1, x2: this.coralLine.x2, y2: this.coralLine.y2,
        orientation: this.coralLine.orientation,
        telegraphing: this.simulationTimeMs < this.coralLine.warningUntilMs,
        active: this.simulationTimeMs >= this.coralLine.warningUntilMs,
        opacity: this.simulationTimeMs < this.coralLine.warningUntilMs ? .3 : 1,
      } : null,
      cornerTendrilProgress: this.cornerTendrilPendingPositions.size > 0 && this.simulationTimeMs < this.cornerTendrilWarningUntilMs ? 0
        : this.simulationTimeMs < this.cornerTendrilExpiresAtMs ? clamp(1 - (this.cornerTendrilExpiresAtMs - this.simulationTimeMs) / 600, 0, 1) : null,
      cornerTendrilTelegraph: this.cornerTendrilPendingPositions.size > 0 && this.simulationTimeMs < this.cornerTendrilWarningUntilMs,
      scannerEmoji: this.hasturBossEncounter && !this.hasturEncounterBlank() && this.scannerEmojiRemainingMs > 0 ? this.scannerEmoji : null,
      yarnball: this.modifierRuntime.active('NYA_RN_BALL') || this.modifierRuntime.active('NYA_RNBALL') ? this.yarnballRuntime.snapshot() : undefined,
      prideFlag: this.prideFlagProjectile ? {
        x: this.prideFlagProjectile.x, y: this.prideFlagProjectile.y,
        size: this.prideFlagProjectile.size, angle: this.prideFlagProjectile.angle,
      } : undefined,
      leakingLife: this.modifierRuntime.active('LEAKING_LIFE') ? (() => {
        const stacks = this.modifierRuntime.count('LEAKING_LIFE');
        const cadenceMs = Math.max(1_000, 5_000 - stacks * 1_000);
        return { heartIndex: this.leakingLifeHeart, count: this.leakingLifeCount, maximum: Math.max(1, 8 - stacks), cadenceMs, cadenceProgress: clamp(1 - this.leakingLifeRemainingMs / cadenceMs, 0, 1) };
      })() : undefined,
      testActiveRegion: this.testActiveRegion ? { ...this.testActiveRegion } : undefined,
    };
  }

  bossPatternCadenceScale(): number {
    const groupStack = this.modifierRuntime.synergyG('FLASH_CRIER');
    if (!groupStack) return 1;
    this.invokeSynergyHooks('boss-pattern');
    return Math.max(.1, 1 - .1 * groupStack);
  }

  startRound(width: number, height: number, cult: CultId = 'LILITH', deferInitialSpawns = this.deferredInitialSpawn): void {
    if (this.status !== 'READY') throw new Error('Round has already started');
    this.resizeField(width, height);
    this.pendingRumpelBoonGrants = 0;
    this.rumpelResolvedEntityIds.clear();
    this.cult = cult;
    const activated: CultId[] = [];
    const cultByActivatedMechanic: Readonly<Record<string, CultId>> = {
      Fecundity: 'LILITH', 'Girly-Pop': 'CTHULHU', 'Spot the Difference': 'TECH', OddOut: 'HASTUR', Pinball: 'BROTHERHOOD', EyeSpy: 'NYARLATHOTEP',
    };
    for (const { modifier, stacks } of this.modifierRuntime.entries()) {
      const cult = modifier.activatesMechanic ? cultByActivatedMechanic[modifier.activatesMechanic] : undefined;
      if (stacks > 0 && cult) activated.push(cult);
    }
    const selectedCults = this.cultStackWasProvided ? this.requestedCultStack : [cult];
    this.baseCultIds = selectedCults.filter(activeCult => activeCult !== 'TEST');
    this.activeCultIds = [...new Set([...this.baseCultIds, ...activated])];
    this.hasturScannerPhase = this.hasturBossEncounter ? this.bossPhase?.() : undefined;
    this.mechanics = [...new Set(this.activeCultIds)].map((effectCult) => new CultMechanicRuntime(effectCult));
    for (const mechanic of this.mechanics) mechanic.onRoundStart();
    const feveredStacks = this.modifierRuntime.baseCount('FEVERED_WHISPERS');
    const feveredCorruption = this.modifierRuntime.count('FEVERED_WHISPERS');
    this.modifierCorruptionThirds = feveredStacks >= 3 ? 0 : Math.min(2, feveredCorruption * (this.modifierRuntime.synergyActive('CHAOTIC_DECAY') ? 2 : 1));
    this.modifierCorruptionThirds = Math.min(2, this.modifierCorruptionThirds + this.eventRules.startingCorruption + this.sinRules.startingCorruption);
    this.eventRules.start();
    this.successfulExcisions = 0;
    this.hairTriggerConvertedThisWave = 0;
    this.soulLedgerProgress = 0;
    this.soulLedgerReserve = 0;
    this.soulTitheSkippedProgress = 0;
    this.nextPopHelperAtMs = this.simulationTimeMs + 1_000;
    this.nextMachineLearningAtMs = this.simulationTimeMs + this.machineLearningIntervalMs();
    this.humanClickCount = 0;
    this.missedClickCount = 0;
    this.kelvinFreezeRemainingMs = 0;
    this.kelvinCooldownUntilMs = 0;
    this.coralLine = null;
    const coralStacks = this.modifierRuntime.count('CORAL_CORRALLING');
    this.nextCoralLineAtMs = coralStacks ? this.simulationTimeMs + Math.max(250, 2_500 / Math.pow(2, coralStacks - 1)) : 0;
    this.nextCornerTendrilAtMs = this.modifierRuntime.active('CORNER_TENDRIL') ? this.simulationTimeMs + 5_000 : 0;
    this.cornerTendrilWarningUntilMs = 0;
    this.cornerTendrilPendingPositions.clear();
    this.cornerTendrilExpiresAtMs = 0;
    this.homeWardBelowHalf = this.hearts < Math.ceil(this.maximumHearts / 2);
    this.homeWardTriggersUsed = 0;
    this.status = 'ACTIVE';
    this.arcingExpansionWaves.clear();
    this.invokeSynergyHooks('round-start');
    const auxiliaryCadence = Math.max(1_000, this.shrinkDurationMs);
    this.intrudingSpawnRemainingMs = this.modifierRuntime.active('INTRUDING_INTRUDERS') ? auxiliaryCadence : 0;
    this.oddOutSpawnRemainingMs = this.modifierRuntime.active('ADDITION') ? auxiliaryCadence : 0;
    this.doubleAgentSpawnRemainingMs = this.modifierRuntime.active('DOUBLE_AGENT') ? auxiliaryCadence : 0;
    this.initializeTestRegion();
    this.nextWarningPulseAtMs = this.simulationTimeMs;
    this.leakingLifeRemainingMs = Math.max(1_000, 5_000 - this.modifierRuntime.count('LEAKING_LIFE') * 1_000);
    this.leakingLifeHeart = this.layoutRng.int(0, Math.max(1, this.hearts));
    if (this.modifierRuntime.active('HARPOON')) this.nextPrideFlagAtMs = this.prideFlagIntervalMs(this.modifierRuntime.count('HARPOON'));
    if (this.modifierRuntime.active('CURSOR_PIN')) this.nextCursorPinAtMs = this.simulationTimeMs + 5_000;
    this.nextMachineLaserAtMs = this.modifierRuntime.active('THE_MACHINE_IS_A_DEADLY_LASER') ? this.simulationTimeMs + this.machineLaserIntervalMs() : 0;
    this.unlockDirection = null;
    this.unlockDragActive = false;
    this.unlockProgress = 0;
    this.unlockDragInvalid = false;
    this.chamberClockPaused = false;
    this.nextUnlockAtMs = this.modifierRuntime.active('PLEASE_UNLOCK_RITUAL') ? this.simulationTimeMs + this.nextUnlockIntervalMs() : 0;
    if (this.modifierRuntime.active('NYA_RN_BALL') || this.modifierRuntime.active('NYA_RNBALL')) this.yarnballRuntime.reset(this.fieldWidth, this.fieldHeight);
    this.events.emit('ROUND_STARTED', { round: this.roundNumber });
    this.timers.registerChannel({
      id: 'round', kind: 'ROUND', remainingMs: Math.min(this.roundDurationMs, this.initialRemainingMs ?? this.roundDurationMs),
      totalDurationMs: this.roundDurationMs, isFrozen: false,
      onExpire: () => this.finishRound(),
    });
    this.deferredInitialSpawn = deferInitialSpawns;
    if (!this.deferredInitialSpawn) {
      this.spawnInitialEntities();
      this.ambientSpawnRemainingMs = this.nextAmbientSpawnDelay();
    }
    this.notify();
  }

  private spawnInitialEntities(): void {
    this.unRecundityHeld = true;
    this.spawnTarget();
    if (this.modifierRuntime.active('INTRUDING_INTRUDERS')) this.spawnScheduledIntruders();
    if (this.modifierRuntime.active('ADDITION') && this.activeCultIds.includes('HASTUR')) this.spawnScheduledOddOutGroup();
    const volatileMultiplier = volatileSpawnMultiplier(this.modifierRuntime.baseCount('VOLATILE_DECK'));
    const ambientBase = ambientPopulationCap(this.config.spawn.initialAmbientCount + this.eventRules.ambient + this.sinRules.ambient, this.modifierRuntime.value('ambientEmojis'), this.modifierRuntime.count('QUANTUM_RETICLE'));
    const initialAmbientCount = (ambientBase + (this.modifierRuntime.synergyActive('MIRAGE_FLOCK') ? Math.ceil(.1 * this.modifierRuntime.synergyG('MIRAGE_FLOCK') * ambientBase) : 0)) * volatileMultiplier;
    for (let i = 0; i < initialAmbientCount; i += 1) this.spawnAmbient();
    this.assignDoubleAgentTargets();
    this.spawnPointOutArrows();
    this.pulseWarnings(true);
    this.ensureTentaclePopulation();
    this.ensureTentacledOverlays();
    this.unRecundityHeld = false;
    this.resolveUnRecundity();
  }

  setActiveCultStack(cults: readonly CultId[]): void {
    this.baseCultIds = cults.filter(cult => cult !== 'TEST');
    this.activeCultIds = [...new Set([...this.baseCultIds, ...this.activatedCultStack()])];
    this.mechanics = [...new Set(this.activeCultIds)].map(activeCult => new CultMechanicRuntime(activeCult));
    for (const mechanic of this.mechanics) mechanic.onRoundStart();
    this.notify();
  }
  get activeCultStack(): readonly CultId[] { return [...this.activeCultIds]; }

  /** A Blight gained or lost mid-round switches its mechanic with the next wave, never under a live one. */
  private refreshCultStack(): void {
    const next = [...new Set([...this.baseCultIds, ...this.activatedCultStack()])];
    if (next.length === this.activeCultIds.length && next.every(cult => this.activeCultIds.includes(cult))) return;
    this.mechanics = next.map(cult => this.mechanics.find(effect => effect.cult === cult) ?? this.startMechanic(cult));
    this.activeCultIds = next;
  }
  private startMechanic(cult: CultId): CultMechanicRuntime { const effect = new CultMechanicRuntime(cult); effect.onRoundStart(); return effect; }

  private activatedCultStack(): CultId[] {
    const cultByActivatedMechanic: Readonly<Record<string, CultId>> = {
      Fecundity: 'LILITH', 'Girly-Pop': 'CTHULHU', 'Spot the Difference': 'TECH', OddOut: 'HASTUR', Pinball: 'BROTHERHOOD', EyeSpy: 'NYARLATHOTEP',
    };
    return this.modifierRuntime.entries().flatMap(({ modifier, stacks }) => {
      const activeCult = modifier.activatesMechanic ? cultByActivatedMechanic[modifier.activatesMechanic] : undefined;
      return stacks > 0 && activeCult ? [activeCult] : [];
    });
  }

  beginDeferredRound(): boolean {
    if (this.status !== 'ACTIVE' || !this.deferredInitialSpawn) return false;
    this.deferredInitialSpawn = false;
    this.spawnInitialEntities();
    this.ambientSpawnRemainingMs = this.nextAmbientSpawnDelay();
    this.notify();
    return true;
  }

  resizeField(width: number, height: number): void {
    const safeWidth = Number.isFinite(width) ? Math.max(1, Math.floor(width)) : 1;
    const safeHeight = Number.isFinite(height) ? Math.max(1, Math.floor(height)) : 1;
    const hadSize = this.fieldWidth > 1 && this.fieldHeight > 1;
    const oldWidth = this.fieldWidth;
    const oldHeight = this.fieldHeight;
    this.fieldWidth = safeWidth;
    this.fieldHeight = safeHeight;
    if (this.mousePosition && hadSize) this.mousePosition = { x: this.mousePosition.x / oldWidth * safeWidth, y: this.mousePosition.y / oldHeight * safeHeight };
    if (!hadSize || this.status === 'READY') return;
    for (const entity of [...this.activeTargetEntities(), ...this.ambientEntities]) {
      if (!entity) continue;
      const fullSize = entity.size * this.maxVisualScale();
      entity.x = this.clampXToSide(entity.normalizedX * safeWidth, fullSize, safeWidth, entity.side);
      const paddingY = Math.min(fullSize / 2, safeHeight / 2);
      entity.y = clamp(entity.normalizedY * safeHeight, paddingY, safeHeight - paddingY);
      if (oldWidth > 0 && oldHeight > 0 && entity.modifierMarker !== 'SPOTOUT_ARROW') this.registerHitbox(entity);
    }
    this.notify();
  }

  tick(deltaMs: number): void {
    if (this.status !== 'ACTIVE' || this.deferredInitialSpawn || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    if (this.bossModalPaused) return;
    this.invokeSynergyHooks('tick');
    this.fortuneHealCooldownMs = Math.max(0, this.fortuneHealCooldownMs - deltaMs);
    this.fortuneFreezeCooldownMs = Math.max(0, this.fortuneFreezeCooldownMs - deltaMs);
    this.comboWhiteoutRemainingMs = Math.max(0, this.comboWhiteoutRemainingMs - deltaMs);
    this.comboMonochromeRemainingMs = Math.max(0, this.comboMonochromeRemainingMs - deltaMs);
    this.ashVeilRemainingMs = Math.max(0, this.ashVeilRemainingMs - deltaMs);
    this.scannerHintRemainingMs = Math.max(0, this.scannerHintRemainingMs - deltaMs);
    const pulsed = this.counterPulseDueG ? this.activeTargetEntities()[0] : undefined;
    if (pulsed) {
      this.warningPulseIds.set(pulsed.id, { color: 'yellow', until: this.simulationTimeMs + 500 * this.counterPulseDueG });
      this.scannerHint = pulsed.emoji.primaryCategories[0] ?? 'Target'; this.scannerHintRemainingMs = 500 * this.counterPulseDueG; this.counterPulseDueG = 0;
    }
    this.blindCompassMaskRemainingMs = Math.max(0, this.blindCompassMaskRemainingMs - deltaMs);
    if (!this.blindCompassMaskRemainingMs) this.blindCompassMask = null;
    if (this.vesselWardStabilizeMs > 0) {
      this.vesselWardStabilizeMs = Math.max(0, this.vesselWardStabilizeMs - deltaMs);
      this.simulationTimeMs += deltaMs;
      this.notify();
      return;
    }
    // A target expiry can spawn a new Odd Out cluster during this tick.
    const existingAmbientIds = this.ambientEntities.map(entity => entity.id);
    const phase = this.hasturBossEncounter ? this.bossPhase?.() : undefined;
    if (phase !== undefined && phase !== this.hasturScannerPhase) {
      this.hasturScannerPhase = phase;
      this.invokeSynergyHooks('phase-change');
      this.scannerEmojiRemainingMs = this.hasturEncounterBlank() || !this.scannerEmoji ? 0 : this.hasturScannerWindowMs();
    }
    if (this.scannerEmojiRemainingMs > 0) this.scannerEmojiRemainingMs = Math.max(0, this.scannerEmojiRemainingMs - deltaMs);
    if (this.blindHorizonRemainingMs > 0) {
      this.blindHorizonRemainingMs = Math.max(0, this.blindHorizonRemainingMs - deltaMs);
      if (this.blindHorizonRemainingMs === 0) this.invokeSynergyHooks('blackout-clear');
    }
    this.tryStartKelvinFreeze();
    const frozenForTwin = new Set<string>();
    if (this.proliferatingTwinGraceRemainingMs > 0 || this.dagonPoolPaused) {
      frozenForTwin.add('round'); frozenForTwin.add('target-shrink');
      for (const timerId of this.volatileTargetTimerIds.values()) frozenForTwin.add(timerId);
    }
    for (const id of this.bossRules.frozenTimerIds()) frozenForTwin.add(id);
    this.timers.tick(deltaMs, frozenForTwin);
    this.proliferatingTwinGraceRemainingMs = Math.max(0, this.proliferatingTwinGraceRemainingMs - deltaMs);
    this.modifierRuntime.tick(deltaMs);
    this.simulationTimeMs += deltaMs;
    this.bossRules.tick(deltaMs);
    if (this.status !== 'ACTIVE') { this.notify(); return; }
    this.advancePleaseHold(deltaMs);
    if (this.status !== 'ACTIVE') { this.notify(); return; }
    this.eventRules.tick(deltaMs);
    if (this.status !== 'ACTIVE') { this.notify(); return; }
    this.sinRules.tick(deltaMs);
    this.tickWarningPulses();
    this.tickLeakingLife(deltaMs);
    this.tickTestRegion();
    if (this.kelvinFreezeRemainingMs > 0) {
      this.kelvinFreezeRemainingMs = Math.max(0, this.kelvinFreezeRemainingMs - deltaMs);
      if (this.kelvinFreezeRemainingMs === 0) {
        this.timers.setGlobalFreeze(false);
        this.kelvinCooldownUntilMs = this.simulationTimeMs + 10_000;
        for (const target of this.activeTargetEntities()) target.frozen = false;
      }
      this.notify();
      return;
    }
    this.tickIndependentSpawnTimers(deltaMs);
    this.updateHelpingBubble();
    this.tickCursorPin();
    this.tickMachineLaser();
    this.checkMachineLaserMouseContact();
    this.tickUnlockSlider();
    this.tickCornerTendril();
    this.updateCoralLine();
    this.tickPrideFlag(deltaMs);
    this.tickPopHelper();
    this.tickMachineLearning();
    this.tickLazingChaos();
    const yarnballHit = this.yarnballRuntime.tick(deltaMs, this.fieldWidth, this.fieldHeight,
      this.modifierRuntime.count('NYA_RN_BALL') || this.modifierRuntime.count('NYA_RNBALL'),
      this.modifierRuntime.value('bounceVelocityPercent'),
      this.activeTargetEntities());
    if (yarnballHit) this.exciseTarget(yarnballHit.id, 1, false, true);
    if (this.tentaclesActive()) {
      for (const entity of this.allFieldEntities()) {
        if (entity.tentacleTelegraphing && (entity.telegraphUntilMs ?? 0) <= this.simulationTimeMs) {
          entity.tentacleTelegraphing = false;
          entity.tentacled = true;
          entity.tentacledUntilMs = this.simulationTimeMs + this.tentacleLifetimeMs;
          this.registerHitbox(entity);
        }
        if (entity.tentacled && (entity.tentacledUntilMs ?? 0) <= this.simulationTimeMs) {
          entity.tentacled = false;
          entity.tentacleImmuneUntilMs = this.simulationTimeMs + this.tentacleCooldownMs();
        }
      }
      this.ensureTentacledOverlays();
    }
    for (const target of this.activeTargetEntities()) this.moveDriftingEntity(target, deltaMs);
    if (this.modifierRuntime.synergyActive('TIDE_SNARE')) this.invokeSynergyHooks('entity-collision');
    const expiredAmbientIds: string[] = [];
    for (const existingAmbientId of existingAmbientIds) {
      const entity = this.ambientEntities.find(candidate => candidate.id === existingAmbientId);
      if (!entity) continue;
      if (entity.modifierMarker === 'SPOTOUT_ARROW' || entity.modifierMarker === 'POINTOUT_ARROW') {
        const arrowTarget = entity.arrowTargetId
          ? this.ambientEntities.find(candidate => candidate.id === entity.arrowTargetId) ?? this.activeTargetEntities().find(candidate => candidate.id === entity.arrowTargetId)
          : undefined;
        if (arrowTarget) { entity.arrowTargetX = arrowTarget.x; entity.arrowTargetY = arrowTarget.y; }
        if (entity.modifierMarker === 'POINTOUT_ARROW') {
          entity.arrowRemainingMs = Math.max(0, (entity.arrowRemainingMs ?? 0) - deltaMs);
          if (entity.arrowRemainingMs <= 0) {
            expiredAmbientIds.push(entity.id);
            this.invokeSynergyHooks('arrow-miss', entity.id);
            this.addModifierCorruption(2);
            this.lastOutcome = 'PointOut arrow missed · +2/3 corruption';
            continue;
          }
        }
        continue;
      }
      entity.ambientElapsedMs += deltaMs;
      this.moveDriftingEntity(entity, deltaMs);
      if (entity.ambientElapsedMs >= entity.ambientLifetimeMs) {
        expiredAmbientIds.push(entity.id);
        this.bossRules.ambientExpired(entity);
        if (this.status !== 'ACTIVE') { this.notify(); return; }
        if (entity.modifierMarker === 'DOUBLE_AGENT_TARGET') {
          this.addModifierCorruption(this.modifierRuntime.count('DOUBLE_AGENT'));
          this.lastOutcome = `Double Agent missed · +${this.modifierRuntime.count('DOUBLE_AGENT')}/3 corruption`;
        }
      } else {
        entity.visualScale = this.growthScale(entity.ambientElapsedMs / entity.ambientLifetimeMs);
        this.registerHitbox(entity);
      }
    }
    if (expiredAmbientIds.length) {
      const expiredRegularAmbients = this.ambientEntities.filter(entity => expiredAmbientIds.includes(entity.id) && entity.role === 'AMBIENT' && !entity.modifierMarker).length;
      const expiredMirrors = this.ambientEntities.filter(entity => expiredAmbientIds.includes(entity.id) && entity.modifierMarker === 'MIRROR_MIRAGE').length;
      const expired = new Set(expiredAmbientIds);
      for (const id of expired) { this.hitboxes.unregister(id); this.eyeMarkerTargets.delete(id); }
      this.ambientEntities = this.ambientEntities.filter((entity) => !expired.has(entity.id));
      for (let index = 0; index < expiredRegularAmbients; index += 1) this.spawnAmbient(true);
      for (let index = 0; index < expiredMirrors && this.status === 'ACTIVE'; index += 1) this.spawnMirrorReplacement();
    }
    this.ambientSpawnRemainingMs -= deltaMs;
    while (this.ambientSpawnRemainingMs <= 0 && this.hasAmbientSpace()) {
      for (let spawn = 0; spawn < volatileSpawnMultiplier(this.modifierRuntime.baseCount('VOLATILE_DECK')) && this.hasAmbientSpace(); spawn += 1) this.spawnAmbient();
      this.ambientSpawnRemainingMs += this.nextAmbientSpawnDelay();
    }
    this.ensureTentaclePopulation();
    for (const mechanic of this.mechanics) mechanic.onTick?.();
    const targetTimer = this.timers.getChannel('target-shrink');
    const remaining = targetTimer?.remainingMs;
    if (remaining !== undefined && this.modifierRuntime.active('SPOTOUT')
      && !this.ambientEntities.some(entity => entity.modifierMarker === 'SPOTOUT_ARROW')) this.spawnSpotOutArrows();
    if (remaining !== undefined) {
      const ramp = 1 + 0.25 * this.modifierRuntime.count('SPOTOUT');
      const opacity = Math.max(0, Math.min(1, (1 - remaining / Math.max(1, (targetTimer?.totalDurationMs ?? this.shrinkDurationMs) * 0.5)) * ramp));
      for (const arrow of this.ambientEntities) if (arrow.modifierMarker === 'SPOTOUT_ARROW') arrow.opacity = opacity;
    }
    if (remaining !== undefined && remaining <= 1_000) this.spawnUnblinkingEyes();
    if (remaining !== undefined && remaining <= Math.max(1_000, (targetTimer?.totalDurationMs ?? this.shrinkDurationMs) * 0.1) && this.currentTarget)
      this.invokeSynergyHooks('target-near-expiry', this.currentTarget.id);
    if (remaining !== undefined) {
      for (const entity of this.activeTargetEntities()) {
        const entityTimer = this.volatileTargetTimerIds.get(entity.id);
        const channel = entityTimer ? this.timers.getChannel(entityTimer) : targetTimer;
        const entityRemaining = channel?.remainingMs ?? remaining;
        entity.visualScale = this.growthScale(1 - entityRemaining / Math.max(1, channel?.totalDurationMs ?? this.shrinkDurationMs));
        this.registerHitbox(entity);
      }
    }
    this.ensureTentacledOverlays();
    this.notify();
  }

  /** Pushing down on the field. True when it did nothing because the last click still has its grace. */
  pressAt(x: number, y: number): boolean {
    if (this.pressIsHold) return false;
    this.graceAbsorbed = false; this.clickAt(x, y); return this.graceAbsorbed;
  }
  /** Letting go is a click of its own, unless it comes within the grace of the push. True when grace covered it. */
  releaseAt(x: number, y: number, heldMs: number): boolean {
    if (this.pressIsHold) { this.pressIsHold = false; return false; }
    if (this.status !== 'ACTIVE') return false;
    if (heldMs < this.clickGraceMs) return true;
    this.graceAbsorbed = false; this.clickAt(x, y); return this.graceAbsorbed;
  }
  private liveScorches(): typeof this.scorches { return this.modifierRuntime.active('SCORCHED_GROUND') ? this.scorches.filter(one => one.until > this.simulationTimeMs) : []; }
  private scorch(entity: MutableFieldEntity): void {
    const copies = this.modifierRuntime.count('SCORCHED_GROUND'); if (!copies) { this.scorches = []; return; }
    const lasts = SCORCH_MS + SCORCH_EXTRA_MS * (copies - 1);
    this.scorches = [...this.liveScorches(), { nx: entity.x / this.fieldWidth, ny: entity.y / this.fieldHeight, until: this.simulationTimeMs + lasts, lasts }].slice(-12);
  }
  /** One counted click inside a patch burns once and puts it out. What was clicked still happens. */
  private stepOnScorch(x: number, y: number): void {
    const on = this.liveScorches().find(one => Math.hypot(one.nx * this.fieldWidth - x, one.ny * this.fieldHeight - y) <= SCORCH_RADIUS);
    if (!on) return;
    this.scorches = this.scorches.filter(one => one !== on);
    this.addModifierCorruption(1); this.lastOutcome = 'Scorched Ground · +1/3 corruption';
  }
  /** How long after a click the next one is ignored. */
  get clickGraceMs(): number {
    const broodBonus = 20 * this.modifierRuntime.count('BROOD_VITALITY');
    return this.sinRules.graceMs(Math.max(0, this.graceBufferMs - broodBonus + broodBonus * this.activeTargetEntities().length));
  }

  clickAt(x: number, y: number, automatic = false): void {
    if (this.status !== 'ACTIVE' || this.unlockDirection) return;
    if (!automatic && this.simulationTimeMs < this.cursorPinLockUntilMs) { this.bossRules.beforeClick(x, y, false); return; }
    this.automaticClick = automatic && !this.holdCompletionInProgress;
    if (this.bossRules.beforeClick(x, y, automatic && !this.holdCompletionInProgress) || this.status !== 'ACTIVE') { this.notify(); return; }
    this.membraneSynergyRerolls = 0;
    if (this.vesselWardStabilizeMs > 0) { this.notify(); return; }
    if (!automatic) {
      const pointOutArrow = this.ambientEntities.find(entity => entity.modifierMarker === 'POINTOUT_ARROW'
        && (entity.telegraphUntilMs ?? 0) <= this.simulationTimeMs
        && distanceToSegment(x, y, entity.x, entity.y, entity.arrowTargetX ?? entity.x, entity.arrowTargetY ?? entity.y) <= 14);
      if (pointOutArrow) {
        this.removeAmbient(pointOutArrow);
        this.lastOutcome = 'PointOut arrow cleared safely';
        this.notify();
        return;
      }
    }
    if (!automatic) this.sinRules.clicked(x);
    let hit = this.hitboxes.raycast(x, y, this.simulationTimeMs);
    const initialHit = hit;
    if (hit.kind === 'ABSORBED') this.graceAbsorbed = true;
    else if (!automatic) this.stepOnScorch(x, y);
    if (this.status !== 'ACTIVE') { this.notify(); return; }
    if (initialHit.kind === 'TARGET' && this.modifierRuntime.synergyActive('SHELL_LOCK')) {
      const target = this.activeTargetEntities().find(entity => entity.id === initialHit.entityId);
      const groupStack = this.modifierRuntime.synergyG('SHELL_LOCK');
      if (target && Math.hypot(x - target.x, y - target.y) <= target.size * .15 && this.rng.next() < .15 * groupStack) {
        this.invokeSynergyHooks('center-hit', target.id);
        hit = { kind: 'ABSORBED', absorberId: `shell-lock-${target.id}` };
      }
    }
    if (hit.kind === 'TARGET') this.invokeSynergyHooks('target-click', hit.entityId);
    else if (hit.kind === 'AMBIENT') {
      this.invokeSynergyHooks('ambient-click', hit.entityId);
      this.tryHairTriggerConversion();
    }
    else if (hit.kind === 'MISS') {
      this.bossRules.clickMissed(automatic);
      this.invokeSynergyHooks('miss');
      this.tryHairTriggerConversion();
    }
    const hitEntity = hit.kind === 'TARGET' ? this.activeTargetEntities().find(entity => entity.id === hit.entityId)
      : hit.kind === 'AMBIENT' ? this.ambientEntities.find(entity => entity.id === hit.entityId) : undefined;
    if (hitEntity && ((hitEntity.telegraphUntilMs ?? 0) > this.simulationTimeMs || hitEntity.tentacleTelegraphing)) { this.notify(); return; }
    const edgeHit = isChamberEdgeClick(x, y, this.fieldWidth, this.fieldHeight);
    const learningClick = machineLearningClickKind(hit.kind, edgeHit);
    // Finishing a hold is the player's click too.
    if (!this.automaticClick && learningClick && this.modifierRuntime.active('RA_NYA_OMIZER_RUN')) this.onPlayerClick?.();
    const targetsAtClick = this.resolvingEchoClicks ? [] : this.activeTargetEntities().slice();
    if (hit.kind === 'AMBIENT') {
      const arrow = this.ambientEntities.find(entity => entity.id === hit.entityId
        && (entity.modifierMarker === 'SPOTOUT_ARROW' || entity.modifierMarker === 'POINTOUT_ARROW'));
      if (arrow) {
        this.removeAmbient(arrow);
        this.lastOutcome = arrow.modifierMarker === 'POINTOUT_ARROW' ? 'PointOut arrow cleared safely' : 'SpotOut clue';
        this.notify();
        return;
      }
    }
    if (!automatic && learningClick) {
      this.humanClickCount += 1;
      if (learningClick === 'MISS' || hit.kind === 'TARGET' && this.activeTargetEntities().find(entity => entity.id === hit.entityId)?.tentacled) this.missedClickCount += 1;
    }
    if (hit.kind === 'TARGET') {
      const target = this.activeTargetEntities().find(entity => entity.id === hit.entityId);
      const holdMs = target ? this.holdRequiredMs(target) : 0;
      if (!automatic && !this.holdCompletionInProgress && holdMs > 0 && target
        && (this.holdElapsedMs.get(target.id) ?? 0) < holdMs) { this.notify(); return; }
      if (target && !target.tentacled && this.sinRules.refuses(target, automatic && !this.holdCompletionInProgress)) { this.notify(); return; }
      if (target && this.bossRules.clickTarget(target, x, y, automatic && !this.holdCompletionInProgress)) { this.notify(); return; }
      if (target && this.tryMirrorJitter(target)) { this.lastOutcome = 'Mirror Jitter displaced the emoji'; this.notify(); return; }
      this.targetPasses.delete(hit.entityId);
      this.helpingRingUntilMs.delete(hit.entityId);
      if (this.hoveredTargetId === hit.entityId) this.hoveredTargetId = null;
      if (target?.chainLightningGroup) {
        const linkedIds = this.activeTargetEntities().filter(entity => entity.chainLightningGroup === target.chainLightningGroup).map(entity => entity.id);
        for (const linkedId of linkedIds) this.exciseTarget(linkedId);
        this.notify();
        return;
      }
      if (this.modifierRuntime.active('UNBLINKING_EYE') && target && [...this.eyeMarkerTargets.values()].includes(target.id)) this.healThird(true);
      if (target?.tentacled) {
        this.triggerTentacle(target);
        this.ensureTentacledOverlays();
        this.notify();
        return;
      }
      const extraBubbleHits = this.modifierRuntime.count('DOUBLE_BUBBLE');
      const soapNeedle = this.modifierRuntime.count('SOAP_NEEDLE');
      const wasBubbled = !!target?.bubble;
      const wasShallowed = this.shallowSoulBonus.has(hit.entityId);
      // Thickened Membrane can swallow the pop: a Soul, and no progress. The three-part synergy rolls it per layer below instead.
      if (wasBubbled && target && this.modifierRuntime.active('THICKENED_MEMBRANE') && !this.modifierRuntime.synergyActive('SHALLOW_MEMBRANE_NEEDLE') && this.rng.next() < .25) {
        this.soulWallet.add(1);
        this.events.emit('SOUL_AWARDED', { amount: 1, awardGroupId: hit.entityId });
        this.lastOutcome = '+1 Soul · the membrane held';
        this.addClickAbsorber(target, this.simulationTimeMs);
        this.notify();
        return;
      }
      if (wasBubbled) { this.invokeSynergyHooks('bubble-layer', hit.entityId); if (target) this.bossRules.popped(target); this.eventRules.bubblePopped(); }
      const eventPops = this.eventRules.extraPops(hit.entityId);
      const results = this.mechanics.map((mechanic) => mechanic.targetHit(hit.entityId, extraBubbleHits, soapNeedle + eventPops));
      const result = {
        cleared: results.every((item) => item.cleared),
        souls: results.reduce((sum, item) => sum + item.souls, 0) + (this.shallowSoulBonus.get(hit.entityId) ?? 0),
        bubble: results.some((item) => item.bubble),
        bubbleOpacity: Math.max(0, ...results.map(item => item.bubbleOpacity)),
      };
      if (wasBubbled) this.shallowSoulBonus.delete(hit.entityId);
      if (target && !result.cleared) this.sinRules.bubbleHit(target);
      const suppressSoul = result.cleared && (this.isSoulSuppressedOnNextExcise() || this.sinRules.noSouls);
      if (suppressSoul) this.routeSkippedTitheSouls(result.souls || 1);
      if (result.souls > 0 && !suppressSoul) {
        this.soulWallet.add(this.bossRules.payout(result.souls));
        const awardGroupId = this.activeCultIds.includes('LILITH') && this.modifierRuntime.baseCount('VOLATILE_DECK') === 0 ? this.fecundityGroupId : hit.entityId;
        this.events.emit('SOUL_AWARDED', { amount: result.souls, awardGroupId });
        if (this.activeCultIds.includes('LILITH')) this.mechanics.find((mechanic) => mechanic.cult === 'LILITH')?.recordSoulAward(awardGroupId, result.souls);
      }
      if (result.bubble && this.currentTarget) {
        if (target) { target.bubble = true; this.registerHitbox(target); }
        this.events.emit('SFX', { id: 'bubblePop' });
      }
      const membraneG = this.modifierRuntime.synergyG('SHALLOW_MEMBRANE_NEEDLE');
      if (target?.bubble && membraneG) {
        const layers = Math.max(1, extraBubbleHits + this.modifierRuntime.count('POPIT_GIRL') + 1);
        for (let layer = 0; layer < layers; layer += 1) {
          if (this.rng.next() < .25) {
            this.invokeSynergyHooks('membrane-proc', target.id);
            this.soulWallet.add(1);
            this.events.emit('SOUL_AWARDED', { amount: 1, awardGroupId: hit.entityId });
          } else this.invokeSynergyHooks('membrane-fail', target.id);
        }
      }
      if ((wasBubbled || result.cleared && this.activeCultIds.includes('CTHULHU')) && soapNeedle && this.rng.next() < (this.modifierRuntime.synergyActive('SHALLOW_MEMBRANE_NEEDLE') ? 1 / 3 : .15 * soapNeedle)) {
        this.invokeSynergyHooks('needle-pop', target?.id);
        this.applyNeedlePopHeal();
      }
      if (this.modifierRuntime.baseCount('LUCID_ANCHOR') >= 3) this.healThird(false);
      if (target?.bubble && extraBubbleHits > 0) target.bubbleOpacity = result.bubbleOpacity;
      if (result.cleared) {
        if (wasShallowed) this.invokeSynergyHooks('shallow-cleared', hit.entityId);
        this.exciseTarget(hit.entityId, result.souls || 1, suppressSoul);
      }
      else this.notify();
      const echoClicks = Math.max(this.modifierRuntime.count('ECHO_POP'), this.modifierRuntime.baseCount('TWIN_RESONANCE') >= 3 ? 1 : 0);
      if (echoClicks) this.invokeSynergyHooks('echo-clear', hit.entityId);
      if (echoClicks && targetsAtClick.length > 1) {
        const candidates = targetsAtClick.filter(entity => entity.id !== hit.entityId);
        const bubbled = this.layoutRng.shuffle(candidates.filter(entity => entity.bubble));
        const plain = this.layoutRng.shuffle(candidates.filter(entity => !entity.bubble));
        this.resolvingEchoClicks = true;
        for (const candidate of [...bubbled, ...plain].slice(0, echoClicks)) {
          const stillActive = this.activeTargetEntities().find(entity => entity.id === candidate.id);
          if (stillActive) this.clickAt(stillActive.x, stillActive.y, true);
        }
        this.resolvingEchoClicks = false;
      }
    } else if (hit.kind === 'AMBIENT') {
      const ambient = this.ambientEntities.find((entity) => entity.id === hit.entityId);
      const categories = this.oddOutSharedCategories;
      this.events.emit('AMBIENT_CLICKED', { entityId: hit.entityId });
      if (!ambient) return;
      if (this.bossRules.clickAmbient(ambient, automatic)) { this.notify(); return; }
      if (this.sinRules.clickAmbient(ambient)) { this.notify(); return; }
      if (ambient.modifierMarker === 'ODDOUT_DECOY' && this.modifierRuntime.synergyActive('RIFT_SWARM')) {
        this.invokeSynergyHooks('decoy-outlier-click', ambient.id);
        this.removeAmbient(ambient);
        const target = this.currentTarget;
        if (target) this.exciseTarget(target.id, 0, false, true);
        this.loseHeartDirect();
        this.lastOutcome = 'Rift Swarm outlier · target cleared, -1 Heart';
        this.notify();
        return;
      }
      if (this.tryMirrorJitter(ambient)) { this.lastOutcome = 'Mirror Jitter displaced the emoji'; this.notify(); return; }
      if (ambient.modifierMarker === 'UNBLINKING_EYE') {
        const watchedTargetId = this.eyeMarkerTargets.get(ambient.id);
        this.removeAmbient(ambient);
        if (watchedTargetId) this.exciseTarget(watchedTargetId, 0);
        this.addModifierCorruption(1);
        this.notify();
        return;
      }
      if (ambient.modifierMarker === 'SPOTOUT_ARROW' || ambient.modifierMarker === 'POINTOUT_ARROW') {
        const frequencyG = this.modifierRuntime.synergyG('FREQUENCY_POINT');
        if (ambient.modifierMarker === 'POINTOUT_ARROW' && frequencyG > 0 && (ambient.arrowRemainingMs ?? Number.POSITIVE_INFINITY) <= 1_000 * frequencyG) {
          this.invokeSynergyHooks('arrow-miss', ambient.id);
          this.removeAmbient(ambient);
          this.addModifierCorruption(2);
          this.lastOutcome = 'Frequency Point · late arrow carried into the next cluster';
          this.notify();
          return;
        }
        this.removeAmbient(ambient);
        this.lastOutcome = ambient.modifierMarker === 'POINTOUT_ARROW' ? 'PointOut arrow cleared safely' : 'SpotOut clue';
        this.notify();
        return;
      }
      if (ambient.modifierMarker === 'IMPOSTER_IMPASTA') {
        this.removeAmbient(ambient);
        this.addModifierCorruption(2);
        this.lastOutcome = 'Imposter clicked · +2/3 corruption';
        this.notify();
        return;
      }
      if (ambient.modifierMarker === 'DOUBLE_AGENT_TARGET') {
        this.removeAmbient(ambient);
        this.soulWallet.add(1);
        this.lastOutcome = 'Double Agent target excised · +1 Soul';
        this.notify();
        return;
      }
      if (ambient.tentacled) {
        this.triggerTentacle(ambient);
        this.ensureTentacledOverlays();
      } else if (categories && !matchesOddOutCategories(ambient.emoji, categories)) {
        this.removeAmbient(ambient);
        const timer = this.timers.getChannel('target-shrink');
        const penaltyMs = this.config.oddOut.previousCategoryPenaltyMs;
        // Leave normal target expiry to the simulation tick.
        if (timer && timer.remainingMs > 1) timer.remainingMs = Math.max(1, timer.remainingMs - penaltyMs);
        this.lastOutcome = `-${penaltyMs / 1000}s · previous category`;
      } else {
        this.removeAmbient(ambient);
        const target = this.currentTarget;
        const isGodMachinePhaseTwo = this.isGodMachineBoss() && this.bossPhase?.() === 2;
        if (target && (this.bossRules.isCheapMistake(ambient) || this.modifierRuntime.baseCount('MONOCHROME_LENS') >= 3 && looksSimilar(ambient.emoji, target.emoji) || isGodMachinePhaseTwo && sameMonochromeLookalike(ambient.emoji, target.emoji))) {
          this.invokeSynergyHooks('lookalike-penalty', target.id);
          const timer = this.timers.getChannel('target-shrink');
          if (timer && timer.remainingMs > 1) {
            const basePenaltyMs = Math.max(0, 100 + this.modifierRuntime.value('lookalikePenaltySeconds') * 1000);
            const penaltyMs = basePenaltyMs * (1 - this.eyeLockNextPenaltyReduction);
            this.eyeLockNextPenaltyReduction = 0;
            timer.remainingMs = Math.max(1, timer.remainingMs - penaltyMs);
            this.lastOutcome = `-${(penaltyMs / 1000).toFixed(2)}s · monochrome lookalike`;
          } else this.loseHeart('MISCLICK');
        } else this.loseHeart('MISCLICK');
      }
    }
    if (hit.kind === 'MISS' && this.modifierRuntime.active('HATE_SPEECH')) {
      this.addModifierCorruption(Math.round(this.modifierRuntime.value('emptyClickCorruption') * 3));
    }
    // Ordinary MISS and ABSORBED clicks have no gameplay effect.
    this.ensureTentacledOverlays();
    this.notify();
  }

  private get cursorMatters(): boolean {
    return !!this.unlockDirection || ['HELPING_BUBBLE', 'THE_MACHINE_IS_A_DEADLY_LASER', 'CURSOR_PIN', 'PLEASE_UNLOCK_RITUAL'].some(id => this.modifierRuntime.active(id))
      || this.sinRules.readsCursor || this.bossRules.readsCursor || this.activeTargetEntities().some(target => this.holdRequiredMs(target) > 0);
  }

  pointerMove(x: number, y: number, pointerType: string = 'mouse'): void {
    if (this.status !== 'ACTIVE') return;
    this.bossRules.pointerMove(x, y);
    if (this.heldTargetId) {
      const hit = this.hitboxes.raycast(x, y, this.simulationTimeMs);
      if (hit.kind !== 'TARGET' || hit.entityId !== this.heldTargetId) this.heldTargetId = null;
    }
    this.touching = pointerType === 'touch';
    if (this.touching) {
      this.mousePosition = { x: clamp(x, 0, this.fieldWidth), y: clamp(y, 0, this.fieldHeight) };
      this.checkMachineLaserMouseContact();
    } else {
      this.mousePosition = x >= 0 && x <= this.fieldWidth && y >= 0 && y <= this.fieldHeight ? { x, y } : null;
      this.checkMachineLaserMouseContact();
    }
    if (this.unlockDirection) {
      this.updateUnlockDrag(x, y);
      return;
    }
    if (this.simulationTimeMs < this.cursorPinLockUntilMs) return;
    if (!this.modifierRuntime.active('HELPING_BUBBLE')) return;
    const hit = this.hitboxes.raycast(x, y, this.simulationTimeMs);
    const benedictG = this.modifierRuntime.synergyG('BUBBLE_BENEDICT');
    // A fingertip hides what it points at, so close is enough.
    const near = this.touching && hit.kind !== 'TARGET' ? this.activeTargetEntities().find(entity => Math.hypot(entity.x - x, entity.y - y) <= entity.size * entity.visualScale / 2 + 22) : undefined;
    const channelTarget = benedictG ? this.activeTargetEntities().filter(entity => entity.bubble)
      .find(entity => Math.hypot(entity.x - x, entity.y - y) <= entity.size * entity.visualScale / 2 + 36 + this.modifierRuntime.count('R_LYEH_BENEDICTION') * 14) : undefined;
    const nextId = hit.kind === 'TARGET' ? hit.entityId : channelTarget?.id ?? near?.id ?? null;
    if (nextId === this.hoveredTargetId) return;
    this.hoveredTargetId = nextId;
    this.hoveredSinceMs = this.simulationTimeMs;
    if (nextId) {
      const passes = (this.targetPasses.get(nextId) ?? 0) + 1;
      this.targetPasses.set(nextId, passes);
      if (passes >= Math.max(2, 3 - this.modifierRuntime.count('HELPING_BUBBLE') + 1)) this.showHelpingRing(nextId);
    }
  }

  private updateUnlockDrag(x: number, y: number): void {
    const direction = this.unlockDirection;
    if (!direction || !this.unlockDragActive) return;
    const radius = Math.min(UNLOCK_SWIPE_VERTICAL_TOLERANCE_PX, unlockSliderHitboxRadius(this.modifierRuntime.count('PLEASE_UNLOCK_RITUAL')));
    const { start, target } = unlockSliderPositions(direction, this.fieldWidth, this.fieldHeight);
    const horizontal = direction === 'LEFT' || direction === 'RIGHT';
    const perpendicularDrift = horizontal ? Math.abs(y - start.y) : Math.abs(x - start.x);
    if (perpendicularDrift > radius) {
      this.unlockProgress = 0;
      this.unlockDragActive = false;
      this.unlockDragInvalid = true;
      this.notify();
      return;
    }
    const span = horizontal ? target.x - start.x : target.y - start.y;
    const travelled = horizontal ? x - start.x : y - start.y;
    this.unlockProgress = clamp(span === 0 ? 0 : travelled / span, 0, 1);
    this.notify();
  }

  pointerLeave(pointerType: string = 'mouse'): void {
    this.heldTargetId = null;
    if (pointerType !== 'touch') { this.mousePosition = null; this.lastMachineLaserX = null; }
  }

  /** True when it took hold of something to drag: then neither end of it is a click. */
  pointerDown(x: number, y: number): boolean {
    this.pressIsHold = false;
    if (this.status === 'ACTIVE' && !this.unlockDirection && this.simulationTimeMs >= this.cursorPinLockUntilMs && this.bossRules.pointerDown(x, y)) { this.notify(); return true; }
    if (this.status === 'ACTIVE' && this.unlockDirection) {
      const radius = unlockSliderHitboxRadius(this.modifierRuntime.count('PLEASE_UNLOCK_RITUAL'));
      const { start } = unlockSliderPositions(this.unlockDirection, this.fieldWidth, this.fieldHeight);
      this.unlockDragActive = Math.hypot(x - start.x, y - start.y) <= radius;
      this.unlockProgress = 0;
      this.unlockDragInvalid = false;
      this.notify();
    }
    if (this.status === 'ACTIVE') {
      const hit = this.hitboxes.raycast(x, y, this.simulationTimeMs);
      const target = hit.kind === 'TARGET' ? this.activeTargetEntities().find(entity => entity.id === hit.entityId) : undefined;
      if (target && this.holdRequiredMs(target) > 0) {
        this.heldTargetId = target.id; this.pressIsHold = true;
        const echoCount = this.modifierRuntime.count('ECHO_POP');
        const candidates = this.activeTargetEntities().filter(entity => entity.id !== target.id);
        this.heldEchoTargetIds = [...this.layoutRng.shuffle(candidates.filter(entity => entity.bubble)), ...this.layoutRng.shuffle(candidates.filter(entity => !entity.bubble))].slice(0, echoCount).map(entity => entity.id);
      }
    }
    return !!this.unlockDirection;
  }

  private advancePleaseHold(deltaMs: number): void {
    const target = this.heldTargetId ? this.activeTargetEntities().find(item => item.id === this.heldTargetId) : undefined;
    const required = target ? this.holdRequiredMs(target) : 0;
    if (!required || !target) return;
    const elapsed = Math.min(required, (this.holdElapsedMs.get(target.id) ?? 0) + deltaMs);
    this.holdElapsedMs.set(target.id, elapsed);
    for (const id of this.heldEchoTargetIds) if (this.activeTargetEntities().some(item => item.id === id && !item.bubble)) this.holdElapsedMs.set(id, elapsed);
    if (elapsed < required) return;
    this.heldTargetId = null;
    this.holdCompletionInProgress = true;
    this.clickAt(target.x, target.y, true);
    this.holdCompletionInProgress = false;
    if (this.activeTargetEntities().some(entity => entity.id === target.id)) {
      // Each remaining bubble layer starts a fresh hold instance. Keeping the
      // held id lets one continuous press progress through every layer.
      this.holdElapsedMs.set(target.id, 0);
      this.heldTargetId = target.id;
    } else {
      this.holdElapsedMs.delete(target.id);
      this.heldEchoTargetIds = [];
    }
  }

  /** Please Hold and Held Pressure add up. */
  private holdRequiredMs(entity: MutableFieldEntity): number { return this.modifierRuntime.count('PLEASE_HOLD') * 500 + (entity.fx?.holdMs ?? 0); }

  getHoldProgress(targetId: string): { elapsedMs: number; requiredMs: number } {
    return { elapsedMs: this.holdElapsedMs.get(targetId) ?? 0, requiredMs: this.modifierRuntime.count('PLEASE_HOLD') * 500 };
  }

  pointerUp(x: number, y: number): boolean {
    this.heldTargetId = null;
    if (this.status === 'ACTIVE' && this.bossRules.pointerUp(x, y)) { this.notify(); return true; }
    const direction = this.unlockDirection;
    if (direction && this.unlockDragActive) this.updateUnlockDrag(x, y);
    const active = this.unlockDragActive;
    const invalid = this.unlockDragInvalid;
    this.unlockDragActive = false;
    this.unlockDragInvalid = false;
    if (!direction || !active || invalid || this.unlockProgress < 1) {
      if (direction) this.invokeSynergyHooks('swipe-resolve');
      if (direction) { this.unlockProgress = 0; this.notify(); }
      return false;
    }
    const success = unlockSliderSwipeCompletes(direction, { x, y }, this.fieldWidth, this.fieldHeight);
    this.invokeSynergyHooks('swipe-resolve');
    if (!success) return false;
    this.unlockDirection = null;
    this.unlockProgress = 0;
    this.syncChamberClockFreeze();
    const returnedMs = Math.max(1, this.modifierRuntime.count('PLEASE_UNLOCK_RITUAL')) * 1_000;
    for (const id of ['target-shrink', 'round']) {
      const timer = this.timers.getChannel(id);
      if (timer) { timer.remainingMs += returnedMs; timer.totalDurationMs += returnedMs; }
    }
    this.nextUnlockAtMs = this.simulationTimeMs + this.nextUnlockIntervalMs();
    this.lastOutcome = `Ritual unlocked · +${returnedMs / 1_000}s`;
    this.notify();
    return true;
  }

  getEventBus(): EventBus {
    return this.events;
  }

  awardSouls(amount: number, awardGroupId = 'MINIGAME'): void {
    if (this.status !== 'ACTIVE' || amount <= 0) return;
    this.soulWallet.add(amount);
    this.events.emit('SOUL_AWARDED', { amount, awardGroupId });
    this.notify();
  }

  setChamberClockPaused(paused: boolean): void {
    this.chamberClockPaused = paused;
    this.syncChamberClockFreeze();
  }
  setDagonPoolPaused(paused: boolean): void { this.dagonPoolPaused = paused; }

  /** Live boss-cycle state is consumed by the simulation, not only exposed as HUD telemetry. */
  setBossCycleState(ids: readonly string[], paused: boolean, context: Omit<BossRulesState, 'cycles'> = this.bossContext): void {
    const key = JSON.stringify([ids, paused, context]);
    if (key === this.bossStateKey) return;
    this.bossStateKey = key;
    this.bossContext = context;
    this.bossModalPaused = paused;
    this.timers.setGlobalFreeze(paused || this.kelvinFreezeRemainingMs > 0);
    this.bossRules.setState({ ...context, cycles: ids });
    this.notify();
  }
  private bossStateKey = '';
  private bossContext: Omit<BossRulesState, 'cycles'> = { patrons: {} };

  /** Pay to Win ends the fight or runs its last phase once more; Down Payment trades Souls, Hearts and time. */
  resolveBossPrompt(id: 'pay-to-win' | 'down-payment', accepted: boolean): void {
    const round = this.timers.getChannel('round');
    if (id === 'pay-to-win') {
      if (accepted && this.soulWallet.spend(this.payToWinPrice)) { if (round) round.remainingMs = 1; }
      else if (round) { round.remainingMs = Math.min(round.totalDurationMs, 50_000); this.lastOutcome = 'The clock runs again'; }
    } else if (accepted && this.soulWallet.spend(100)) {
      if (!this.sinRules.has('NYARLATHOTEP7')) this.restoreHeart();
      this.bossRules.gift();
    } else {
      this.loseHeartDirect();
      if (round) { round.remainingMs += 10_000; round.totalDurationMs = Math.max(round.totalDurationMs, round.remainingMs); }
    }
    this.notify();
  }
  get roundRemainingMs(): number { return this.timers.getChannel('round')?.remainingMs ?? 0; }
  get bossBoards(): BossView['boards'] { return this.bossRules.boards(); }
  get payToWinPrice(): number { return this.homecoming || this.bossContext.homecoming ? 99_666 : 9_666; }

  /** Plays one boss trick on the field, scanner, clocks or side boards. */
  applyBossIntervention(id: string, title = '', text = ''): void {
    if (this.status !== 'ACTIVE' || !this.bossRules.fire(id, title, text)) return;
    this.notify();
  }
  /** A side board reports something a boss rule listens for. */
  bossTrigger(trigger: string): void { if (this.status === 'ACTIVE') this.events.emit('BOSS_ACTION_TRIGGER', { trigger }); }
  clickBankedSouls(): boolean { const used = this.status === 'ACTIVE' && this.bossRules.clickSouls(); if (used) this.notify(); return used; }
  flipBossViewport(): void { this.bossRules.flipViewport(); this.notify(); }
  /** RuleFlip turns the last Heart lost into a win that unlocks nothing. */
  get endedByFlippedRules(): boolean { return this.flippedEnding; }
  private flippedEnding = false;

  private createBossRules(options: RoundEngineOptions): BossRules {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host's getters need the live engine
    const engine = this;
    const rng = this.rng.fork('boss-rules');
    const rules = new BossRules({
      get now() { return engine.simulationTimeMs; }, get width() { return engine.fieldWidth; }, get height() { return engine.fieldHeight; },
      get mouse() { return engine.mousePosition; }, get souls() { return engine.souls; }, catalog: this.catalog, rng,
      get coralReach() { return engine.coralReachPx; },
      get boonCount() { return engine.ownedModifiers.reduce((sum, entry) => sum + (entry.modifier.kind === 'BOON' ? entry.stacks ?? 1 : 0), 0); },
      targets: () => this.activeTargetEntities(), ambients: () => this.ambientEntities,
      timerOf: target => this.timers.getChannel(this.volatileTargetTimerIds.get(target.id) ?? 'target-shrink'),
      shrinkTimers: () => [...new Set(['target-shrink', ...this.volatileTargetTimerIds.values()])].flatMap(id => this.timers.getChannel(id) ?? []),
      register: entity => this.registerHitbox(entity),
      addAmbients: (count, lifetimeMs, emoji) => {
        const added: MutableFieldEntity[] = [];
        this.bossAmbientAllowance = 15;
        for (let index = 0; index < count; index += 1) {
          const before = this.ambientEntities.length;
          if (emoji) this.addAmbientEntity(emoji, undefined, true); else this.spawnAmbient(true);
          for (const entity of this.ambientEntities.slice(before)) { entity.ambientLifetimeMs = lifetimeMs; if (entity.fx) entity.fx.ambush = undefined; added.push(entity); }
        }
        this.bossAmbientAllowance = 0;
        return added.filter(entity => !entity.mirrorId || entity.mirrorIds?.length !== undefined || !emoji);
      },
      addCopies: count => { const before = this.intrudingTargets.length; this.spawnIntruderCopies(count, true); return this.intrudingTargets.slice(before); },
      dropTarget: target => this.dropTarget(target), demote: (target, lifetimeMs) => this.demoteTarget(target, lifetimeMs), removeAmbient: entity => this.removeAmbient(entity),
      skipWave: () => this.skipWave(), hurt: () => this.loseHeartDirect(), heal: () => this.restoreHeart(), corrupt: thirds => this.addModifierCorruption(thirds), grabHeart: () => this.applyHeartTentacle(),
      addSouls: amount => { this.soulWallet.add(amount); this.events.emit('SOUL_AWARDED', { amount, awardGroupId: 'BOSS' }); }, spendSouls: amount => { this.soulWallet.spend(Math.min(this.souls, amount)); },
      pin: ms => { this.cursorPinLockUntilMs = Math.max(this.cursorPinLockUntilMs, this.simulationTimeMs + ms); }, pinned: () => this.simulationTimeMs < this.cursorPinLockUntilMs,
      snapTethers: () => { this.prideFlagProjectile = null; this.yarnballRuntime.reset(this.fieldWidth, this.fieldHeight); for (const target of this.activeTargetEntities()) target.chainLightningGroup = undefined; },
      rerollClue: () => { if (this.scannerEmoji && this.oddOutSharedCategories) { const { main } = this.oddOutSharedCategories; const pool = this.catalog.filter(emoji => emoji.primaryCategories.includes(main) && emoji.hexcode !== this.scannerEmoji?.hexcode); if (pool.length) this.scannerEmoji = rng.pick(pool); this.scannerEmojiRemainingMs = this.hasturScannerWindowMs(); } },
      outcome: text => { this.lastOutcome = text; }, trigger: name => this.events.emit('BOSS_ACTION_TRIGGER', { trigger: name }),
      inventory: action => options.onBossInventory?.(action) ?? 0, board: action => options.onBossBoard?.(action),
      modifier: kind => { const pool: readonly IModifierDefinition[] = kind === 'BOON' ? BOON_CATALOG : BLIGHT_CATALOG; const usable = pool.filter(item => !item.prerequisites && !item.mechanic && !item.activatesMechanic && !item.opensShopMidRound && item.scope !== 'SCANNER'); return usable.length ? rng.pick(usable) : undefined; },
      ownedModifiers: () => this.ownedModifiers.map(entry => entry.modifier), rebuildModifiers: () => { if (this.status === 'ACTIVE') this.setModifiers(this.ownedModifiers); else if (this.status === 'READY') this.modifierRuntime = new ModifierRuntime(this.bossRules.applyToLoadout(this.ownedModifiers)); },
    });
    rules.lookup = id => MODIFIER_REGISTRY.getHazard(id) ?? MODIFIER_REGISTRY.getBoon(id);
    return rules;
  }
  /** Takes a target off the field with no reward and no penalty. */
  private createEventRules(options: EventRulesOptions): EventRules {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host's getters need the live engine
    const engine = this;
    const timers = () => [...new Set(['target-shrink', ...this.volatileTargetTimerIds.values()])].flatMap(id => this.timers.getChannel(id) ?? []);
    const eye = () => this.mechanics.find(mechanic => mechanic.cult === 'NYARLATHOTEP');
    return new EventRules(options, {
      get now() { return engine.simulationTimeMs; }, get round() { return engine.roundNumber; }, get width() { return engine.fieldWidth; }, get height() { return engine.fieldHeight; },
      get blights() { return engine.ownedModifiers.reduce((sum, entry) => sum + (entry.modifier.kind === 'BLIGHT' ? entry.stacks ?? 1 : 0), 0); }, get hurt() { return engine.hearts < engine.maximumHearts; },
      targets: () => this.activeTargetEntities(), prime: id => { for (const mechanic of this.mechanics) mechanic.primeTargetForShallows(id, this.modifierRuntime.count('DOUBLE_BUBBLE')); },
      addSouls: amount => { if (this.settling ? !this.sinRules.endPay : !this.sinRules.bonusPay) return; this.soulWallet.add(amount); this.events.emit('SOUL_AWARDED', { amount, awardGroupId: 'EVENT' }); }, spend: amount => { this.soulWallet.spend(Math.min(this.souls, amount)); },
      heal: () => { if (this.sinRules.eventHearts) this.restoreHeart(); }, corrupt: thirds => this.addModifierCorruption(thirds), reveal: () => eye()?.revealClue(),
      extend: ms => { for (const timer of timers()) { timer.remainingMs += ms; timer.totalDurationMs += ms; } }, trim: ms => { for (const timer of timers()) timer.remainingMs = Math.max(1, timer.remainingMs - ms); },
      sweepDecoys: () => { for (const entity of this.ambientEntities.filter(item => item.modifierMarker === 'ODDOUT_DECOY')) this.removeAmbient(entity); },
      steal: () => this.skipWave(), say: text => { this.lastOutcome = text; },
    });
  }
  private createSinRules(options: SinOptions): SinRules {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host's getters need the live engine
    const engine = this;
    return new SinRules(options, {
      get now() { return engine.simulationTimeMs; }, get width() { return engine.fieldWidth; }, get height() { return engine.fieldHeight; }, get souls() { return engine.souls; }, get bossPhase() { return engine.bossPhase?.(); },
      get flashMs() { return engine.activeCultIds.includes('TECH') ? scannerFlashWindowMs(engine.config.spotDifference.scannerFlashMs + Math.max(0, engine.modifierRuntime.value('scannerFlashMs')) + engine.courtCrierMs + engine.eventRules.flashMs, engine.scannerCategoryFlashMode()) + engine.sinRules.flashDelayMs : 0; },
      get split() { return engine.isSpotDifferenceSplit(); }, get mouse() { return engine.mousePosition; },
      targets: () => this.activeTargetEntities(), pair: () => this.currentTarget && this.fecundityCopy ? [this.currentTarget, this.fecundityCopy] : null, ambients: () => this.ambientEntities,
      group: () => { const ids = new Set(this.oddOutGroupIds); return ids.size ? this.ambientEntities.filter(entity => ids.has(entity.id)) : []; },
      place: (entity, x, y) => this.placeEntity(entity, x, y), remove: entity => this.removeAmbient(entity), random: () => this.layoutRng.next(), say: text => { this.lastOutcome = text; },
      trim: ms => { for (const id of new Set(['target-shrink', ...this.volatileTargetTimerIds.values()])) { const timer = this.timers.getChannel(id); if (timer) timer.remainingMs = Math.max(1, timer.remainingMs - ms); } },
      taint: () => { if (this.modifierCorruptionThirds < 2) this.addModifierCorruption(1); }, lockCursor: ms => { this.cursorPinLockUntilMs = Math.max(this.cursorPinLockUntilMs, this.simulationTimeMs + ms); },
      clampHearts: () => { this.hearts = Math.max(1, Math.min(this.hearts, this.maximumHearts)); }, stranger: like => this.addStranger(like),
    });
  }
  private placeEntity(entity: MutableFieldEntity, x: number, y: number): void {
    const pad = entity.size / 2;
    entity.x = clamp(x, pad, Math.max(pad, this.fieldWidth - pad)); entity.y = clamp(y, pad, Math.max(pad, this.fieldHeight - pad));
    entity.normalizedX = entity.x / this.fieldWidth; entity.normalizedY = entity.y / this.fieldHeight;
    if (entity.side) entity.side = entity.x < this.fieldWidth / 2 ? 'LEFT' : 'RIGHT';
    this.registerHitbox(entity);
  }
  /** One more background emoji. TAGS picks the closest match to the target, COLOR one that shares only its color. */
  private addStranger(like?: 'TAGS' | 'COLOR'): MutableFieldEntity | undefined {
    const target = this.currentTarget;
    if (!target || this.ambientEntities.length >= 200) return undefined;
    const wanted = target.emoji, shares = (a: readonly string[], b: readonly string[]) => a.filter(tag => b.includes(tag)).length, others = this.catalog.filter(emoji => emoji.hexcode !== wanted.hexcode);
    const score = (emoji: EmojiEntity) => 4 * shares(emoji.primaryCategories, wanted.primaryCategories) + 3 * shares(emoji.subCategories, wanted.subCategories) + 2 * shares(emoji.colorCategories, wanted.colorCategories);
    const best = like === 'TAGS' ? Math.max(...others.map(score)) : 0;
    const pool = like === 'TAGS' ? others.filter(emoji => score(emoji) === best) : like === 'COLOR' ? others.filter(emoji => shares(emoji.colorCategories, wanted.colorCategories) && !shares(emoji.subCategories, wanted.subCategories)) : others;
    if (!pool.length) return undefined;
    const stranger = this.createFieldEntity(this.layoutRng.pick(pool), 'AMBIENT', like === 'TAGS' ? target.size : this.config.spawn.ambientSizePx, target.side ? this.randomSplitSide() : undefined, this.ambientLayoutRng);
    stranger.ambientLifetimeMs = Math.max(1_000, this.shrinkDurationMs);
    this.ambientEntities.push(stranger); this.registerHitbox(stranger);
    return stranger;
  }
  /** Curtain Tax: this clue is always readable, whatever else is hiding it. */
  private guardedClue(clue: Clue): string | undefined {
    const shared = this.oddOutSharedCategories, target = this.currentTarget?.emoji;
    if (shared) return clue === 'MAIN' ? shared.main : clue === 'SUB' ? shared.sub : shared.color;
    return target && (clue === 'MAIN' ? target.primaryCategories : clue === 'SUB' ? target.subCategories : target.colorCategories).join(' · ');
  }
  private dropTarget(target: MutableFieldEntity): void {
    if (this.activeTargetEntities().length <= 1) { if (target.fx) target.fx.dropAt = undefined; return; }
    this.hitboxes.unregister(target.id);
    this.holdElapsedMs.delete(target.id);
    if (this.heldTargetId === target.id) this.heldTargetId = null;
    this.onIntruderResolved?.(target.id);
    if (this.fecundityCopy === target) this.fecundityCopy = null;
    this.intrudingTargets = this.intrudingTargets.filter(entity => entity !== target);
    const timerId = this.volatileTargetTimerIds.get(target.id);
    if (timerId && timerId !== 'target-shrink') this.timers.unregisterChannel(timerId);
    this.volatileTargetTimerIds.delete(target.id);
    if (this.currentTarget === target) {
      this.currentTarget = this.fecundityCopy ?? this.intrudingTargets.shift() ?? null;
      if (this.currentTarget === this.fecundityCopy) this.fecundityCopy = null;
    }
  }
  private demoteTarget(target: MutableFieldEntity, lifetimeMs: number): void {
    if (this.activeTargetEntities().length <= 1) return;
    this.dropTarget(target);
    const decoy: MutableFieldEntity = { ...target, id: `ambient-${this.nextId++}`, role: 'AMBIENT', fx: undefined, bubble: false, tentacled: false, tentacleTelegraphing: false, chainLightningGroup: undefined, modifierMarker: undefined, ambientElapsedMs: 0, ambientLifetimeMs: lifetimeMs };
    this.ambientEntities.push(decoy);
    this.registerHitbox(decoy);
  }
  private skipWave(): void {
    if (this.status !== 'ACTIVE') return;
    for (const target of this.activeTargetEntities()) { this.onIntruderResolved?.(target.id); this.hitboxes.unregister(target.id); }
    for (const id of this.volatileTargetTimerIds.values()) this.timers.unregisterChannel(id);
    this.volatileTargetTimerIds.clear();
    this.currentTarget = null; this.fecundityCopy = null; this.intrudingTargets = [];
    this.timers.unregisterChannel('target-shrink');
    this.spawnTarget();
  }

  notifyShopRefresh(): void { this.invokeSynergyHooks('shop-refresh'); }

  /** Fortune of Vault's guarded UI actions. The caller must enforce the shared keyboard/modal guard. */
  castFortuneHotkey(key: '1' | '2'): boolean {
    if (this.status !== 'ACTIVE' || !this.modifierRuntime.synergyActive('FORTUNE_OF_VAULT')) return false;
    const g = this.modifierRuntime.synergyG('FORTUNE_OF_VAULT');
    if (key === '1') {
      if (this.fortuneHealUses >= g || this.fortuneHealCooldownMs > 0 || !this.soulWallet.spend(1_000)) return false;
      this.fortuneHealUses += 1;
      this.fortuneHealCooldownMs = Math.max(4, 12 - g) * 1_000;
      this.restoreHeart();
      this.invokeSynergyHooks('hotkey-heal');
      this.notify();
      return true;
    }
    if (this.fortuneFreezeCooldownMs > 0 || !this.soulWallet.spend(this.fortuneFreezeCost)) return false;
    const duration = Math.max(.5, g * .85 ** this.fortuneFreezeCasts) * 1_000;
    this.fortuneFreezeCasts += 1;
    this.fortuneFreezeCost += Math.max(500, 1_000 - 100 * g);
    this.fortuneFreezeCooldownMs = Math.max(8, 20 - 2 * g) * 1_000;
    this.setChamberClockPaused(true);
    this.timers.registerChannel({ id: 'fortune-freeze', kind: 'EFFECT', remainingMs: duration, totalDurationMs: duration, isFrozen: false, onExpire: () => this.setChamberClockPaused(false) });
    this.invokeSynergyHooks('hotkey-freeze');
    this.notify();
    return true;
  }

  private syncChamberClockFreeze(): void {
    this.timers.setChannelFreeze('round', this.chamberClockPaused || this.unlockDirection !== null);
  }
  completeMinigame(souls: number): void {
    if (this.status !== 'ACTIVE') return;
    if (souls > 0) { this.soulWallet.add(souls); this.events.emit('SOUL_AWARDED', { amount: souls, awardGroupId: 'MINIGAME' }); }
    const nextPhaseRemainingMs = this.advanceBossPhase?.();
    if (nextPhaseRemainingMs !== undefined && nextPhaseRemainingMs !== null) {
      this.clearEntitiesAndTimers();
      this.timers.registerChannel({ id: 'round', kind: 'ROUND', remainingMs: nextPhaseRemainingMs, totalDurationMs: this.roundDurationMs, isFrozen: false, onExpire: () => this.finishRound() });
      this.spawnInitialEntities();
      this.ambientSpawnRemainingMs = this.nextAmbientSpawnDelay();
      this.lastOutcome = 'Boss phase advanced';
      this.notify();
      return;
    }
    this.finishRound();
  }

  loseExternalHearts(amount: number): void {
    if (this.status !== 'ACTIVE' || amount <= 0) return;
    for (let lost = 0; lost < amount && this.status === 'ACTIVE'; lost += 1) this.loseHeartDirect();
    this.notify();
  }

  clearHeartTentacle(): void { if (this.heartTentacled) { this.heartTentacled = false; this.notify(); } }
  private get permanentMaximumHearts(): number { return Math.max(1, this.config.hearts.max + this.modifierRuntime.value('maxHearts') + this.sinRules.maximumHearts); }
  get maximumHearts(): number { return this.permanentMaximumHearts + this.temporaryWhiteHearts; }
  restoreHeart(): boolean {
    if (this.status !== 'ACTIVE') return false;
    if (this.hearts >= this.maximumHearts) {
      if (!this.modifierRuntime.synergyActive('ANCHORED_SANCTUARY') || this.blueHeartShields >= this.modifierRuntime.synergyG('ANCHORED_SANCTUARY')) return false;
      this.blueHeartShields += 1;
      this.notify();
      return true;
    }
    this.hearts = Math.min(this.maximumHearts, this.hearts + 1);
    const priorCorruption = (this.mechanics.find(effect => effect.cult === 'NYARLATHOTEP')?.corruption ?? 0) + this.modifierCorruptionThirds / 3;
    this.modifierCorruptionThirds = 0;
    this.mechanics.find(effect => effect.cult === 'NYARLATHOTEP')?.resetCorruption();
    this.heartTentacled = false;
    if (priorCorruption > 0) this.events.emit('CORRUPTION_HEALED', { amount: priorCorruption, total: 0 });
    this.events.emit('HEART_RESTORED', { remaining: this.hearts, amount: 1 });
    this.notify();
    return true;
  }

  clickHeart(index: number): void {
    if (this.status === 'ACTIVE' && this.modifierRuntime.synergyActive('ANCHORED_SANCTUARY')) {
      const amount = this.maximumHearts - this.hearts;
      this.hearts = this.maximumHearts;
      this.modifierCorruptionThirds = 0;
      this.mechanics.find(effect => effect.cult === 'NYARLATHOTEP')?.resetCorruption();
      if (amount > 0) this.events.emit('HEART_RESTORED', { remaining: this.hearts, amount });
      else if (this.blueHeartShields < this.modifierRuntime.synergyG('ANCHORED_SANCTUARY')) this.blueHeartShields += 1;
      this.notify();
      return;
    }
    if (this.status !== 'ACTIVE' || !this.modifierRuntime.active('LEAKING_LIFE')) return;
    if (index !== this.leakingLifeHeart || this.leakingLifeCount < Math.max(1, 8 - this.modifierRuntime.count('LEAKING_LIFE'))) {
      if (this.modeComposition().clickDamageToCorruption) this.addModifierCorruption(1);
      else this.loseHeartDirect();
      this.leakingLifeCount = 0;
      this.leakingLifeHeart = this.layoutRng.int(0, Math.max(1, this.hearts));
      this.leakingLifeRemainingMs = Math.max(1_000, 5_000 - this.modifierRuntime.count('LEAKING_LIFE') * 1_000);
    } else {
      this.leakingLifeCount = 0;
      this.leakingLifeHeart = this.layoutRng.int(0, Math.max(1, this.hearts));
      this.leakingLifeRemainingMs = Math.max(1_000, 5_000 - this.modifierRuntime.count('LEAKING_LIFE') * 1_000);
    }
    this.notify();
  }
  triggerCoralTentacle(x?: number, y?: number): void {
    if (this.status === 'ACTIVE' && (this.modifierRuntime.active('CORAL_CORRALLING') || this.cult === 'CTHULHU' && this.bossPhase?.() === 2 || this.tentacleCoralRopesActive())) {
      if (x !== undefined && y !== undefined && this.bossRules.active) this.bossRules.chainHit(x, y);
      this.invokeSynergyHooks('coral-cross');
      this.invokeSynergyHooks('coral-hit');
      this.applyHeartTentacle();
      this.lastOutcome = 'Coral tentacles caught a Heart';
      this.notify();
    }
  }

  isOnCoralLine(x: number, y: number): boolean {
    const line = this.coralLine;
    return !!line && this.simulationTimeMs >= line.warningUntilMs && this.simulationTimeMs < line.activeUntilMs
      && distanceToSegment(x, y, line.x1, line.y1, line.x2, line.y2) <= this.coralReachPx;
  }

  spendSouls(amount: number): boolean {
    if (amount < 0 || !this.soulWallet.spend(amount)) return false;
    this.notify();
    return true;
  }

  private spawnTarget(): void {
    const held = this.unRecundityHeld;
    this.unRecundityHeld = true;
    this.unRecundityUsed = 0;
    this.dealWave();
    this.unRecundityHeld = held;
    this.resolveUnRecundity();
  }

  private dealWave(): void {
    if (this.status !== 'ACTIVE') return;
    this.shallowedThisSpawn = 0;
    this.hairTriggerConvertedThisWave = 0;
    for (const oldTarget of this.activeTargetEntities()) oldTarget.chainLightningGroup = undefined;
    this.refreshCultStack();
    let emoji = this.drawEmoji();
    this.scannerHint = '';
    this.scannerEmoji = null;
    this.scannerEmojiRemainingMs = 0;
    this.blindHorizonRemainingMs = this.modifierRuntime.active('CRISP_TELEMETRY') ? 0 : Math.max(0, 500 * this.modifierRuntime.count('BLIND_HORIZON') - this.courtCrierMs);
    if (this.blindHorizonRemainingMs > 0) this.invokeSynergyHooks('blackout');
    this.oddOutSharedCategories = null;
    this.oddOutGroupIds = [];
    if (this.activeCultIds.includes('HASTUR')) {
      try {
        const division = this.modifierRuntime.count('DIVISION');
        const expanded = this.modifierRuntime.count('EXPANDED_FLOCK');
        const outlierSize = this.config.oddOut.clusterSize + 2 * expanded;
        const baseClusterSize = Math.max(2, division && this.layoutRng.next() < .25 * division
          ? Math.round(outlierSize * (1 + .15 * division))
          : Math.ceil(outlierSize / (division + 1)));
        const clusterSize = baseClusterSize + (this.modifierRuntime.synergyActive('MIRAGE_FLOCK') ? Math.ceil(.1 * this.modifierRuntime.synergyG('MIRAGE_FLOCK') * baseClusterSize) : 0);
        const decoyCategoryCount = this.modifierRuntime.active('NARROWED_DECOY_TUNING') ? 1 : 2;
        const cluster = buildOddOutCluster(this.catalog, this.layoutRng, Math.max(3, clusterSize - this.eventRules.groupTrim()), decoyCategoryCount);
        emoji = cluster.outlier;
        // Hastur's cycles change which member of the cluster is wanted.
        let decoys = [cluster.decoy];
        const taken = [...cluster.members, cluster.outlier, cluster.decoy].map(entry => entry.hexcode);
        if (this.bossRules.has('decoy-inversion')) { emoji = cluster.decoy; decoys = [cluster.outlier]; }
        else if (this.bossRules.has('category-ladder')) try {
          emoji = pickOddOutDecoy(this.catalog, cluster.sharedCategories, this.layoutRng, 1, taken).emoji;
          decoys = [cluster.decoy, pickOddOutDecoy(this.catalog, cluster.sharedCategories, this.layoutRng, 2, [...taken, emoji.hexcode]).emoji];
        } catch { /* A small catalog may have no such rung; the ordinary outlier stands. */ }
        this.oddOutSharedCategories = cluster.sharedCategories;
        if (this.hasturBossEncounter) {
          const clusterHexcodes = new Set([...cluster.members, cluster.outlier].map((entry) => entry.hexcode));
          const absent = this.catalog.filter((entry) => entry.primaryCategories.includes(cluster.sharedCategories.main) && !clusterHexcodes.has(entry.hexcode));
          const matching = this.catalog.filter((entry) => entry.primaryCategories.includes(cluster.sharedCategories.main));
          this.scannerEmoji = absent.length ? this.layoutRng.pick(absent) : matching.length ? this.layoutRng.pick(matching) : null;
          this.scannerEmojiRemainingMs = this.scannerEmoji ? this.hasturScannerWindowMs() : 0;
        }
        this.scannerHint = `Main: ${cluster.sharedCategories.main} · Sub: ${cluster.sharedCategories.sub} · Color: ${cluster.sharedCategories.color}`;
        const intuition = this.modifierRuntime.count('OUTLIER_INTUITION'), known = new Set(this.ambientEntities);
        for (const [index, member] of cluster.members.entries()) {
          const before = this.ambientEntities.length;
          this.addAmbient(member);
          if (index < intuition) for (const entity of this.ambientEntities.slice(before)) entity.highlightUntilMs = this.simulationTimeMs + 500 * intuition;
          else if (index < intuition + this.eventRules.shownMembers) for (const entity of this.ambientEntities.slice(before)) entity.highlightUntilMs = this.simulationTimeMs + 1_000;
        }
        if (!this.eventRules.dropsDecoy()) for (const decoy of decoys) this.addOddOutDecoy(decoy);
        this.oddOutGroupIds = this.ambientEntities.filter(entity => !known.has(entity)).map(entity => entity.id);
      } catch {
        // Small test catalogs may not contain a valid cluster; production data validation guarantees one.
      }
    }
    const elapsed = this.roundDurationMs - (this.timers.getChannel('round')?.remainingMs ?? this.roundDurationMs);
    for (const mechanic of this.mechanics) mechanic.onTargetSpawn(elapsed);
    const targetSide = this.isSpotDifferenceSplit() ? this.randomSplitSide() : undefined;
    const targetSize = this.variedSize(this.config.spawn.targetSizePx, this.config.spawn.targetSizeVariancePx) * this.sinRules.targetScale;
    const target = this.createFieldEntity(emoji, 'TARGET', targetSize, targetSide);
    if (this.cthulhuTentaclesActive?.()) {
      target.tentacled = this.cthulhuTargetSpawns % Math.max(1, this.config.cthulhu.tentacledTargetInterval - 1) === 0;
      if (target.tentacled) {
        target.tentacled = false;
        target.tentacleTelegraphing = true;
        target.telegraphUntilMs = this.simulationTimeMs + 500;
        target.tentacledUntilMs = target.telegraphUntilMs + this.tentacleLifetimeMs;
      }
      this.cthulhuTargetSpawns += 1;
    }
    this.onIntruderSpawned?.(target.id, true);
    const foolBoonStacks = this.modifierRuntime.count('FOOL_S_BOON');
    if (foolBoonStacks) this.onTemporaryBoonGranted?.(target.id, foolBoonStacks);
    if (this.pendingRumpelBoonGrants) {
      this.onTemporaryBoonGranted?.(target.id, this.pendingRumpelBoonGrants);
      this.pendingRumpelBoonGrants = 0;
    }
    this.currentTarget = target;
    this.shallowTargets([target]);
    this.registerHitbox(target);
    const usedEmojis: EmojiEntity[] = [target.emoji];
    if (this.activeCultIds.includes('LILITH')) {
      const distinctCopyModes = this.distinctCultCopyMode();
      const copyEmoji = distinctCopyModes ? this.drawModeCopyEmoji(usedEmojis) : emoji;
      usedEmojis.push(copyEmoji);
      this.fecundityCopy = this.createFieldEntity(copyEmoji, 'TARGET', targetSize, targetSide);
      if (target.tentacleTelegraphing) { this.fecundityCopy.tentacleTelegraphing = true; this.fecundityCopy.telegraphUntilMs = target.telegraphUntilMs; this.fecundityCopy.tentacledUntilMs = target.tentacledUntilMs; }
      this.onIntruderSpawned?.(this.fecundityCopy.id, false);
      this.shallowTargets([this.fecundityCopy]);
      if (foolBoonStacks) this.onTemporaryBoonGranted?.(this.fecundityCopy.id, foolBoonStacks);
      this.registerHitbox(this.fecundityCopy);
      this.fecundityGroupId = `fecundity-${target.id}`;
      this.events.emit('TARGET_SPAWNED', { entityId: this.fecundityCopy.id, slotId: this.fecundityGroupId, hexcode: copyEmoji.hexcode });
    } else {
      this.fecundityCopy = null;
      this.fecundityGroupId = target.id;
    }
    this.intrudingTargets = [];
    const distinctIntruders = this.activeCultIds.includes('HASTUR') ? this.modifierRuntime.count('EXPANDED_FLOCK') : 0;
    for (let index = 0; index < distinctIntruders; index += 1) {
      const emoji = this.drawDistinctEmoji(usedEmojis);
      usedEmojis.push(emoji);
      const entity = this.createFieldEntity(emoji, 'TARGET', targetSize, targetSide);
      if (target.tentacleTelegraphing) { entity.tentacleTelegraphing = true; entity.telegraphUntilMs = target.telegraphUntilMs; entity.tentacledUntilMs = target.tentacledUntilMs; }
      this.intrudingTargets.push(entity);
      this.shallowTargets([entity]);
      if (foolBoonStacks) this.onTemporaryBoonGranted?.(entity.id, foolBoonStacks);
      this.registerHitbox(entity);
      this.events.emit('TARGET_SPAWNED', { entityId: entity.id, slotId: this.fecundityGroupId, hexcode: emoji.hexcode });
    }
    // Loki copies retain the ordinary shared slot lifecycle. In the three
    // taxonomy/split modes, each copy gets its own mode-valid emoji.
    const lokiCopies = Math.max(0, Math.floor(this.modifierRuntime.value('copies')));
    for (let index = 0; index < lokiCopies; index += 1) {
      const copyEmoji = this.distinctCultCopyMode() ? this.drawModeCopyEmoji(usedEmojis) : target.emoji;
      usedEmojis.push(copyEmoji);
      const copy = this.createFieldEntity(copyEmoji, 'TARGET', targetSize, targetSide);
      if (target.tentacleTelegraphing) { copy.tentacleTelegraphing = true; copy.telegraphUntilMs = target.telegraphUntilMs; copy.tentacledUntilMs = target.tentacledUntilMs; }
      this.intrudingTargets.push(copy);
      this.shallowTargets([copy]);
      if (foolBoonStacks) this.onTemporaryBoonGranted?.(copy.id, foolBoonStacks);
      this.registerHitbox(copy);
      this.events.emit('TARGET_SPAWNED', { entityId: copy.id, slotId: this.fecundityGroupId, hexcode: copyEmoji.hexcode });
    }
    if (this.modifierRuntime.active('W4Y')) this.arrangeFourWayTargets(target);
    const wildProliferation = this.modifierRuntime.count('WILD_PROLIFERATION');
    const swarmShiftG = this.modifierRuntime.synergyG('SWARM_SHIFT');
    const proliferationChance = Math.min(1, (swarmShiftG > 0 ? .15 * wildProliferation + .05 * swarmShiftG : .15 * wildProliferation)
      + .05 * this.proliferationRerollBonus);
    this.proliferationRerollBonus = 0;
    if (wildProliferation && this.rng.next() < proliferationChance) {
      for (let index = 0; index < wildProliferation; index += 1) {
        const extra = this.createFieldEntity(this.drawDistinctEmoji(usedEmojis), 'TARGET', targetSize, targetSide);
        usedEmojis.push(extra.emoji);
        this.intrudingTargets.push(extra);
        this.shallowTargets([extra]);
        if (foolBoonStacks) this.onTemporaryBoonGranted?.(extra.id, foolBoonStacks);
        this.registerHitbox(extra);
        this.events.emit('TARGET_SPAWNED', { entityId: extra.id, slotId: this.fecundityGroupId, hexcode: extra.emoji.hexcode });
        this.invokeSynergyHooks('extra-spawn', extra.id);
        this.invokeSynergyHooks('timecundity-trigger', extra.id);
      }
    }
    const volatileStacks = this.modifierRuntime.baseCount('VOLATILE_DECK');
    const targetTotal = volatileTargetSpawnCount(this.activeTargetEntities().length, volatileStacks);
    while (this.activeTargetEntities().length < targetTotal) {
      const extraEmoji = this.drawDistinctEmoji(usedEmojis);
      usedEmojis.push(extraEmoji);
      const extraTarget = this.createFieldEntity(extraEmoji, 'TARGET', targetSize, targetSide);
      this.intrudingTargets.push(extraTarget);
      this.shallowTargets([extraTarget]);
      if (foolBoonStacks) this.onTemporaryBoonGranted?.(extraTarget.id, foolBoonStacks);
      this.registerHitbox(extraTarget);
      this.onIntruderSpawned?.(extraTarget.id, false);
      this.events.emit('TARGET_SPAWNED', { entityId: extraTarget.id, slotId: this.fecundityGroupId, hexcode: extraEmoji.hexcode });
    }
    this.clearArrowMarkers('SPOTOUT_ARROW');
    this.spawnSpotOutArrows();
    this.clearArrowMarkers('POINTOUT_ARROW');
    this.spawnPointOutArrows();
    this.ensureTentacledOverlays();
    this.assignScannerMechanics();
    const extraCopyCount = Math.max(0, this.activeTargetEntities().length - 1);
    const targetDurationUncappedMs = this.shrinkDurationMs
      + (this.activeCultIds.includes('LILITH') ? this.modifierRuntime.value('duplicateExpirySeconds') * extraCopyCount * 1_000 : 0);
    const fleetingStacks = this.modifierRuntime.count('FLEETING_OMEN');
    const targetDurationMs = targetDurationUncappedMs;
    this.clueVisibleUntilMs = this.simulationTimeMs + scannerClueDisplayDurationMs(targetDurationMs, this.baseShrinkDurationMs, fleetingStacks) + this.courtCrierMs;
    this.invokeSynergyHooks('clue-handoff', target.id);
    if (volatileStacks > 0) {
      for (const [index, entity] of this.activeTargetEntities().entries()) {
        const channelId = index === 0 ? 'target-shrink' : this.volatileTargetTimerId(entity.id);
        this.volatileTargetTimerIds.set(entity.id, channelId);
        this.timers.registerChannel({ id: channelId, kind: 'SHRINK', remainingMs: targetDurationMs, totalDurationMs: targetDurationMs, isFrozen: false, onExpire: () => this.expireVolatileTarget(entity.id) });
      }
    } else {
      this.timers.registerChannel({
        id: 'target-shrink', kind: 'SHRINK', remainingMs: targetDurationMs,
        totalDurationMs: targetDurationMs, isFrozen: false,
        onExpire: () => this.expireTarget(this.fecundityGroupId),
      });
    }
    this.events.emit('TARGET_SPAWNED', { entityId: target.id, slotId: this.fecundityGroupId, hexcode: emoji.hexcode });
    this.invokeSynergyHooks('target-spawn', target.id);
    this.spawnMirrorPhantoms(target);
    this.spawnImposterCopies(target);
    // This chance is game-wide; its ambient spirit has no target/pair ownership.
    if (this.untiedAmbientRng.next() < this.config.spawn.untiedAmbientPerTargetChance) {
      for (let index = 0; index < volatileSpawnMultiplier(this.modifierRuntime.baseCount('VOLATILE_DECK')) && this.hasAmbientSpace(); index += 1) this.spawnAmbient();
    }
    this.ensureTentaclePopulation();
    this.ensureTentacledOverlays();
    this.tryChainLightning();
    this.bossRules.waveSpawned();
    this.eventRules.waveSpawned(!!this.oddOutSharedCategories);
    this.sinRules.waveSpawned();
  }

  private tryChainLightning(): void {
    const stacks = this.modifierRuntime.count('CHAIN_LIGHTNING');
    if (!stacks) return;
    const profile = chainLightningProfile(stacks);
    const targets = this.activeTargetEntities();
    const shuffled = this.layoutRng.shuffle(targets);
    const linked = chainLightningCandidates(shuffled, profile, () => this.rng.next());
    if (!linked.length) return;
    const group = `chain-lightning-${this.fecundityGroupId}`;
    linked.forEach(target => { target.chainLightningGroup = group; });
  }

  /** Court Crier holds every timed clue: the split-field flash, the boss's emoji and capped clue windows. */
  private get courtCrierMs(): number { return 750 * this.modifierRuntime.count('COURT_CRIER'); }

  private hasturEncounterBlank(): boolean {
    return this.hasturBossEncounter && this.homecoming && this.bossPhase?.() === 2;
  }

  private hasturScannerWindowMs(): number {
    const base = this.bossPhase?.() === 2 ? this.config.hastur.p2ScannerWindowMs
      : this.homecoming ? this.config.hastur.homecomingP1ScannerWindowMs : this.config.hastur.p1ScannerWindowMs;
    return Math.max(500, base + this.modifierRuntime.value('clueWindowSeconds') * 1000 + this.eventRules.bossClueMs);
  }

  private spawnAmbient(replenish = false): void {
    if (this.status !== 'ACTIVE' || (replenish ? !this.hasSingleAmbientSlot() : !this.hasAmbientSpace())) return;
    const targetHexcode = this.currentTarget?.emoji.hexcode;
    const categories = this.oddOutSharedCategories;
    const categoryMatches = categories
      ? this.catalog.filter((emoji) => matchesOddOutCategories(emoji, categories))
      : this.catalog;
    const candidates = categoryMatches.filter((emoji) => emoji.hexcode !== targetHexcode);
    const fallback = categoryMatches.length ? categoryMatches : this.catalog;
    const emoji = this.ambientLayoutRng.pick(candidates.length ? candidates : fallback);
    const intrusionG = this.modifierRuntime.synergyG('AMBIENCE_INTRUSION');
    const activeTargets = this.activeTargetEntities();
    const lookalike = intrusionG > 0 && activeTargets.length > 0 && this.rng.next() < .05 * intrusionG
      ? this.layoutRng.pick(activeTargets).emoji : emoji;
    if (replenish) this.addAmbientEntity(lookalike, undefined, true);
    else this.addAmbient(lookalike);
    const spawned = this.ambientEntities.at(-1);
    if (spawned) this.bossRules.ambientSpawned(spawned);
    this.invokeSynergyHooks('ambient-spawn', spawned?.id);
  }

  private tickIndependentSpawnTimers(deltaMs: number): void {
    const cadence = Math.max(1_000, this.shrinkDurationMs);
    const advance = (remaining: number, enabled: boolean, spawn: () => void): number => {
      if (!enabled) return 0;
      const next = Math.max(0, remaining - deltaMs);
      if (next > 0) return next;
      spawn();
      return cadence;
    };
    this.intrudingSpawnRemainingMs = advance(this.intrudingSpawnRemainingMs, this.modifierRuntime.active('INTRUDING_INTRUDERS'), () => this.spawnScheduledIntruders());
    this.oddOutSpawnRemainingMs = advance(this.oddOutSpawnRemainingMs, this.modifierRuntime.active('ADDITION') && this.activeCultIds.includes('HASTUR'), () => this.spawnScheduledOddOutGroup());
    this.doubleAgentSpawnRemainingMs = advance(this.doubleAgentSpawnRemainingMs, this.modifierRuntime.active('DOUBLE_AGENT'), () => this.assignDoubleAgentTargets());
  }

  private spawnScheduledIntruders(): void {
    this.spawnIntruderCopies(this.modifierRuntime.count('INTRUDING_INTRUDERS'));
  }

  private spawnIntruderCopies(count: number, byBoss = false): void {
    if (this.status !== 'ACTIVE' || !this.currentTarget) return;
    const used = this.activeTargetEntities().map(entity => entity.emoji);
    const intrusionG = this.modifierRuntime.synergyG('AMBIENCE_INTRUSION');
    for (let index = 0; index < count; index += 1) {
      const ambient = this.ambientEntities.filter(entity => !entity.modifierMarker)[0];
      const emoji = intrusionG && ambient && this.rng.next() < .5 ? ambient.emoji : byBoss && this.distinctCultCopyMode() ? this.drawModeCopyEmoji(used) : byBoss ? this.currentTarget.emoji : this.drawDistinctEmoji(used);
      used.push(emoji);
      const target = this.createFieldEntity(emoji, 'TARGET', this.currentTarget.size, this.currentTarget.side);
      this.intrudingTargets.push(target);
      this.registerHitbox(target);
      if (this.modifierRuntime.baseCount('VOLATILE_DECK') > 0) this.registerVolatileTargetTimer(target);
      this.onIntruderSpawned?.(target.id, false);
      const foolBoonStacks = this.modifierRuntime.count('FOOL_S_BOON');
      if (foolBoonStacks) this.onTemporaryBoonGranted?.(target.id, foolBoonStacks);
      this.addScheduledTargetExpiryBonus();
      this.events.emit('TARGET_SPAWNED', { entityId: target.id, slotId: this.fecundityGroupId, hexcode: emoji.hexcode });
      this.invokeSynergyHooks('intruder-spawn', target.id);
    }
    this.tryChainLightning();
    this.assignScannerMechanics();
  }

  private spawnScheduledOddOutGroup(): void {
    if (this.status !== 'ACTIVE' || !this.currentTarget || !this.oddOutSharedCategories) return;
    const stacks = Math.max(0, Math.floor(this.modifierRuntime.value('oddOutClusters')));
    const categories = this.oddOutSharedCategories;
    const members = this.layoutRng.shuffle(this.catalog.filter(emoji =>
      emoji.primaryCategories.includes(categories.main) && emoji.subCategories.includes(categories.sub)
      && emoji.colorCategories.includes(categories.color) && !this.activeTargetEntities().some(target => target.emoji.hexcode === emoji.hexcode)));
    for (let index = 0; index < stacks && members.length; index += 1) this.addAmbient(members[index % members.length]!);
    try {
      const matchingCount = this.modifierRuntime.active('NARROWED_DECOY_TUNING') ? 1 : 2;
      const decoy = pickOddOutDecoy(this.catalog, categories, this.layoutRng, matchingCount, this.activeTargetEntities().map(target => target.emoji.hexcode));
      this.addOddOutDecoy(decoy.emoji);
    } catch { /* Small custom catalogs may not include a partial-overlap decoy. */ }
    const used = this.activeTargetEntities().map(entity => entity.emoji);
    for (let index = 0; index < stacks; index += 1) {
      const emoji = this.drawModeCopyEmoji(used);
      used.push(emoji);
      const target = this.createFieldEntity(emoji, 'TARGET', this.currentTarget.size, this.currentTarget.side);
      this.intrudingTargets.push(target);
      this.registerHitbox(target);
      if (this.modifierRuntime.baseCount('VOLATILE_DECK') > 0) this.registerVolatileTargetTimer(target);
      this.onIntruderSpawned?.(target.id, false);
      const foolBoonStacks = this.modifierRuntime.count('FOOL_S_BOON');
      if (foolBoonStacks) this.onTemporaryBoonGranted?.(target.id, foolBoonStacks);
      this.addScheduledTargetExpiryBonus();
      this.events.emit('TARGET_SPAWNED', { entityId: target.id, slotId: this.fecundityGroupId, hexcode: emoji.hexcode });
    }
    this.tryChainLightning();
    this.assignScannerMechanics();
  }

  private addScheduledTargetExpiryBonus(): void {
    if (!this.activeCultIds.includes('LILITH')) return;
    const bonusMs = Math.max(0, this.modifierRuntime.value('duplicateExpirySeconds') * 1_000);
    if (!bonusMs) return;
    const channels = this.volatileTargetTimerIds.size ? [...this.volatileTargetTimerIds.values()] : ['target-shrink'];
    for (const id of channels) {
      const timer = this.timers.getChannel(id);
      if (timer) { timer.remainingMs += bonusMs; timer.totalDurationMs += bonusMs; }
    }
  }

  private volatileTargetTimerId(entityId: string): string { return `volatile-target:${entityId}`; }

  private registerVolatileTargetTimer(entity: MutableFieldEntity, remainingMs = this.shrinkDurationMs): void {
    const channelId = entity === this.currentTarget ? 'target-shrink' : this.volatileTargetTimerId(entity.id);
    const duration = Number.isFinite(remainingMs) ? Math.max(1, remainingMs) : Math.max(1, this.shrinkDurationMs);
    this.volatileTargetTimerIds.set(entity.id, channelId);
    this.timers.registerChannel({ id: channelId, kind: 'SHRINK', remainingMs: duration, totalDurationMs: duration, isFrozen: false, onExpire: () => this.expireVolatileTarget(entity.id) });
  }

  private spawnVolatileReplacementTarget(): void {
    if (this.status !== 'ACTIVE') return;
    const emoji = this.drawEmoji();
    const side = this.isSpotDifferenceSplit() ? this.randomSplitSide() : undefined;
    const target = this.createFieldEntity(emoji, 'TARGET', this.variedSize(this.config.spawn.targetSizePx, this.config.spawn.targetSizeVariancePx), side);
    if (!this.currentTarget) this.currentTarget = target;
    else this.intrudingTargets.push(target);
    this.registerHitbox(target);
    this.onIntruderSpawned?.(target.id, true);
    const foolBoonStacks = this.modifierRuntime.count('FOOL_S_BOON');
    if (foolBoonStacks) this.onTemporaryBoonGranted?.(target.id, foolBoonStacks);
    if (this.pendingRumpelBoonGrants) {
      this.onTemporaryBoonGranted?.(target.id, this.pendingRumpelBoonGrants);
      this.pendingRumpelBoonGrants = 0;
    }
    const elapsed = this.roundDurationMs - (this.timers.getChannel('round')?.remainingMs ?? this.roundDurationMs);
    for (const mechanic of this.mechanics) mechanic.onTargetSpawn(elapsed);
    this.events.emit('TARGET_SPAWNED', { entityId: target.id, slotId: target.id, hexcode: emoji.hexcode });
    this.registerVolatileTargetTimer(target);
    this.bossRules.targetAdded(target);
    this.assignScannerMechanics();
  }

  private expireVolatileTarget(entityId: string): void {
    if (this.status !== 'ACTIVE') return;
    const target = this.activeTargetEntities().find(entity => entity.id === entityId);
    if (!target) return;
    const channelId = this.volatileTargetTimerIds.get(entityId);
    if (channelId) this.timers.unregisterChannel(channelId);
    this.volatileTargetTimerIds.delete(entityId);
    this.humanClickCount += 1;
    this.missedClickCount += 1;
    const foolBlightStacks = this.modifierRuntime.count('FOOL_S_BLIGHT');
    if (foolBlightStacks) this.onPermanentBlightGenerated?.(foolBlightStacks);
    this.events.emit('TARGET_EXPIRED', { entityId });
    const revoked = this.mechanics.reduce((sum, mechanic) => sum + mechanic.targetExpired(entityId), 0);
    if (revoked > 0) {
      this.soulWallet.spend(revoked);
      this.events.emit('SOUL_REVOKED', { amount: revoked, awardGroupId: entityId });
    }
    this.triggerRumpelBargain(entityId, 1);
    const lingeringStacks = this.modifierRuntime.count('LINGERING_CURSE');
    if (lingeringStacks && this.rng.next() < .25 * lingeringStacks) this.onTemporaryBlightsConverted?.(1);
    this.onIntruderResolved?.(entityId);
    this.hitboxes.unregister(entityId);
    this.targetPasses.delete(entityId);
    this.helpingRingUntilMs.delete(entityId);
    if (this.currentTarget?.id === entityId) this.currentTarget = null;
    if (this.fecundityCopy?.id === entityId) this.fecundityCopy = null;
    this.intrudingTargets = this.intrudingTargets.filter(entity => entity.id !== entityId);
    if (!this.bossRules.waveExpired([target])) this.loseHeart('EXPIRED');
    if (this.status !== 'ACTIVE') return;
    if (!this.currentTarget) {
      this.currentTarget = this.fecundityCopy ?? this.intrudingTargets.shift() ?? null;
      if (this.currentTarget === this.fecundityCopy) this.fecundityCopy = null;
    }
    this.spawnVolatileReplacementTarget();
    this.notify();
  }

  private spawnMirrorPhantoms(target: MutableFieldEntity): void {
    const count = Math.floor(this.modifierRuntime.value('phantomCount'));
    for (let index = 0; index < count; index += 1) {
      const transformed = this.mirrorMirageRng.next() < .5;
      const source = transformed ? this.pickOnScreenEmoji(target) : undefined;
      const emoji = source?.emoji ?? target.emoji;
      const placements = this.modifierRuntime.active('W4Y') ? this.nonTargetQuadrants(target) : this.isSpotDifferenceSplit() ? [this.oppositeSide(target) + 4] : [undefined];
      const selected = this.modifierRuntime.active('W4Y') ? placements : [placements[index % placements.length]];
      for (const region of selected) {
        const phantom = this.createFieldEntity(emoji, 'DECOY', target.size, region === undefined ? target.side : region >= 4 ? region === 4 ? 'LEFT' : 'RIGHT' : region < 2 ? 'LEFT' : 'RIGHT');
        phantom.ambientLifetimeMs = 1_500;
        this.inheritHallOfMirrorsLifetime(phantom);
        phantom.modifierMarker = 'MIRROR_MIRAGE';
        phantom.telegraphUntilMs = this.simulationTimeMs + 500;
        this.placeModifierCopy(phantom, target, region, source);
        if (!this.addModifierAmbient(phantom)) break;
        this.invokeSynergyHooks('mirror-spawn', phantom.id);
        this.invokeSynergyHooks('decoy-spawn', phantom.id);
      }
    }
  }

  private spawnImposterCopies(target: MutableFieldEntity): void {
    const stacks = this.modifierRuntime.count('IMPOSTER_IMPASTA');
    this.clearPreviousImposterCopies();
    const placements = this.modifierRuntime.active('W4Y') ? this.nonTargetQuadrants(target) : this.isSpotDifferenceSplit() ? [this.oppositeSide(target) + 4] : [undefined];
    for (let index = 0; index < stacks; index += 1) {
      const transformed = this.imposterImpastaRng.next() < .5;
      const source = transformed ? this.pickOnScreenEmoji(target) : undefined;
      const emoji = source?.emoji ?? target.emoji;
      const region = placements[index % placements.length];
      const imposter = this.createFieldEntity(emoji, 'AMBIENT', target.size, region === undefined ? target.side : region >= 4 ? region === 4 ? 'LEFT' : 'RIGHT' : region < 2 ? 'LEFT' : 'RIGHT');
      if (!imposter) continue;
      imposter.opacity = Math.min(0.9, 0.35 + stacks * 0.15);
      imposter.modifierMarker = 'IMPOSTER_IMPASTA';
      imposter.telegraphUntilMs = this.simulationTimeMs + 500;
      imposter.ambientLifetimeMs = this.timers.getChannel('target-shrink')?.remainingMs ?? this.shrinkDurationMs;
      this.placeModifierCopy(imposter, target, region, source);
      this.addModifierAmbient(imposter);
      this.invokeSynergyHooks('imposter-spawn', imposter.id);
    }
  }

  private isSpotDifferenceSplit(): boolean {
    return this.modeComposition().spatialLayer === 'StD' || this.modifierRuntime.active('W4Y') || this.modifierRuntime.count('DIRECTIONAL_INDICATION') >= 2;
  }

  private modeComposition(): ActiveModeComposition {
    return resolveActiveModeComposition(this.activeCultIds.includes('TECH'), this.activeCultIds.includes('HASTUR'), this.activeCultIds.includes('NYARLATHOTEP'), this.modifierRuntime.active('EYED_SPIRAL'));
  }

  private oppositeSide(target: MutableFieldEntity): 0 | 1 {
    const targetIsRight = target.side ? target.side === 'RIGHT' : target.x >= this.fieldWidth / 2;
    return targetIsRight ? 0 : 1;
  }

  private nonTargetQuadrants(target: MutableFieldEntity): number[] {
    const targetQuadrant = (target.x >= this.fieldWidth / 2 ? 1 : 0) + (target.y >= this.fieldHeight / 2 ? 2 : 0);
    return [0, 1, 2, 3].filter(quadrant => quadrant !== targetQuadrant);
  }

  private pickOnScreenEmoji(exclude: MutableFieldEntity): MutableFieldEntity | undefined {
    const visible = this.allFieldEntities().filter(candidate => candidate.id !== exclude.id && candidate.emoji.hexcode !== exclude.emoji.hexcode);
    if (!visible.length) return undefined;
    return visible[this.layoutRng.int(0, visible.length)]!;
  }

  private placeModifierCopy(entity: MutableFieldEntity, target: MutableFieldEntity, region?: number, near?: MutableFieldEntity): void {
    const padX = Math.min(entity.size / 2, this.fieldWidth / 2);
    const padY = Math.min(entity.size / 2, this.fieldHeight / 2);
    if (near) {
      const radius = (entity.size + near.size) / 2 + 8;
      const angles = [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4, Math.PI, 5 * Math.PI / 4, 3 * Math.PI / 2, 7 * Math.PI / 4];
      const occupied = this.allFieldEntities().filter(candidate => candidate.id !== entity.id);
      const candidates = angles.map(angle => ({ x: clamp(near.x + Math.cos(angle) * radius, padX, this.fieldWidth - padX), y: clamp(near.y + Math.sin(angle) * radius, padY, this.fieldHeight - padY) }));
      const score = (point: { x: number; y: number }) => occupied.reduce((sum, candidate) => sum + Math.max(0, entity.size / 2 + candidate.size / 2 - Math.hypot(point.x - candidate.x, point.y - candidate.y)), 0);
      const point = candidates.sort((a, b) => score(a) - score(b))[0]!;
      entity.x = point.x; entity.y = point.y; entity.side = near.side;
    } else if (region !== undefined && region < 4) {
      const minX = (region % 2 ? this.fieldWidth / 2 : 0) + padX;
      const maxX = (region % 2 ? this.fieldWidth : this.fieldWidth / 2) - padX;
      const minY = (region >= 2 ? this.fieldHeight / 2 : 0) + padY;
      const maxY = (region >= 2 ? this.fieldHeight : this.fieldHeight / 2) - padY;
      entity.x = this.layoutRng.int(Math.ceil(minX), Math.max(Math.ceil(minX) + 1, Math.floor(maxX) + 1));
      entity.y = this.layoutRng.int(Math.ceil(minY), Math.max(Math.ceil(minY) + 1, Math.floor(maxY) + 1));
      entity.side = region % 2 ? 'RIGHT' : 'LEFT';
    } else if (region !== undefined || this.isSpotDifferenceSplit()) {
      const opposite = region !== undefined ? region === 4 ? 'LEFT' : 'RIGHT' : this.oppositeSide(target) === 0 ? 'LEFT' : 'RIGHT';
      const minX = opposite === 'RIGHT' ? this.fieldWidth / 2 + padX : padX;
      const maxX = opposite === 'RIGHT' ? this.fieldWidth - padX : this.fieldWidth / 2 - padX;
      entity.x = this.layoutRng.int(Math.ceil(minX), Math.max(Math.ceil(minX) + 1, Math.floor(maxX) + 1));
      entity.y = this.layoutRng.int(Math.ceil(padY), Math.max(Math.ceil(padY) + 1, Math.floor(this.fieldHeight - padY) + 1));
      entity.side = opposite;
    } else {
      entity.x = clamp(target.x + (Number(entity.id.split('-').at(-1)) % 2 ? -1 : 1) * target.size * 1.5, padX, this.fieldWidth - padX);
      entity.y = clamp(target.y + (entity.id.length % 2 ? 1 : -1) * target.size * 1.5, padY, this.fieldHeight - padY);
    }
    entity.normalizedX = entity.x / this.fieldWidth;
    entity.normalizedY = entity.y / this.fieldHeight;
  }

  private spawnMirrorReplacement(): void {
    if (!this.modifierRuntime.active('MIRROR_MIRAGE') || this.status !== 'ACTIVE') return;
    const target = this.activeTargetEntities()[0];
    if (!target) return;
    const source = this.mirrorMirageRng.next() < .5 ? this.pickOnScreenEmoji(target) : undefined;
    const phantom = this.createFieldEntity(source?.emoji ?? target.emoji, 'DECOY', target.size, target.side);
    phantom.modifierMarker = 'MIRROR_MIRAGE';
    phantom.ambientLifetimeMs = 1_500;
    this.inheritHallOfMirrorsLifetime(phantom);
    phantom.telegraphUntilMs = this.simulationTimeMs + 500;
    this.placeModifierCopy(phantom, target, undefined, source);
    this.addModifierAmbient(phantom);
  }

  private addModifierAmbient(entity: MutableFieldEntity): boolean {
    if (!this.makeAmbientRoom(1)) return false;
    this.ambientEntities.push(entity);
    this.registerHitbox(entity);
    return true;
  }

  private makeAmbientRoom(required: number): boolean {
    const cap = this.ambientCap();
    let count = this.ambientEntities.filter(entity => entity.modifierMarker !== 'SPOTOUT_ARROW' && entity.modifierMarker !== 'POINTOUT_ARROW').length;
    if (required > cap) return false;
    while (count + required > cap) {
      const expendable = this.ambientEntities.find(entity => entity.role === 'AMBIENT' && !entity.modifierMarker);
      if (!expendable) return false;
      const before = this.ambientEntities.length, outcome = this.lastOutcome;
      this.removeAmbient(expendable);
      this.lastOutcome = outcome; // Making room is not a click.
      count -= before - this.ambientEntities.length;
    }
    return true;
  }

  private clearPreviousImposterCopies(): void {
    for (const entity of [...this.ambientEntities]) if (entity.modifierMarker === 'IMPOSTER_IMPASTA') this.removeAmbient(entity);
  }

  private spawnUnblinkingEyes(): void {
    const stacks = this.modifierRuntime.count('UNBLINKING_EYE');
    if (!stacks) return;
    const watched = this.activeTargetEntities();
    const eyeEmoji = this.catalog.find(emoji => emoji.hexcode.split('-')[0] === '1F441') ?? watched[0]?.emoji;
    if (!eyeEmoji) return;
    for (const target of watched.slice(0, stacks)) {
      if ([...this.eyeMarkerTargets.values()].includes(target.id)) continue;
      const marker = this.createFieldEntity(eyeEmoji, 'DECOY', Math.max(18, target.size * 0.55), target.side);
      marker.x = clamp(target.x + target.size, target.size, this.fieldWidth - target.size);
      marker.y = target.y;
      marker.modifierMarker = 'UNBLINKING_EYE';
      marker.ambientLifetimeMs = this.timers.getChannel('target-shrink')?.remainingMs ?? 1_000;
      this.ambientEntities.push(marker);
      this.eyeMarkerTargets.set(marker.id, target.id);
      this.registerHitbox(marker);
    }
  }

  private clearArrowMarkers(marker: 'SPOTOUT_ARROW' | 'POINTOUT_ARROW'): void {
    const removed = this.ambientEntities.filter(entity => entity.modifierMarker === marker);
    for (const entity of removed) this.hitboxes.unregister(entity.id);
    this.ambientEntities = this.ambientEntities.filter(entity => entity.modifierMarker !== marker);
  }

  private spawnSpotOutArrows(): void {
    if (this.sinRules.has('HASTUR7')) return;
    const stacks = this.modifierRuntime.count('SPOTOUT');
    const timer = this.timers.getChannel('target-shrink');
    if (!stacks || !timer || timer.remainingMs > timer.totalDurationMs * 0.5) return;
    for (const target of this.activeTargetEntities()) {
      const angle = this.layoutRng.int(0, 3_600) / 1_000;
      const distance = 100 * (1 - 0.1 * stacks);
      const arrow = this.createFieldEntity(target.emoji, 'AMBIENT', 28, target.side);
      arrow.x = clamp(target.x + Math.cos(angle) * distance, 14, this.fieldWidth - 14);
      arrow.y = clamp(target.y + Math.sin(angle) * distance, 14, this.fieldHeight - 14);
      arrow.arrowTargetId = target.id;
      arrow.arrowTargetX = target.x;
      arrow.arrowTargetY = target.y;
      arrow.modifierMarker = 'SPOTOUT_ARROW';
      arrow.opacity = 0;
      this.ambientEntities.push(arrow);
    }
  }

  private spawnPointOutArrows(): void {
    const stacks = this.modifierRuntime.count('POINTOUT');
    if (!stacks) return;
    const arrowCount = stacks + Math.max(0, Math.floor(this.missedPointOutArrowCarryover));
    this.missedPointOutArrowCarryover = 0;
    const candidates = this.ambientEntities.filter(entity => !entity.modifierMarker && entity.role !== 'TARGET' && entity.role !== 'DECOY');
    if (!candidates.length) return;
    const lifetime = Math.max(1_000, 5_000 + this.modifierRuntime.value('pointOutArrowLifetimeSeconds') * 1_000);
    for (let index = 0; index < arrowCount; index += 1) {
      const target = candidates[index % candidates.length]!;
      const angle = this.layoutRng.int(0, 3_600) / 1_000;
      const distance = 100;
      const arrow = this.createFieldEntity(target.emoji, 'AMBIENT', 36, target.side);
      arrow.x = clamp(target.x + Math.cos(angle) * distance, 18, this.fieldWidth - 18);
      arrow.y = clamp(target.y + Math.sin(angle) * distance, 18, this.fieldHeight - 18);
      arrow.arrowTargetId = target.id;
      arrow.arrowTargetX = target.x;
      arrow.arrowTargetY = target.y;
      arrow.modifierMarker = 'POINTOUT_ARROW';
      arrow.telegraphUntilMs = this.simulationTimeMs + 500;
      arrow.arrowRemainingMs = lifetime;
      arrow.arrowTotalMs = lifetime;
      arrow.ambientLifetimeMs = Number.MAX_SAFE_INTEGER;
      this.ambientEntities.push(arrow);
      this.registerHitbox(arrow);
    }
  }

  private addModifierCorruption(thirds: number): void {
    if (this.bossRules.has('rule-flip') && thirds > 0) { this.healModifierCorruption(); this.soulWallet.add(1); this.lastOutcome = 'Rules flipped · the Blight helped'; return; }
    // One trigger per chain: a trick that corrupts must not set itself off again.
    if (thirds > 0 && this.corruptionDepth === 0) { this.corruptionDepth += 1; try { this.bossRules.corrupted(); } finally { this.corruptionDepth -= 1; } }
    if (this.modifierRuntime.synergyActive('CHAOTIC_DECAY')) thirds *= 2;
    if (thirds > 0 && !(this.modifierRuntime.synergyActive('TITHE_LEDGER') && this.soulLedgerReserve > 0)) this.soulLedgerProgress = 0;
    this.modifierCorruptionThirds += Math.max(0, thirds);
    this.events.emit('CORRUPTION_ADDED', { amount: thirds / 3, total: this.modifierCorruptionThirds / 3 });
    while (this.modifierCorruptionThirds >= 3 && this.status === 'ACTIVE') {
      this.modifierCorruptionThirds -= 3;
      this.loseHeartDirect();
    }
  }

  private healModifierCorruption(): void {
    if (this.modifierCorruptionThirds > 0) this.modifierCorruptionThirds -= 1;
    this.events.emit('CORRUPTION_HEALED', { amount: 1 / 3, total: this.modifierCorruptionThirds / 3 });
  }

  /** Heals a third of a Heart wherever it is hurt. With `spill`, a clean Heart passes it on: an empty one comes back at a third. */
  private healThird(spill: boolean): void {
    const eyeEsp = this.mechanics.find(mechanic => mechanic.cult === 'NYARLATHOTEP');
    if (this.modifierCorruptionThirds > 0) this.healModifierCorruption();
    else if (eyeEsp?.healCorruptionThird()) this.events.emit('CORRUPTION_HEALED', { amount: 1 / 3, total: eyeEsp.corruption });
    else if (spill && this.hearts > 0 && this.hearts < this.maximumHearts) {
      this.hearts += 1;
      this.modifierCorruptionThirds = 2;
      this.events.emit('HEART_RESTORED', { remaining: this.hearts, amount: 1 });
    } else if (this.hearts >= this.maximumHearts && this.modifierRuntime.synergyActive('ANCHORED_SANCTUARY')) {
      this.spareThirds += 1; if (this.spareThirds >= 3) { this.spareThirds = 0; this.restoreHeart(); }
    }
  }

  private hasAmbientSpace(): boolean {
    const slots = this.modifierRuntime.active('W4Y') ? 4 : this.isSpotDifferenceSplit() ? 2 : 1;
    const regularAmbientCount = this.ambientEntities.filter(entity => entity.modifierMarker !== 'SPOTOUT_ARROW' && entity.modifierMarker !== 'POINTOUT_ARROW').length;
    const cap = this.ambientCap();
    return regularAmbientCount + slots <= cap;
  }

  private hasSingleAmbientSlot(): boolean {
    const count = this.ambientEntities.filter(entity => entity.modifierMarker !== 'SPOTOUT_ARROW' && entity.modifierMarker !== 'POINTOUT_ARROW').length;
    const cap = this.ambientCap();
    return count < cap + this.bossAmbientAllowance;
  }

  private ambientCap(baseCap = this.config.spawn.ambientCount): number {
    if (this.modifierRuntime.synergyActive('MIRAGE_FLOCK')) return 200; // Far past the usual cap, but short of what stalls the browser.
    return ambientPopulationCap(baseCap + this.eventRules.ambient + this.sinRules.ambient, this.modifierRuntime.value('ambientEmojis'), this.modifierRuntime.count('QUANTUM_RETICLE'));
  }

  private addAmbient(emoji: EmojiEntity): void {
    const original = this.addAmbientEntity(emoji);
    const fecundityChance = Math.min(0.9, this.config.fecundity.ambientCopyChance + this.modifierRuntime.value('fecundityAmbientCopyChance'));
    if (this.activeCultIds.includes('LILITH') && this.fecundityAmbientRng.next() < fecundityChance) {
      if (original) this.addAmbientEntity(emoji, original.id);
    }
  }

  private addOddOutDecoy(emoji: EmojiEntity): void {
    if (!this.hasAmbientSpace()) return;
    const decoy = this.createFieldEntity(emoji, 'DECOY', this.config.spawn.ambientSizePx, this.isSpotDifferenceSplit() ? this.randomSplitSide() : undefined, this.ambientLayoutRng);
    decoy.modifierMarker = 'ODDOUT_DECOY';
    decoy.ambientLifetimeMs = Math.max(1_000, this.shrinkDurationMs);
    const riftG = this.modifierRuntime.synergyG('RIFT_SWARM');
    if (riftG) { decoy.opacity = .5 + .1 * riftG; decoy.emoji = this.drawDistinctEmoji([this.currentTarget?.emoji ?? emoji]); }
    this.addModifierAmbient(decoy);
    this.invokeSynergyHooks('decoy-spawn', decoy.id);
  }

  private addAmbientEntity(emoji: EmojiEntity, ambientCopyOfEntityId?: string, replenishing = false): MutableFieldEntity | undefined {
    if (replenishing ? !this.hasSingleAmbientSlot() : !this.hasAmbientSpace()) return undefined;
    const side = this.isSpotDifferenceSplit() && !this.modifierRuntime.active('W4Y') ? (this.ambientLayoutRng.int(0, 2) === 0 ? 'LEFT' : 'RIGHT') : undefined;
    const ambient = this.createFieldEntity(emoji, 'AMBIENT', this.variedSize(this.config.spawn.ambientSizePx, this.config.spawn.ambientSizeVariancePx, this.ambientLayoutRng), side, this.ambientLayoutRng);
    ambient.ambientCopyOfEntityId = ambientCopyOfEntityId;
    this.ambientEntities.push(ambient);
    this.registerHitbox(ambient);
    if (this.modifierRuntime.active('W4Y')) {
      const baseQuadrant = (ambient.x >= this.fieldWidth / 2 ? 1 : 0) + (ambient.y >= this.fieldHeight / 2 ? 2 : 0);
      const allowed = [0, 1, 2, 3].filter(quadrant => {
        if (quadrant === baseQuadrant) return false;
        const region = this.testActiveRegion;
        if (!region) return true;
        if (region.axis === 'vertical') return (quadrant % 2) === region.index;
        if (region.axis === 'horizontal') return Math.floor(quadrant / 2) === region.index;
        return quadrant === region.index;
      });
      const mirrorIds: string[] = [];
      for (const quadrant of allowed) {
        const flipX = (quadrant % 2) !== (baseQuadrant % 2);
        const flipY = (quadrant >= 2) !== (baseQuadrant >= 2);
        const mirror: MutableFieldEntity = {
          ...ambient, id: `ambient-${this.nextId++}`,
          x: flipX ? this.fieldWidth - ambient.x : ambient.x,
          y: flipY ? this.fieldHeight - ambient.y : ambient.y,
          normalizedX: flipX ? 1 - ambient.normalizedX : ambient.normalizedX,
          normalizedY: flipY ? 1 - ambient.normalizedY : ambient.normalizedY,
          driftX: flipX ? -ambient.driftX : ambient.driftX,
          driftY: flipY ? -ambient.driftY : ambient.driftY,
          mirrorId: ambient.id,
        };
        mirrorIds.push(mirror.id);
        this.ambientEntities.push(mirror);
        this.registerHitbox(mirror);
      }
      ambient.mirrorIds = mirrorIds;
    } else if (side) {
      const mirror: MutableFieldEntity = {
        ...ambient,
        id: `ambient-${this.nextId++}`,
        x: this.fieldWidth - ambient.x,
        normalizedX: 1 - ambient.normalizedX,
        driftX: -ambient.driftX,
        side: side === 'LEFT' ? 'RIGHT' : 'LEFT',
        mirrorId: ambient.id,
      };
      ambient.mirrorId = mirror.id;
      this.ambientEntities.push(mirror);
      this.registerHitbox(mirror);
    }
    return ambient;
  }

  private allFieldEntities(): MutableFieldEntity[] {
    return [...this.activeTargetEntities(), ...this.ambientEntities];
  }

  private activeTargetEntities(): MutableFieldEntity[] {
    return [this.currentTarget, this.fecundityCopy, ...this.intrudingTargets].filter((entity): entity is MutableFieldEntity => !!entity);
  }

  private assignScannerMechanics(): void {
    const composition = this.modeComposition();
    const mechanics: ScannerMechanicId[] = [
      ...(composition.targetLayer ? ['OddOut' as const] : []),
      ...(composition.scannerLayer ? ['EyeSpy' as const] : []),
    ];
    const targets = this.activeTargetEntities();
    targets.forEach(target => {
      // Every scanner card reflects each active ownership layer. Distributing
      // mechanics between targets would hide OddOut clues from EyeSpy cards.
      target.scannerMechanics = [...mechanics];
    });
  }

  private ensureTentacledOverlays(): void {
    if (!this.tentaclesActive()) return;
    const entities = this.allFieldEntities();
    let missing = Math.min(this.minimumActiveTentacleOverlays(), entities.length) - entities.filter((entity) => entity.tentacled || entity.tentacleTelegraphing).length;
    for (const entity of entities) {
      if (missing <= 0) break;
      const ambientChance = this.config.cthulhu.tentacledAmbientChance;
      const ambientEligible = entity.role !== 'AMBIENT' || this.layoutRng.next() < ambientChance;
      if (!entity.tentacled && !entity.tentacleTelegraphing && (entity.tentacleImmuneUntilMs ?? 0) <= this.simulationTimeMs && ambientEligible) {
        entity.tentacleTelegraphing = true;
        entity.telegraphUntilMs = this.simulationTimeMs + 500;
        entity.tentacledUntilMs = entity.telegraphUntilMs + this.tentacleLifetimeMs;
        missing -= 1;
      }
    }
    // Keep the minimum overlay guarantee even when chance rolls reject every ambient candidate.
    if (missing > 0) for (const entity of entities) {
      if (missing <= 0) break;
      if (!entity.tentacled && !entity.tentacleTelegraphing && (entity.tentacleImmuneUntilMs ?? 0) <= this.simulationTimeMs) {
        entity.tentacleTelegraphing = true; entity.telegraphUntilMs = this.simulationTimeMs + 500;
        entity.tentacledUntilMs = entity.telegraphUntilMs + this.tentacleLifetimeMs; missing -= 1;
      }
    }
  }

  private ensureTentaclePopulation(): void {
    if (!this.tentaclesActive()) return;
    const populationTarget = this.minimumActiveTentacleOverlays() * 3;
    while (this.allFieldEntities().length < populationTarget && this.hasAmbientSpace()) {
      const previous = this.ambientEntities.length;
      this.spawnAmbient();
      if (this.ambientEntities.length === previous) break;
    }
  }

  private variedSize(base: number, variance: number, rng: ISeededRng = this.layoutRng): number {
    return base + rng.int(-variance, variance + 1);
  }

  private growthScale(progress: number): number {
    const normalized = clamp(progress, 0, 1);
    const inversionStacks = this.modifierRuntime.count('INVERSION');
    if (inversionStacks > 0) {
      const maximum = this.maxVisualScale();
      return 1 + Math.pow(1 - normalized, inversionStacks) * (maximum - 1);
    }
    return 1 + normalized * (this.config.spawn.maxEmojiScale - 1);
  }

  private maxVisualScale(): number {
    const stacks = this.modifierRuntime.count('INVERSION');
    // OPEN-QUESTION O-23: The spec omits numeric stack increments; provisionally add one base expansion interval per extra stack.
    return this.config.spawn.maxEmojiScale + Math.max(0, stacks - 1) * (this.config.spawn.maxEmojiScale - 1);
  }

  private prideFlagIntervalMs(stacks: number): number { return this.modifierRuntime.synergyActive('ARCING_BARRAGE') ? 1_000 : Math.max(1_000, 6_000 - stacks * 1_000); }

  private tickPrideFlag(deltaMs: number): void {
    const stacks = this.modifierRuntime.count('HARPOON');
    if (!stacks) return;
    const interval = this.prideFlagIntervalMs(stacks);
    if (!this.prideFlagProjectile && this.nextPrideFlagAtMs === null) this.nextPrideFlagAtMs = this.simulationTimeMs + interval;
    const oddOutActive = this.activeCultIds.includes('HASTUR') || this.hasturBossEncounter;
    if (!this.prideFlagProjectile && this.nextPrideFlagAtMs !== null && this.simulationTimeMs >= this.nextPrideFlagAtMs && this.currentTarget && !oddOutActive && !this.oddOutSharedCategories) {
      this.prideFlagProjectile = this.createPrideFlagProjectile(stacks);
      this.nextPrideFlagAtMs += interval;
    }
    const projectile = this.prideFlagProjectile;
    if (!projectile) return;
    const fromX = projectile.x, fromY = projectile.y;
    projectile.x += projectile.vx * deltaMs / 1_000;
    projectile.y += projectile.vy * deltaMs / 1_000;
    const possibleHits = this.activeTargetEntities();
    for (const target of possibleHits) {
      if (projectile.hitIds.has(target.id) || distanceToSegment(target.x, target.y, fromX, fromY, projectile.x, projectile.y) > (projectile.size + target.size * target.visualScale) / 2) continue;
      projectile.hitIds.add(target.id);
      projectile.hitCount += 1;
      this.exciseTarget(target.id, 1, false, true);
      if (this.modifierRuntime.synergyActive('HARPOON_RIPPLE')) {
        const echoes = this.layoutRng.shuffle(this.activeTargetEntities().filter(entity => possibleHits.includes(entity) && !projectile.hitIds.has(entity.id))).slice(0, this.modifierRuntime.count('ECHO_POP'));
        for (const echo of echoes) this.clickAt(echo.x, echo.y, true);
        if (this.status !== 'ACTIVE') return;
      }
      if (projectile.hitCount >= projectile.hitLimit) { this.prideFlagProjectile = null; return; }
    }
    if (projectile.x < -projectile.size || projectile.y < -projectile.size || projectile.x > this.fieldWidth + projectile.size || projectile.y > this.fieldHeight + projectile.size) {
      this.prideFlagProjectile = null;
    }
  }

  private tickCursorPin(): void {
    const stacks = this.modifierRuntime.count('CURSOR_PIN');
    if (!stacks) return;
    if (this.simulationTimeMs < this.cursorPinLockUntilMs) return;
    if (this.nextCursorPinAtMs === null) this.nextCursorPinAtMs = this.simulationTimeMs + 5_000;
    if (this.simulationTimeMs >= this.nextCursorPinAtMs) {
      this.cursorPinLockUntilMs = this.simulationTimeMs + (400 + Math.max(0, stacks - 1) * 200);
      this.invokeSynergyHooks('cursor-lock');
      this.nextCursorPinAtMs += 5_000;
    }
  }

  private machineLaserIntervalMs(): number {
    return Math.max(1_500, 3_000 - Math.max(0, this.modifierRuntime.count('THE_MACHINE_IS_A_DEADLY_LASER') - 1) * 400);
  }

  private machineLaserX(): number | null {
    if (!this.modifierRuntime.active('THE_MACHINE_IS_A_DEADLY_LASER') || this.simulationTimeMs >= this.machineLaserExpiresAtMs) return null;
    const duration = Math.max(1, this.machineLaserExpiresAtMs - this.machineLaserWarningUntilMs);
    return Math.max(0, Math.min(this.fieldWidth, (this.simulationTimeMs - this.machineLaserWarningUntilMs) / duration * this.fieldWidth));
  }

  private tickMachineLaser(): void {
    const stacks = this.modifierRuntime.count('THE_MACHINE_IS_A_DEADLY_LASER');
    if (!stacks) { this.machineLaserExpiresAtMs = 0; this.lastMachineLaserX = null; return; }
    if (this.simulationTimeMs < this.nextMachineLaserAtMs) return;
    this.machineLaserUpperHalf = !this.machineLaserUpperHalf;
    const persistenceMs = 800 + (stacks - 1) * 300;
    this.machineLaserWarningUntilMs = this.simulationTimeMs + 500;
    this.machineLaserExpiresAtMs = this.machineLaserWarningUntilMs + persistenceMs;
    this.nextMachineLaserAtMs = this.simulationTimeMs + this.machineLaserIntervalMs();
    this.machineLaserContactAtMs = Math.max(this.machineLaserContactAtMs, this.simulationTimeMs);
    this.lastMachineLaserX = this.machineLaserX();
  }

  private checkMachineLaserMouseContact(): void {
    const laserX = this.machineLaserX();
    if (laserX === null || this.simulationTimeMs < this.machineLaserWarningUntilMs) { this.lastMachineLaserX = null; return; }
    const previousX = this.lastMachineLaserX;
    this.lastMachineLaserX = laserX;
    const mouse = this.mousePosition;
    if (!mouse || mouse.y < 0 || mouse.y > this.fieldHeight || this.simulationTimeMs < this.machineLaserContactAtMs) return;
    const minX = previousX === null ? laserX : Math.min(previousX, laserX);
    const maxX = previousX === null ? laserX : Math.max(previousX, laserX);
    if (mouse.x < minX - 10 || mouse.x > maxX + 10 || mouse.y <= this.fieldHeight / 2 !== this.machineLaserUpperHalf) return;
    this.addModifierCorruption(1);
    // One slow fade at a time, never a strobe.
    if (this.simulationTimeMs - this.laserBurnAtMs >= LASER_BURN_MS) this.laserBurnAtMs = this.simulationTimeMs;
    this.machineLaserContactAtMs = this.simulationTimeMs + 350;
    this.lastOutcome = `Laser hit your ${this.touching ? 'finger ring' : 'cursor'} · +1/3 corruption`;
  }

  private tickPopHelper(): void {
    const barrageG = this.modifierRuntime.synergyG('ARCING_BARRAGE');
    const helpers = Math.floor(this.modifierRuntime.value('helperCount')) + barrageG;
    if (helpers <= 0 || this.modifierRuntime.value('autoclickersDisabled') > 0 || this.simulationTimeMs < this.nextPopHelperAtMs) return;
    const interval = Math.max(500, 1_000 - (helpers - 1) * 250 - barrageG * 100);
    this.nextPopHelperAtMs = this.simulationTimeMs + interval;
    const target = barrageG ? this.intrudingTargets.find(entity => !entity.bubble) ?? this.activeTargetEntities().find(entity => entity.bubble) ?? this.currentTarget
      : this.activeTargetEntities().find(entity => entity.bubble) ?? this.currentTarget;
    if (target) this.clickAt(target.x, target.y, true);
  }

  private tickMachineLearning(): void {
    const stacks = this.modifierRuntime.count('MACHINE_LEARNING');
    if (!stacks || this.modifierRuntime.value('autoclickersDisabled') > 0 || this.simulationTimeMs < this.nextMachineLearningAtMs) return;
    const intervalMs = this.machineLearningIntervalMs(stacks);
    this.nextMachineLearningAtMs = this.simulationTimeMs + intervalMs;
    const errorRate = this.humanClickCount ? this.missedClickCount / this.humanClickCount : 0;
    let choosesError = false;
    for (let roll = 0; roll < stacks; roll += 1) if (this.layoutRng.next() < errorRate) choosesError = true;
    if (choosesError) {
      const ledgerLockG = this.modifierRuntime.synergyG('LEDGER_LOCK');
      if (ledgerLockG) {
        this.invokeSynergyHooks('machine-learning-miss');
        this.addModifierCorruption(1);
        this.onLedgerLockProtection?.();
        this.lastOutcome = 'Ledger Lock · Machine Learning miss reduced to 1/3 corruption';
        return;
      }
      const ambient = this.ambientEntities.find(entity => entity.role === 'AMBIENT');
      if (ambient) this.removeAmbient(ambient);
      this.addModifierCorruption(3);
      this.lastOutcome = 'Machine Learning struck an ambient · +1 corruption';
      return;
    }
    const target = this.currentTarget;
    if (target) this.clickAt(target.x, target.y, true);
  }

  private machineLearningIntervalMs(stacks = this.modifierRuntime.count('MACHINE_LEARNING')): number {
    return Math.max(1_000, 9_000 - Math.max(0, stacks - 1) * 1_500);
  }

  private tickLazingChaos(): void {
    const stacks = this.modifierRuntime.count('THE_LAZING_CHAOS');
    if (!stacks) return;
    if (this.simulationTimeMs < this.nextLazingChaosAtMs) return;
    this.nextLazingChaosAtMs = this.simulationTimeMs + this.layoutRng.int(1_500, 3_501);
    const disabled = new Set(this.modifierRuntime.disabledBoonIds());
    const available = this.modifierRuntime.boonIds().filter(id => !disabled.has(id));
    const candidates: string[] = [];
    for (let index = 0; index < Math.min(stacks, available.length); index += 1) {
      const selectedIndex = this.layoutRng.int(0, available.length);
      candidates.push(available.splice(selectedIndex, 1)[0]);
    }
    const chaoticG = this.modifierRuntime.synergyG('CHAOTIC_DECAY');
    for (const id of candidates) this.modifierRuntime.disable(id, chaoticG ? chaoticG * 1_000 : 5_000);
  }

  private updateHelpingBubble(): void {
    if (!this.hoveredTargetId || !this.modifierRuntime.active('HELPING_BUBBLE')) return;
    const stacks = this.modifierRuntime.count('HELPING_BUBBLE');
    const hoverThresholdMs = Math.max(350, 500 - (stacks - 1) * 75);
    if (this.simulationTimeMs - this.hoveredSinceMs >= hoverThresholdMs) {
      this.showHelpingRing(this.hoveredTargetId);
      this.invokeSynergyHooks('helping-hover', this.hoveredTargetId);
    }
  }

  private nextUnlockIntervalMs(): number {
    const fourWay = this.modifierRuntime.baseCount('PLEASE_UNLOCK_RITUAL') >= 2 && this.modifierRuntime.active('W4Y');
    return fourWay ? this.layoutRng.int(2_000, 4_001) : this.layoutRng.int(3_000, 6_001);
  }

  private tickUnlockSlider(force = false): void {
    const stacks = this.modifierRuntime.count('PLEASE_UNLOCK_RITUAL');
    if (!stacks || this.unlockDirection || !force && this.simulationTimeMs < this.nextUnlockAtMs) return;
    const choices: UnlockDirection[] = this.modifierRuntime.baseCount('PLEASE_UNLOCK_RITUAL') >= 2 && this.modifierRuntime.active('W4Y')
      ? ['LEFT', 'RIGHT', 'UP', 'DOWN'] : ['LEFT', 'RIGHT'];
    this.unlockDirection = choices[this.layoutRng.int(0, choices.length)]!;
    this.invokeSynergyHooks('direction-swap');
    this.unlockDragActive = false;
    this.unlockProgress = 0;
    this.unlockDragInvalid = false;
    this.syncChamberClockFreeze();
  }

  private updateCoralLine(): void {
    const stacks = this.modifierRuntime.count('CORAL_CORRALLING') || (this.tentacleCoralRopesActive() ? 1 : 0);
    if (!stacks) { this.coralLine = null; return; }
    if (this.coralLine && this.simulationTimeMs >= this.coralLine.activeUntilMs) this.coralLine = null;
    if (this.simulationTimeMs < this.nextCoralLineAtMs) return;
    const orientations: CoralLineOrientation[] = stacks >= 3 ? ['HORIZONTAL', 'VERTICAL', 'DIAGONAL'] : ['HORIZONTAL', 'VERTICAL'];
    const orientation = orientations[this.layoutRng.int(0, orientations.length)]!;
    if (orientation === 'HORIZONTAL') {
      const y = this.layoutRng.int(12, Math.max(13, this.fieldHeight - 11));
      this.coralLine = { x1: 0, y1: y, x2: this.fieldWidth, y2: y, orientation, warningUntilMs: this.simulationTimeMs + 500, activeUntilMs: this.simulationTimeMs + 1_500 };
    } else if (orientation === 'VERTICAL') {
      const x = this.layoutRng.int(12, Math.max(13, this.fieldWidth - 11));
      this.coralLine = { x1: x, y1: 0, x2: x, y2: this.fieldHeight, orientation, warningUntilMs: this.simulationTimeMs + 500, activeUntilMs: this.simulationTimeMs + 1_500 };
    } else if (this.layoutRng.int(0, 2)) {
      this.coralLine = { x1: 0, y1: 0, x2: this.fieldWidth, y2: this.fieldHeight, orientation, warningUntilMs: this.simulationTimeMs + 500, activeUntilMs: this.simulationTimeMs + 1_500 };
    } else {
      this.coralLine = { x1: this.fieldWidth, y1: 0, x2: 0, y2: this.fieldHeight, orientation, warningUntilMs: this.simulationTimeMs + 500, activeUntilMs: this.simulationTimeMs + 1_500 };
    }
    this.nextCoralLineAtMs = this.simulationTimeMs + Math.max(250, 2_500 / Math.pow(2, stacks - 1));
  }

  private tickCornerTendril(): void {
    const stacks = this.modifierRuntime.count('CORNER_TENDRIL');
    if (!stacks) { this.nextCornerTendrilAtMs = 0; this.cornerTendrilExpiresAtMs = 0; this.cornerTendrilPendingPositions.clear(); return; }
    if (this.cornerTendrilPendingPositions.size && this.simulationTimeMs >= this.cornerTendrilWarningUntilMs) {
      for (const entity of this.allFieldEntities()) {
        const position = this.cornerTendrilPendingPositions.get(entity.id);
        if (!position) continue;
        if (this.modifierRuntime.synergyActive('GIRLY_POP_GALVANIC')) {
          const angle = Math.PI / 2 * this.modifierRuntime.synergyG('GIRLY_POP_GALVANIC');
          const dx = position.x - this.fieldWidth / 2, dy = position.y - this.fieldHeight / 2;
          const half = entity.side === 'LEFT' ? [0, this.fieldWidth / 2] : entity.side === 'RIGHT' ? [this.fieldWidth / 2, this.fieldWidth] : [0, this.fieldWidth];
          const reach = entity.size * entity.visualScale / 2;
          entity.x = bounce(this.fieldWidth / 2 + dx * Math.cos(angle) - dy * Math.sin(angle), half[0]! + reach, half[1]! - reach);
          entity.y = bounce(this.fieldHeight / 2 + dx * Math.sin(angle) + dy * Math.cos(angle), reach, this.fieldHeight - reach);
        } else { entity.x = position.x; entity.y = position.y; }
        entity.normalizedX = entity.x / this.fieldWidth; entity.normalizedY = entity.y / this.fieldHeight;
        this.registerHitbox(entity);
      }
      this.cornerTendrilPendingPositions.clear();
      for (const arrow of this.ambientEntities) {
        const target = this.ambientEntities.find(entity => entity.id === arrow.arrowTargetId) ?? this.activeTargetEntities().find(entity => entity.id === arrow.arrowTargetId);
        if (target) { arrow.arrowTargetX = target.x; arrow.arrowTargetY = target.y; }
      }
      this.cornerTendrilExpiresAtMs = this.simulationTimeMs + 600;
    }
    if (this.nextCornerTendrilAtMs <= 0) this.nextCornerTendrilAtMs = this.simulationTimeMs + 5_000;
    if (this.simulationTimeMs < this.nextCornerTendrilAtMs || this.cornerTendrilPendingPositions.size) return;
    this.cornerTendrilPendingPositions.clear();
    for (const entity of this.allFieldEntities()) {
      if (entity.modifierMarker === 'SPOTOUT_ARROW' || entity.modifierMarker === 'POINTOUT_ARROW') continue;
      const size = entity.size * entity.visualScale;
      const padY = Math.min(size / 2, this.fieldHeight / 2);
      const left = entity.side === 'RIGHT' ? this.fieldWidth / 2 : 0;
      const right = entity.side === 'LEFT' ? this.fieldWidth / 2 : this.fieldWidth;
      const minX = Math.ceil(left + Math.min(size / 2, (right - left) / 2));
      const maxX = Math.floor(right - Math.min(size / 2, (right - left) / 2));
      this.cornerTendrilPendingPositions.set(entity.id, {
        x: this.layoutRng.int(minX, Math.max(minX + 1, maxX + 1)),
        y: this.layoutRng.int(Math.ceil(padY), Math.max(Math.ceil(padY) + 1, Math.floor(this.fieldHeight - padY) + 1)),
      });
    }
    this.cornerTendrilWarningUntilMs = this.simulationTimeMs + 500;
    this.cornerTendrilExpiresAtMs = this.cornerTendrilWarningUntilMs + 600;
    this.nextCornerTendrilAtMs = this.simulationTimeMs + Math.max(750, 5_000 / stacks);
    this.invokeSynergyHooks('corner-sweep');
  }

  private assignDoubleAgentTargets(): void {
    const stacks = this.modifierRuntime.count('DOUBLE_AGENT');
    if (!stacks) return;
    if (this.oddOutSharedCategories) {
      const existingAgents = this.activeTargetEntities().filter(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET').length;
      const remainingAgents = Math.max(0, stacks - existingAgents);
      if (!remainingAgents) return;
      const clusterDecoys = this.ambientEntities.filter(entity => !entity.modifierMarker && !entity.mirrorId
        && matchesOddOutCategories(entity.emoji, this.oddOutSharedCategories!));
      for (const target of this.layoutRng.shuffle(clusterDecoys).slice(0, remainingAgents)) {
        this.ambientEntities = this.ambientEntities.filter(entity => entity.id !== target.id && entity.id !== target.mirrorId);
        target.role = 'TARGET';
        target.modifierMarker = 'DOUBLE_AGENT_TARGET';
        target.size = this.currentTarget?.size ?? target.size;
        target.visualScale = this.growthScale(0);
        this.intrudingTargets.push(target);
        this.onIntruderSpawned?.(target.id, false);
        const foolBoonStacks = this.modifierRuntime.count('FOOL_S_BOON');
        if (foolBoonStacks) this.onTemporaryBoonGranted?.(target.id, foolBoonStacks);
        this.registerHitbox(target);
        this.events.emit('TARGET_SPAWNED', { entityId: target.id, slotId: this.fecundityGroupId, hexcode: target.emoji.hexcode });
      }
      return;
    }
    const marked = this.ambientEntities.filter(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET');
    const available = this.ambientEntities.filter(entity => !entity.modifierMarker && !entity.mirrorId);
    while (marked.length < stacks && available.length) {
      const target = available.splice(this.layoutRng.int(0, available.length), 1)[0]!;
      target.modifierMarker = 'DOUBLE_AGENT_TARGET';
      target.ambientElapsedMs = 0;
      target.ambientLifetimeMs = Math.max(750, Math.min(target.ambientLifetimeMs, this.shrinkDurationMs));
      marked.push(target);
      this.registerHitbox(target);
    }
  }

  private tryHairTriggerConversion(): void {
    const groupStack = this.modifierRuntime.synergyG('HAIR_TRIGGER');
    if (groupStack) {
      // The grace Heavy Hand takes away also comes off every running clock.
      const trimMs = 50 * this.modifierRuntime.count('HEAVY_HAND');
      for (const id of new Set(['target-shrink', ...this.volatileTargetTimerIds.values()])) { const timer = this.timers.getChannel(id); if (timer && timer.remainingMs > 1) timer.remainingMs = Math.max(1, timer.remainingMs - trimMs); }
      for (const agent of this.ambientEntities) if (agent.modifierMarker === 'DOUBLE_AGENT_TARGET') agent.ambientElapsedMs += trimMs;
    }
    if (!groupStack || this.hairTriggerConvertedThisWave >= groupStack) return;
    const timer = this.timers.getChannel('target-shrink');
    const total = timer?.totalDurationMs ?? this.shrinkDurationMs;
    if (timer && total > 0 && timer.remainingMs / total <= .15) return;
    const candidate = this.ambientEntities.find(entity => entity.role === 'AMBIENT' && !entity.modifierMarker);
    if (!candidate) return;
    candidate.modifierMarker = 'DOUBLE_AGENT_TARGET';
    this.registerHitbox(candidate);
    this.hairTriggerConvertedThisWave += 1;
    this.invokeSynergyHooks('agent-spawn', candidate.id);
  }

  private tentaclesActive(): boolean {
    return this.cthulhuTentaclesActive?.() === true || this.modifierRuntime.active('TENT_SO_CRUEL');
  }

  private fecundityActive(): boolean { return this.activeCultIds.includes('LILITH'); }

  private tentSoCruelStacks(): number {
    const stacks = this.modifierRuntime.count('TENT_SO_CRUEL');
    return this.fecundityActive() ? stacks : Math.min(1, stacks);
  }

  private minimumActiveTentacleOverlays(): number {
    return this.config.cthulhu.minimumActiveOverlays + (this.tentSoCruelStacks() >= 2 ? 2 : 0);
  }

  private tentacleCoralRopesActive(): boolean {
    return (this.tentSoCruelStacks() >= 2 && this.fecundityActive()) || this.cult === 'CTHULHU' && (this.bossPhase?.() ?? 0) >= 2 || this.bossRules.phaseOf('CoC') === 2;
  }

  private showHelpingRing(targetId: string): void {
    this.helpingRingUntilMs.set(targetId, this.simulationTimeMs + 1_000 + this.modifierRuntime.value('ringDurationSeconds') * 1_000);
  }

  private isSoulSuppressedOnNextExcise(): boolean {
    if (!this.modifierRuntime.active('SOUL_TITHE_DEBT')) return false;
    const cadence = Math.max(1, 5 + this.modifierRuntime.value('soulSuppressionCadence'));
    const skipped = (this.successfulExcisions + 1) % cadence === 0;
    if (skipped) this.invokeSynergyHooks('soul-skip');
    return skipped;
  }

  /** Fortune of Vault: every payout from one of its parts is banked again, with Black Pharaoh's cut and Cosmic Dividend's interest. */
  private feedFortune(amount: number): void {
    if (!this.modifierRuntime.synergyActive('FORTUNE_OF_VAULT')) return;
    this.soulLedgerReserve += Math.floor((amount + 10 * this.modifierRuntime.count('BLACK_PHARAOH_FAVOR')) * (1 + .1 * this.modifierRuntime.count('COSMIC_DIVIDEND')));
    this.invokeSynergyHooks('soul-award');
  }

  private routeSkippedTitheSouls(amount: number): void {
    if (!this.modifierRuntime.synergyActive('TITHE_LEDGER')) return;
    const groupStack = this.modifierRuntime.synergyG('TITHE_LEDGER');
    this.soulLedgerReserve += amount;
    this.soulTitheSkippedProgress += Math.max(1, amount);
    const cadence = Math.max(1, 3 - groupStack);
    while (this.soulTitheSkippedProgress >= cadence) {
      this.soulTitheSkippedProgress -= cadence;
      this.soulWallet.add(groupStack);
      this.events.emit('SOUL_AWARDED', { amount: groupStack, awardGroupId: 'TITHE_LEDGER' });
    }
  }

  private tryStartKelvinFreeze(): void {
    const stacks = this.modifierRuntime.count('KELVINSECOND');
    const targetTimer = this.timers.getChannel('target-shrink');
    if (!stacks || !targetTimer || this.kelvinFreezeRemainingMs > 0
      || this.simulationTimeMs < this.kelvinCooldownUntilMs || targetTimer.remainingMs > 100) return;
    this.kelvinFreezeRemainingMs = 1_000 + this.modifierRuntime.value('freezeSeconds') * 1_000;
    this.timers.setGlobalFreeze(true);
    for (const target of this.activeTargetEntities()) target.frozen = true;
  }

  private createPrideFlagProjectile(stacks: number) {
    const target = this.currentTarget!;
    const horizontal = this.layoutRng.int(0, 2) === 0;
    const forward = this.layoutRng.int(0, 2) === 0;
    const x = horizontal ? (forward ? -target.size : this.fieldWidth + target.size) : this.layoutRng.int(0, this.fieldWidth + 1);
    const y = horizontal ? this.layoutRng.int(0, this.fieldHeight + 1) : (forward ? -target.size : this.fieldHeight + target.size);
    const endX = horizontal ? (forward ? this.fieldWidth + target.size : -target.size) : this.layoutRng.int(0, this.fieldWidth + 1);
    const endY = horizontal ? this.layoutRng.int(0, this.fieldHeight + 1) : (forward ? this.fieldHeight + target.size : -target.size);
    const dx = endX - x, dy = endY - y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const speed = Math.max(this.fieldWidth, this.fieldHeight) * 1.5;
    return {
      x, y, vx: dx / length * speed, vy: dy / length * speed,
      size: target.size * target.visualScale,
      angle: Math.atan2(dy, dx), hitIds: new Set<string>(), hitCount: 0, hitLimit: Math.max(1, stacks),
    };
  }

  /** Each stack takes one target out of every wave, whatever put it there. A stack with nothing to take
   *  (one target left, or Fecundity's own pair) is refunded and refreshes the shop instead. */
  private resolveUnRecundity(): void {
    if (this.unRecundityHeld || this.cult === 'TEST' || this.status !== 'ACTIVE' || !this.currentTarget) return;
    const owned = this.modifierRuntime.baseCount('UN_RE_CUNDITY');
    const stacks = owned - this.unRecundityRefunded;
    if (this.unRecundityUsed >= stacks) return;
    this.unRecundityHeld = true;
    const minimum = this.cult === 'LILITH' || this.fecundityActive() ? 2 : 1;
    while (this.unRecundityUsed < stacks && this.activeTargetEntities().length > minimum) {
      this.unRecundityUsed += 1;
      const target = this.layoutRng.pick(this.activeTargetEntities());
      for (const arrow of this.ambientEntities.filter(entity => entity.modifierMarker === 'SPOTOUT_ARROW' && entity.arrowTargetId === target.id)) this.removeAmbient(arrow);
      this.dropTarget(target);
    }
    const spare = stacks - this.unRecundityUsed;
    if (spare > 0) {
      this.unRecundityRefunded += spare;
      this.onOneShotBoonResolved?.('UN_RE_CUNDITY', true, spare);
    }
    this.unRecundityHeld = false;
  }

  private randomSplitSide(): SplitSide { return this.layoutRng.int(0, 2) === 0 ? 'LEFT' : 'RIGHT'; }

  private clampXToSide(x: number, size: number, width: number, side?: SplitSide): number {
    const half = width / 2;
    const left = side === 'RIGHT' ? half : 0;
    const right = side === 'LEFT' ? half : width;
    const padding = Math.min(size, right - left) / 2;
    return clamp(x, left + padding, right - padding);
  }

  private createFieldEntity(emoji: EmojiEntity, role: HitboxRole, size: number, side?: SplitSide, rng: ISeededRng = this.layoutRng): MutableFieldEntity {
    const fullSize = size * this.maxVisualScale();
    const paddingX = Math.min(fullSize / 2, (side ? this.fieldWidth / 2 : this.fieldWidth) / 2);
    const paddingY = Math.min(fullSize / 2, this.fieldHeight / 2);
    const half = this.fieldWidth / 2;
    const minX = Math.ceil((side === 'RIGHT' ? half : 0) + paddingX);
    const maxX = Math.floor((side === 'LEFT' ? half : this.fieldWidth) - paddingX);
    let x = rng.int(minX, Math.max(minX + 1, maxX + 1));
    let y = rng.int(Math.ceil(paddingY), Math.max(Math.ceil(paddingY) + 1, Math.floor(this.fieldHeight - paddingY)));
    const recaptcha = this.modifierRuntime.count('RECAPTCHA');
    if (recaptcha) {
      const strength = Math.min(.9, recaptcha * .2);
      const gridX = (Math.round(x / (this.fieldWidth / RITUAL_GRID_COLUMNS) - .5) + .5) * (this.fieldWidth / RITUAL_GRID_COLUMNS);
      const gridY = (Math.round(y / (this.fieldHeight / RITUAL_GRID_ROWS) - .5) + .5) * (this.fieldHeight / RITUAL_GRID_ROWS);
      x = clamp(x + (gridX - x) * strength, minX, Math.max(minX, maxX));
      y = clamp(y + (gridY - y) * strength, paddingY, this.fieldHeight - paddingY);
    }
    const gridAnchorG = this.modifierRuntime.synergyG('GRID_ANCHOR');
    if (gridAnchorG) {
      x = clamp((Math.round(x / (this.fieldWidth / RITUAL_GRID_COLUMNS) - .5) + .5) * (this.fieldWidth / RITUAL_GRID_COLUMNS), minX, Math.max(minX, maxX));
      y = clamp((Math.round(y / (this.fieldHeight / RITUAL_GRID_ROWS) - .5) + .5) * (this.fieldHeight / RITUAL_GRID_ROWS), paddingY, this.fieldHeight - paddingY);
    }
    const grouping = this.modifierRuntime.count('GROUP_MENTALITY');
    if (role === 'TARGET' && grouping && this.currentTarget) {
      const spread = Math.pow(.5, grouping);
      x = clamp(this.currentTarget.x + (x - this.currentTarget.x) * spread, minX, Math.max(minX, maxX));
      y = clamp(this.currentTarget.y + (y - this.currentTarget.y) * spread, paddingY, this.fieldHeight - paddingY);
    }
    if (role === 'TARGET' && gridAnchorG && this.currentTarget) {
      const maxSquares = Math.max(1, 4 - gridAnchorG);
      x = clamp(x, this.currentTarget.x - this.fieldWidth / RITUAL_GRID_COLUMNS * maxSquares, this.currentTarget.x + this.fieldWidth / RITUAL_GRID_COLUMNS * maxSquares);
      y = clamp(y, this.currentTarget.y - this.fieldHeight / RITUAL_GRID_ROWS * maxSquares, this.currentTarget.y + this.fieldHeight / RITUAL_GRID_ROWS * maxSquares);
    }
    const spawnRegion = this.testActiveRegion;
    if (spawnRegion && this.status === 'ACTIVE') {
      if (spawnRegion.axis === 'vertical' || spawnRegion.axis === 'quadrant') {
        const left = spawnRegion.axis === 'vertical' ? spawnRegion.index === 0 : spawnRegion.index % 2 === 0;
        x = clamp(x, left ? paddingX : this.fieldWidth / 2 + paddingX, left ? this.fieldWidth / 2 - paddingX : this.fieldWidth - paddingX);
      }
      if (spawnRegion.axis === 'horizontal' || spawnRegion.axis === 'quadrant') {
        const top = spawnRegion.axis === 'horizontal' ? spawnRegion.index === 0 : spawnRegion.index < 2;
        y = clamp(y, top ? paddingY : this.fieldHeight / 2 + paddingY, top ? this.fieldHeight / 2 - paddingY : this.fieldHeight - paddingY);
      }
    }
    const drift = this.modifierRuntime.count('BUBBLE_DRIFT');
    const driftScope = drift ? .012 * Math.pow(2, drift - 1) : 0;
    const rlyehSlow = Math.pow(.95, this.modifierRuntime.count('R_LYEH_BENEDICTION'));
    const angle = rng.next() * Math.PI * 2;
    const speed = driftScope * rng.next() * rlyehSlow;
    const whisper = this.modifierRuntime.count('WHISPERING_DECOY');
    const faint = role === 'AMBIENT' && whisper > 0 && rng.next() < .2 * whisper;
    const entity: MutableFieldEntity = {
      id: `${role.toLowerCase()}-${this.nextId++}`, emoji, role, x, y, size, visualScale: this.growthScale(0), side,
      normalizedX: x / this.fieldWidth, normalizedY: y / this.fieldHeight,
      ambientElapsedMs: 0,
      driftX: Math.cos(angle) * speed,
      driftY: Math.sin(angle) * speed,
      ...(faint ? { opacity: Math.max(.1, 1 - .1 * whisper) } : {}),
      ambientLifetimeMs: role === 'AMBIENT'
        ? this.ambientLifetimeRng.int(this.config.spawn.ambientLifetimeMinMs, this.config.spawn.ambientLifetimeMaxMs + 1)
        : 0,
    };
    if (gridAnchorG) {
      this.resolveGridAnchorPlacement(entity, gridAnchorG);
      this.invokeSynergyHooks('entity-placement', entity.id);
    }
    return entity;
  }

  private resolveGridAnchorPlacement(entity: MutableFieldEntity, groupStack: number): void {
    const priority = (item: MutableFieldEntity) => item.role === 'TARGET' ? 3
      : item.role === 'DECOY' || ['DOUBLE_AGENT_TARGET', 'IMPOSTER_IMPASTA', 'MIRROR_MIRAGE'].includes(item.modifierMarker ?? '') ? 2 : 1;
    const all = this.allFieldEntities();
    const overlaps = (x: number, y: number, item: MutableFieldEntity, moving: MutableFieldEntity = entity) => Math.hypot(x - item.x, y - item.y) < (moving.size * moving.visualScale + item.size * item.visualScale) * .5;
    const stepX = this.fieldWidth / RITUAL_GRID_COLUMNS, stepY = this.fieldHeight / RITUAL_GRID_ROWS;
    const placeFree = (item: MutableFieldEntity) => {
      const itemPadding = item.size * item.visualScale / 2;
      const itemAnchor = { x: item.x, y: item.y };
      const quadrantX = item.x < this.fieldWidth / 2 ? 'LEFT' : 'RIGHT';
      const quadrantY = item.y < this.fieldHeight / 2 ? 'TOP' : 'BOTTOM';
      const candidates = Array.from({ length: RITUAL_GRID_COLUMNS * RITUAL_GRID_ROWS }, (_, index) => ({ x: (index % RITUAL_GRID_COLUMNS + .5) * stepX, y: (Math.floor(index / RITUAL_GRID_COLUMNS) + .5) * stepY }))
        .filter(point => point.x >= itemPadding && point.x <= this.fieldWidth - itemPadding && point.y >= itemPadding && point.y <= this.fieldHeight - itemPadding)
        .filter(point => !item.side || (item.side === 'LEFT' ? point.x < this.fieldWidth / 2 : point.x >= this.fieldWidth / 2))
        .filter(point => !this.modifierRuntime.active('W4Y') || (point.x < this.fieldWidth / 2 ? 'LEFT' : 'RIGHT') === quadrantX && (point.y < this.fieldHeight / 2 ? 'TOP' : 'BOTTOM') === quadrantY)
        .filter(point => item.role !== 'TARGET' || !this.currentTarget || item.id === this.currentTarget.id || Math.max(Math.abs(point.x - this.currentTarget.x) / stepX, Math.abs(point.y - this.currentTarget.y) / stepY) <= Math.max(1, 4 - groupStack))
        .filter(point => !this.testActiveRegion || (this.testActiveRegion.axis === 'vertical'
          ? (point.x < this.fieldWidth / 2 ? 0 : 1) === this.testActiveRegion.index
          : this.testActiveRegion.axis === 'horizontal'
            ? (point.y < this.fieldHeight / 2 ? 0 : 1) === this.testActiveRegion.index
            : (point.x < this.fieldWidth / 2 ? 0 : 1) + (point.y < this.fieldHeight / 2 ? 0 : 2) === this.testActiveRegion.index))
        .sort((a, b) => Math.hypot(a.x - itemAnchor.x, a.y - itemAnchor.y) - Math.hypot(b.x - itemAnchor.x, b.y - itemAnchor.y));
      const slot = candidates.find(point => !all.some(other => other !== item && overlaps(point.x, point.y, other, item)));
      if (!slot) return false;
      item.x = slot.x; item.y = slot.y;
      item.normalizedX = item.x / this.fieldWidth; item.normalizedY = item.y / this.fieldHeight;
      if (all.includes(item)) this.registerHitbox(item);
      return true;
    };
    const conflicts = all.filter(item => overlaps(entity.x, entity.y, item));
    if (conflicts.length === 0) {
      placeFree(entity);
      return;
    }
    for (const conflict of conflicts) {
      if (priority(entity) > priority(conflict) && placeFree(conflict)) continue;
      if (placeFree(entity)) return;
    }
  }

  private moveDriftingEntity(entity: MutableFieldEntity, deltaMs: number): void {
    if (!entity.driftX && !entity.driftY) return;
    this.invokeSynergyHooks('visual-motion', entity.id);
    this.pullDriftTowardCoral(entity);
    const startedOnCoral = !!this.coralLine && this.isPointOnCoralLine(entity.x, entity.y);
    const seconds = deltaMs / 1_000 * this.bubbleBenedictMotionFactor(entity);
    if (this.modifierRuntime.synergyActive('GIRLY_POP_GALVANIC')) {
      const angle = deltaMs / 1_000 * .8;
      const x = entity.driftX * Math.cos(angle) - entity.driftY * Math.sin(angle);
      entity.driftY = entity.driftX * Math.sin(angle) + entity.driftY * Math.cos(angle);
      entity.driftX = x;
    }
    const padding = entity.size * entity.visualScale / 2;
    entity.x += entity.driftX * this.fieldWidth * seconds;
    entity.y += entity.driftY * this.fieldHeight * seconds;
    const left = (entity.side === 'RIGHT' ? this.fieldWidth / 2 : 0) + padding, right = Math.max(left, (entity.side === 'LEFT' ? this.fieldWidth / 2 : this.fieldWidth) - padding);
    const bottom = Math.max(padding, this.fieldHeight - padding);
    entity.driftX = heading(entity.driftX, entity.x, left, right); entity.driftY = heading(entity.driftY, entity.y, padding, bottom);
    entity.x = bounce(entity.x, left, right); entity.y = bounce(entity.y, padding, bottom);
    entity.normalizedX = entity.x / this.fieldWidth;
    entity.normalizedY = entity.y / this.fieldHeight;
    this.registerHitbox(entity);
    if (!startedOnCoral && this.coralLine && this.isPointOnCoralLine(entity.x, entity.y)) {
      this.invokeSynergyHooks('coral-cross', entity.id);
      this.invokeSynergyHooks('coral-hit', entity.id);
    }
  }

  private pullDriftTowardCoral(entity: MutableFieldEntity): void {
    if (!this.modifierRuntime.synergyActive('TIDE_SNARE') || !this.coralLine || !this.isOnCoralLine(
      (this.coralLine.x1 + this.coralLine.x2) / 2, (this.coralLine.y1 + this.coralLine.y2) / 2)) return;
    if (this.rng.next() >= .02 * Math.max(1, this.modifierRuntime.count('BUBBLE_DRIFT'))) return;
    const { x1, y1, x2, y2 } = this.coralLine;
    const dx = x2 - x1, dy = y2 - y1;
    const denominator = dx * dx + dy * dy || 1;
    const t = clamp(((entity.x - x1) * dx + (entity.y - y1) * dy) / denominator, 0, 1);
    const pullX = x1 + t * dx - entity.x, pullY = y1 + t * dy - entity.y;
    const length = Math.hypot(pullX, pullY) || 1;
    entity.driftX += pullX / length * .01;
    entity.driftY += pullY / length * .01;
  }

  private isPointOnCoralLine(x: number, y: number): boolean {
    const line = this.coralLine;
    if (!line || this.simulationTimeMs < line.warningUntilMs || this.simulationTimeMs >= line.activeUntilMs) return false;
    const dx = line.x2 - line.x1, dy = line.y2 - line.y1;
    const length = Math.hypot(dx, dy) || 1;
    return Math.abs((x - line.x1) * dy - (y - line.y1) * dx) / length <= 5;
  }

  private bubbleBenedictMotionFactor(entity: MutableFieldEntity): number {
    const g = this.modifierRuntime.synergyG('BUBBLE_BENEDICT');
    if (!g) return 1;
    const slow = entity.role === 'AMBIENT' ? Math.min(.95, .5 + .15 * g) : Math.max(.15, .6 - .15 * g);
    return 1 - slow;
  }

  private rollShallowHeartResonance(groupStack: number, layers: number): void {
    if (this.rng.next() < Math.min(1, .05 * (groupStack + layers))) this.restoreHeart();
    const shallowLayers = this.modifierRuntime.count('FROM_THE_SHALLOWS');
    for (let slot = 0; slot < 2 && this.temporaryWhiteHearts < 2; slot += 1) if (this.rng.next() < Math.min(1, .01 * (groupStack + shallowLayers))) {
      this.temporaryWhiteHearts += 1;
      this.hearts = Math.min(this.maximumHearts, this.hearts + 1);
    }
  }

  private applyNeedlePopHeal(): void { this.healThird(this.modifierRuntime.baseCount('SOAP_NEEDLE') >= 3); }

  private bounceDriftingEntities(): void {
    const entities = this.allFieldEntities().filter(entity => entity.role !== 'TARGET' || !this.activeTargetEntities().some(target => target.id !== entity.id && target.x === entity.x && target.y === entity.y));
    for (let left = 0; left < entities.length; left += 1) for (let right = left + 1; right < entities.length; right += 1) {
      const a = entities[left]!, b = entities[right]!;
      if (Math.hypot(a.x - b.x, a.y - b.y) >= (a.size * a.visualScale + b.size * b.visualScale) / 2) continue;
      [a.driftX, b.driftX] = [b.driftX, a.driftX];
      [a.driftY, b.driftY] = [b.driftY, a.driftY];
    }
  }

  private tryMirrorJitter(entity: MutableFieldEntity, force = false): boolean {
    const stacks = this.modifierRuntime.count('MIRROR_JITTER');
    if (!stacks || !force && this.rng.next() >= .2 * stacks) return false;
    const padding = entity.size * this.maxVisualScale() / 2;
    const oldX = entity.x, oldY = entity.y;
    // On a split field it stays in its own half, or the direction clue would lie.
    const left = (entity.side === 'RIGHT' ? this.fieldWidth / 2 : 0) + padding, right = (entity.side === 'LEFT' ? this.fieldWidth / 2 : this.fieldWidth) - padding;
    entity.x = this.layoutRng.int(Math.ceil(left), Math.max(Math.ceil(left) + 1, Math.floor(right)));
    entity.y = this.layoutRng.int(Math.ceil(padding), Math.max(Math.ceil(padding) + 1, Math.floor(this.fieldHeight - padding)));
    if (entity.x === oldX && entity.y === oldY) entity.x = clamp(left + right - oldX, left, Math.max(left, right));
    entity.normalizedX = entity.x / this.fieldWidth;
    entity.normalizedY = entity.y / this.fieldHeight;
    this.registerHitbox(entity);
    if (this.modifierRuntime.synergyActive('MIRROR_SNARE')) this.mirrorSnareTeleported.add(entity.id);
    this.invokeSynergyHooks('jitter-teleport', entity.id);
    this.invokeSynergyHooks('jitter-arrival', entity.id);
    return true;
  }

  /** Whole on the field at the size it is drawn, wherever something put it and however much it has grown. */
  private keepOnField(entity: MutableFieldEntity): void {
    if (entity.modifierMarker === 'SPOTOUT_ARROW' || entity.modifierMarker === 'POINTOUT_ARROW') return;
    const half = entity.size * entity.visualScale * Math.max(1, entity.fx?.bloom ?? 1) / 2, padX = Math.min(half, this.fieldWidth / 2), padY = Math.min(half, this.fieldHeight / 2);
    const x = clamp(entity.x, padX, this.fieldWidth - padX), y = clamp(entity.y, padY, this.fieldHeight - padY);
    if (x !== entity.x) { entity.x = x; entity.normalizedX = x / this.fieldWidth; }
    if (y !== entity.y) { entity.y = y; entity.normalizedY = y / this.fieldHeight; }
  }

  private registerHitbox(entity: MutableFieldEntity): void {
    this.keepOnField(entity);
    const size = this.bossRules.hitboxSize(entity, Math.max(1, entity.size * entity.visualScale * (1 + (entity.bubble || entity.role === 'TARGET' ? this.modifierRuntime.value('hitboxExpansionPercent') : 0))
      + this.modifierRuntime.value('clickRadius')));
    const hitbox: ISpawnHitbox = {
      entityId: entity.id, x: entity.x, y: entity.y,
      width: size, height: size, zIndex: entity.role === 'TARGET' ? this.config.spawn.targetZIndex : this.config.spawn.ambientZIndex,
      role: entity.role, spawnTimestamp: 0,
    };
    this.hitboxes.register(hitbox);
  }

  private addClickAbsorber(entity: MutableFieldEntity, now: number): void {
    const size = entity.size * entity.visualScale;
    this.hitboxes.addAbsorber({
      id: `absorber-${this.absorberSequence++}`, x: entity.x, y: entity.y,
      width: size, height: size, untilMs: now + this.clickGraceMs,
    });
  }

  private exciseTarget(entityId: string, soulsAlreadyAwarded = 1, suppressSoul = false, forceSoul = false): void {
    const isPrimary = this.currentTarget?.id === entityId;
    const isCopy = this.fecundityCopy?.id === entityId;
    const isIntruding = this.intrudingTargets.some(entity => entity.id === entityId);
    if (!isPrimary && !isCopy && !isIntruding) return;
    this.events.emit('TARGET_EXCISED', { entityId });
    const cleared = this.activeTargetEntities().find(entity => entity.id === entityId); if (cleared) this.scorch(cleared);
    this.holdElapsedMs.delete(entityId);
    if (this.heldTargetId === entityId) { this.heldTargetId = null; this.heldEchoTargetIds = []; }
    this.invokeSynergyHooks('target-clear', entityId);
    this.invokeSynergyHooks('clean-clear', entityId);
    this.triggerRumpelBargain(entityId, this.activeTargetEntities().length);
    const thespianStacks = this.modifierRuntime.count('THESPIAN_S_GRACE');
    if (thespianStacks && this.rng.next() < .25 * thespianStacks) this.onScannerRefresh?.();
    for (const arrow of this.ambientEntities.filter(entity => entity.modifierMarker === 'SPOTOUT_ARROW' && entity.arrowTargetId === entityId)) {
      this.removeAmbient(arrow);
    }
    this.onIntruderResolved?.(entityId);
    this.onTargetExcised?.(entityId);
    const clearedEntity = this.activeTargetEntities().find(entity => entity.id === entityId);
    if (clearedEntity) this.addClickAbsorber(clearedEntity, this.simulationTimeMs);
    const girlyPopActive = this.activeCultIds.includes('CTHULHU');
    suppressSoul ||= this.sinRules.noSouls;
    this.successfulExcisions += 1;
    if ((!girlyPopActive || forceSoul) && !suppressSoul) {
      this.soulWallet.add(this.bossRules.payout(soulsAlreadyAwarded));
      this.events.emit('SOUL_AWARDED', { amount: soulsAlreadyAwarded, awardGroupId: this.fecundityGroupId });
      if (this.activeCultIds.includes('LILITH')) {
        const awardGroupId = this.modifierRuntime.baseCount('VOLATILE_DECK') > 0 ? entityId : this.fecundityGroupId;
        this.mechanics.find((mechanic) => mechanic.cult === 'LILITH')?.recordSoulAward(awardGroupId, soulsAlreadyAwarded);
      }
    }
    const titheCadence = Math.max(1, 6 + this.modifierRuntime.value('excisionCadence'));
    if (this.modifierRuntime.active('SOUL_TITHE') && this.sinRules.bonusPay && this.successfulExcisions % titheCadence === 0) {
      this.soulWallet.add(1);
      this.events.emit('SOUL_AWARDED', { amount: 1, awardGroupId: this.fecundityGroupId });
      this.feedFortune(1);
    }
    if (this.modifierRuntime.active('SOUL_LEDGER') && this.sinRules.bonusPay) {
      this.soulLedgerProgress += 1;
      if (this.soulLedgerProgress >= 5) {
        this.soulLedgerProgress -= 5;
        this.soulLedgerReserve += this.modifierRuntime.value('reserveSouls');
        if (this.modifierRuntime.synergyActive('TITHE_LEDGER')) {
          this.successfulExcisions += 1;
          this.invokeSynergyHooks('soul-bank');
        }
      }
    }
    this.hitboxes.unregister(entityId);
    this.lastOutcome = suppressSoul || !soulsAlreadyAwarded ? 'Target cleared · no Soul' : `+${soulsAlreadyAwarded} Soul${soulsAlreadyAwarded === 1 ? '' : 's'}`;
    if (isPrimary) this.currentTarget = null;
    if (isCopy) this.fecundityCopy = null;
    if (isIntruding) this.intrudingTargets = this.intrudingTargets.filter(entity => entity.id !== entityId);
    this.bossRules.targetCleared(clearedEntity, this.automaticClick);
    if (this.eventRules.waveSettled && !this.volatileTargetTimerIds.size) {
      for (const target of this.activeTargetEntities()) { this.onIntruderResolved?.(target.id); this.hitboxes.unregister(target.id); this.holdElapsedMs.delete(target.id); }
      this.currentTarget = null; this.fecundityCopy = null; this.intrudingTargets = [];
    }
    this.eventRules.cleared(clearedEntity, !this.activeTargetEntities().length);
    this.sinRules.cleared(clearedEntity);
    if (this.status !== 'ACTIVE') return;
    const volatileTimerId = this.volatileTargetTimerIds.get(entityId);
    if (volatileTimerId) {
      this.timers.unregisterChannel(volatileTimerId);
      this.volatileTargetTimerIds.delete(entityId);
      if (!this.currentTarget) {
        this.currentTarget = this.fecundityCopy ?? this.intrudingTargets.shift() ?? null;
        if (this.currentTarget === this.fecundityCopy) this.fecundityCopy = null;
      }
      this.spawnVolatileReplacementTarget();
      this.notify();
      return;
    }
    if (this.activeTargetEntities().length) {
      // A surviving target inherits the active scanner slot and the shared timer.
      if (!this.currentTarget) {
        this.currentTarget = this.fecundityCopy ?? this.intrudingTargets.shift() ?? null;
        if (this.currentTarget === this.fecundityCopy) this.fecundityCopy = null;
      }
      const timer = this.timers.getChannel('target-shrink');
      const twinBonus = (isPrimary || isCopy) ? this.modifierRuntime.value('twinExpirySeconds') * 1000 : 0;
      if (timer && twinBonus > 0) { timer.remainingMs += twinBonus; timer.totalDurationMs += twinBonus; }
      this.notify();
      return;
    }
    this.timers.unregisterChannel('target-shrink');
    this.spawnTarget();
  }

  private expireTarget(entityId: string): void {
    for (const target of this.activeTargetEntities()) this.holdElapsedMs.delete(target.id);
    this.heldTargetId = null;
    this.heldEchoTargetIds = [];
    if (!this.currentTarget || this.status !== 'ACTIVE') return;
    if (this.fecundityGroupId !== entityId) return;
    const escaped = this.activeTargetEntities().length, flippedEscape = this.bossRules.waveExpired(this.activeTargetEntities());
    this.humanClickCount += 1;
    this.missedClickCount += 1;
    const foolBlightStacks = this.modifierRuntime.count('FOOL_S_BLIGHT');
    const missedIntruder = this.intrudingTargets.length > 0;
    if (foolBlightStacks) this.onPermanentBlightGenerated?.(foolBlightStacks);
    this.triggerRumpelBargain(entityId, this.activeTargetEntities().length);
    this.events.emit('TARGET_EXPIRED', { entityId });
    this.invokeSynergyHooks('target-expire', entityId);
    this.invokeSynergyHooks('target-missed', entityId);
    const lingeringStacks = this.modifierRuntime.count('LINGERING_CURSE');
    if (lingeringStacks && this.activeTargetEntities().length && this.rng.next() < .25 * lingeringStacks) this.onTemporaryBlightsConverted?.(this.activeTargetEntities().length);
    for (const target of this.activeTargetEntities()) this.onIntruderResolved?.(target.id);
    const revoked = this.mechanics.reduce((sum, mechanic) => sum + mechanic.targetExpired(this.fecundityGroupId), 0);
    if (revoked > 0) {
      this.soulWallet.spend(revoked);
      this.events.emit('SOUL_REVOKED', { amount: revoked, awardGroupId: this.fecundityGroupId });
    }
    for (const target of this.activeTargetEntities()) this.hitboxes.unregister(target.id);
    this.currentTarget = null;
    this.fecundityCopy = null;
    this.intrudingTargets = [];
    if (!flippedEscape) { this.lastOutcome = 'Target escaped'; this.loseHeart('EXPIRED'); if (this.status === 'ACTIVE') this.sinRules.expired(escaped); }
    if (this.status === 'ACTIVE') {
      this.spawnTarget();
      if (this.mirageNextRoundIntruders > 0) {
        const pending = this.mirageNextRoundIntruders;
        this.mirageNextRoundIntruders = 0;
        this.spawnIntruderCopies(pending);
      }
      const intrusionG = this.modifierRuntime.synergyG('AMBIENCE_INTRUSION');
      if (missedIntruder && intrusionG) {
        for (let count = 0; count < intrusionG; count += 1) this.spawnAmbient();
        this.spawnIntruderCopies(1);
        this.invokeSynergyHooks('intruder-miss');
      }
    }
  }

  private removeAmbient(entity: MutableFieldEntity): void {
    const rootId = entity.mirrorId ?? entity.id;
    const root = this.ambientEntities.find(candidate => candidate.id === rootId);
    const removedIds = new Set([rootId, entity.id, ...(root?.mirrorIds ?? []), ...this.ambientEntities.filter(candidate => candidate.mirrorId === rootId).map(candidate => candidate.id)]);
    for (const id of removedIds) { this.hitboxes.unregister(id); this.eyeMarkerTargets.delete(id); }
    this.ambientEntities = this.ambientEntities.filter(candidate => !removedIds.has(candidate.id));
    this.lastOutcome = 'Ambient spirit clicked';
  }

  private triggerTentacle(entity: MutableFieldEntity): void {
    entity.tentacled = false;
    entity.tentacleImmuneUntilMs = this.simulationTimeMs + this.tentacleCooldownMs();
    this.applyHeartTentacle();
    this.lastOutcome = 'A tentacle grabbed a Heart';
  }

  private applyHeartTentacle(): void {
    if (this.heartTentacled) this.loseHeartDirect();
    else this.heartTentacled = true;
  }

  private tentacleCooldownMs(): number {
    const base = Math.max(0, this.config.cthulhu.overlayCooldownMs + this.modifierRuntime.value('invulnerabilitySeconds') * 1000);
    return Math.round(base / (this.tentSoCruelStacks() >= 2 ? 1.2 : 1) * Math.pow(.8, this.modifierRuntime.count('ABYSSAL_SWARM')));
  }
  private get tentacleLifetimeMs(): number { return Math.round(this.config.cthulhu.overlayLifetimeMs * (1 + .25 * this.modifierRuntime.count('ABYSSAL_SWARM'))); }

  private shallowTargets(targets: MutableFieldEntity[]): void {
    const stacks = this.modifierRuntime.count('FROM_THE_SHALLOWS');
    if (!stacks || this.shallowedThisSpawn >= stacks || !this.activeCultIds.includes('CTHULHU') || this.rng.next() >= .25 * stacks) return;
    const target = targets[0];
    if (!target) return;
    const extraHits = Math.max(0, this.modifierRuntime.count('DOUBLE_BUBBLE') + this.modifierRuntime.count('POPIT_GIRL') - 1);
    this.mechanics.find(effect => effect.cult === 'CTHULHU')?.primeTargetForShallows?.(target.id, extraHits);
    target.bubble = true;
    target.bubbleOpacity = .15;
    this.shallowSoulBonus.set(target.id, 2 + extraHits);
    this.invokeSynergyHooks('bubble-shallowed', target.id);
    this.shallowedThisSpawn += 1;
  }

  private arrangeFourWayTargets(main: MutableFieldEntity): void {
    const region = this.testActiveRegion;
    if (region) {
      const existing = this.activeTargetEntities();
      while (existing.length < 3) {
        const echo = this.createFieldEntity(main.emoji, 'TARGET', main.size);
        this.intrudingTargets.push(echo);
        this.onIntruderSpawned?.(echo.id, false);
        existing.push(echo);
      }
      for (const entity of existing.slice(0, 3)) {
        const pad = entity.size / 2;
        const minX = region.axis === 'vertical' ? (region.index === 0 ? pad : this.fieldWidth / 2 + pad) : region.axis === 'quadrant' && region.index % 2 === 1 ? this.fieldWidth / 2 + pad : pad;
        const maxX = region.axis === 'vertical' ? (region.index === 0 ? this.fieldWidth / 2 - pad : this.fieldWidth - pad) : region.axis === 'quadrant' && region.index % 2 === 1 ? this.fieldWidth - pad : region.axis === 'quadrant' ? this.fieldWidth / 2 - pad : this.fieldWidth - pad;
        const minY = region.axis === 'horizontal' ? (region.index === 0 ? pad : this.fieldHeight / 2 + pad) : region.axis === 'quadrant' && region.index >= 2 ? this.fieldHeight / 2 + pad : pad;
        const maxY = region.axis === 'horizontal' ? (region.index === 0 ? this.fieldHeight / 2 - pad : this.fieldHeight - pad) : region.axis === 'quadrant' && region.index >= 2 ? this.fieldHeight - pad : region.axis === 'quadrant' ? this.fieldHeight / 2 - pad : this.fieldHeight - pad;
        entity.x = this.layoutRng.int(Math.ceil(minX), Math.max(Math.ceil(minX) + 1, Math.floor(maxX)));
        entity.y = this.layoutRng.int(Math.ceil(minY), Math.max(Math.ceil(minY) + 1, Math.floor(maxY)));
        entity.normalizedX = entity.x / this.fieldWidth;
        entity.normalizedY = entity.y / this.fieldHeight;
        this.registerHitbox(entity);
      }
      return;
    }
    const mainQuadrant = (main.x >= this.fieldWidth / 2 ? 1 : 0) + (main.y >= this.fieldHeight / 2 ? 2 : 0);
    const quadrants = [0, 1, 2, 3];
    const otherQuadrants = quadrants.filter(value => value !== mainQuadrant);
    const excluded = otherQuadrants.splice(this.layoutRng.int(0, otherQuadrants.length), 1)[0]!;
    const placements = [mainQuadrant, ...otherQuadrants.filter(value => value !== excluded).slice(0, 2)];
    // W4Y makes three spatially distinct target segments; the fourth segment
    // remains the deliberate gap. Reposition existing copies, then add missing echoes.
    const existing = this.activeTargetEntities();
    while (existing.length < 3) {
      const echo = this.createFieldEntity(main.emoji, 'TARGET', main.size);
      this.intrudingTargets.push(echo);
      this.onIntruderSpawned?.(echo.id, false);
      existing.push(echo);
    }
    existing.slice(0, 3).forEach((entity, index) => {
      const quadrant = placements[index] ?? otherQuadrants[index % otherQuadrants.length]!;
      const flipX = (quadrant % 2) !== (mainQuadrant % 2);
      const flipY = (quadrant >= 2) !== (mainQuadrant >= 2);
      entity.x = flipX ? this.fieldWidth - main.x : main.x;
      entity.y = flipY ? this.fieldHeight - main.y : main.y;
      entity.side = quadrant % 2 === 0 ? 'LEFT' : 'RIGHT';
      entity.normalizedX = entity.x / this.fieldWidth;
      entity.normalizedY = entity.y / this.fieldHeight;
      this.registerHitbox(entity);
    });
  }

  private pulseWarnings(initial: boolean): void {
    const entities = this.allFieldEntities().filter(entity => !entity.modifierMarker);
    const count = initial ? entities.length : Math.min(entities.length, this.modifierRuntime.count('EARLY_WARNING_RING'));
    for (const entity of this.layoutRng.shuffle(entities).slice(0, count)) this.warningPulseIds.set(entity.id, { color: entity.role === 'TARGET' ? 'yellow' : 'blue', until: this.simulationTimeMs + 500 });
    this.invokeSynergyHooks('warning-pulse');
    this.nextWarningPulseAtMs = this.simulationTimeMs + Math.max(500, 3_000 - this.modifierRuntime.count('EARLY_WARNING_RING') * 1_000);
  }
  private tickWarningPulses(): void {
    for (const [id, pulse] of this.warningPulseIds) if (pulse.until <= this.simulationTimeMs) this.warningPulseIds.delete(id);
    if (this.modifierRuntime.active('EARLY_WARNING_RING') && this.simulationTimeMs >= this.nextWarningPulseAtMs) this.pulseWarnings(false);
  }
  private tickLeakingLife(deltaMs: number): void {
    const stacks = this.modifierRuntime.count('LEAKING_LIFE');
    if (!stacks) return;
    this.leakingLifeRemainingMs -= deltaMs;
    const cadence = Math.max(1_000, 5_000 - stacks * 1_000);
    while (this.leakingLifeRemainingMs <= 0 && this.status === 'ACTIVE') {
      this.leakingLifeRemainingMs += cadence;
      this.leakingLifeCount += 1;
      if (this.leakingLifeCount > Math.max(1, 8 - stacks)) {
        this.leakingLifeCount = 0;
        this.leakingLifeHeart = this.layoutRng.int(0, Math.max(1, this.hearts));
        this.loseHeartDirect();
      }
    }
  }

  private initializeTestRegion(): void {
    const ownedStacks = this.modifierRuntime.baseCount('TEST');
    const effectStacks = this.modifierRuntime.count('TEST');
    if (!ownedStacks) { this.testActiveRegion = null; this.nextTestRegionSwitchAtMs = 0; return; }
    const axis = ownedStacks >= 3 ? 'quadrant' : this.modifierRuntime.active('W4Y') ? 'horizontal' : 'vertical';
    this.testActiveRegion = { axis, index: this.layoutRng.int(0, axis === 'quadrant' ? 4 : 2) };
    this.nextTestRegionSwitchAtMs = this.simulationTimeMs + Math.max(1, effectStacks) * 1_000;
    this.invokeSynergyHooks('region-change');
  }
  private tickTestRegion(): void {
    const initialRegion = this.testActiveRegion;
    if (!initialRegion) return;
    const stacks = this.modifierRuntime.count('TEST');
    if (!this.modifierRuntime.baseCount('TEST')) { this.testActiveRegion = null; return; }
    while (this.simulationTimeMs >= this.nextTestRegionSwitchAtMs) {
      const current = this.testActiveRegion!;
      this.testActiveRegion = { axis: current.axis, index: current.axis === 'quadrant' ? this.layoutRng.int(0, 4) : (current.index + 1) % 2 };
      this.invokeSynergyHooks('region-change');
      this.nextTestRegionSwitchAtMs += Math.max(1, stacks) * 1_000;
    }
  }

  private nextAmbientSpawnDelay(): number {
    return this.layoutRng.int(this.config.spawn.ambientSpawnMinMs, this.config.spawn.ambientSpawnMaxMs + 1);
  }

  private get coralReachPx(): number { return Math.max(3, 12 - 3 * this.modifierRuntime.count('TIDAL_WARD')); }
  /** Three Blindspots override the Boons that would otherwise hold the picture steady. */
  private scannerFlicker(): RoundSnapshot['scannerFlicker'] {
    const stacks = this.modifierRuntime.count('STATIC_FLICKER');
    if (!stacks || this.modifierRuntime.baseCount('BLINDSPOT') < 3 && (this.modifierRuntime.active('TRUE_SIGHT_MATRIX') || this.modifierRuntime.active('CRISP_TELEMETRY') || this.modifierRuntime.synergyActive('OMNISCIENT_SIGHTLINE'))) return null;
    const { periodMs, perStackMs, minimumPeriodMs, blankMs } = this.config.staticFlicker;
    const period = Math.max(minimumPeriodMs, periodMs - stacks * perStackMs) + this.courtCrierMs, at = this.simulationTimeMs % period;
    return { blank: at >= period - blankMs, periodMs: period, nextInMs: at >= period - blankMs ? period * 2 - blankMs - at : period - blankMs - at };
  }
  private scannerCategoryFlashMode(): boolean {
    return this.activeCultIds.includes('HASTUR') || this.activeCultIds.includes('NYARLATHOTEP')
      || ['BLINDSPOT', 'CHROMATIC_BLINDNESS', 'SUB_TAG_SCRAMBLE', 'BLIND_HORIZON',
      'SCRAMBLED_FREQUENCIES', 'COMPLETE_ECLIPSE', 'DIRECTIONAL_INDICATION', 'STATIC_FLICKER']
        .some(id => this.modifierRuntime.active(id));
  }

  private loseHeart(reason: 'MISCLICK' | 'EXPIRED'): void {
    if (reason === 'MISCLICK' ? this.eventRules.forgivesClick() : this.eventRules.forgivesEscape()) return;
    if (reason === 'MISCLICK') this.sinRules.wrongClick();
    if (reason === 'MISCLICK' && this.modifierRuntime.synergyActive('ANCHORED_SANCTUARY') && this.modifierRuntime.active('SOAP_NEEDLE')) {
      this.restoreHeart();
      this.lastOutcome = 'Soap Needle restored a Heart';
      return;
    }
    const machineLearningStacks = this.modifierRuntime.count('HUMAN_MACHINE_LEARNING');
    if (reason === 'MISCLICK' && machineLearningStacks && this.simulationTimeMs >= this.humanMachineLearningCooldownUntilMs && this.rng.next() < .5) {
      this.humanMachineLearningCooldownUntilMs = this.simulationTimeMs + Math.max(500, 4_000 - machineLearningStacks * 1_000);
      this.lastOutcome = 'Human Machine Learning prevented Heart loss';
      return;
    }
    const anchorStacks = this.modifierRuntime.baseCount('LUCID_ANCHOR');
    if (reason === 'MISCLICK' && anchorStacks > 0 && anchorStacks < 3) {
      const corruption = anchorStacks === 1 ? 2 : 1;
      this.addModifierCorruption(corruption);
      this.lastOutcome = `Landed on its feet · +${corruption}/3 corruption`;
      return;
    }
    const eyeEsp = this.mechanics.find((mechanic) => mechanic.cult === 'NYARLATHOTEP');
    if (eyeEsp && reason === 'MISCLICK') {
      this.soulLedgerProgress = 0;
      let corruption = eyeEsp.failure(this.bossRules.revealsClue() && !this.sinRules.hidesReveal);
      if (!corruption.losesHeart && this.sinRules.audits()) corruption = eyeEsp.failure(false);
      if (this.eventRules.revealsTwice && !corruption.losesHeart) eyeEsp.revealClue();
      this.bossRules.corrupted();
      this.events.emit('CORRUPTION_ADDED', { amount: 1 / 3, total: corruption.corruption });
      if (corruption.losesHeart) this.loseHeartDirect();
      this.lastOutcome = corruption.losesHeart ? 'Corruption consumed a Heart' : `Corruption ${(corruption.corruption * 3).toFixed(0)}/3 · clue revealed`;
      return;
    }
    this.lastOutcome = reason === 'MISCLICK' ? '-1 Heart · wrong spirit' : '-1 Heart · target escaped';
    this.loseHeartDirect();
  }

  private loseHeartDirect(): void {
    if (this.vesselWardStabilizeMs > 0 || this.eventRules.blocksHeartLoss()) return;
    if (this.blueHeartShields > 0) {
      this.blueHeartShields -= 1;
      this.lastOutcome = 'Blue Heart shield absorbed the hit';
      this.invokeSynergyHooks('shield-pop');
      this.notify();
      return;
    }
    if (this.hearts <= 1 && this.modifierRuntime.value('heartLossPrevention') > 0 && !this.vesselWardState.spent) {
      this.vesselWardState.spent = true;
      this.hearts = Math.min(this.maximumHearts, Math.max(1, this.hearts));
      if (this.modifierRuntime.synergyActive('ANCHORED_SANCTUARY')) this.hearts = this.maximumHearts;
      this.heartTentacled = false;
      this.modifierCorruptionThirds = 0;
      this.mechanics.find(mechanic => mechanic.cult === 'NYARLATHOTEP')?.resetCorruption();
      this.vesselWardStabilizeMs = 1_000;
      this.lastOutcome = 'Vessel Ward prevented a full loss · charge spent for this run';
      this.events.emit('HEART_RESTORED', { remaining: this.hearts, amount: 1 });
      this.notify();
      return;
    }
    this.heartTentacled = false;
    this.soulLedgerProgress = 0;
    if (this.modifierRuntime.active('EYED_SPIRAL')) this.modifierCorruptionThirds = 0;
    this.mechanics.find((mechanic) => mechanic.cult === 'NYARLATHOTEP')?.resetCorruption();
    const wasBelowHalf = this.hearts * 2 < this.maximumHearts;
    this.hearts = Math.max(0, this.hearts - 1);
    this.sinRules.heartLost();
    if (this.temporaryWhiteHearts > 0 && this.hearts <= this.permanentMaximumHearts + this.temporaryWhiteHearts - 1) this.temporaryWhiteHearts -= 1;
    const isBelowHalf = this.hearts * 2 < this.maximumHearts;
    const homeWardStacks = this.modifierRuntime.count('HOME_WARD');
    const triggersHomeWard = isBelowHalf && !wasBelowHalf && homeWardStacks > 0 && this.homeWardTriggersUsed < homeWardStacks;
    if (isBelowHalf) this.homeWardBelowHalf = true;
    if (triggersHomeWard) this.homeWardTriggersUsed += 1;
    this.events.emit('HEART_LOST', { remaining: this.hearts, amount: 1 });
    const extraLoss = this.hearts > 0 && !this.payingExtraDamage && !this.eventRules.oneHeartOnly ? this.bossRules.heartLost() + Number(this.modifierRuntime.baseCount('FEVERED_WHISPERS') >= 3) : 0;
    if (triggersHomeWard) {
      for (let healed = 0; healed < homeWardStacks; healed += 1) {
        if (!this.restoreHeart()) break;
      }
    }
    const transfusion = this.modifierRuntime.count('TRANSFUSION_PACT');
    if (transfusion) {
      const souls = 2 * transfusion;
      this.soulWallet.add(souls);
      this.events.emit('SOUL_AWARDED', { amount: souls, awardGroupId: 'TRANSFUSION_PACT' });
      this.feedFortune(souls);
    }
    if (this.hearts === 0) { if (this.bossRules.has('rule-flip')) { this.flippedEnding = true; this.finishRound(); } else this.finishBadEnd(); }
    else if (extraLoss) { this.payingExtraDamage = true; for (let extra = 0; extra < extraLoss && this.status === 'ACTIVE'; extra += 1) this.loseHeartDirect(); this.payingExtraDamage = false; }
  }

  private finishRound(): void {
    if (this.status !== 'ACTIVE') return;
    this.invokeSynergyHooks('round-end');
    this.settling = true; this.eventRules.finish(); this.settling = false;
    if (!this.sinRules.endPay) this.soulLedgerReserve = 0;
    this.onTemporaryBlightSynergiesExpire?.();
    if (this.soulLedgerReserve > 0) {
      this.soulWallet.add(this.soulLedgerReserve);
      this.events.emit('SOUL_AWARDED', { amount: this.soulLedgerReserve, awardGroupId: 'SOUL_LEDGER' });
      this.soulLedgerReserve = 0;
    }
    const homeWard = this.modifierRuntime.count('HOME_WARD');
    if (homeWard && this.sinRules.endPay) {
      if (!this.homeWardBelowHalf) {
        const souls = homeWard * 50;
        this.soulWallet.add(souls);
        this.events.emit('SOUL_AWARDED', { amount: souls, awardGroupId: 'HOME_WARD' });
      }
    }
    const blackPharaoh = this.modifierRuntime.count('BLACK_PHARAOH_FAVOR');
    const cosmicDividend = this.modifierRuntime.count('COSMIC_DIVIDEND');
    const volatileMultiplier = Math.max(1, this.modifierRuntime.baseCount('VOLATILE_DECK'));
    const vault = this.modifierRuntime.baseCount('VAULT_LOCK');
    const endSouls = 10 * blackPharaoh + Math.floor(this.souls * .1 * cosmicDividend) + (vault === 1 ? 25 * volatileMultiplier : 0);
    if (endSouls && this.sinRules.endPay) {
      this.soulWallet.add(endSouls);
      this.events.emit('SOUL_AWARDED', { amount: endSouls, awardGroupId: 'ROUND_END_BOONS' });
    }
    this.status = 'COMPLETE';
    this.clearEntitiesAndTimers();
    this.lastOutcome = 'Ritual stabilized';
    this.events.emit('ROUND_ENDED', { round: this.roundNumber });
    this.onEnding?.('ROUND_ENDING');
    this.notify();
  }

  private finishBadEnd(): void {
    if (this.status !== 'ACTIVE') return;
    this.status = 'BAD_END';
    this.clearEntitiesAndTimers();
    this.lastOutcome = 'Ritual collapsed';
    this.events.emit('ENDING_TRIGGERED', { ending: `BAD_END_${this.cult}` });
    this.onEnding?.('BAD_END');
    this.notify();
  }

  private clearEntitiesAndTimers(): void {
    for (const target of this.activeTargetEntities()) this.hitboxes.unregister(target.id);
    for (const entity of this.ambientEntities) this.hitboxes.unregister(entity.id);
    this.currentTarget = null;
    this.fecundityCopy = null;
    this.intrudingTargets = [];
    this.ambientEntities = [];
    this.eyeMarkerTargets.clear();
    this.intrudingSpawnRemainingMs = 0;
    this.oddOutSpawnRemainingMs = 0;
    this.doubleAgentSpawnRemainingMs = 0;
    this.timers.unregisterChannel('round');
    this.timers.unregisterChannel('target-shrink');
    for (const channelId of this.volatileTargetTimerIds.values()) this.timers.unregisterChannel(channelId);
    this.volatileTargetTimerIds.clear();
  }

  private drawEmoji(): EmojiEntity {
    if (this.deck.length === 0) this.deck = this.deckRng.shuffle(this.catalog);
    return this.deck.pop() as EmojiEntity;
  }

  private distinctCultCopyMode(): boolean {
    return this.activeCultIds.some(cult => cult === 'HASTUR' || cult === 'TECH' || cult === 'NYARLATHOTEP');
  }

  private drawModeCopyEmoji(excluded: readonly EmojiEntity[]): EmojiEntity {
    if (this.activeCultIds.includes('HASTUR') && this.oddOutSharedCategories) {
      const { main, sub, color } = this.oddOutSharedCategories;
      const outlierCopies = this.layoutRng.shuffle(this.catalog.filter(candidate =>
        !excluded.some(existing => existing.hexcode === candidate.hexcode)
        && !candidate.primaryCategories.includes(main)
        && !candidate.subCategories.includes(sub)
        && !candidate.colorCategories.includes(color)));
      if (outlierCopies.length) return outlierCopies[0]!;
    }
    return this.drawDistinctEmoji(excluded);
  }

  private drawDistinctEmoji(excluded: readonly EmojiEntity[]): EmojiEntity {
    const skipped: EmojiEntity[] = [];
    const isDistinct = (candidate: EmojiEntity) => excluded.every(existing => candidate.hexcode !== existing.hexcode
      && !candidate.primaryCategories.some(value => existing.primaryCategories.includes(value))
      && !candidate.subCategories.some(value => existing.subCategories.includes(value))
      && !candidate.colorCategories.some(value => existing.colorCategories.includes(value)));
    for (let attempt = 0; attempt < this.catalog.length; attempt += 1) {
      const candidate = this.drawEmoji();
      if (isDistinct(candidate)) { this.deck.push(...skipped); return candidate; }
      skipped.push(candidate);
    }
    this.deck.push(...skipped);
    return this.catalog.find(candidate => excluded.every(existing => candidate.hexcode !== existing.hexcode)) ?? this.drawEmoji();
  }

  private invokeSynergyHooks(hook: string, entityId?: string): void {
    this.modifierRuntime.executeComboHooks(hook, combo => {
      const { id, g } = combo;
      if (id === 'OMNISCIENT_SIGHTLINE' && hook === 'tick') {
        // Once a second it rolls to show the picture for that second. Against a group with an outlier, only near the end.
        if (this.simulationTimeMs % 1_000 < GAME_CONFIG.simulation.fixedStepMs) { const late = !this.oddOutSharedCategories || (this.timers.getChannel('target-shrink')?.remainingMs ?? Infinity) <= g * 1_000; this.comboVisualFlip = late && (!!this.oddOutSharedCategories || this.rng.next() < 1 / Math.max(1, 8 - g)); }
      }
      if (id === 'OMNISCIENT_SIGHTLINE' && hook === 'target-near-expiry' && entityId) {
        const target = this.activeTargetEntities().find(item => item.id === entityId);
        if (target) target.opacity = 1;
      }
      if (id === 'ANCHORED_SANCTUARY' && hook === 'shop-refresh') this.fortuneHealCooldownMs = this.fortuneFreezeCooldownMs = 0;
      if (id === 'ANCHORED_SANCTUARY' && hook === 'miss' && this.rng.next() < 1 / Math.max(3, 10 - this.modifierRuntime.baseCount('LUCID_ANCHOR'))) this.clearHeartTentacle();
      if (id === 'ANCHORED_SANCTUARY' && hook === 'shield-pop' && this.rng.next() < g / 100) this.onNyaRcolepticShop?.();
      if (id === 'ARCING_BARRAGE' && hook === 'target-spawn') {
        const target = this.activeTargetEntities().find(item => item.id === entityId);
        if (target && this.modifierRuntime.active('INVERSION')) target.visualScale += .1 * g;
        if (entityId && this.currentTarget?.id === entityId && this.modifierRuntime.active('INVERSION') && !this.arcingExpansionWaves.has(entityId)) {
          this.arcingExpansionWaves.add(entityId);
          this.spawnIntruderCopies(10 * g);
        }
      }
      if (id === 'RETICLE_LOCK' && hook === 'target-near-expiry') {
        const target = this.activeTargetEntities().find(item => item.id === entityId);
        if (target) { target.frozen = true; target.visualScale += .05 * g; }
      }
      if (id === 'RETICLE_LOCK' && hook === 'tick' && this.simulationTimeMs % (Math.max(4, 10 - g) * 1_000) < GAME_CONFIG.simulation.fixedStepMs) this.comboWhiteoutRemainingMs = Math.min(400, 50 * g);
      if (id === 'STATIC_SPOTTER' && hook === 'tick' && this.simulationTimeMs % 1_000 < GAME_CONFIG.simulation.fixedStepMs && this.rng.next() < 1 / Math.max(1, 6 - g)) this.comboVisualFlip = !this.comboVisualFlip;
      if (id === 'STATIC_SPOTTER' && hook === 'tick' && this.simulationTimeMs % 1_000 < GAME_CONFIG.simulation.fixedStepMs && this.rng.next() < 1 / Math.max(5, 22 - 2 * g)) {
        this.comboMonochromeRemainingMs = 250 * g;
        this.blindHorizonRemainingMs = Math.max(this.blindHorizonRemainingMs, 250 * g);
        this.invokeSynergyHooks('blackout');
      }
      if (id === 'PROLIFERATING_SWARM' && hook === 'target-click') this.comboManualClicks += 1;
      if (id === 'PROLIFERATING_SWARM' && hook === 'target-missed' && this.souls >= g * g) this.soulWallet.spend(g * g);
      if (id === 'PROLIFERATING_SWARM' && hook === 'round-end' && this.comboManualClicks < g) {
        this.loseHeartDirect();
        if (this.souls >= 50 * g) this.soulWallet.spend(50 * g);
      }
      if (id === 'MIRAGE_FLOCK' && (hook === 'ambient-spawn' || hook === 'decoy-spawn')) {
        const entity = this.ambientEntities.find(item => item.id === entityId);
        if (entity) entity.modifierMarker = 'MIRROR_MIRAGE';
      }
      if (id === 'MIRAGE_FLOCK' && hook === 'target-missed') {
        this.mirageNextRoundIntruders += g;
        for (let index = 0; index < 7 * g; index += 1) this.spawnAmbient();
      }
      if (id === 'GIRLY_POP_GALVANIC' && hook === 'tick' && this.simulationTimeMs % 1_000 < GAME_CONFIG.simulation.fixedStepMs) {
        const entities = this.allFieldEntities();
        const entity = entities[this.layoutRng.int(0, Math.max(1, entities.length))];
        if (entity && this.rng.next() < .2) this.tryMirrorJitter(entity, true);
        if (this.coralLine && this.coralLine.orientation !== 'DIAGONAL') {
          const shift = 3 * (this.layoutRng.next() < .5 ? -1 : 1);
          if (this.coralLine.orientation === 'HORIZONTAL') {
            const y = clamp(this.coralLine.y1 + shift, 12, this.fieldHeight - 12);
            this.coralLine = { ...this.coralLine, y1: y, y2: y };
          } else {
            const x = clamp(this.coralLine.x1 + shift, 12, this.fieldWidth - 12);
            this.coralLine = { ...this.coralLine, x1: x, x2: x };
          }
        }
      }
      if (id === 'GIRLY_POP_GALVANIC' && ['coral-cross','corner-sweep','jitter-teleport'].includes(hook) && entityId) {
        const entity = this.allFieldEntities().find(item => item.id === entityId);
        if (entity && this.rng.next() < .05 * g) { entity.bubble = true; entity.bubbleOpacity = .33; this.registerHitbox(entity); }
        if (entity && (hook === 'coral-cross' || hook === 'corner-sweep')) { entity.driftX *= -1; entity.driftY *= -1; }
      }
      if (id === 'GIRLY_POP_GALVANIC' && hook === 'jitter-teleport' && entityId && this.rng.next() < Math.min(.8, .2 * g)) {
        const source = this.allFieldEntities().find(item => item.id === entityId);
        if (source) for (let hop = 0; hop < g; hop += 1) {
          const target = this.allFieldEntities().find(item => item.id !== source.id && Math.hypot(item.x - source.x, item.y - source.y) < source.size * 2);
          if (target) { target.tentacled = true; target.tentacledUntilMs = this.simulationTimeMs + 250 * g; this.registerHitbox(target); }
        }
      }
      if (id === 'CHAOTIC_DECAY' && hook === 'round-start') this.comboManualClicks = 0;
      if (id === 'CHAOTIC_DECAY' && hook === 'round-start') this.onTemporaryBlightSynergies?.(g, g === 3);
      this.events.emit('SYNERGY_HOOK', { synergyId: id, hook, groupStack: g, entityId });
    });
    this.modifierRuntime.invokeSynergyHooks(hook, active => {
      if (active.synergy.id === 'BLIND_COMPASS' && hook === 'direction-swap') {
        this.setBlindCompassMask(this.unlockDirection, active.groupStack);
      }
      if (active.synergy.id === 'BLIND_COMPASS' && hook === 'target-spawn') {
        const target = this.activeTargetEntities().find(entity => entity.id === entityId);
        if (target?.side) this.setBlindCompassMask(target.side, active.groupStack);
      }
      if (active.synergy.id === 'HALL_OF_MIRRORS' && hook === 'tick') this.tickHallOfMirrors(active.groupStack);
      const g = active.groupStack;
      if (active.synergy.id === 'FADED_CROWD' && hook === 'target-near-expiry') {
        if (entityId && !this.fadedCrowdTargets.has(entityId)) {
          this.fadedCrowdTargets.add(entityId);
          for (const decoy of this.ambientEntities.filter(item => item.role !== 'TARGET' && item.modifierMarker !== 'IMPOSTER_IMPASTA' && item.modifierMarker !== 'MIRROR_MIRAGE' && item.modifierMarker !== 'DOUBLE_AGENT_TARGET')) decoy.opacity = Math.max(.1, (decoy.opacity ?? 1) - .1 * g);
        }
      }
      if (active.synergy.id === 'FADED_CROWD' && hook === 'decoy-spawn') {
        const decoy = this.ambientEntities.find(item => item.id === entityId);
        if (decoy && decoy.modifierMarker !== 'IMPOSTER_IMPASTA' && decoy.modifierMarker !== 'MIRROR_MIRAGE' && decoy.modifierMarker !== 'DOUBLE_AGENT_TARGET') {
          const reticleStacks = this.modifierRuntime.count('QUANTUM_RETICLE');
          decoy.opacity = Math.max(.1, (decoy.opacity ?? 1) - .1 * reticleStacks);
        }
      }
      if (active.synergy.id === 'RAZOR_CLUE' && hook === 'target-near-expiry') {
        this.razorStrobe = !this.razorStrobe;
        const target = this.activeTargetEntities().find(item => item.id === entityId) ?? this.currentTarget;
        if (target) target.opacity = this.razorStrobe ? .15 : 1;
      }
      if (active.synergy.id === 'SHALLOW_MEMBRANE_NEEDLE' && hook === 'bubble-shallowed') {
        const layers = Math.max(1, this.modifierRuntime.count('DOUBLE_BUBBLE') + this.modifierRuntime.count('POPIT_GIRL'));
        this.rollShallowHeartResonance(g, layers);
      }
      if (active.synergy.id === 'SHALLOW_MEMBRANE_NEEDLE' && hook === 'membrane-proc') {
        this.rollShallowHeartResonance(g, Math.max(1, this.modifierRuntime.count('DOUBLE_BUBBLE') + this.modifierRuntime.count('POPIT_GIRL')));
        if (this.rng.next() < 1 / 6) this.applyNeedlePopHeal();
        const needleRerollOdds = 1 / (3 + this.membraneSynergyRerolls);
        this.membraneSynergyRerolls += 1;
        if (this.rng.next() < needleRerollOdds) this.applyNeedlePopHeal();
      }
      if (active.synergy.id === 'SHALLOW_MEMBRANE_NEEDLE' && hook === 'membrane-fail') {
        this.rollShallowHeartResonance(g, Math.max(1, this.modifierRuntime.count('DOUBLE_BUBBLE') + this.modifierRuntime.count('POPIT_GIRL')));
      }
      if (active.synergy.id === 'SHALLOW_MEMBRANE_NEEDLE' && hook === 'needle-pop') {
        const membraneRerollOdds = .25 / (1 + this.membraneSynergyRerolls);
        this.membraneSynergyRerolls += 1;
        if (this.rng.next() < membraneRerollOdds) {
          this.soulWallet.add(1);
          this.events.emit('SOUL_AWARDED', { amount: 1, awardGroupId: 'SHALLOW_MEMBRANE_NEEDLE' });
        }
      }
      if (active.synergy.id === 'SHALLOW_MEMBRANE_NEEDLE' && hook === 'shallow-cleared') {
        const overlay = this.allFieldEntities().find(item => item.id !== entityId && (item.tentacled || item.tentacleTelegraphing));
        if (overlay) {
          overlay.tentacled = false; overlay.tentacleTelegraphing = false; overlay.telegraphUntilMs = undefined;
          this.registerHitbox(overlay);
        }
      }
      if (active.synergy.id === 'BUBBLE_BENEDICT' && hook === 'helping-hover') {
        const target = this.activeTargetEntities().find(item => item.id === entityId);
        if (target) {
          const until = this.simulationTimeMs + 750 * g;
          const radius = 36 + this.modifierRuntime.count('R_LYEH_BENEDICTION') * 14;
          for (const nearby of this.allFieldEntities()) if (Math.hypot(nearby.x - target.x, nearby.y - target.y) <= radius + nearby.size * nearby.visualScale / 2)
            this.helpingRingUntilMs.set(nearby.id, Math.max(this.helpingRingUntilMs.get(nearby.id) ?? 0, until));
        }
      }
      if (active.synergy.id === 'FRACTURE_ECHO' && hook === 'target-clear' && this.activeTargetEntities().length > 1) {
        if (this.rng.next() < .05 * g) this.onTemporaryBlightsLocked?.(1);
        this.onTemporaryBlightsConverted?.(g);
      }
      if (active.synergy.id === 'EYE_LOCK' && hook === 'clean-clear') {
        if (this.eyeLockResonancePending) {
          const bonus = 5 * g;
          this.soulWallet.add(bonus);
          this.events.emit('SOUL_AWARDED', { amount: bonus, awardGroupId: 'EYE_LOCK' });
          this.eyeLockResonancePending = false;
        }
      }
      if (active.synergy.id === 'EYE_LOCK' && hook === 'lookalike-penalty') {
        this.eyeLockResonancePending = true;
        this.eyeLockNextPenaltyReduction = Math.min(1, .1 * g);
      }
      if (active.synergy.id === 'SPOTLIGHT_SHIFT' && ['target-clear', 'target-expire', 'target-click', 'decoy-trim'].includes(hook)) this.rerollSpotlight(g);
      if (active.synergy.id === 'PROLIFERATING_TWIN' && hook === 'extra-spawn') {
        this.proliferatingTwinGraceRemainingMs = Math.min(10_000, this.proliferatingTwinGraceRemainingMs + 250 * g);
      }
      if (active.synergy.id === 'PROLIFERATING_TWIN' && hook === 'timecundity-trigger' && this.rng.next() < .05 * g)
        this.proliferationRerollBonus = Math.min(g, this.proliferationRerollBonus + 1);
      if (active.synergy.id === 'FLASH_CRIER' && hook === 'target-spawn') this.clueVisibleUntilMs += 350 * g;
      if (active.synergy.id === 'COUNTER_PULSE' && hook === 'target-click') {
        this.counterPulseClicks += 1;
        if (this.counterPulseClicks >= Math.max(1, 5 - g)) {
          this.counterPulseClicks = 0;
          // The clicked target is on its way out. The wave is for whatever is there after it.
          this.counterPulseDueG = g;
        }
      }
      if (active.synergy.id === 'HARPOON_RIPPLE' && hook === 'target-clear') {
        this.harpoonRippleTriggers += 1;
        if (this.harpoonRippleTriggers >= Math.max(1, 4 - g) && this.currentTarget && !this.prideFlagProjectile) {
          this.harpoonRippleTriggers = 0;
          this.prideFlagProjectile = this.createPrideFlagProjectile(g);
          this.prideFlagProjectile.hitLimit = Math.max(1, g);
          this.invokeSynergyHooks('harpoon-impact');
        }
      }
      if (active.synergy.id === 'HARPOON_RIPPLE' && hook === 'echo-clear') {
        this.nextPrideFlagAtMs = Math.min(this.nextPrideFlagAtMs ?? this.simulationTimeMs, this.simulationTimeMs);
      }
      if (active.synergy.id === 'RAZOR_CLUE' && hook === 'target-expire') {
        const extraSouls = g;
        if (this.souls >= extraSouls) this.soulWallet.spend(extraSouls);
      }
      if (active.synergy.id === 'SECTOR_BEACON' && hook === 'tick' && this.simulationTimeMs >= this.nextSectorBeaconAtMs) {
        const interval = Math.max(1, 4 - g) * 1_000;
        this.nextSectorBeaconAtMs = this.simulationTimeMs + interval;
        const nearest = this.activeTargetEntities()[0];
        if (nearest) this.warningPulseIds.set(nearest.id, { color: 'yellow', until: this.simulationTimeMs + 400 * g });
      }
      if (active.synergy.id === 'ASH_VEIL' && hook === 'round-start') this.ashVeilRemainingMs = 1_000 * g;
      if (active.synergy.id === 'ASH_VEIL' && hook === 'blackout-clear' && this.rng.next() < .2) this.blindHorizonRemainingMs = Math.max(this.blindHorizonRemainingMs, 1_000);
      if (active.synergy.id === 'PINCH_LOCK' && hook === 'swipe-resolve') this.nextCursorPinAtMs = this.simulationTimeMs;
      if (active.synergy.id === 'PINCH_LOCK' && hook === 'cursor-lock' && this.rng.next() < .15 * g) this.tickUnlockSlider(true);
      if (active.synergy.id === 'CINDER_DRIFT' && hook === 'corner-sweep' && this.rng.next() < .05 * g) this.nextCornerTendrilAtMs = this.simulationTimeMs;
      if (active.synergy.id === 'RIFT_SWARM' && hook === 'decoy-spawn') {
        const entity = this.ambientEntities.find(item => item.id === entityId);
        if (entity) entity.opacity = Math.min(1, .5 + .1 * g);
      }
      if (active.synergy.id === 'MIRROR_SNARE' && hook === 'coral-hit') {
        const entity = this.allFieldEntities().find(item => item.id === entityId);
        if (entity && this.rng.next() < .15 * g) { entity.driftX *= -1; entity.driftY *= -1; }
      }
      if (active.synergy.id === 'FREQUENCY_POINT' && hook === 'arrow-miss') this.missedPointOutArrowCarryover += g;
      if (active.synergy.id === 'TIDE_SNARE' && hook === 'entity-collision') this.bounceDriftingEntities();
      if (active.synergy.id === 'SWARM_SHIFT' && hook === 'jitter-arrival' && this.rng.next() < .05 * g && this.currentTarget) {
        const copy = this.createFieldEntity(this.drawDistinctEmoji(this.activeTargetEntities().map(item => item.emoji)), 'TARGET', this.currentTarget.size, this.currentTarget.side);
        this.intrudingTargets.push(copy); this.registerHitbox(copy);
        this.events.emit('TARGET_SPAWNED', { entityId: copy.id, slotId: this.fecundityGroupId, hexcode: copy.emoji.hexcode });
      }
      if (active.synergy.id === 'TIDE_SNARE' && hook === 'coral-cross') {
        const entity = this.allFieldEntities().find(item => item.id === entityId);
        if (entity) { entity.tentacled = true; entity.tentacledUntilMs = this.simulationTimeMs + 800; entity.driftX *= g; entity.driftY *= g; this.registerHitbox(entity); }
      }
      if (active.synergy.id === 'MIRROR_SNARE' && hook === 'coral-cross') {
        for (const entity of this.allFieldEntities().filter(item => this.mirrorSnareTeleported.has(item.id))) {
          if (this.rng.next() < .15 * g) { entity.driftX *= -1; entity.driftY *= -1; }
          this.mirrorSnareTeleported.delete(entity.id);
        }
      }
      this.events.emit('SYNERGY_HOOK', { synergyId: active.synergy.id, hook: active.hook, groupStack: active.groupStack, entityId });
    });
  }

  private triggerRumpelBargain(entityId: string, activeIntruders: number): void {
    if (this.rumpelResolvedEntityIds.has(entityId)) return;
    this.rumpelResolvedEntityIds.add(entityId);
    this.pendingRumpelBoonGrants += this.modifierRuntime.rumpelBoonGrantCount(activeIntruders);
  }

  private setBlindCompassMask(direction: UnlockDirection | SplitSide | null, groupStack: number): void {
    if (!direction || this.blindHorizonRemainingMs <= 0) return;
    this.blindCompassMask = blindCompassMaskedCategory(direction);
    this.blindCompassMaskRemainingMs = 1_000 * groupStack;
  }

  private rerollSpotlight(groupStack: number): void {
    const decoy = this.ambientEntities.find(item => item.modifierMarker === 'ODDOUT_DECOY');
    if (this.oddOutSharedCategories) {
      try {
        const result = pickOddOutDecoy(this.catalog, this.oddOutSharedCategories, this.layoutRng,
          this.modifierRuntime.active('NARROWED_DECOY_TUNING') ? 1 : 2,
          this.activeTargetEntities().map(target => target.emoji.hexcode));
        if (decoy) {
          decoy.emoji = result.emoji;
          decoy.ambientElapsedMs = 0;
          if (this.modifierRuntime.active('RIFT_SWARM')) decoy.opacity = Math.min(1, .5 + .1 * this.modifierRuntime.synergyG('RIFT_SWARM'));
          this.registerHitbox(decoy);
        } else this.addOddOutDecoy(result.emoji);
      } catch { /* Small custom catalogs may not contain a valid OddOut decoy. */ }
    }
    if (decoy) {
      decoy.ambientElapsedMs = Math.min(decoy.ambientLifetimeMs - 1,
        decoy.ambientElapsedMs + Math.max(1, (decoy.ambientLifetimeMs - decoy.ambientElapsedMs) * .15 * groupStack));
      this.registerHitbox(decoy);
    }
  }

  private inheritHallOfMirrorsLifetime(mirror: MutableFieldEntity): void {
    if (!this.modifierRuntime.synergyActive('HALL_OF_MIRRORS')) return;
    mirror.ambientLifetimeMs = this.timers.getChannel('target-shrink')?.remainingMs ?? this.shrinkDurationMs;
    mirror.opacity = Math.min(1, (mirror.opacity ?? 1) + .2);
  }

  private tickHallOfMirrors(groupStack: number): void {
    const intervalMs = Math.max(2_000, (6 - groupStack) * 1_000);
    if (!this.nextHallOfMirrorsSwapAtMs) this.nextHallOfMirrorsSwapAtMs = this.simulationTimeMs + intervalMs;
    if (this.simulationTimeMs < this.nextHallOfMirrorsSwapAtMs) return;
    const mirror = this.ambientEntities.find(entity => entity.modifierMarker === 'MIRROR_MIRAGE');
    const candidates = [
      ...this.ambientEntities.filter(entity => entity.modifierMarker === 'IMPOSTER_IMPASTA'),
      ...this.activeTargetEntities(),
    ];
    const other = candidates.length ? this.layoutRng.pick(candidates) : undefined;
    if (mirror && other) {
      [mirror.x, other.x] = [other.x, mirror.x];
      [mirror.y, other.y] = [other.y, mirror.y];
      [mirror.normalizedX, other.normalizedX] = [other.normalizedX, mirror.normalizedX];
      [mirror.normalizedY, other.normalizedY] = [other.normalizedY, mirror.normalizedY];
      [mirror.side, other.side] = [other.side, mirror.side];
      this.registerHitbox(mirror); this.registerHitbox(other);
    }
    this.nextHallOfMirrorsSwapAtMs = this.simulationTimeMs + intervalMs;
  }

  private notify(): void {
    const snapshot = this.snapshot();
    for (const listener of [...this.listeners]) listener(snapshot);
  }
}

/** Skin-tone and presentation variants collapse to their underlying emoji identity. */
function sameMonochromeLookalike(left: EmojiEntity, right: EmojiEntity): boolean {
  const identity = (emoji: EmojiEntity) => emoji.hexcode.toUpperCase().split('-')
    .filter((part) => {
      const codepoint = Number.parseInt(part, 16);
      return codepoint !== 0xfe0f && codepoint !== 0x200d && !(codepoint >= 0x1f3fb && codepoint <= 0x1f3ff);
    }).join('-');
  return identity(left) === identity(right);
}

/** Same main category and subcategory: close enough to mistake at a glance. */
function looksSimilar(left: EmojiEntity, right: EmojiEntity): boolean {
  return left.primaryCategories.some(value => right.primaryCategories.includes(value)) && left.subCategories.some(value => right.subCategories.includes(value));
}

function matchesOddOutCategories(emoji: EmojiEntity, categories: OddOutCategories): boolean {
  return emoji.primaryCategories.includes(categories.main)
    && emoji.subCategories.includes(categories.sub)
    && emoji.colorCategories.includes(categories.color);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  if (dx === 0 && dy === 0) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

