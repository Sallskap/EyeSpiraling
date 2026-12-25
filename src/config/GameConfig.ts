/** All rule values are centralized so later gameplay milestones do not hard-code tuning. */
export const GAME_CONFIG = {
  difficultyProfile: { default: 'standard' as DifficultyProfile, active: ['standard', 'homecoming'] as readonly DifficultyProfile[], optIn: ['nightmare_insanity'] as readonly DifficultyProfile[] },
  presentation: { title: 'EyeSpiraling', canvasBackground: '#09090b' },
  hearts: { max: 3 },
  standardRound: { count: 5, durationMs: 48_000, intruderShrinkMs: 10_000 },
  bossRound: { durationMs: 100_000, intruderShrinkMs: 7_000, phase2RemainingMs: 50_000 },
  hazardCurve: { totalActiveAfterRound: [0, 1, 3, 6, 10], draftsPerVisit: [1, 2, 3, 4, 5] },
  campaign: { heartsResetAtRoundStart: true, soulsPersistBetweenRounds: true, allCultsUnlocked: false, finalStageUnlocked: false },
  input: { graceBufferMs: 200 },
  simulation: { fixedStepMs: 16 },
  spawn: { activeTargetsAtStart: 1, initialAmbientCount: 15, ambientCount: 30, ambientSpawnMinMs: 350, ambientSpawnMaxMs: 1_600, ambientLifetimeMinMs: 6_000, ambientLifetimeMaxMs: 8_000, targetSizePx: 36, targetSizeVariancePx: 4, ambientSizePx: 36, ambientSizeVariancePx: 5, maxEmojiScale: 2, targetZIndex: 100, ambientZIndex: 0, nextTargetOn: ['excise', 'expire'], untiedAmbientPerTargetChance: 0.35 },
  fecundity: { copies: 2, sharedShrinkTimer: true, ambientCopyChance: 0.5 },
  girlyPop: { hitsToClearPerTarget: 2, soulsPerHit: 1 },
  spotDifference: { scannerFlashMs: 500, baseAnomalyCount: 1, extraCopiesStayOnOriginalSide: true },
  oddOut: { clusterSize: 7, extraClustersForIntruderIncrease: true, previousCategoryPenaltyMs: 100 },
  pinball: {
    pointsPerSoul: 1_000,
    bumperPoints: 100,
    drainCooldownMs: 3_000,
    drainHeartPenalty: 1,
    zeroScoreHeartLoss: 1,
    scoreBufferAfterHeartLoss: 400,
  },
  dagon: { startingPoints: 200, p1ExciseBonusPoints: 100, p1DrainPerSec: 50, p2DrainPerSec: 100, overdriveDrainPerSec: 200, otherMinigameP2Multiplier: 2, otherMinigameOverdriveMultiplier: 4 },
  hastur: { p1ScannerWindowMs: 5_000, p2ScannerWindowMs: 1_000, homecomingP1ScannerWindowMs: 3_000, phase1ScannerCategoryIsAbsentFromCluster: true },
  eyeEsp: { corruptionPerFailure: 1 / 3, resetAfterHeartLoss: true, resetAtRoundEnd: true, expiryAdvancesNextTargetClue: true, expiryDoesNotRevealLaterClueForExpiredTarget: true },
  godMachine: { blurStrength: 0.25, puzzleRows: 3, puzzleColumns: 3 },
  cthulhu: { tentaclesAnchorToHealthHeart: true, tentaclesCanAppearOnAmbientAndTarget: true, tentacledTargetInterval: 2, tentacledAmbientChance: 0.65, overlayLifetimeMs: 1_000, overlayCooldownMs: 2_000, minimumActiveOverlays: 5 },
  nyarlathotep: { forcedHazardPicks: 10, phaseTwoHomecomingShuffleMs: 10_000, shopLongRogueliteStyleVisit: true, inventoryShownBelowHearts: true },
  shop: {
    firstRoundStartsImmediately: false,
    initialSouls: 10,
    defaultModifierStackLimit: 3,
    preservesSoulsBetweenRounds: true,
  },
  gauntlet: {
    roundCount: 6,
    durationMs: 100_000,
    intruderShrinkMs: 5_000,
    overdriveMs: 50_000,
    allCultsUnlocked: true,
    finalStageUnlocked: true,
    shopRequiresBoonDuringGauntlet: true,
    hazardPicksPerShop: [1, 2, 3, 4, 5, 6, 0],
    shopAccessDuringAzathoth: true,
  },
  azathoth: { durationMs: 180_000, intruderExpiryBonusMs: 1_000, phaseBoundariesRemainingMs: [120_000, 60_000], phase3UsesBossOverdrives: true, trueBadEndingAtZeroHearts: true },
  impostor: { clueOrder: ['MAIN', 'SUB', 'COLOR'], skipAlreadyShownClues: true, sharesClusterTraits: true },
  /** Static Flicker blanks every scanner on a fixed beat; more copies bring the blanks closer together. */
  staticFlicker: { periodMs: 3_000, perStackMs: 500, minimumPeriodMs: 1_000, blankMs: 350 },
  audio: { implementation: 'stub' },
  modifiers: { shrinkExpiryMitigationUsesRegistryHook: true },
  endingCompositions: { useOpenMojiLayers: true, allowPositionedTextAsciiAndSvg: true },
} as const;

export type DifficultyProfile = 'standard' | 'homecoming' | 'nightmare_insanity';
export function difficultyEnabled(profile: DifficultyProfile, gate: DifficultyProfile): boolean {
  return profile === gate || (profile === 'homecoming' && gate === 'standard');
}

export function dagonNonPinballDrainMultiplier(phase: number, homecoming: boolean): number {
  if (phase < 2) return 1;
  return homecoming ? GAME_CONFIG.dagon.otherMinigameOverdriveMultiplier : GAME_CONFIG.dagon.otherMinigameP2Multiplier;
}

export type TargetExpiryEncounter = 'STANDARD' | 'BOSS' | 'AZATHOTH';
/** Base target window before any active Boon, Blight, or mechanic adjustments. */
export function targetExpiryMs(encounter: TargetExpiryEncounter): number {
  if (encounter === 'BOSS') return GAME_CONFIG.bossRound.intruderShrinkMs;
  if (encounter === 'AZATHOTH') return GAME_CONFIG.bossRound.intruderShrinkMs + GAME_CONFIG.azathoth.intruderExpiryBonusMs;
  return GAME_CONFIG.standardRound.intruderShrinkMs;
}

export type GameConfig = typeof GAME_CONFIG;
