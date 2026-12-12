import { GAME_CONFIG, type GameConfig } from '../config/GameConfig';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { EventBus } from './EventBus';
import { HitboxManager, type HitboxRole, type ISpawnHitbox } from './HitboxManager';
import { SeededRng, type ISeededRng } from './Rng';
import { TimerManager } from './TimerManager';
import { CultMechanicRuntime } from '../mechanics/CultMechanics';
import { buildOddOutCluster, type OddOutCategories } from '../mechanics/CultMechanics';
import { SoulWallet, type ISoulWallet } from './SoulWallet';
import { chainLightningProfile } from '../modifiers/ModifierCatalog';
import { ModifierRuntime, NyaRnballRuntime, type ModifierLoadoutEntry, type YarnballSnapshot } from '../modifiers/ModifierRuntime';

export type RoundStatus = 'READY' | 'ACTIVE' | 'COMPLETE' | 'BAD_END';
export type CultId = 'LILITH' | 'CTHULHU' | 'TECH' | 'HASTUR' | 'BROTHERHOOD' | 'NYARLATHOTEP';
export type SplitSide = 'LEFT' | 'RIGHT';
export type UnlockDirection = SplitSide | 'UP' | 'DOWN';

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
  readonly modifierMarker?: 'UNBLINKING_EYE' | 'IMPOSTER_IMPASTA' | 'SPOTOUT_ARROW' | 'POINTOUT_ARROW' | 'DOUBLE_AGENT_TARGET';
  readonly arrowTargetId?: string;
  readonly arrowTargetX?: number;
  readonly arrowTargetY?: number;
  readonly arrowRemainingMs?: number;
  readonly opacity?: number;
  readonly side?: SplitSide;
  readonly tentacled?: boolean;
  readonly tentacledUntilMs?: number;
  readonly tentacleImmuneUntilMs?: number;
  readonly ambientCopyOfEntityId?: string;
  readonly frozen?: boolean;
  readonly helpingRing?: boolean;
  readonly chainLightningGroup?: string;
}

export interface RoundSnapshot {
  readonly status: RoundStatus;
  readonly cult: CultId;
  readonly roundNumber: number;
  readonly hearts: number;
  readonly souls: number;
  readonly roundRemainingMs: number;
  readonly targetRemainingMs: number;
  readonly target: FieldEntity | null;
  readonly additionalTargets: readonly FieldEntity[];
  readonly scannerAdditionalTargets: readonly FieldEntity[];
  readonly targets: readonly FieldEntity[];
  readonly ambient: readonly FieldEntity[];
  readonly lastOutcome: string;
  readonly scannerClue: 'MAIN' | 'SUB' | 'COLOR';
  readonly scannerVisible: boolean;
  readonly scannerOpacity: number;
  readonly corruption: number;
  readonly scannerHint: string;
  readonly scannerUsesTaxonomy: boolean;
  readonly scannerOddOutClues: OddOutCategories | null;
  readonly splitField: boolean;
  readonly quadrantSplit: boolean;
  readonly cursorLocked: boolean;
  readonly laserX: number | null;
  readonly unlockDirection: UnlockDirection | null;
  readonly heartTentacled: boolean;
  readonly coralLineY: number | null;
  readonly cornerTendrilProgress: number | null;
  readonly scannerEmoji: EmojiEntity | null;
  readonly yarnball?: YarnballSnapshot;
  readonly prideFlag?: { readonly x: number; readonly y: number; readonly size: number; readonly angle: number };
}

export interface RoundEngineOptions {
  readonly config?: GameConfig;
  readonly rng?: ISeededRng;
  readonly eventBus?: EventBus;
  readonly onEnding?: (ending: 'BAD_END' | 'ROUND_ENDING') => void;
  readonly initialSouls?: number;
  readonly roundNumber?: number;
  readonly onTargetExcised?: (entityId: string) => void;
  readonly onIntruderSpawned?: (intruderId: string) => void;
  readonly onIntruderResolved?: (intruderId: string) => void;
  readonly onTemporaryBoonGranted?: (intruderId: string, count: number) => void;
  readonly onPermanentBlightGenerated?: (count: number) => void;
  readonly onPlayerClick?: () => void;
  readonly onOneShotBoonResolved?: (id: string, refund: boolean) => void;
  readonly soulWallet?: ISoulWallet;
  readonly roundDurationMs?: number;
  readonly initialRemainingMs?: number;
  readonly shrinkDurationMs?: number;
  readonly cultStack?: readonly CultId[];
  readonly cthulhuTentaclesActive?: () => boolean;
  readonly bossPhase?: () => number;
  readonly isGodMachineBoss?: () => boolean;
  readonly hasturBossEncounter?: boolean;
  readonly homecoming?: boolean;
  readonly modifiers?: readonly ModifierLoadoutEntry[];
}

interface MutableFieldEntity {
  id: string;
  emoji: EmojiEntity;
  role: HitboxRole;
  x: number;
  y: number;
  size: number;
  visualScale: number;
  bubble?: boolean;
  bubbleOpacity?: number;
  modifierMarker?: 'UNBLINKING_EYE' | 'IMPOSTER_IMPASTA' | 'SPOTOUT_ARROW' | 'POINTOUT_ARROW' | 'DOUBLE_AGENT_TARGET';
  arrowTargetId?: string;
  arrowTargetX?: number;
  arrowTargetY?: number;
  arrowRemainingMs?: number;
  arrowTotalMs?: number;
  opacity?: number;
  side?: SplitSide;
  tentacled?: boolean;
  tentacledUntilMs?: number;
  tentacleImmuneUntilMs?: number;
  ambientCopyOfEntityId?: string;
  frozen?: boolean;
  helpingRing?: boolean;
  chainLightningGroup?: string;
  mirrorId?: string;
  normalizedX: number;
  normalizedY: number;
  ambientElapsedMs: number;
  ambientLifetimeMs: number;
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
  private handledUnRecundityStacks = 0;
  private readonly soulWallet: ISoulWallet;
  private readonly roundNumber: number;
  private roundDurationMs: number;
  private readonly baseRoundDurationMs: number;
  private readonly initialRemainingMs?: number;
  private shrinkDurationMs: number;
  private readonly baseShrinkDurationMs: number;
  private readonly cthulhuTentaclesActive?: () => boolean;
  private readonly bossPhase?: () => number;
  private readonly isGodMachineBoss: () => boolean;
  private readonly hasturBossEncounter: boolean;
  private readonly homecoming: boolean;
  private modifierRuntime: ModifierRuntime;
  private readonly yarnballRuntime = new NyaRnballRuntime();
  private prideFlagProjectile: { x: number; y: number; vx: number; vy: number; size: number; angle: number; hitIds: Set<string>; hitCount: number; hitLimit: number } | null = null;
  private nextPrideFlagAtMs: number | null = null;
  private nextCursorPinAtMs: number | null = null;
  private cursorPinLockUntilMs = 0;
  private machineLaserStartAtMs = 0;
  private machineLaserExpiresAtMs = 0;
  private nextMachineLaserAtMs = 0;
  private machineLaserContactAtMs = 0;
  private mousePosition: { x: number; y: number } | null = null;
  private lastMachineLaserX: number | null = null;
  private nextUnlockAtMs = 0;
  private unlockDirection: UnlockDirection | null = null;
  private unlockDragStart: { x: number; y: number } | null = null;
  private graceBufferMs: number;
  private mechanics: CultMechanicRuntime[] = [new CultMechanicRuntime('LILITH')];
  private activeCultIds: readonly CultId[] = ['LILITH'];
  private readonly requestedCultStack: readonly CultId[];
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
  private oddOutSharedCategories: OddOutCategories | null = null;
  private ambientSpawnRemainingMs = 0;
  private heartTentacled = false;
  private modifierCorruptionThirds = 0;
  private vesselWardUsed = false;
  private successfulExcisions = 0;
  private soulLedgerProgress = 0;
  private soulLedgerReserve = 0;
  private nextPopHelperAtMs = 0;
  private nextMachineLearningAtMs = 0;
  private nextLazingChaosAtMs = 0;
  private humanClickCount = 0;
  private missedClickCount = 0;
  private pendingRumpelBoonGrants = 0;
  private kelvinFreezeRemainingMs = 0;
  private kelvinCooldownUntilMs = 0;
  private hoveredTargetId: string | null = null;
  private hoveredSinceMs = 0;
  private readonly targetPasses = new Map<string, number>();
  private readonly helpingRingUntilMs = new Map<string, number>();
  private readonly eyeMarkerTargets = new Map<string, string>();
  private cthulhuTargetSpawns = 0;
  private scannerEmoji: EmojiEntity | null = null;
  private scannerEmojiRemainingMs = 0;
  private hasturScannerPhase: number | undefined;
  private coralLineY: number | null = null;
  private coralLineExpiresAtMs = 0;
  private nextCoralLineAtMs = 0;
  private nextCornerTendrilAtMs = 0;
  private cornerTendrilExpiresAtMs = 0;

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
    this.events = options.eventBus ?? new EventBus();
    this.onEnding = options.onEnding;
    this.onTargetExcised = options.onTargetExcised;
    this.onIntruderSpawned = options.onIntruderSpawned;
    this.onIntruderResolved = options.onIntruderResolved;
    this.onTemporaryBoonGranted = options.onTemporaryBoonGranted;
    this.onPermanentBlightGenerated = options.onPermanentBlightGenerated;
    this.onPlayerClick = options.onPlayerClick;
    this.onOneShotBoonResolved = options.onOneShotBoonResolved;
    this.roundNumber = options.roundNumber ?? 1;
    this.requestedCultStack = options.cultStack ?? [];
    this.modifierRuntime = new ModifierRuntime(options.modifiers);
    this.baseRoundDurationMs = options.roundDurationMs ?? this.config.standardRound.durationMs;
    this.roundDurationMs = Math.max(1, this.baseRoundDurationMs + this.modifierRuntime.roundTimerDeltaMs(this.baseRoundDurationMs));
    this.initialRemainingMs = options.initialRemainingMs;
    this.baseShrinkDurationMs = options.shrinkDurationMs ?? this.config.standardRound.intruderShrinkMs;
    this.shrinkDurationMs = this.modifierRuntime.targetShrinkDurationMs(this.baseShrinkDurationMs);
    this.graceBufferMs = this.modifierRuntime.add(this.config.input.graceBufferMs, 'graceBufferMs', 0);
    this.cthulhuTentaclesActive = options.cthulhuTentaclesActive;
    this.bossPhase = options.bossPhase;
    this.isGodMachineBoss = options.isGodMachineBoss ?? (() => false);
    this.hasturBossEncounter = options.hasturBossEncounter ?? false;
    this.homecoming = options.homecoming ?? false;
    this.hearts = Math.max(1, this.config.hearts.max + this.modifierRuntime.value('maxHearts'));
    this.soulWallet = options.soulWallet ?? new SoulWallet(options.initialSouls ?? this.config.shop.initialSouls);
    this.deck = this.deckRng.shuffle(catalog);
  }

  subscribe(listener: (snapshot: RoundSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  setModifiers(entries: readonly ModifierLoadoutEntry[]): void {
    const next = new ModifierRuntime(entries);
    const previousPrideFlagStacks = this.modifierRuntime.count('HARPOON');
    const hadPrideFlag = this.modifierRuntime.active('HARPOON');
    const hadUnlockSlider = this.modifierRuntime.active('PLEASE_UNLOCK_RITUAL');
    const roundDelta = next.roundTimerDeltaMs(this.baseRoundDurationMs) - this.modifierRuntime.roundTimerDeltaMs(this.baseRoundDurationMs);
    const shrinkDelta = next.targetShrinkDurationMs(this.baseShrinkDurationMs) - this.modifierRuntime.targetShrinkDurationMs(this.baseShrinkDurationMs);
    this.modifierRuntime = next;
    if (this.status === 'ACTIVE' && next.active('PLEASE_UNLOCK_RITUAL') && !hadUnlockSlider) this.nextUnlockAtMs = this.simulationTimeMs + this.nextUnlockIntervalMs();
    else if (!next.active('PLEASE_UNLOCK_RITUAL')) { this.unlockDirection = null; this.unlockDragStart = null; this.nextUnlockAtMs = 0; }
    if (this.status === 'ACTIVE' && next.active('HARPOON') && (!hadPrideFlag || previousPrideFlagStacks !== next.count('HARPOON'))) {
      this.nextPrideFlagAtMs = this.simulationTimeMs + this.prideFlagIntervalMs(next.count('HARPOON'));
    } else if (!next.active('HARPOON')) {
      this.prideFlagProjectile = null;
      this.nextPrideFlagAtMs = null;
    }
    if (this.status === 'ACTIVE' && next.active('CURSOR_PIN') && !this.modifierRuntime.active('CURSOR_PIN')) {
      this.nextCursorPinAtMs = this.simulationTimeMs + 5_000;
    } else if (!next.active('CURSOR_PIN')) {
      this.nextCursorPinAtMs = null;
      this.cursorPinLockUntilMs = 0;
    }
    this.graceBufferMs = next.add(this.config.input.graceBufferMs, 'graceBufferMs', 0);
    this.roundDurationMs = Math.max(1, this.roundDurationMs + roundDelta);
    const roundTimer = this.timers.getChannel('round');
    if (roundTimer && roundDelta) {
      roundTimer.remainingMs = Math.max(0, roundTimer.remainingMs + roundDelta);
      roundTimer.totalDurationMs = Math.max(1, roundTimer.totalDurationMs + roundDelta);
    }
    this.shrinkDurationMs = Math.max(500, this.shrinkDurationMs + shrinkDelta);
    const targetTimer = this.timers.getChannel('target-shrink');
    if (targetTimer && shrinkDelta) {
      targetTimer.remainingMs = Math.max(0, targetTimer.remainingMs + shrinkDelta);
      targetTimer.totalDurationMs = Math.max(500, targetTimer.totalDurationMs + shrinkDelta);
    }
    this.notify();
    if (this.status === 'ACTIVE' && this.currentTarget) this.resolveUnRecundity();
  }

  snapshot(): RoundSnapshot {
    const remaining = this.timers.getChannel('round')?.remainingMs ?? 0;
    const targetRemaining = this.timers.getChannel('target-shrink')?.remainingMs ?? 0;
    const makeSnapshot = (entity: MutableFieldEntity | null): FieldEntity | null => entity ? ({
      id: entity.id, emoji: entity.emoji, role: entity.role,
      x: entity.x, y: entity.y, size: entity.size, visualScale: entity.visualScale,
      bubble: entity.bubble, bubbleOpacity: entity.bubbleOpacity, modifierMarker: entity.modifierMarker, opacity: entity.opacity, side: entity.side, tentacled: entity.tentacled,
      arrowTargetId: entity.arrowTargetId, arrowTargetX: entity.arrowTargetX, arrowTargetY: entity.arrowTargetY, arrowRemainingMs: entity.arrowRemainingMs,
      tentacledUntilMs: entity.tentacledUntilMs,
      tentacleImmuneUntilMs: entity.tentacleImmuneUntilMs,
      ambientCopyOfEntityId: entity.ambientCopyOfEntityId,
      frozen: entity.frozen,
      helpingRing: (this.helpingRingUntilMs.get(entity.id) ?? 0) > this.simulationTimeMs,
      chainLightningGroup: entity.chainLightningGroup,
    }) : null;
    return {
      status: this.status, cult: this.cult, roundNumber: this.roundNumber,
      hearts: this.hearts, souls: this.souls, roundRemainingMs: remaining, targetRemainingMs: targetRemaining,
      target: makeSnapshot(this.currentTarget),
      additionalTargets: this.activeTargetEntities().slice(1).map(entity => makeSnapshot(entity) as FieldEntity),
      scannerAdditionalTargets: this.ambientEntities
        .filter(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET')
        .map(entity => makeSnapshot(entity) as FieldEntity),
      targets: this.activeTargetEntities().map(entity => makeSnapshot(entity) as FieldEntity),
      ambient: this.ambientEntities.map((entity) => makeSnapshot(entity) as FieldEntity),
      lastOutcome: this.lastOutcome,
      scannerClue: this.mechanics.find((effect) => effect.cult === 'NYARLATHOTEP')?.scannerClue() ?? 'COLOR',
      scannerVisible: this.activeCultIds.includes('HASTUR')
        ? !this.hasturEncounterBlank() && (!this.hasturBossEncounter || this.scannerEmojiRemainingMs > 0)
        : this.mechanics.find((effect) => effect.cult === 'TECH')?.scannerVisible(
          this.roundDurationMs - remaining,
          Math.max(0, this.modifierRuntime.value('scannerFlashMs')),
          Math.max(0, this.modifierRuntime.value('scannerDelaySeconds') * 1000),
        ) ?? true,
      scannerOpacity: Math.max(0, Math.min(1, this.modifierRuntime.value('scannerOpacity'))),
      corruption: (this.mechanics.find((effect) => effect.cult === 'NYARLATHOTEP')?.corruption ?? 0) + this.modifierCorruptionThirds / 3,
      scannerHint: this.activeCultIds.includes('NYARLATHOTEP') ? '' : this.scannerHint,
      scannerUsesTaxonomy: this.activeCultIds.includes('NYARLATHOTEP') || (this.activeCultIds.includes('HASTUR') && !this.hasturBossEncounter),
      scannerOddOutClues: this.activeCultIds.includes('HASTUR') && !this.hasturBossEncounter ? this.oddOutSharedCategories : null,
      splitField: this.activeCultIds.includes('TECH') || this.modifierRuntime.value('quadrantSplit') > 0,
      quadrantSplit: this.modifierRuntime.value('quadrantSplit') > 0,
      cursorLocked: this.simulationTimeMs < this.cursorPinLockUntilMs,
      laserX: this.machineLaserX(),
      unlockDirection: this.unlockDirection,
      heartTentacled: this.status === 'ACTIVE' && this.heartTentacled,
      coralLineY: this.coralLineY !== null && this.simulationTimeMs < this.coralLineExpiresAtMs ? this.coralLineY : null,
      cornerTendrilProgress: this.simulationTimeMs < this.cornerTendrilExpiresAtMs
        ? clamp(1 - (this.cornerTendrilExpiresAtMs - this.simulationTimeMs) / 600, 0, 1) : null,
      scannerEmoji: this.hasturBossEncounter && !this.hasturEncounterBlank() && this.scannerEmojiRemainingMs > 0 ? this.scannerEmoji : null,
      yarnball: this.modifierRuntime.active('NYA_RN_BALL') || this.modifierRuntime.active('NYA_RNBALL') ? this.yarnballRuntime.snapshot() : undefined,
      prideFlag: this.prideFlagProjectile ? {
        x: this.prideFlagProjectile.x, y: this.prideFlagProjectile.y,
        size: this.prideFlagProjectile.size, angle: this.prideFlagProjectile.angle,
      } : undefined,
    };
  }

  startRound(width: number, height: number, cult: CultId = 'LILITH'): void {
    if (this.status !== 'READY') throw new Error('Round has already started');
    this.resizeField(width, height);
    this.cult = cult;
    const activated: CultId[] = [];
    const cultByActivatedMechanic: Readonly<Record<string, CultId>> = {
      Fecundity: 'LILITH', 'Girly-Pop': 'CTHULHU', 'Spot the Difference': 'TECH', OddOut: 'HASTUR', Pinball: 'BROTHERHOOD', EyeSpy: 'NYARLATHOTEP',
    };
    for (const { modifier, stacks } of this.modifierRuntime.entries()) {
      const cult = modifier.activatesMechanic ? cultByActivatedMechanic[modifier.activatesMechanic] : undefined;
      if (stacks > 0 && cult) activated.push(cult);
    }
    this.activeCultIds = [...new Set([...(this.requestedCultStack.length ? this.requestedCultStack : [cult]), ...activated])];
    this.hasturScannerPhase = this.hasturBossEncounter ? this.bossPhase?.() : undefined;
    this.mechanics = [...new Set(this.activeCultIds)].map((effectCult) => new CultMechanicRuntime(effectCult));
    for (const mechanic of this.mechanics) mechanic.onRoundStart();
    this.modifierCorruptionThirds = Math.min(2, this.modifierRuntime.count('FEVERED_WHISPERS'));
    this.successfulExcisions = 0;
    this.soulLedgerProgress = 0;
    this.soulLedgerReserve = 0;
    this.nextPopHelperAtMs = this.simulationTimeMs + 1_000;
    this.nextMachineLearningAtMs = this.simulationTimeMs + 9_000;
    this.humanClickCount = 0;
    this.missedClickCount = 0;
    this.kelvinFreezeRemainingMs = 0;
    this.kelvinCooldownUntilMs = 0;
    this.coralLineY = null;
    const coralStacks = this.modifierRuntime.count('CORAL_CORRALLING');
    this.nextCoralLineAtMs = coralStacks ? this.simulationTimeMs + Math.max(250, 2_500 / Math.pow(2, coralStacks - 1)) : 0;
    this.nextCornerTendrilAtMs = this.modifierRuntime.active('CORNER_TENDRIL') ? this.simulationTimeMs + 5_000 : 0;
    this.cornerTendrilExpiresAtMs = 0;
    this.status = 'ACTIVE';
    if (this.modifierRuntime.active('HARPOON')) this.nextPrideFlagAtMs = this.prideFlagIntervalMs(this.modifierRuntime.count('HARPOON'));
    if (this.modifierRuntime.active('CURSOR_PIN')) this.nextCursorPinAtMs = this.simulationTimeMs + 5_000;
    this.nextMachineLaserAtMs = this.modifierRuntime.active('THE_MACHINE_IS_A_DEADLY_LASER') ? this.simulationTimeMs + this.machineLaserIntervalMs() : 0;
    this.unlockDirection = null;
    this.unlockDragStart = null;
    this.nextUnlockAtMs = this.modifierRuntime.active('PLEASE_UNLOCK_RITUAL') ? this.simulationTimeMs + this.nextUnlockIntervalMs() : 0;
    if (this.modifierRuntime.active('NYA_RN_BALL') || this.modifierRuntime.active('NYA_RNBALL')) this.yarnballRuntime.reset(this.fieldWidth, this.fieldHeight);
    this.events.emit('ROUND_STARTED', { round: this.roundNumber });
    this.timers.registerChannel({
      id: 'round', kind: 'ROUND', remainingMs: Math.min(this.roundDurationMs, this.initialRemainingMs ?? this.roundDurationMs),
      totalDurationMs: this.roundDurationMs, isFrozen: false,
      onExpire: () => this.finishRound(),
    });
    this.spawnTarget();
    const initialAmbientCount = Math.max(0, this.config.spawn.initialAmbientCount + this.modifierRuntime.value('ambientEmojis'));
    for (let i = 0; i < initialAmbientCount; i += 1) this.spawnAmbient();
    this.spawnPointOutArrows();
    this.ensureTentaclePopulation();
    this.ensureTentacledOverlays();
    this.resolveUnRecundity();
    this.ambientSpawnRemainingMs = this.nextAmbientSpawnDelay();
    this.notify();
  }

  resizeField(width: number, height: number): void {
    const safeWidth = Number.isFinite(width) ? Math.max(1, Math.floor(width)) : 1;
    const safeHeight = Number.isFinite(height) ? Math.max(1, Math.floor(height)) : 1;
    const hadSize = this.fieldWidth > 1 && this.fieldHeight > 1;
    const oldWidth = this.fieldWidth;
    const oldHeight = this.fieldHeight;
    this.fieldWidth = safeWidth;
    this.fieldHeight = safeHeight;
    if (!hadSize || this.status === 'READY') return;
    for (const entity of [...this.activeTargetEntities(), ...this.ambientEntities]) {
      if (!entity) continue;
      const fullSize = entity.size * this.config.spawn.maxEmojiScale;
      entity.x = this.clampXToSide(entity.normalizedX * safeWidth, fullSize, safeWidth, entity.side);
      const paddingY = Math.min(fullSize / 2, safeHeight / 2);
      entity.y = clamp(entity.normalizedY * safeHeight, paddingY, safeHeight - paddingY);
      if (oldWidth > 0 && oldHeight > 0 && entity.modifierMarker !== 'SPOTOUT_ARROW') this.registerHitbox(entity);
    }
    this.notify();
  }

  tick(deltaMs: number): void {
    if (this.status !== 'ACTIVE' || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    // A target expiry can spawn a new Odd Out cluster during this tick.
    const existingAmbientCount = this.ambientEntities.length;
    const phase = this.hasturBossEncounter ? this.bossPhase?.() : undefined;
    if (phase !== undefined && phase !== this.hasturScannerPhase) {
      this.hasturScannerPhase = phase;
      this.scannerEmojiRemainingMs = this.hasturEncounterBlank() || !this.scannerEmoji ? 0 : this.hasturScannerWindowMs();
    }
    if (this.scannerEmojiRemainingMs > 0) this.scannerEmojiRemainingMs = Math.max(0, this.scannerEmojiRemainingMs - deltaMs);
    this.tryStartKelvinFreeze();
    this.timers.tick(deltaMs);
    this.modifierRuntime.tick(deltaMs);
    this.simulationTimeMs += deltaMs;
    if (this.status !== 'ACTIVE') { this.notify(); return; }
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
      this.currentTarget ? { x: this.currentTarget.x, y: this.currentTarget.y, size: this.currentTarget.size } : undefined);
    if (yarnballHit && this.currentTarget) this.exciseTarget(this.currentTarget.id, 0);
    if (this.tentaclesActive()) {
      for (const entity of this.allFieldEntities()) {
        if (entity.tentacled && (entity.tentacledUntilMs ?? 0) <= this.simulationTimeMs) {
          entity.tentacled = false;
          entity.tentacleImmuneUntilMs = this.simulationTimeMs + this.tentacleCooldownMs();
        }
      }
      this.ensureTentacledOverlays();
    }
    const expiredAmbientIds: string[] = [];
    for (let i = 0; i < existingAmbientCount; i += 1) {
      const entity = this.ambientEntities[i];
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
            this.addModifierCorruption(2);
            this.lastOutcome = 'PointOut arrow missed · +2/3 corruption';
            continue;
          }
        }
        continue;
      }
      entity.ambientElapsedMs += deltaMs;
      if (entity.ambientElapsedMs >= entity.ambientLifetimeMs) {
        expiredAmbientIds.push(entity.id);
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
      const expired = new Set(expiredAmbientIds);
      for (const id of expired) { this.hitboxes.unregister(id); this.eyeMarkerTargets.delete(id); }
      this.ambientEntities = this.ambientEntities.filter((entity) => !expired.has(entity.id));
    }
    this.ambientSpawnRemainingMs -= deltaMs;
    while (this.ambientSpawnRemainingMs <= 0 && this.hasAmbientSpace()) {
      this.spawnAmbient();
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
    if (this.currentTarget && remaining !== undefined) {
      const scale = this.growthScale(1 - remaining / (targetTimer?.totalDurationMs ?? this.shrinkDurationMs));
      this.currentTarget.visualScale = scale;
      this.registerHitbox(this.currentTarget);
      for (const entity of this.activeTargetEntities().slice(1)) { entity.visualScale = scale; this.registerHitbox(entity); }
    }
    this.ensureTentacledOverlays();
    this.notify();
  }

  clickAt(x: number, y: number, automatic = false): void {
    if (this.status !== 'ACTIVE' || this.unlockDirection || !automatic && this.simulationTimeMs < this.cursorPinLockUntilMs) return;
    if (!automatic && this.modifierRuntime.active('RA_NYA_OMIZER_RUN')) this.onPlayerClick?.();
    if (!automatic) {
      const pointOutArrow = this.ambientEntities.find(entity => entity.modifierMarker === 'POINTOUT_ARROW'
        && distanceToSegment(x, y, entity.x, entity.y, entity.arrowTargetX ?? entity.x, entity.arrowTargetY ?? entity.y) <= 14);
      if (pointOutArrow) {
        this.removeAmbient(pointOutArrow);
        this.lastOutcome = 'PointOut arrow cleared safely';
        this.notify();
        return;
      }
    }
    const hit = this.hitboxes.raycast(x, y, this.simulationTimeMs);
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
    if (!automatic) {
      this.humanClickCount += 1;
      if (hit.kind === 'MISS' || hit.kind === 'AMBIENT') this.missedClickCount += 1;
      else if (hit.kind === 'TARGET' && this.activeTargetEntities().find(entity => entity.id === hit.entityId)?.tentacled) this.missedClickCount += 1;
    }
    if (hit.kind === 'TARGET') {
      const target = this.activeTargetEntities().find(entity => entity.id === hit.entityId);
      this.targetPasses.delete(hit.entityId);
      this.helpingRingUntilMs.delete(hit.entityId);
      if (this.hoveredTargetId === hit.entityId) this.hoveredTargetId = null;
      if (target?.chainLightningGroup) {
        const linkedIds = this.activeTargetEntities().filter(entity => entity.chainLightningGroup === target.chainLightningGroup).map(entity => entity.id);
        for (const linkedId of linkedIds) this.exciseTarget(linkedId);
        this.notify();
        return;
      }
      if (this.modifierRuntime.active('UNBLINKING_EYE') && target && [...this.eyeMarkerTargets.values()].includes(target.id)) this.healModifierCorruption();
      if (target?.tentacled) {
        this.triggerTentacle(target);
        this.ensureTentacledOverlays();
        this.notify();
        return;
      }
      const extraBubbleHits = this.modifierRuntime.count('DOUBLE_BUBBLE');
      const results = this.mechanics.map((mechanic) => mechanic.targetHit(hit.entityId, extraBubbleHits));
      const result = {
        cleared: results.every((item) => item.cleared),
        souls: results.reduce((sum, item) => sum + item.souls, 0),
        bubble: results.some((item) => item.bubble),
        bubbleOpacity: Math.max(0, ...results.map(item => item.bubbleOpacity)),
      };
      const suppressSoul = result.cleared && this.isSoulSuppressedOnNextExcise();
      if (result.souls > 0 && !suppressSoul) {
        this.soulWallet.add(result.souls);
        const awardGroupId = this.activeCultIds.includes('LILITH') ? this.fecundityGroupId : hit.entityId;
        this.events.emit('SOUL_AWARDED', { amount: result.souls, awardGroupId });
        if (this.activeCultIds.includes('LILITH')) this.mechanics.find((mechanic) => mechanic.cult === 'LILITH')?.recordSoulAward(awardGroupId, result.souls);
      }
      if (result.bubble && this.currentTarget) {
        if (target) { target.bubble = true; this.registerHitbox(target); }
        this.events.emit('SFX', { id: 'bubblePop' });
      }
      if (target?.bubble && extraBubbleHits > 0) target.bubbleOpacity = result.bubbleOpacity;
      if (result.cleared) this.exciseTarget(hit.entityId, result.souls || 1, suppressSoul);
      else this.notify();
    } else if (hit.kind === 'AMBIENT') {
      const ambient = this.ambientEntities.find((entity) => entity.id === hit.entityId);
      const categories = this.oddOutSharedCategories;
      this.events.emit('AMBIENT_CLICKED', { entityId: hit.entityId });
      if (!ambient) return;
      if (ambient.modifierMarker === 'UNBLINKING_EYE') {
        const watchedTargetId = this.eyeMarkerTargets.get(ambient.id);
        this.removeAmbient(ambient);
        if (watchedTargetId) this.exciseTarget(watchedTargetId, 0);
        this.addModifierCorruption(1);
        this.notify();
        return;
      }
      if (ambient.modifierMarker === 'SPOTOUT_ARROW' || ambient.modifierMarker === 'POINTOUT_ARROW') {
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
        if (isGodMachinePhaseTwo && target && sameMonochromeLookalike(ambient.emoji, target.emoji)) {
          const timer = this.timers.getChannel('target-shrink');
          if (timer && timer.remainingMs > 1) {
            const penaltyMs = Math.max(0, 100 + this.modifierRuntime.value('lookalikePenaltySeconds') * 1000);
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

  pointerMove(x: number, y: number, pointerType: string = 'mouse'): void {
    if (this.status !== 'ACTIVE') return;
    if (pointerType === 'mouse') {
      this.mousePosition = x >= 0 && x <= this.fieldWidth && y >= 0 && y <= this.fieldHeight ? { x, y } : null;
      this.checkMachineLaserMouseContact();
    }
    if (this.unlockDirection || this.simulationTimeMs < this.cursorPinLockUntilMs) return;
    if (!this.modifierRuntime.active('HELPING_BUBBLE')) return;
    const hit = this.hitboxes.raycast(x, y, this.simulationTimeMs);
    const nextId = hit.kind === 'TARGET' ? hit.entityId : null;
    if (nextId === this.hoveredTargetId) return;
    this.hoveredTargetId = nextId;
    this.hoveredSinceMs = this.simulationTimeMs;
    if (nextId) {
      const passes = (this.targetPasses.get(nextId) ?? 0) + 1;
      this.targetPasses.set(nextId, passes);
      if (passes >= Math.max(2, 3 - this.modifierRuntime.count('HELPING_BUBBLE') + 1)) this.showHelpingRing(nextId);
    }
  }

  pointerLeave(pointerType: string = 'mouse'): void {
    if (pointerType === 'mouse') { this.mousePosition = null; this.lastMachineLaserX = null; }
  }

  pointerDown(x: number, y: number): void {
    if (this.status === 'ACTIVE' && this.unlockDirection) this.unlockDragStart = { x, y };
  }

  pointerUp(x: number, y: number): boolean {
    const direction = this.unlockDirection;
    const start = this.unlockDragStart;
    this.unlockDragStart = null;
    if (!direction || !start) return false;
    const dx = x - start.x, dy = y - start.y;
    const success = direction === 'LEFT' ? dx <= -40 && Math.abs(dx) > Math.abs(dy)
      : direction === 'RIGHT' ? dx >= 40 && Math.abs(dx) > Math.abs(dy)
        : direction === 'UP' ? dy <= -40 && Math.abs(dy) > Math.abs(dx)
          : dy >= 40 && Math.abs(dy) > Math.abs(dx);
    if (!success) return false;
    this.unlockDirection = null;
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

  loseExternalHearts(amount: number): void {
    if (this.status !== 'ACTIVE' || amount <= 0) return;
    for (let lost = 0; lost < amount && this.status === 'ACTIVE'; lost += 1) this.loseHeartDirect();
    this.notify();
  }

  clearHeartTentacle(): void { if (this.heartTentacled) { this.heartTentacled = false; this.notify(); } }
  get maximumHearts(): number { return Math.max(1, this.config.hearts.max + this.modifierRuntime.value('maxHearts')); }
  restoreHeart(): boolean {
    if (this.status !== 'ACTIVE' || this.hearts >= this.maximumHearts) return false;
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
  triggerCoralTentacle(): void {
    if (this.status === 'ACTIVE' && (this.modifierRuntime.active('CORAL_CORRALLING') || this.cult === 'CTHULHU' && this.bossPhase?.() === 2 || this.tentacleCoralRopesActive())) {
      this.humanClickCount += 1;
      this.missedClickCount += 1;
      this.applyHeartTentacle();
      this.lastOutcome = 'Coral tentacles caught a Heart';
      this.notify();
    }
  }

  isOnCoralLine(_x: number, y: number): boolean {
    return this.coralLineY !== null && this.simulationTimeMs < this.coralLineExpiresAtMs && Math.abs(y - this.coralLineY) <= 12;
  }

  spendSouls(amount: number): boolean {
    if (amount < 0 || !this.soulWallet.spend(amount)) return false;
    this.notify();
    return true;
  }

  private spawnTarget(): void {
    if (this.status !== 'ACTIVE') return;
    for (const oldTarget of this.activeTargetEntities()) oldTarget.chainLightningGroup = undefined;
    let emoji = this.drawEmoji();
    this.scannerHint = '';
    this.scannerEmoji = null;
    this.scannerEmojiRemainingMs = 0;
    this.oddOutSharedCategories = null;
    if (this.activeCultIds.includes('HASTUR')) {
      try {
        const clusterSize = Math.max(2, this.config.oddOut.clusterSize + this.modifierRuntime.value('oddOutClusterSize'));
        const cluster = buildOddOutCluster(this.catalog, this.layoutRng, clusterSize);
        emoji = cluster.outlier;
        this.oddOutSharedCategories = cluster.sharedCategories;
        if (this.hasturBossEncounter) {
          const clusterHexcodes = new Set([...cluster.members, cluster.outlier].map((entry) => entry.hexcode));
          const absent = this.catalog.filter((entry) => entry.primaryCategories.includes(cluster.sharedCategories.main) && !clusterHexcodes.has(entry.hexcode));
          const matching = this.catalog.filter((entry) => entry.primaryCategories.includes(cluster.sharedCategories.main));
          this.scannerEmoji = absent.length ? this.layoutRng.pick(absent) : matching.length ? this.layoutRng.pick(matching) : null;
          this.scannerEmojiRemainingMs = this.scannerEmoji ? this.hasturScannerWindowMs() : 0;
        }
        this.scannerHint = `Main: ${cluster.sharedCategories.main} · Sub: ${cluster.sharedCategories.sub} · Color: ${cluster.sharedCategories.color}`;
        for (const member of cluster.members) this.addAmbient(member);
      } catch {
        // Small test catalogs may not contain a valid cluster; production data validation guarantees one.
      }
    }
    const elapsed = this.roundDurationMs - (this.timers.getChannel('round')?.remainingMs ?? this.roundDurationMs);
    for (const mechanic of this.mechanics) mechanic.onTargetSpawn(elapsed);
    const targetSide = this.activeCultIds.includes('TECH') ? this.randomSplitSide() : undefined;
    const targetSize = this.variedSize(this.config.spawn.targetSizePx, this.config.spawn.targetSizeVariancePx);
    const target = this.createFieldEntity(emoji, 'TARGET', targetSize, targetSide);
    if (this.cthulhuTentaclesActive?.()) {
      target.tentacled = this.cthulhuTargetSpawns % Math.max(1, this.config.cthulhu.tentacledTargetInterval - 1) === 0;
      if (target.tentacled) target.tentacledUntilMs = this.simulationTimeMs + this.config.cthulhu.overlayLifetimeMs;
      this.cthulhuTargetSpawns += 1;
    }
    this.onIntruderSpawned?.(target.id);
    const foolBoonStacks = this.modifierRuntime.count('FOOL_S_BOON');
    if (foolBoonStacks) this.onTemporaryBoonGranted?.(target.id, foolBoonStacks);
    if (this.pendingRumpelBoonGrants) {
      this.onTemporaryBoonGranted?.(target.id, this.pendingRumpelBoonGrants);
      this.pendingRumpelBoonGrants = 0;
    }
    this.currentTarget = target;
    this.registerHitbox(target);
    if (this.activeCultIds.includes('LILITH')) {
      this.fecundityCopy = this.createFieldEntity(emoji, 'TARGET', targetSize, targetSide);
      if (target.tentacled) { this.fecundityCopy.tentacled = true; this.fecundityCopy.tentacledUntilMs = target.tentacledUntilMs; }
      this.onIntruderSpawned?.(this.fecundityCopy.id);
      if (foolBoonStacks) this.onTemporaryBoonGranted?.(this.fecundityCopy.id, foolBoonStacks);
      this.registerHitbox(this.fecundityCopy);
      this.fecundityGroupId = `fecundity-${target.id}`;
      this.events.emit('TARGET_SPAWNED', { entityId: this.fecundityCopy.id, slotId: this.fecundityGroupId, hexcode: emoji.hexcode });
    } else {
      this.fecundityCopy = null;
      this.fecundityGroupId = target.id;
    }
    this.intrudingTargets = [];
    const distinctIntruders = this.modifierRuntime.count('INTRUDING_INTRUDERS') + Math.max(0, Math.floor(this.modifierRuntime.value('oddOutClusters')));
    const usedEmojis = [target.emoji, ...(this.fecundityCopy ? [this.fecundityCopy.emoji] : [])];
    for (let index = 0; index < distinctIntruders; index += 1) {
      const emoji = this.drawDistinctEmoji(usedEmojis);
      usedEmojis.push(emoji);
      const entity = this.createFieldEntity(emoji, 'TARGET', targetSize, targetSide);
      if (target.tentacled) { entity.tentacled = true; entity.tentacledUntilMs = target.tentacledUntilMs; }
      this.intrudingTargets.push(entity);
      if (foolBoonStacks) this.onTemporaryBoonGranted?.(entity.id, foolBoonStacks);
      this.registerHitbox(entity);
      this.events.emit('TARGET_SPAWNED', { entityId: entity.id, slotId: this.fecundityGroupId, hexcode: emoji.hexcode });
    }
    // Loki's 2 Cents adds same-emoji copies. Keep them as ordinary target
    // entities so they share the slot timer, hit testing, and excision lifecycle.
    const lokiCopies = Math.max(0, Math.floor(this.modifierRuntime.value('copies')));
    for (let index = 0; index < lokiCopies; index += 1) {
      const copy = this.createFieldEntity(target.emoji, 'TARGET', targetSize, targetSide);
      if (target.tentacled) { copy.tentacled = true; copy.tentacledUntilMs = target.tentacledUntilMs; }
      this.intrudingTargets.push(copy);
      if (foolBoonStacks) this.onTemporaryBoonGranted?.(copy.id, foolBoonStacks);
      this.registerHitbox(copy);
      this.events.emit('TARGET_SPAWNED', { entityId: copy.id, slotId: this.fecundityGroupId, hexcode: emoji.hexcode });
    }
    this.clearArrowMarkers('SPOTOUT_ARROW');
    this.spawnSpotOutArrows();
    this.clearArrowMarkers('POINTOUT_ARROW');
    this.spawnPointOutArrows();
    this.ensureTentacledOverlays();
    this.assignDoubleAgentTargets();
    const extraCopyCount = Math.max(0, this.activeTargetEntities().length - 1);
    const targetDurationMs = this.shrinkDurationMs
      + (this.activeCultIds.includes('LILITH') ? this.modifierRuntime.value('duplicateExpirySeconds') * extraCopyCount * 1_000 : 0);
    this.timers.registerChannel({
      id: 'target-shrink', kind: 'SHRINK', remainingMs: targetDurationMs,
      totalDurationMs: targetDurationMs, isFrozen: false,
      onExpire: () => this.expireTarget(this.fecundityGroupId),
    });
    this.events.emit('TARGET_SPAWNED', { entityId: target.id, slotId: this.fecundityGroupId, hexcode: emoji.hexcode });
    this.spawnMirrorPhantoms(target);
    this.spawnImposterCopies(target);
    // This chance is game-wide; its ambient spirit has no target/pair ownership.
    if (this.untiedAmbientRng.next() < this.config.spawn.untiedAmbientPerTargetChance) this.spawnAmbient();
    this.ensureTentaclePopulation();
    this.ensureTentacledOverlays();
    this.tryChainLightning();
  }

  private tryChainLightning(): void {
    const stacks = this.modifierRuntime.count('CHAIN_LIGHTNING');
    if (!stacks) return;
    const profile = chainLightningProfile(stacks);
    const targets = this.activeTargetEntities();
    if (targets.length < profile.minimumTargets || this.rng.next() >= profile.chance) return;
    const shuffled = this.layoutRng.shuffle(targets);
    const linked = shuffled.slice(0, Math.min(profile.maximumTargets, shuffled.length));
    const group = `chain-lightning-${this.fecundityGroupId}`;
    linked.forEach(target => { target.chainLightningGroup = group; });
  }

  private hasturEncounterBlank(): boolean {
    return this.hasturBossEncounter && this.homecoming && this.bossPhase?.() === 2;
  }

  private hasturScannerWindowMs(): number {
    const base = this.bossPhase?.() === 2 ? this.config.hastur.p2ScannerWindowMs
      : this.homecoming ? this.config.hastur.homecomingP1ScannerWindowMs : this.config.hastur.p1ScannerWindowMs;
    return Math.max(500, base + this.modifierRuntime.value('clueWindowSeconds') * 1000);
  }

  private spawnAmbient(): void {
    if (this.status !== 'ACTIVE' || !this.hasAmbientSpace()) return;
    const targetHexcode = this.currentTarget?.emoji.hexcode;
    const categories = this.oddOutSharedCategories;
    const categoryMatches = categories
      ? this.catalog.filter((emoji) => matchesOddOutCategories(emoji, categories))
      : this.catalog;
    const candidates = categoryMatches.filter((emoji) => emoji.hexcode !== targetHexcode);
    const fallback = categoryMatches.length ? categoryMatches : this.catalog;
    const emoji = this.ambientLayoutRng.pick(candidates.length ? candidates : fallback);
    this.addAmbient(emoji);
    this.assignDoubleAgentTargets();
  }

  private spawnMirrorPhantoms(target: MutableFieldEntity): void {
    const count = Math.floor(this.modifierRuntime.value('phantomCount'));
    for (let index = 0; index < count && this.hasAmbientSpace(); index += 1) {
      const phantom = this.createFieldEntity(target.emoji, 'DECOY', target.size, target.side);
      phantom.x = clamp(target.x + (index % 2 ? -1 : 1) * target.size * (index + 1), target.size, this.fieldWidth - target.size);
      phantom.y = clamp(target.y + (index % 2 ? 1 : -1) * target.size, target.size, this.fieldHeight - target.size);
      phantom.normalizedX = phantom.x / this.fieldWidth;
      phantom.normalizedY = phantom.y / this.fieldHeight;
      phantom.ambientLifetimeMs = 1_500;
      this.ambientEntities.push(phantom);
      this.registerHitbox(phantom);
    }
  }

  private spawnImposterCopies(target: MutableFieldEntity): void {
    const stacks = this.modifierRuntime.count('IMPOSTER_IMPASTA');
    for (let index = 0; index < stacks && this.hasAmbientSpace(); index += 1) {
      const imposter = this.addAmbientEntity(target.emoji);
      if (!imposter) continue;
      const group = [imposter, ...this.ambientEntities.filter(entity => entity.id === imposter.mirrorId)];
      for (const copy of group) {
        copy.size = target.size;
        copy.opacity = Math.min(0.9, 0.35 + stacks * 0.15);
        copy.modifierMarker = 'IMPOSTER_IMPASTA';
        copy.ambientLifetimeMs = this.timers.getChannel('target-shrink')?.remainingMs ?? this.shrinkDurationMs;
        this.hitboxes.unregister(copy.id);
        this.registerHitbox(copy);
      }
    }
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
    const candidates = this.ambientEntities.filter(entity => !entity.modifierMarker && entity.role !== 'TARGET' && entity.role !== 'DECOY');
    if (!candidates.length) return;
    const lifetime = Math.max(1_000, 5_000 + this.modifierRuntime.value('pointOutArrowLifetimeSeconds') * 1_000);
    for (let index = 0; index < stacks; index += 1) {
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
      arrow.arrowRemainingMs = lifetime;
      arrow.arrowTotalMs = lifetime;
      arrow.ambientLifetimeMs = Number.MAX_SAFE_INTEGER;
      this.ambientEntities.push(arrow);
      this.registerHitbox(arrow);
    }
  }

  private addModifierCorruption(thirds: number): void {
    if (thirds > 0) this.soulLedgerProgress = 0;
    this.modifierCorruptionThirds += Math.max(0, thirds);
    this.events.emit('CORRUPTION_ADDED', { amount: thirds / 3, total: this.modifierCorruptionThirds / 3 });
    while (this.modifierCorruptionThirds >= 3 && this.status === 'ACTIVE') {
      this.modifierCorruptionThirds -= 3;
      this.loseHeartDirect();
      if (this.modifierRuntime.count('FEVERED_WHISPERS') >= 3 && this.status === 'ACTIVE') this.modifierCorruptionThirds = 1;
    }
  }

  private healModifierCorruption(): void {
    if (this.modifierCorruptionThirds > 0) this.modifierCorruptionThirds -= 1;
    this.events.emit('CORRUPTION_HEALED', { amount: 1 / 3, total: this.modifierCorruptionThirds / 3 });
  }

  private hasAmbientSpace(): boolean {
    const slots = this.activeCultIds.includes('TECH') ? 2 : 1;
    const regularAmbientCount = this.ambientEntities.filter(entity => entity.modifierMarker !== 'SPOTOUT_ARROW' && entity.modifierMarker !== 'POINTOUT_ARROW').length;
    return regularAmbientCount + slots <= this.config.spawn.ambientCount;
  }

  private addAmbient(emoji: EmojiEntity): void {
    const original = this.addAmbientEntity(emoji);
    const fecundityChance = Math.min(0.9, this.config.fecundity.ambientCopyChance + this.modifierRuntime.value('fecundityAmbientCopyChance'));
    if (this.activeCultIds.includes('LILITH') && this.fecundityAmbientRng.next() < fecundityChance) {
      if (original) this.addAmbientEntity(emoji, original.id);
    }
  }

  private addAmbientEntity(emoji: EmojiEntity, ambientCopyOfEntityId?: string): MutableFieldEntity | undefined {
    if (!this.hasAmbientSpace()) return undefined;
    const side = this.activeCultIds.includes('TECH') ? (this.ambientLayoutRng.int(0, 2) === 0 ? 'LEFT' : 'RIGHT') : undefined;
    const ambient = this.createFieldEntity(emoji, 'AMBIENT', this.variedSize(this.config.spawn.ambientSizePx, this.config.spawn.ambientSizeVariancePx, this.ambientLayoutRng), side, this.ambientLayoutRng);
    ambient.ambientCopyOfEntityId = ambientCopyOfEntityId;
    this.ambientEntities.push(ambient);
    this.registerHitbox(ambient);
    if (side) {
      const mirror: MutableFieldEntity = {
        ...ambient,
        id: `ambient-${this.nextId++}`,
        x: this.fieldWidth - ambient.x,
        normalizedX: 1 - ambient.normalizedX,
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

  private ensureTentacledOverlays(): void {
    if (!this.tentaclesActive()) return;
    const entities = this.allFieldEntities();
    let missing = Math.min(this.minimumActiveTentacleOverlays(), entities.length) - entities.filter((entity) => entity.tentacled).length;
    for (const entity of entities) {
      if (missing <= 0) break;
      if (!entity.tentacled && (entity.tentacleImmuneUntilMs ?? 0) <= this.simulationTimeMs) {
        entity.tentacled = true;
        entity.tentacledUntilMs = this.simulationTimeMs + this.config.cthulhu.overlayLifetimeMs;
        missing -= 1;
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

  private prideFlagIntervalMs(stacks: number): number { return Math.max(1_000, 6_000 - stacks * 1_000); }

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
      this.exciseTarget(target.id, 0);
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
      this.nextCursorPinAtMs += 5_000;
    }
  }

  private machineLaserIntervalMs(): number {
    return Math.max(500, 2_000 - Math.max(0, this.modifierRuntime.count('THE_MACHINE_IS_A_DEADLY_LASER') - 1) * 200);
  }

  private machineLaserX(): number | null {
    if (!this.modifierRuntime.active('THE_MACHINE_IS_A_DEADLY_LASER') || this.simulationTimeMs >= this.machineLaserExpiresAtMs) return null;
    const duration = Math.max(1, this.machineLaserExpiresAtMs - this.machineLaserStartAtMs);
    return Math.max(0, Math.min(this.fieldWidth, (this.simulationTimeMs - this.machineLaserStartAtMs) / duration * this.fieldWidth));
  }

  private tickMachineLaser(): void {
    const stacks = this.modifierRuntime.count('THE_MACHINE_IS_A_DEADLY_LASER');
    if (!stacks) { this.machineLaserExpiresAtMs = 0; this.lastMachineLaserX = null; return; }
    if (this.simulationTimeMs < this.nextMachineLaserAtMs) return;
    const persistenceMs = 800 + (stacks - 1) * 300;
    this.machineLaserStartAtMs = this.simulationTimeMs;
    this.machineLaserExpiresAtMs = this.simulationTimeMs + persistenceMs;
    this.nextMachineLaserAtMs = this.simulationTimeMs + this.machineLaserIntervalMs();
    this.machineLaserContactAtMs = Math.max(this.machineLaserContactAtMs, this.simulationTimeMs);
    this.lastMachineLaserX = this.machineLaserX();
  }

  private checkMachineLaserMouseContact(): void {
    const laserX = this.machineLaserX();
    if (laserX === null) { this.lastMachineLaserX = null; return; }
    const previousX = this.lastMachineLaserX;
    this.lastMachineLaserX = laserX;
    const mouse = this.mousePosition;
    if (!mouse || mouse.y < 0 || mouse.y > this.fieldHeight || this.simulationTimeMs < this.machineLaserContactAtMs) return;
    const minX = previousX === null ? laserX : Math.min(previousX, laserX);
    const maxX = previousX === null ? laserX : Math.max(previousX, laserX);
    if (mouse.x < minX - 10 || mouse.x > maxX + 10) return;
    this.addModifierCorruption(1);
    this.machineLaserContactAtMs = this.simulationTimeMs + 350;
    this.lastOutcome = 'Laser hit the mouse · +1/3 corruption';
  }

  private tickPopHelper(): void {
    const helpers = Math.floor(this.modifierRuntime.value('helperCount'));
    if (helpers <= 0 || this.modifierRuntime.value('autoclickersDisabled') > 0 || this.simulationTimeMs < this.nextPopHelperAtMs) return;
    const interval = Math.max(250, 1_000 - (helpers - 1) * 250);
    this.nextPopHelperAtMs = this.simulationTimeMs + interval;
    const target = this.activeTargetEntities().find(entity => entity.bubble) ?? this.currentTarget;
    if (target) this.clickAt(target.x, target.y, true);
  }

  private tickMachineLearning(): void {
    const stacks = this.modifierRuntime.count('MACHINE_LEARNING');
    if (!stacks || this.modifierRuntime.value('autoclickersDisabled') > 0 || this.simulationTimeMs < this.nextMachineLearningAtMs) return;
    const intervalMs = Math.max(1_000, 9_000 - (stacks - 1) * 1_500);
    this.nextMachineLearningAtMs = this.simulationTimeMs + intervalMs;
    const errorRate = this.humanClickCount ? this.missedClickCount / this.humanClickCount : 0;
    let choosesError = false;
    for (let roll = 0; roll < stacks; roll += 1) if (this.layoutRng.next() < errorRate) choosesError = true;
    if (choosesError) {
      const ambient = this.ambientEntities.find(entity => entity.role === 'AMBIENT');
      if (ambient) this.removeAmbient(ambient);
      this.addModifierCorruption(3);
      this.lastOutcome = 'Machine Learning struck an ambient · +1 corruption';
      return;
    }
    const target = this.currentTarget;
    if (target) this.clickAt(target.x, target.y, true);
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
    for (const id of candidates) this.modifierRuntime.disable(id, 5_000);
  }

  private updateHelpingBubble(): void {
    if (!this.hoveredTargetId || !this.modifierRuntime.active('HELPING_BUBBLE')) return;
    const stacks = this.modifierRuntime.count('HELPING_BUBBLE');
    const hoverThresholdMs = Math.max(350, 500 - (stacks - 1) * 75);
    if (this.simulationTimeMs - this.hoveredSinceMs >= hoverThresholdMs) this.showHelpingRing(this.hoveredTargetId);
  }

  private nextUnlockIntervalMs(): number {
    const fourWay = this.modifierRuntime.count('PLEASE_UNLOCK_RITUAL') >= 2 && this.modifierRuntime.active('W4Y');
    return fourWay ? this.layoutRng.int(2_000, 4_001) : this.layoutRng.int(3_000, 6_001);
  }

  private tickUnlockSlider(): void {
    const stacks = this.modifierRuntime.count('PLEASE_UNLOCK_RITUAL');
    if (!stacks || this.unlockDirection || this.simulationTimeMs < this.nextUnlockAtMs) return;
    const choices: UnlockDirection[] = stacks >= 2 && this.modifierRuntime.active('W4Y')
      ? ['LEFT', 'RIGHT', 'UP', 'DOWN'] : ['LEFT', 'RIGHT'];
    this.unlockDirection = choices[this.layoutRng.int(0, choices.length)]!;
    this.unlockDragStart = null;
  }

  private updateCoralLine(): void {
    const stacks = this.modifierRuntime.count('CORAL_CORRALLING') || (this.tentacleCoralRopesActive() ? 1 : 0);
    if (!stacks) { this.coralLineY = null; return; }
    if (this.coralLineY !== null && this.simulationTimeMs >= this.coralLineExpiresAtMs) this.coralLineY = null;
    if (this.simulationTimeMs < this.nextCoralLineAtMs) return;
    this.coralLineY = this.layoutRng.int(12, Math.max(13, this.fieldHeight - 11));
    this.coralLineExpiresAtMs = this.simulationTimeMs + 1_000;
    this.nextCoralLineAtMs = this.simulationTimeMs + Math.max(250, 2_500 / Math.pow(2, stacks - 1));
  }

  private tickCornerTendril(): void {
    const stacks = this.modifierRuntime.count('CORNER_TENDRIL');
    if (!stacks) { this.nextCornerTendrilAtMs = 0; this.cornerTendrilExpiresAtMs = 0; return; }
    if (this.nextCornerTendrilAtMs <= 0) this.nextCornerTendrilAtMs = this.simulationTimeMs + 5_000;
    if (this.simulationTimeMs < this.nextCornerTendrilAtMs) return;
    for (const entity of this.allFieldEntities()) {
      if (entity.modifierMarker === 'SPOTOUT_ARROW' || entity.modifierMarker === 'POINTOUT_ARROW') continue;
      const size = entity.size * entity.visualScale;
      const padY = Math.min(size / 2, this.fieldHeight / 2);
      const left = entity.side === 'RIGHT' ? this.fieldWidth / 2 : 0;
      const right = entity.side === 'LEFT' ? this.fieldWidth / 2 : this.fieldWidth;
      const minX = Math.ceil(left + Math.min(size / 2, (right - left) / 2));
      const maxX = Math.floor(right - Math.min(size / 2, (right - left) / 2));
      entity.x = this.layoutRng.int(minX, Math.max(minX + 1, maxX + 1));
      entity.y = this.layoutRng.int(Math.ceil(padY), Math.max(Math.ceil(padY) + 1, Math.floor(this.fieldHeight - padY) + 1));
      entity.normalizedX = entity.x / this.fieldWidth;
      entity.normalizedY = entity.y / this.fieldHeight;
      this.registerHitbox(entity);
    }
    for (const arrow of this.ambientEntities) {
      const target = this.ambientEntities.find(entity => entity.id === arrow.arrowTargetId) ?? this.activeTargetEntities().find(entity => entity.id === arrow.arrowTargetId);
      if (target) { arrow.arrowTargetX = target.x; arrow.arrowTargetY = target.y; }
    }
    this.cornerTendrilExpiresAtMs = this.simulationTimeMs + 600;
    this.nextCornerTendrilAtMs = this.simulationTimeMs + Math.max(750, 5_000 / stacks);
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
        this.onIntruderSpawned?.(target.id);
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
    return this.tentSoCruelStacks() >= 2 && this.fecundityActive() && (this.bossPhase?.() ?? 0) >= 2;
  }

  private showHelpingRing(targetId: string): void {
    this.helpingRingUntilMs.set(targetId, this.simulationTimeMs + 1_000 + this.modifierRuntime.value('ringDurationSeconds') * 1_000);
  }

  private isSoulSuppressedOnNextExcise(): boolean {
    if (!this.modifierRuntime.active('SOUL_TITHE_DEBT')) return false;
    const cadence = Math.max(1, 5 + this.modifierRuntime.value('soulSuppressionCadence'));
    return (this.successfulExcisions + 1) % cadence === 0;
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

  private resolveUnRecundity(): void {
    const stacks = this.modifierRuntime.count('UN_RE_CUNDITY');
    while (this.handledUnRecundityStacks < stacks && this.currentTarget) {
      this.handledUnRecundityStacks += 1;
      const remainingTargets = this.activeTargetEntities().length;
      // Fecundity activated by Loki's 2 Cents is an added copy; native Lilith
      // copies and the Homecoming pair are protected as the starting amount.
      const minimum = this.homecoming || this.cult === 'LILITH' || this.requestedCultStack.includes('LILITH') ? 2 : 1;
      const hasCopyAddingHazard = this.modifierRuntime.active('LOKI_S_2_CENTS') || this.modifierRuntime.active('INTRUDING_INTRUDERS');
      if (!hasCopyAddingHazard || remainingTargets - 1 < minimum) {
        this.onOneShotBoonResolved?.('UN_RE_CUNDITY', true);
        continue;
      }
      const extraIntruder = this.intrudingTargets.pop();
      if (extraIntruder) {
        this.hitboxes.unregister(extraIntruder.id);
        this.onIntruderResolved?.(extraIntruder.id);
      } else if (minimum === 1 && this.fecundityCopy) {
        this.hitboxes.unregister(this.fecundityCopy.id);
        this.onIntruderResolved?.(this.fecundityCopy.id);
        this.fecundityCopy = null;
      } else if (remainingTargets > minimum) {
        this.hitboxes.unregister(this.currentTarget.id);
        this.onIntruderResolved?.(this.currentTarget.id);
        this.currentTarget = null;
      }
      this.onOneShotBoonResolved?.('UN_RE_CUNDITY', false);
      if (!this.currentTarget) this.spawnTarget();
    }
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
    const x = rng.int(minX, Math.max(minX + 1, maxX + 1));
    const y = rng.int(Math.ceil(paddingY), Math.max(Math.ceil(paddingY) + 1, Math.floor(this.fieldHeight - paddingY)));
    return {
      id: `${role.toLowerCase()}-${this.nextId++}`, emoji, role, x, y, size, visualScale: this.growthScale(0), side,
      normalizedX: x / this.fieldWidth, normalizedY: y / this.fieldHeight,
      ambientElapsedMs: 0,
      ambientLifetimeMs: role === 'AMBIENT'
        ? this.ambientLifetimeRng.int(this.config.spawn.ambientLifetimeMinMs, this.config.spawn.ambientLifetimeMaxMs + 1)
        : 0,
    };
  }

  private registerHitbox(entity: MutableFieldEntity): void {
    const size = Math.max(1, entity.size * entity.visualScale * (1 + (entity.bubble ? this.modifierRuntime.value('hitboxExpansionPercent') : 0))
      + this.modifierRuntime.value('clickRadius'));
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
      width: size, height: size, untilMs: now + this.graceBufferMs,
    });
  }

  private exciseTarget(entityId: string, soulsAlreadyAwarded = 1, suppressSoul = false): void {
    const isPrimary = this.currentTarget?.id === entityId;
    const isCopy = this.fecundityCopy?.id === entityId;
    const isIntruding = this.intrudingTargets.some(entity => entity.id === entityId);
    if (!isPrimary && !isCopy && !isIntruding) return;
    this.events.emit('TARGET_EXCISED', { entityId });
    for (const arrow of this.ambientEntities.filter(entity => entity.modifierMarker === 'SPOTOUT_ARROW' && entity.arrowTargetId === entityId)) {
      this.removeAmbient(arrow);
    }
    this.onIntruderResolved?.(entityId);
    this.onTargetExcised?.(entityId);
    const clearedEntity = this.activeTargetEntities().find(entity => entity.id === entityId);
    if (clearedEntity) this.addClickAbsorber(clearedEntity, this.simulationTimeMs);
    const girlyPopActive = this.activeCultIds.includes('CTHULHU');
    this.successfulExcisions += 1;
    if (!girlyPopActive && !suppressSoul) {
      this.soulWallet.add(soulsAlreadyAwarded);
      this.events.emit('SOUL_AWARDED', { amount: soulsAlreadyAwarded, awardGroupId: this.fecundityGroupId });
      if (this.activeCultIds.includes('LILITH')) this.mechanics.find((mechanic) => mechanic.cult === 'LILITH')?.recordSoulAward(this.fecundityGroupId, soulsAlreadyAwarded);
    }
    const titheCadence = Math.max(1, 6 + this.modifierRuntime.value('excisionCadence'));
    if (this.modifierRuntime.active('SOUL_TITHE') && this.successfulExcisions % titheCadence === 0) {
      this.soulWallet.add(1);
      this.events.emit('SOUL_AWARDED', { amount: 1, awardGroupId: this.fecundityGroupId });
    }
    if (this.modifierRuntime.active('SOUL_LEDGER')) {
      this.soulLedgerProgress += 1;
      if (this.soulLedgerProgress >= 5) {
        this.soulLedgerProgress -= 5;
        this.soulLedgerReserve += this.modifierRuntime.value('reserveSouls');
      }
    }
    this.hitboxes.unregister(entityId);
    this.lastOutcome = '+1 Soul';
    if (isPrimary) this.currentTarget = null;
    if (isCopy) this.fecundityCopy = null;
    if (isIntruding) this.intrudingTargets = this.intrudingTargets.filter(entity => entity.id !== entityId);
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
    if (!this.currentTarget || this.status !== 'ACTIVE') return;
    if (this.fecundityGroupId !== entityId) return;
    this.humanClickCount += 1;
    this.missedClickCount += 1;
    const foolBlightStacks = this.modifierRuntime.count('FOOL_S_BLIGHT');
    if (foolBlightStacks) this.onPermanentBlightGenerated?.(foolBlightStacks);
    this.pendingRumpelBoonGrants = this.activeTargetEntities().length * this.modifierRuntime.count('RUMPEL_S_BARGAIN');
    this.events.emit('TARGET_EXPIRED', { entityId });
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
    this.lastOutcome = 'Target escaped';
    this.loseHeart('EXPIRED');
    if (this.status === 'ACTIVE') this.spawnTarget();
  }

  private removeAmbient(entity: MutableFieldEntity): void {
    this.hitboxes.unregister(entity.id);
    this.eyeMarkerTargets.delete(entity.id);
    if (entity.mirrorId) this.hitboxes.unregister(entity.mirrorId);
    this.ambientEntities = this.ambientEntities.filter((candidate) => candidate.id !== entity.id && candidate.id !== entity.mirrorId);
    this.lastOutcome = 'Ambient spirit clicked';
  }

  private triggerTentacle(entity: MutableFieldEntity): void {
    this.humanClickCount += 1;
    this.missedClickCount += 1;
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
    return Math.round(base / (this.tentSoCruelStacks() >= 2 ? 1.2 : 1));
  }

  private nextAmbientSpawnDelay(): number {
    return this.layoutRng.int(this.config.spawn.ambientSpawnMinMs, this.config.spawn.ambientSpawnMaxMs + 1);
  }

  private loseHeart(reason: 'MISCLICK' | 'EXPIRED'): void {
    const eyeEsp = this.mechanics.find((mechanic) => mechanic.cult === 'NYARLATHOTEP');
    if (eyeEsp && reason === 'MISCLICK') {
      this.soulLedgerProgress = 0;
      const corruption = eyeEsp.failure();
      this.events.emit('CORRUPTION_ADDED', { amount: 1 / 3, total: corruption.corruption });
      if (corruption.losesHeart) this.loseHeartDirect();
      this.lastOutcome = corruption.losesHeart ? 'Corruption consumed a Heart' : `Corruption ${(corruption.corruption * 3).toFixed(0)}/3 · clue revealed`;
      return;
    }
    this.lastOutcome = reason === 'MISCLICK' ? '-1 Heart · wrong spirit' : '-1 Heart · target escaped';
    this.loseHeartDirect();
  }

  private loseHeartDirect(): void {
    if (this.modifierRuntime.value('heartLossPrevention') > 0 && !this.vesselWardUsed) { this.vesselWardUsed = true; this.lastOutcome = 'Vessel Ward prevented Heart loss'; return; }
    this.heartTentacled = false;
    this.soulLedgerProgress = 0;
    this.mechanics.find((mechanic) => mechanic.cult === 'NYARLATHOTEP')?.resetCorruption();
    this.hearts = Math.max(0, this.hearts - 1);
    this.events.emit('HEART_LOST', { remaining: this.hearts, amount: 1 });
    if (this.hearts === 0) this.finishBadEnd();
  }

  private finishRound(): void {
    if (this.status !== 'ACTIVE') return;
    if (this.soulLedgerReserve > 0) {
      this.soulWallet.add(this.soulLedgerReserve);
      this.events.emit('SOUL_AWARDED', { amount: this.soulLedgerReserve, awardGroupId: 'SOUL_LEDGER' });
      this.soulLedgerReserve = 0;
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
    this.timers.unregisterChannel('round');
    this.timers.unregisterChannel('target-shrink');
  }

  private drawEmoji(): EmojiEntity {
    if (this.deck.length === 0) this.deck = this.deckRng.shuffle(this.catalog);
    return this.deck.pop() as EmojiEntity;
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

