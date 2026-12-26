import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { assetRegistry, emojiAssetId, registerEmojiAssets } from '../assets/AssetRegistry';
import { BossCyclePanel } from './BossCyclePanel';
import { GAME_CONFIG, dagonNonPinballDrainMultiplier, targetExpiryMs } from '../config/GameConfig';
import { GameStateMachine } from '../core/GameStateMachine';
import { EventBus } from '../core/EventBus';
import type { GameState } from '../core/GameStateMachine';
import { SoulWallet } from '../core/SoulWallet';
import { SeededRng } from '../core/Rng';
import { CampaignManager, type CampaignSnapshot } from '../core/CampaignManager';
import { RoundEngine, type CultId, type RoundSnapshot } from '../core/RoundEngine';
import { DraftManager, type SavedShop } from '../modifiers/DraftManager';
import { modeCompositionHas } from '../modifiers/ModifierRuntime';
import { BLIGHT_CATALOG, BOON_CATALOG, MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { formatComponentSynergies } from '../modifiers/SynergyReveal';
import { SYNERGY_CATALOG } from '../modifiers/SynergyCatalog';
import { shouldIgnoreHotkey } from './menuKeyboard';
import { EyesLayer, EyesShield, useEyes } from './Eyes';
import { endingBeat, ritualScene, type Cutscene } from '../story/cutscenes';
import type { EyeArea } from '../story/eyes';
import { NYARL_SHOP_ART, NYARL_SHOP_LINES, PATRON_LINES, lineFor, patronMood, portraitSrc, type PortraitKey } from '../story/patronLines';
import { modifierBasePrice } from '../modifiers/ShopEngine';
import { BossEngine } from '../mechanics/BossEngine';
import { ModalPauseGate, type BlockingModalId } from '../mechanics/BossBlueprint';
import { GauntletManager } from '../mechanics/GauntletManager';
import { PinballWidget } from '../minigames/PinballWidget';
import { ActiveMinigameAbility, ChesterChessGame, PaulPoolGame, minigameSlowFactor } from '../mechanics/TestMinigames';
import { ChessWidget } from './ChessWidget';
import { PoolWidget } from './PoolWidget';
import { MinesWidget } from './MinesWidget';
import { MinaMinesGame, minesConfigOf, type MinesConfig } from '../mechanics/MinaMines';
import { clearInventoryAfterCollapse, nextTestRoundNumber, parseSavedTestInventory, sortTestModifiers, TEST_INVENTORY_STORAGE_KEY, toggleTestActiveCult } from './testCultSetup';
import { roundCounterText } from './roundCounter';
import { canPinballAdvance, shouldActivatePinball } from '../minigames/pinballAvailability';
import { initializeHudCollisionSetting, initializeHudSnapSetting, setHudCollisionEnabled, setHudSnapToWallsEnabled, reflowDocks, useDraggableDock } from './useDraggableDock';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { BottomScanner, blindspotOverridesScannerProtection, modifierPreviewState, scannerInventoryForcesCategoryMode } from './BottomScanner';
import { AssetGallery } from './AssetGallery';
import { RitualCanvas } from './RitualCanvas';
import { PuzzlePrison } from './PuzzlePrison';
import { PinballTable } from './PinballTable';
import { TitleScreen } from './TitleScreen';
import { RandallsPinballDungeons } from './RandallsPinballDungeons';
import { SaveFileFlow } from './SaveFileFlow';
import { deleteSaveFile, findSaveFile, loadChallengeSlots, persistChallengeSlots, recordAchievementFlag, saveResumeDestination, updateStoredSaveFile, type SaveFile } from './saveFiles';
import { PINBALL_PARTS, PinballBoard, pinballPartCenterLabel, pinballPartKindLabel, pinballPartSockets, pinballPartRotationDeg, rollPinballBlightParts, rollPinballBoonOffers, type PinballBoardSave, type PinballPart, type PinballPartSpec, type PinballPartType } from '../mechanics/PinballBoard';
import { beginRotationDial, finishRotationDial, rotationDialAngle, updateRotationDial, type PinballRotationDialState } from './pinballRotationDial';
import { canAccessPinballShop, canEditPinballBoard, pinballPartCost, purchasePinballPart, requiredPinballBlights } from '../mechanics/PinballBoard';
import { persistScannersHidden, readScannersHidden } from './scannerVisibility';
import { pinballRailMode } from './pinballRailLayout';
import { FirstTriggerGate, type MinigameTrigger } from '../mechanics/FirstTriggerGate';
import { fieldBackground, fieldBackgroundFromAssets } from './fieldBackground';
import { modifierInventoryPreviewItems, VITAL_SIGNS_BLIGHTS_LABEL } from './vitalSigns';
import { shouldShowCoralLines } from '../mechanics/CthulhuRules';
import { directionalIndicationRules, shouldShowSpotDifferenceDirection } from '../mechanics/CultMechanics';
import { beginHomecomingOpeningShop, cancelHomecomingOpeningShop as rollbackHomecomingOpeningShop, homecomingInitialRemainingMs, homecomingLaunchBlockReason, launchHomecomingOpeningShop, type HomecomingOpeningShop } from './homecomingLaunch';
import { escapeMenuAction } from './menuKeyboard';
import { advanceNyaRcolepticSchedule, canOpenMidRoundShop, initialNyaRcolepticSchedule, rollbackShopSouls, roundProgress, runProgress, shopCanvasClass, shopPausesGameplay, showsBossPhase, snapshotShopSouls, usesPricedBoonBundleShop, type NyaRcolepticSchedule } from './shopPause';
import './boss.css';
import { FieldFx, clickEffect, type FieldFxHandle } from './FieldFx';
import { EventOverlay } from './EventOverlay';
import { RunEvents, SWARM_TAG, type DeskAccess } from '../events/RunEvents';
import { EVENTS, eventById, type EventDef } from '../events/EventCatalog';
import { DAILY_BOONS, dailyKit, dailyLabel, dailyOf, dateKeyOf } from '../meta/daily';
import { borrowable, sinByKey, type SinKey } from '../events/SinCatalog';
import { BEATEN_MAX, beatenCount, challengeOf, noteChallenge } from '../meta/challenges';
import { dropMeta, CULT_NAMES, CULT_TITLES, cultChanged, cultName, chosenSins, dailyRecord, draevilLimit, withCult, type RunCarry, type RunMeta, freshMeta, loadMeta, loadSettings, lockedIds, noteCodex, newRun, settleRun, storeMeta, storeSettings, unlockEverything, type CultKey, type MetaSave, type PatronKey, type Settings, type XpGain } from '../meta/progress';
import { Codex } from './Codex';
import { PracticeScreen } from '../practice/PracticeScreen';
import { DraevilthPanel } from './DraevilthPanel';
import { CultLevel, DailyBrief, DailyPanel, RevealScreen, UnlockEverything, XpSummary } from './Progress';

const CULTS: readonly { id: CultId; name: string; description: string }[] = [
  { id: 'LILITH', name: CULT_TITLES.LILITH.name, description: 'The First Covenant' },
  { id: 'CTHULHU', name: CULT_TITLES.CTHULHU.name, description: 'The sleeping deep' },
  { id: 'TECH', name: CULT_TITLES.TECH.name, description: 'A perfect machine' },
  { id: 'HASTUR', name: CULT_TITLES.HASTUR.name, description: 'The distant king' },
  { id: 'BROTHERHOOD', name: CULT_TITLES.BROTHERHOOD.name, description: 'A hidden order' },
  { id: 'NYARLATHOTEP', name: CULT_TITLES.NYARLATHOTEP.name, description: 'The crawling chaos' },
  { id: 'TEST', name: 'TEST', description: 'Unrestricted testing' },
];
const CULT_BADGES: Readonly<Record<PatronKey, string>> = { LILITH: '1F411', CTHULHU: '1F419', TECH: '1F916', HASTUR: '1F3AD', BROTHERHOOD: '1F420', NYARLATHOTEP: '1F408' };
const GAUNTLET_CULTS: readonly CultId[] = ['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'BROTHERHOOD', 'NYARLATHOTEP'];

function validModifierInventory(boons: readonly string[], blights: readonly string[]) {
  return {
    boons: boons.filter(id => !!MODIFIER_REGISTRY.getBoon(id)),
    hazards: blights.filter(id => !!MODIFIER_REGISTRY.getHazard(id)),
  };
}

const emptyRound: RoundSnapshot = {
  modeComposition: { std: false, oddOut: false, eyeSpy: false, activeCount: 0, composed: false, spatialLayer: null, targetLayer: null, scannerLayer: null, clickDamageToCorruption: false },
  status: 'READY', cult: 'LILITH', roundNumber: 1, hearts: GAME_CONFIG.hearts.max, maximumHearts: GAME_CONFIG.hearts.max,
  souls: GAME_CONFIG.shop.initialSouls, roundRemainingMs: 0, roundDurationMs: GAME_CONFIG.standardRound.durationMs, targetRemainingMs: 0, intrudingSpawnRemainingMs: 0, oddOutSpawnRemainingMs: 0, doubleAgentSpawnRemainingMs: 0, target: null, additionalTargets: [], scannerAdditionalTargets: [], targets: [], ambient: [], lastOutcome: '',
  scannerClue: 'COLOR', scannerVisible: true, scannerOddOutVisible: true, scannerOpacity: 0, corruption: 0, scannerHint: '', synergyMaskedBadges: [], directionalClueMasked: false, scannerUsesTaxonomy: false, scannerOddOutClues: null, scannerEmoji: null, splitField: false, quadrantSplit: false, cursorLocked: false, laserX: null, laserTelegraphing: false, laserHalf: 'UPPER', scannerFlicker: null, coralReachPx: 12, unlockDirection: null, unlockProgress: 0, unlockHandleRadiusPx: 36, canvasBlur: 0, coralLineY: null, coralLine: null, cornerTendrilProgress: null, cornerTendrilTelegraph: false, heartTentacled: false, activeSynergies: [],
};

function DragGrip({ handleRef, label }: { handleRef: RefObject<HTMLElement>; label: string }) {
  return <button ref={handleRef as RefObject<HTMLButtonElement>} class="drag-grip" type="button" aria-label={`Drag ${label}`} title="Drag to reposition this panel." onPointerDown={event => event.stopPropagation()}>⠿</button>;
}

function SecondaryDragGrip({ handleRef, label }: { handleRef: RefObject<HTMLElement>; label: string }) {
  return <button ref={handleRef as RefObject<HTMLButtonElement>} class="drag-grip dock-secondary-grip" type="button" aria-label={`Alternate drag handle for ${label}`} title={`Alternate drag handle for ${label}`} onPointerDown={event => event.stopPropagation()}>⠿</button>;
}

interface RoundStart { run: RunMeta | null; souls: number; boons: string[]; blights: string[]; pinballBoard: PinballBoardSave | null; shop: unknown; events: unknown; nyaRcoleptic: NyaRcolepticSchedule }
export function App() {
  const [titleDestination, setTitleDestination] = useState<'EYESPIRALING' | 'RANDALL_DUNGEONS'>('EYESPIRALING');
  const [catalog, setCatalog] = useState<EmojiEntity[]>([]);
  const [loadError, setLoadError] = useState('');
  const [cult, setCult] = useState<CultId>('LILITH');
  const [runCultId, setRunCultId] = useState<CultId | null>(null);
  const [round, setRound] = useState<RoundSnapshot>(emptyRound);
  const [seed, setSeed] = useState('');
  const [message, setMessage] = useState('Choose a patron to begin your first ritual.');
  const [showGallery, setShowGallery] = useState(false);
  const [showHomecomingSetup, setShowHomecomingSetup] = useState(false);
  const [homecomingStartRound, setHomecomingStartRound] = useState(1);
  const [homecomingTimePercent, setHomecomingTimePercent] = useState(0);
  const [homecomingSetupError, setHomecomingSetupError] = useState('');
  const [gamePhase, setGamePhase] = useState<GameState>('TITLE');
  const [showSaveFiles, setShowSaveFiles] = useState<false | 'SAVES' | 'CHALLENGES'>(false), [givingUp, setGivingUp] = useState<(() => void) | null>(null);
  const [activeSaveId, setActiveSaveId] = useState<string | null>(null), challenge = challengeOf(activeSaveId);
  const [campaign, setCampaign] = useState<CampaignSnapshot | null>(null);
  const [pinballView, setPinballView] = useState({ score: 0, active: false, cooldownMs: 0 });
  /** The part offers of a shop being reopened from a save. */
  const savedPartOffersRef = useRef<PinballPartSpec[] | null>(null);
  const [pinballShopOffers, setPinballShopOffers] = useState(() => rollPinballBoonOffers());
  const [inventory, setInventory] = useState<{ boons: readonly string[]; hazards: readonly string[] }>({ boons: [], hazards: [] });
  const [temporaryHazardIds, setTemporaryHazardIds] = useState<readonly string[]>([]);
  const [reselectionBoonsRemaining, setReselectionBoonsRemaining] = useState(0);
  const [pixelBackground, setPixelBackground] = useState<{color:string;light:boolean}|null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [hudCollision, setHudCollision] = useState(initializeHudCollisionSetting);
  const [hudSnapToWalls, setHudSnapToWalls] = useState(initializeHudSnapSetting);
  const [hideAllScanners, setHideAllScanners] = useState(readScannersHidden);
  const [paused, setPaused] = useState(false);
  const { eyes, view: eyesView } = useEyes(), [playerName, setPlayerName] = useState<string | null>(null);
  const [bossPrompt, setBossPrompt] = useState<{ id: BlockingModalId; expiresAt: number } | null>(null);
  const [puzzlePrisonActive, setPuzzlePrisonActive] = useState(false);
  const [hollowEnding, setHollowEnding] = useState(false);
  const [bossHud, setBossHud] = useState<{ phase: number; overdrive: boolean } | null>(null);
  const [shopOverlayOpen, setShopOverlayOpen] = useState(false);
  const [vaultProtectionOpen, setVaultProtectionOpen] = useState(false);
  const [vaultProtectionSelection, setVaultProtectionSelection] = useState<readonly string[]>([]);
  const [runtimeError, setRuntimeError] = useState('');
  const [hoverPreview, setHoverPreview] = useState<{ name: string; description: string; iconSrc?: string; componentSynergies?: readonly string[]; partPreview?: { icon: string; color: string; rotationDeg: number; flipX: boolean; flipY: boolean } } | null>(null);
  /** What was clicked stays on the scanner, to be read and scrolled, until it is clicked again or closed. Pointing at something else only covers it. */
  const [pinnedPreview, setPinnedPreview] = useState<typeof hoverPreview>(null), hoverPreviewRef = useRef<typeof hoverPreview>(null);
  const setModifierPreview = (next: typeof hoverPreview) => { hoverPreviewRef.current = next; setHoverPreview(next); };
  const togglePin = () => {
    const next = hoverPreviewRef.current; if (!next) return;
    const closing = pinnedPreview?.name === next.name; setPinnedPreview(closing ? null : next);
    // A finger never leaves the button, so closing clears what it is pointing at too.
    if (closing) setHoverPreview(null);
  };
  const modifierPreview = hoverPreview ?? pinnedPreview, previewPinned = !!pinnedPreview && modifierPreview?.name === pinnedPreview.name;
  const [rotationDial, setRotationDial] = useState<PinballRotationDialState | null>(null);
  const [testModifierKind, setTestModifierKind] = useState<'boon' | 'hazard'>('boon');
  const [testModifierId, setTestModifierId] = useState('');
  const [testCultStack, setTestCultStack] = useState<CultId[]>([]);
  const [testShopActive, setTestShopActive] = useState(false);
  const [minigameVersion, setMinigameVersion] = useState(0);
  const [abilityView, setAbilityView] = useState({ activeMs: 0, cooldownMs: 0 });
  const [pinballEditMode, setPinballEditMode] = useState(false);
  const [pinballShopExpanded, setPinballShopExpanded] = useState(true);
  const [placingPinballPart, setPlacingPinballPart] = useState<number | null>(null);
  const [placingPinballSocket, setPlacingPinballSocket] = useState<number | null>(null);
  const minigameAbilityRef = useRef(new ActiveMinigameAbility());
  const engineRef = useRef<RoundEngine | null>(null);
  const machineRef = useRef(new GameStateMachine());
  const campaignRef = useRef<CampaignManager | null>(null);
  const shopRef = useRef<DraftManager | null>(null);
  const soulWalletRef = useRef(new SoulWallet(GAME_CONFIG.shop.initialSouls));
  const vesselWardStateRef = useRef({ spent: false });
  const shopSoulsSnapshotRef = useRef<number>(GAME_CONFIG.shop.initialSouls);
  const homecomingOpeningShopRef = useRef(false);
  const homecomingOpeningPercentRef = useRef(0);
  const homecomingOpeningCheckpointRef = useRef<HomecomingOpeningShop | null>(null);
  /** What was owned when the Homecoming opening shop opened, for backing out of it. */
  const homecomingOpeningItemsRef = useRef<{ boons: readonly string[]; blights: readonly string[]; board: PinballBoardSave | null } | null>(null);
  const bossRef = useRef<BossEngine | null>(null);
  const bossModalGateRef = useRef(new ModalPauseGate());
  const gauntletRef = useRef<GauntletManager | null>(null);
  const pinballRef = useRef<PinballWidget | null>(null);
  const pinballBoardRef = useRef<PinballBoard | null>(null);
  const savedPinballFloorRef = useRef<1 | 2>(1);
  const chessRef = useRef<ChesterChessGame | null>(null);
  const poolRef = useRef<PaulPoolGame | null>(null);
  const poolRoundRef = useRef(-1);
  const minesRef = useRef<MinaMinesGame | null>(null);
  const handledPoolOutcomesRef = useRef(new WeakSet<object>());
  const firstTriggerGateRef = useRef(new FirstTriggerGate());
  const bossPhaseTriggerResetPendingRef = useRef(false);
  const pinballPartPurchasesRef = useRef(new Map<PinballPartType, number>());
  const fieldSizeRef = useRef({ width: 0, height: 0 });
  const topbarDock = useDraggableDock('topbar');
  const fieldDock = useDraggableDock('field');
  const vitalsDock = useDraggableDock('vitals');
  const contractDock = useDraggableDock('contract');
  const patronDock = useDraggableDock('patron');
  const fieldFxRef = useRef<FieldFxHandle | null>(null);
  const eventsRef = useRef(new RunEvents());
  const [liveEvent, setLiveEvent] = useState<{ event: EventDef; access: DeskAccess; seed: string; done: () => void } | null>(null);
  const [testEventId, setTestEventId] = useState(0);
  const metaRef = useRef<MetaSave>(freshMeta()), saveIdRef = useRef<string | null>(null);
  const [meta, setMeta] = useState<MetaSave>(metaRef.current);
  const [runSummary, setRunSummary] = useState<{ gain: XpGain | null; opened: CultKey | null; seen?: boolean } | null>(null);
  const putMeta = (next: MetaSave) => { metaRef.current = next; setMeta(next); storeMeta(saveIdRef.current, next); };
  const [showDaily, setShowDaily] = useState(false);
  /** The Daily Run being played, if this is one. It keeps its own date past midnight. */
  const dailyRun = () => { const date = metaRef.current.run?.daily; return date ? dailyOf(date) : null; };
  /** Hands over everything the day has given by this round. Doing it twice changes nothing. */
  const equipDaily = (roundNumber: number) => {
    const daily = dailyRun(), shop = shopRef.current;
    if (!daily || !shop) return;
    shop.restoreInventory(dailyKit(daily, roundNumber)); shop.setForcedHazardPicks(0);
    syncInventory();
  };
  const recordDaily = (done: { bestRound?: number; cleared?: boolean; attempts?: number }) => {
    const date = metaRef.current.run?.daily; if (!date) return;
    const had = dailyRecord(metaRef.current, date);
    putMeta({ ...metaRef.current, daily: { dateKey: date, attempts: had.attempts + (done.attempts ?? 0), bestRound: Math.max(had.bestRound, done.bestRound ?? 0), cleared: had.cleared || !!done.cleared } });
  };
  const [showSins, setShowSins] = useState<CultKey | null>(null), [fieldShake, setFieldShake] = useState(false), [stallTurn, setStallTurn] = useState(0);
  const carry = (): RunCarry => metaRef.current.run?.carry ?? {};
  const setCarry = (next: RunCarry) => { const run = metaRef.current.run; if (run) putMeta({ ...metaRef.current, run: { ...run, carry: next } }); };
  /** The sins at work now, with the one Homecoming has borrowed for this round. */
  const sinKeys = (): SinKey[] => { const run = metaRef.current.run; return run ? [...run.sins.map(sin => `${run.cult}${sin}` as SinKey), ...(run.carry.borrowed ? [run.carry.borrowed.key as SinKey] : [])] : []; };
  const hasSin = (key: SinKey) => sinKeys().includes(key);
  const borrowSin = (roundNumber: number) => {
    const run = metaRef.current.run;
    if (!run || run.cult !== 'HOMECOMING' || !run.sins.includes(2) || run.carry.borrowed?.round === roundNumber) return;
    const stack = GAUNTLET_CULTS.slice(0, roundNumber) as PatronKey[], pool = roundNumber > GAUNTLET_CULTS.length ? borrowable('HOMECOMING', stack) : borrowable(stack[stack.length - 1]!, stack);
    setCarry({ ...run.carry, borrowed: { round: roundNumber, key: pool[Math.floor(Math.random() * pool.length)]! } });
  };
  const applyShopSins = (shop: DraftManager) => shop.setSins({
    ...(hasSin('LILITH5') ? { perOwned: .2 } : {}), ...(hasSin('HASTUR5') ? { noRebates: true, surcharge: carry().skippedBoon ? 0 : .25 } : {}), ...(hasSin('BROTHERHOOD5') ? { flat: carry().purse ?? 0 } : {}), ...(hasSin('CTHULHU5') ? { reroll: 4 } : {}),
    plain: hasSin('NYARLATHOTEP1'), fake: hasSin('NYARLATHOTEP2'), late: hasSin('NYARLATHOTEP4'), noDiscounts: hasSin('NYARLATHOTEP5'), halfRefunds: hasSin('NYARLATHOTEP7'),
  });
  /** A campaign shop opens for the first time. Answers with what it has to say about it. */
  const openSinShop = (): string => {
    const shop = shopRef.current;
    if (!shop || metaRef.current.run?.daily) return '';
    applyShopSins(shop); shop.openSinShop();
    if (hasSin('LILITH5')) { shop.setForcedHazardPicks(shop.hazardsRemainingToTake + 1); setCarry({ ...carry(), sated: false }); }
    const { balance } = soulWalletRef.current, tax = hasSin('NYARLATHOTEP5') && balance > 30 ? Math.min(15, Math.floor(balance * .2)) : 0;
    if (tax) { soulWalletRef.current.spend(tax); setRound(current => ({ ...current, souls: soulWalletRef.current.balance })); }
    return tax ? ` Nyarlathotep takes ${tax} Souls at the door.` : '';
  };
  const sateAltar = () => { const shop = shopRef.current; if (!shop || carry().sated || soulWalletRef.current.balance < 15 || !shop.dropForcedPick()) return; soulWalletRef.current.spend(15); setCarry({ ...carry(), sated: true }); setRound(current => ({ ...current, souls: soulWalletRef.current.balance })); };
  const leaveSinShop = () => {
    const shop = shopRef.current; if (!shop) return;
    setCarry({ ...carry(), ...(hasSin('HASTUR5') && !shop.boonsBoughtHere ? { skippedBoon: true } : {}), ...(hasSin('TECH5') ? { ambient: soulWalletRef.current.balance > 0 ? Math.min(6, shop.boonsLeftHere) : 0 } : {}) });
  };
  /** Hexes the Sunken Purse put on the board, gone when the round is. */
  const purseHexesRef = useRef<number[]>([]);
  const dropPurseHexes = () => { for (const id of purseHexesRef.current) pinballBoardRef.current?.removeHex(id); purseHexesRef.current = []; };
  /** A round was survived: this round's leftovers go, and new ones are counted. */
  const settleSins = () => {
    const run = metaRef.current.run, start = runSetupRef.current?.start; dropPurseHexes();
    if (!run) return;
    const score = pinballRef.current?.score ?? null, hearts = engineRef.current?.snapshot().hearts ?? 3;
    const beyond = hasSin('HASTUR7') && hearts === 1 && start ? Math.max(0, soulWalletRef.current.balance - start.souls) : 0;
    putMeta({ ...metaRef.current, run: { ...run, baseline: run.baseline + beyond, carry: {
      ...(run.carry.skippedBoon ? { skippedBoon: true } : {}), ...(hasSin('BROTHERHOOD7') && score === 0 ? { corrupt: 1 } : {}),
      ...(hasSin('BROTHERHOOD5') && score !== null && score >= 500 ? { purse: Math.min(10, 2 * Math.floor(score / 500)), hexes: 1 } : {}) } } });
  };
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const saveSettings = (next: Partial<Settings>) => { const all = { ...settings, ...next }; setSettings(all); storeSettings(all); };
  const [codex, setCodex] = useState<{ start?: PatronKey; synergy?: string } | null>(null), [foundSynergies, setFoundSynergies] = useState<readonly string[]>([]), [practice, setPractice] = useState<string | null>(null), [offers, setOffers] = useState<readonly string[]>([]);
  const isLocked = (id: CultKey) => !meta.cults[id].unlocked;
  /** A shop that knows what this save has opened. */
  const newShop = () => { const shop = new DraftManager(crypto.randomUUID(), soulWalletRef.current); shop.setLocked(metaRef.current.run?.daily ? new Set() : lockedIds(metaRef.current, metaRef.current.run?.cult)); return shop; };
  /** Ends the run once: XP, and what a good ending opens. Later calls do nothing. */
  const endRun = (won: boolean, clears = true): XpGain | null => {
    // A Daily Run is anyone's to win, but only a patron this save has open counts as cleared.
    const run = metaRef.current.run, result = settleRun(metaRef.current, soulWalletRef.current.balance, { won, share: !won && (hasSin('NYARLATHOTEP7') || hasSin('HOMECOMING7')) ? 0 : 1, clears: clears && !(run?.daily && !metaRef.current.cults[run.cult].unlocked) });
    if (result.meta === metaRef.current) return null;
    putMeta(result.meta);
    setRunSummary({ gain: result.gain, opened: result.opened });
    return result.gain;
  };
  const pinballDock = useDraggableDock('pinball', pinballRef.current !== null);
  const chessDock = useDraggableDock('chess', chessRef.current !== null);
  const poolDock = useDraggableDock('pool', poolRef.current !== null);
  const minesDock = useDraggableDock('mines', minesRef.current !== null);
  const footerDock = useDraggableDock('footer');
  const createPinballWidget = (startingScore = 0) => {
    const board = pinballBoardRef.current ?? (pinballBoardRef.current = new PinballBoard());
    const pinball = new PinballWidget(startingScore, board);
    pinball.setEnabled(false);
    return pinball;
  };
  const MECHANICS = ['Fecundity', 'Girly-Pop', 'Spot the Difference', 'OddOut', 'Pinball', 'EyeSpy'];
  const saveEvents = () => { if (activeSaveId && cult !== 'TEST') updateStoredSaveFile(activeSaveId, { progress: { events: eventsRef.current.state } }); };
  /** What an event can reach before round `round`. Pinball parts only matter where Pinball runs. */
  const eventAccess = (when: 'pre' | 'post', round: number, homecoming: boolean): DeskAccess => {
    const shop = shopRef.current!, rounds = homecoming ? GAME_CONFIG.gauntlet.roundCount : GAME_CONFIG.standardRound.count + 1;
    const board = cult === 'BROTHERHOOD' || cult === 'TEST' || homecoming && round >= 5 ? pinballRef.current?.board ?? (pinballBoardRef.current ??= new PinballBoard()) : null;
    return { shop, wallet: soulWalletRef.current, board, when, round, rounds, foresee: () => {
      const next = round + 1;
      shop.configureDraft(next, homecoming, homecoming ? { cult: GAUNTLET_CULTS[next - 1] ?? cult, mechanics: MECHANICS.slice(0, next) } : { cult, ...(next > GAME_CONFIG.standardRound.count ? { boss: cult } : {}) });
      return shop.offeredBoons.map(item => item.id);
    } };
  };
  /** Shows this shop's event if it has one now. Answers false when there is nothing to show. */
  const offerEvent = (when: 'pre' | 'post', round: number, homecoming: boolean, done: () => void): boolean => {
    if (!shopRef.current || cult === 'TEST' || metaRef.current.run?.daily) return false;
    const access = eventAccess(when, round, homecoming), event = eventsRef.current.next(when, RunEvents.poolOf(cult, homecoming), access);
    saveEvents();
    if (!event) return false;
    setLiveEvent({ event, access, seed: `${round}-${Date.now()}`, done });
    return true;
  };
  const eventTakenRef = useRef(false);
  const eventFee = () => cult !== 'TEST' && hasSin('HOMECOMING5') ? 10 : 0;
  const closeEvent = () => {
    if (!liveEvent) return;
    if (eventFee() && !eventTakenRef.current) {
      const blights = Math.min(3, Math.floor(soulWalletRef.current.balance / 20));
      if (blights) { soulWalletRef.current.spend(blights * 20); setCarry({ ...carry(), blights: (carry().blights ?? 0) + blights }); setMessage(`The Last Banquet turns ${blights * 20} Souls into ${blights} Blight${blights === 1 ? '' : 's'} for the next round.`); }
    }
    eventTakenRef.current = false;
    eventsRef.current.close(liveEvent.event, liveEvent.access.round);
    syncInventory(); setMinigameVersion(version => version + 1);
    setRound(current => ({ ...current, souls: soulWalletRef.current.balance }));
    setLiveEvent(null);
    const { done } = liveEvent; done(); saveEvents();
  };
  const seedPinballShopBlights = (chosen: CultId, shopRound: number, mode: 'campaign' | 'homecoming') => {
    const board = pinballRef.current?.board ?? pinballBoardRef.current;
    if (!board || chosen === 'TEST') return;
    const daily = dailyRun();
    if (daily) {
      const rng = new SeededRng(`${daily.dateKey}-board-${shopRound}`), random = () => rng.next();
      const hexes = board.seedBlightsForRound(`${mode}:${chosen}:${shopRound}`, requiredPinballBlights(chosen, shopRound), random);
      // Nobody has to build anything: the Hexes go on by themselves, with a Charm for company.
      for (const part of hexes) board.placeAnywhere(part, random);
      if (hexes.length) board.placeAnywhere(board.addPart(rollPinballBoonOffers(random, 1)[0]!.type), random);
      setMinigameVersion(version => version + 1);
      return;
    }
    board.seedBlightsForRound(`${mode}:${chosen}:${shopRound}`, requiredPinballBlights(chosen, shopRound));
    setMinigameVersion(version => version + 1);
  };
  /** Hands the live cycles and patrons to the field in one place, so no listener can leave half of it behind. */
  const syncBossRules = (paused = bossModalGateRef.current.paused) => {
    const boss = bossRef.current?.snapshot(), setup = runSetupRef.current;
    if (boss) engineRef.current?.setBossCycleState(boss.activeCycles.map(cycle => cycle.id), paused, { patrons: boss.patrons, azathoth: boss.boss === 'AZATHOTH', homecoming: !!setup?.isGauntlet });
  };
  const closeBossPrompt = (accepted: boolean) => {
    const current = bossPrompt;
    if (!current) return;
    engineRef.current?.resolveBossPrompt(current.id, accepted);
    const gate = bossModalGateRef.current;
    gate.close();
    const next = gate.snapshot().active;
    setBossPrompt(next ? { id: next.id, expiresAt: Date.now() + next.expiresAt - gate.snapshot().now } : null);
    const stillPaused = gate.paused;
    syncBossRules(stillPaused);
    if (!stillPaused) { pausedRef.current = false; setPaused(false); }
  };
  useEffect(() => {
    if (!bossPrompt) return;
    const interval = window.setInterval(() => {
      const gate = bossModalGateRef.current;
      gate.tick(250);
      const active = gate.snapshot().active;
      if (active?.id !== bossPrompt.id) {
        engineRef.current?.resolveBossPrompt(bossPrompt.id, false); // No answer counts as no.
        setBossPrompt(active ? { id: active.id, expiresAt: Date.now() + active.expiresAt - gate.snapshot().now } : null);
        if (!active) { syncBossRules(false); pausedRef.current = false; setPaused(false); }
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [bossPrompt]);
  const menuDock = useDraggableDock('menu', showMenu, { coordinateSpace: 'viewport' });
  const syncInventory = () => {
    const manager = shopRef.current;
    if (!manager) return;
    const items = manager.inventory();
    setInventory({ boons: items.boons.map((item) => item.id), hazards: items.hazards.map((item) => item.id) });
    setTemporaryHazardIds(manager.temporaryHazards().map((item) => item.id));
  };
  const applyPinballBoardModifiers = (pinball: PinballWidget, boons: readonly string[]) => {
    if (boons.includes('PINBALL_SECOND_FLOOR_BOON')) pinball.board.unlockSecondFloor();
  };
  const persistTestInventory = (boons: readonly string[], hazards: readonly string[], cultStack = testCultStack) => {
    if (!activeSaveId) return;
    updateStoredSaveFile(activeSaveId, { progress: { testSetup: { boons: [...boons], hazards: [...hazards], cultStack: [...cultStack], shopActive: testShopActive } } });
  };

  useEffect(() => {
    if (!activeSaveId || cult !== 'TEST') return;
    const saved = shopRef.current?.testInventorySnapshot();
    if (saved) persistTestInventory(saved.boons, saved.hazards);
  }, [activeSaveId, cult, inventory.boons, inventory.hazards, testCultStack, testShopActive]);

  useEffect(() => { persistScannersHidden(hideAllScanners); }, [hideAllScanners]);

  useEffect(() => {
    const pinball = pinballRef.current;
    if (pinball) applyPinballBoardModifiers(pinball, inventory.boons);
    const chessStacks = inventory.hazards.filter(id => id === 'CHESTER_S_FAVORITE_GAME').length;
    const backlineStacks = inventory.hazards.filter(id => id === 'CHESTER_BACKLINE_BLIGHT').length;
    const pawnStacks = inventory.hazards.filter(id => id === 'CHESTER_PAWN_BLIGHT').length;
    const boonBacklineStacks = inventory.boons.filter(id => id === 'CHESTER_BACKLINE_BOON').length;
    const boonPawnStacks = inventory.boons.filter(id => id === 'CHESTER_PAWN_BOON').length;
    const promotionStacks = inventory.boons.filter(id => id === 'CHESTER_RANDOM_PROMOTION_BOON').length;
    const poolStacks = inventory.hazards.filter(id => id === 'PAUL_S_FAVORITE_GAME').length;
    const eight = inventory.hazards.includes('EIGHT_BALL_BLIGHT');
    const opponentWhite = inventory.hazards.includes('OPPONENT_WHITE_BLIGHT');
    const playerSide = opponentWhite ? 'black' : 'white';
    const dragStacks = inventory.boons.filter(id => id === 'POOL_DRAG_REDUCTION').length;
    const ballBounceStacks = inventory.boons.filter(id => id === 'POOL_BALL_BOUNCE').length;
    const wallBounceStacks = inventory.boons.filter(id => id === 'POOL_WALL_BOUNCE').length;
    const pocketRemovalStacks = inventory.hazards.filter(id => id === 'POOL_POCKET_REMOVAL').length;
    const poolOpponent = inventory.hazards.includes('POOL_OPPONENT');
    if (!chessStacks) chessRef.current = null;
    else if (chessRef.current?.stacks !== chessStacks || chessRef.current.backlineStacks !== backlineStacks || chessRef.current.pawnStacks !== pawnStacks || chessRef.current.playerSide !== playerSide || chessRef.current.boonBacklineStacks !== boonBacklineStacks || chessRef.current.boonPawnStacks !== boonPawnStacks || chessRef.current.randomPromotionStacks !== promotionStacks) {
      chessRef.current = new ChesterChessGame(chessStacks, undefined, backlineStacks, pawnStacks, playerSide, boonBacklineStacks, boonPawnStacks, promotionStacks);
    }
    if (!poolStacks) poolRef.current = null;
    else if (poolRef.current?.stacks !== poolStacks || poolRef.current.eightBallBlight !== eight || poolRef.current.opponentBlight !== poolOpponent || poolRef.current.pockets.length !== Math.max(1, 6 - Math.min(5, pocketRemovalStacks)) || poolRef.current.physics.dragStacks !== dragStacks || poolRef.current.physics.ballBounceStacks !== ballBounceStacks || poolRef.current.physics.wallBounceStacks !== wallBounceStacks || round.roundNumber !== poolRoundRef.current) {
      poolRef.current = new PaulPoolGame(poolStacks, eight, () => {
        if (firstTriggerGateRef.current.trigger === null) loseHeartToBoard(1);
      }, amount => engineRef.current?.awardSouls(amount, 'PAUL_POOL'), () => {
        if (firstTriggerGateRef.current.claim('POOL_LOSS')) restartCurrentRound(engineRef.current?.snapshot().hearts);
      }, { dragStacks, ballBounceStacks, wallBounceStacks }, poolOpponent, pocketRemovalStacks);
    }
    poolRoundRef.current = round.roundNumber;
    const mines = minesConfigOf(id => [...inventory.hazards, ...inventory.boons].filter(other => other === id).length);
    if (!mines) minesRef.current = null; else if (!minesRef.current?.same(mines)) minesRef.current = createMines(mines);
    if (chessRef.current) engineRef.current?.setChamberClockPaused(chessRef.current.chamberClockPaused);
    const run = runSetupRef.current;
    const pinballActive = shouldActivatePinball({
      brotherhoodCult: cult === 'BROTHERHOOD' || (cult === 'TEST' && testCultStack.includes('BROTHERHOOD')) || (run?.isGauntlet === true && (run.round >= 5 || GAUNTLET_CULTS.slice(0, run.round).includes('BROTHERHOOD'))),
      pinballBlight: inventory.hazards.includes('PINBALL_BLIGHT'),
      pinballBoon: inventory.boons.some(id => id === 'PINBALL_PARTS_BOON' || id === 'PINBALL_SECOND_FLOOR_BOON'),
      homecomingRound: run?.isGauntlet ? run.round : gauntletRef.current?.snapshot().round ?? 0,
      azathoth: run?.isAzathoth === true,
    });
    if (pinballActive && !pinballRef.current) {
      pinballRef.current = createPinballWidget(0);
      pinballRef.current.floor = savedPinballFloorRef.current;
      applyPinballBoardModifiers(pinballRef.current, inventory.boons);
      setPinballView({ score: 0, active: pinballRef.current.isActive, cooldownMs: pinballRef.current.cooldownRemainingMs });
    }
    else if (!pinballActive && pinballRef.current) { pinballRef.current.setEnabled(false); pinballRef.current = null; setPinballView({ score: 0, active: false, cooldownMs: 0 }); }
    setMinigameVersion(version => version + 1);
  }, [inventory.hazards, inventory.boons, round.roundNumber]);
  useEffect(() => {
    const homecomingPinball = ['GAUNTLET_ROUND', 'GAUNTLET_TRANSITION', 'SHOP'].includes(gamePhase)
      && (gauntletRef.current?.snapshot().round ?? 0) >= 5;
    const previewPinball = shouldActivatePinball({ brotherhoodCult: cult === 'BROTHERHOOD' || (cult === 'TEST' && testCultStack.includes('BROTHERHOOD')), pinballBlight: inventory.hazards.includes('PINBALL_BLIGHT'), pinballBoon: inventory.boons.some(id => id === 'PINBALL_PARTS_BOON' || id === 'PINBALL_SECOND_FLOOR_BOON'), homecomingRound: homecomingPinball ? gauntletRef.current?.snapshot().round ?? 5 : 0, azathoth: gamePhase === 'AZATHOTH' });
    if (previewPinball && !pinballRef.current) {
      pinballRef.current = createPinballWidget(0);
      pinballRef.current.floor = savedPinballFloorRef.current;
      applyPinballBoardModifiers(pinballRef.current, inventory.boons);
      setPinballView({ score: 0, active: pinballRef.current.isActive, cooldownMs: pinballRef.current.cooldownRemainingMs });
      setMinigameVersion(version => version + 1);
    } else if (!previewPinball && round.status === 'READY' && pinballRef.current) {
      pinballRef.current = null;
      setMinigameVersion(version => version + 1);
    }
  }, [cult, testCultStack, gamePhase, round.status, inventory.hazards, inventory.boons]);
  const currentModifierEntries = () => {
    const items = shopRef.current?.inventory();
    return items ? [...items.boons, ...items.hazards].map(modifier => ({ modifier })) : [];
  };
  const pausedRef = useRef(false);
  const pinballMenuOpenRef = useRef(showMenu);
  const pinballShopOpenRef = useRef(shopOverlayOpen);
  pinballMenuOpenRef.current = showMenu;
  pinballShopOpenRef.current = shopOverlayOpen;
  const puzzlePrisonRef = useRef(false);
  const bossPhaseRef = useRef(0);
  const nyarlaRandomizeMsRef = useRef(0);
  const nyaRcolepticScheduleRef = useRef<NyaRcolepticSchedule>(initialNyaRcolepticSchedule);
  const runSetupRef = useRef<{ cult: CultId; round: number; souls: number; hearts?: number; isBoss: boolean; isGauntlet: boolean; isAzathoth: boolean; homecomingTimePercent: number; /** Everything as it stood when the round began, for Restart Round. */ start: RoundStart; /** Hearts bought with Souls since then. */ heartsBought: number } | null>(null);
  pausedRef.current = paused;
  const pinballInputBlocked = () => {
    const liveRound = engineRef.current?.snapshot();
    const phase = machineRef.current.state;
    const gated = pinballMenuOpenRef.current || pinballShopOpenRef.current || bossModalGateRef.current.paused || eyes.busy;
    return !liveRound || !canPinballAdvance(pausedRef.current, liveRound.hearts, liveRound.status, phase, gated);
  };
  useEffect(() => {
    if (pinballInputBlocked()) pinballRef.current?.setEnabled(false);
  }, [paused, shopOverlayOpen, showMenu, bossPrompt, gamePhase, round.status]);

  useEffect(() => {
    let cancelled = false;
    fetch('/data/emoji_catalog.json').then((response) => {
      if (!response.ok) throw new Error(`Catalog request failed (${response.status})`);
      return response.json() as Promise<EmojiEntity[]>;
    }).then((entries) => {
      if (cancelled) return;
      registerEmojiAssets(entries);
      setCatalog(entries);
    }).catch((error: unknown) => {
      if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Could not load emoji catalog');
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const pinball = pinballRef.current;
      if (pinball) setPinballView({ score: pinball.score, active: pinball.isActive, cooldownMs: pinball.cooldownRemainingMs });
      setFieldShake(!!pinball && !pinball.isActive && pinball.cooldownRemainingMs > 0 && metaRef.current.run?.cult === 'BROTHERHOOD' && metaRef.current.run.sins.includes(6));
      setMinigameVersion(version => version + 1);
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreHotkey(event)) { pinballRef.current?.setEnabled(false); return; }
      if ((event.key === '1' || event.key === '2') && castFortune(event.key)) {
        event.preventDefault();
        return;
      }
      const pinball = pinballRef.current;
      if (!pinball) return;
      if (pinballInputBlocked()) { pinball.setEnabled(false); return; }
      pinball.setEnabled(true);
      if (['a', 'A'].includes(event.key)) {
        event.preventDefault();
        pinball.pressFlipper('left');
      }
      if (['d', 'D'].includes(event.key)) { event.preventDefault(); pinball.pressFlipper('right'); }
      setPinballView({ score: pinball.score, active: pinball.isActive, cooldownMs: pinball.cooldownRemainingMs });
    };
    const onKeyUp = (event: KeyboardEvent) => { const pinball = pinballRef.current; if (!pinball) return; if (['a','A'].includes(event.key)) pinball.releaseFlipper('left'); if (['d','D'].includes(event.key)) pinball.releaseFlipper('right'); };
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); };
  }, []);

  useEffect(() => {
    let frame = 0;
    let previous = 0;
    let carry = 0;
    const fixedStep = GAME_CONFIG.simulation.fixedStepMs;
    const animate = (now: number) => {
      try {
        if (previous > 0 && engineRef.current && !pausedRef.current && !eyes.busy) {
          const elapsed = now - previous;
          if (Number.isFinite(elapsed) && elapsed > 0) carry += Math.min(elapsed, 100);
          while (carry >= fixedStep && !pausedRef.current) {
            if (bossPhaseTriggerResetPendingRef.current) {
              firstTriggerGateRef.current.reset();
              bossPhaseTriggerResetPendingRef.current = false;
            }
            const ability = minigameAbilityRef.current;
            const minigameDelta = fixedStep * (ability.active ? minigameSlowFactor(currentModifierEntries().filter(entry => entry.modifier.id === 'MINIGAME_TIME_DILATION').length) : 1);
            engineRef.current.tick(fixedStep);
            const bossNow = bossRef.current?.snapshot();
            const brotherhood = bossNow?.patrons.TB ?? 0;
            const boards = engineRef.current.bossBoards;
            engineRef.current.setChamberClockPaused(!!chessRef.current?.chamberClockPaused && !bossNow);
            chessRef.current?.setRuleShift(boards.ruleShift);
            const pool = poolRef.current;
            if (pool && engineRef.current.snapshot().status === 'ACTIVE') {
              pool.setRuleShift(boards.ruleShift);
              pool.tick(minigameDelta);
              if (brotherhood && bossNow && pool.drainBossScore(minigameDelta, boards.poolDrain * dagonNonPinballDrainMultiplier(bossNow.phase, !!runSetupRef.current?.isGauntlet))) loseHeartToBoard(1);
              if (pool.consumeMissedTurn()) engineRef.current.bossTrigger('drain');
              if (pool.outcome === 'CLEAR' && !handledPoolOutcomesRef.current.has(pool) && firstTriggerGateRef.current.trigger === null) {
                handledPoolOutcomesRef.current.add(pool);
                resolveFirstMinigameTrigger(0, 'POOL_WIN');
              }
            }
            const mines = minesRef.current;
            if (mines && engineRef.current.snapshot().status === 'ACTIVE') {
              mines.setRuleShift(boards.ruleShift);
              mines.tick(minigameDelta);
              if (mines.consumeBlast()) engineRef.current.bossTrigger('drain');
              if (mines.outcome === 'CLEAR' && firstTriggerGateRef.current.trigger === null) resolveFirstMinigameTrigger(mines.rewardSouls, 'MINES_WIN');
            }
            const shopManager = shopRef.current;
            if (shopManager) {
              const stacks = shopManager.inventory().boons.filter(item => item.id === 'NYA_RCOLEPTIC_SHOP').length;
              const snapshot = engineRef.current.snapshot();
              const setup = runSetupRef.current;
              const progress = setup?.cult === 'TEST'
                ? roundProgress(snapshot.roundRemainingMs, snapshot.roundDurationMs)
                : runProgress(snapshot.roundNumber, setup?.isGauntlet ? GAME_CONFIG.gauntlet.roundCount : GAME_CONFIG.standardRound.count,
                  snapshot.roundRemainingMs, snapshot.roundDurationMs);
              const activePhase = ['ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND'].includes(machineRef.current.state);
              const scheduleResult = advanceNyaRcolepticSchedule(stacks, nyaRcolepticScheduleRef.current, progress,
                snapshot.status === 'ACTIVE' && progress < 1 && activePhase && !shopManager.isNyaRcolepticShopOpen);
              nyaRcolepticScheduleRef.current = scheduleResult.schedule;
              if (scheduleResult.trigger !== null) {
                shopSoulsSnapshotRef.current = snapshotShopSouls(soulWalletRef.current.balance);
                const firstVisit = shopManager.openNyaRcolepticShop();
                if (firstVisit && currentModifierEntries().filter(entry => entry.modifier.id === 'VAULT_LOCK').length >= 2) {
                  const volatileMultiplier = Math.max(1, currentModifierEntries().filter(entry => entry.modifier.id === 'VOLATILE_DECK').length);
                  soulWalletRef.current.add(50 * volatileMultiplier);
                  setRound(current => ({ ...current, souls: soulWalletRef.current.balance }));
                }
                setShopOverlayOpen(true);
                pausedRef.current = true;
                setPaused(true);
                pinballRef.current?.setEnabled(false);
                setMessage('Nyarcoleptic Shop opened. The ritual is paused while you browse.');
                carry = 0;
                break;
              }
            }
            const bossPatternScale = bossRef.current?.snapshot().boss === 'AZATHOTH' ? engineRef.current?.bossPatternCadenceScale() ?? 1 : 1;
            bossRef.current?.tick(fixedStep, bossPatternScale, engineRef.current.roundRemainingMs);
            const bossSnapshot = bossRef.current?.snapshot();
            if (bossSnapshot?.boss === 'NYARLATHOTEP') {
              if (bossSnapshot.phase !== bossPhaseRef.current) {
                if (bossSnapshot.phase === 2) {
                  shuffleInventory();
                }
                bossPhaseRef.current = bossSnapshot.phase;
                nyarlaRandomizeMsRef.current = 0;
              } else if (bossSnapshot.phase === 2 && runSetupRef.current?.isGauntlet) {
                nyarlaRandomizeMsRef.current += fixedStep;
                const shuffleIntervalMs = GAME_CONFIG.nyarlathotep.phaseTwoHomecomingShuffleMs;
                if (nyarlaRandomizeMsRef.current >= shuffleIntervalMs) {
                  nyarlaRandomizeMsRef.current -= shuffleIntervalMs;
                  shuffleInventory();
                }
              }
            }
            gauntletRef.current?.tick(fixedStep);
            const pinball = pinballRef.current;
            if (pinball) {
              const liveRound = engineRef.current.snapshot();
              const phase = machineRef.current.state;
              const gated = pinballMenuOpenRef.current || pinballShopOpenRef.current || bossModalGateRef.current.paused;
              const simulationAllowed = canPinballAdvance(pausedRef.current, liveRound.hearts, liveRound.status, phase, gated);
              pinball.setEnabled(simulationAllowed);
              if (simulationAllowed) {
                const boss = bossRef.current?.snapshot();
                // Conduit Fatigue: Dagon's second phase grows half as much.
                const eased = eventsRef.current.has(50) && boss?.boss === 'DAGON' && boss.phase === 2 ? (boss.passiveDrainPerSecond - GAME_CONFIG.dagon.p1DrainPerSec) / 2 : 0;
                const drainRate = ((boss?.passiveDrainPerSecond ?? 0) - eased) * boards.pinballDrain;
                if (drainRate > 0 && pinball.baseDrainRatePerSecond === 0) pinball.score = Math.max(pinball.score, GAME_CONFIG.dagon.startingPoints - (pinball.events.houseEdge ?? 0));
                pinball.baseDrainRatePerSecond = drainRate;
                pinball.setBossRules(boards);
                const wasCaught = pinball.ballCaught;
                pinball.tick(minigameDelta);
                if (pinball.ballCaught !== wasCaught) { setPinballEditMode(pinball.ballCaught); if (!pinball.ballCaught) setPlacingPinballPart(null); setMinigameVersion(version => version + 1); }
                if (pinball.consumeScoreThreshold()) resolveFirstMinigameTrigger(0);
                const soulMilestones = pinball.consumeSoulMilestones();
                if (soulMilestones) engineRef.current.awardSouls(soulMilestones, 'PINBALL');
                const charmSouls = pinball.consumeCharmSouls();
                if (charmSouls) engineRef.current.awardSouls(charmSouls, 'RIVET_TOLERANCE');
                const heartLosses = pinball.consumeHeartLosses();
                if (heartLosses) loseHeartToBoard(heartLosses);
                for (const event of pinball.consumeBossEvents()) {
                  if (event === 'flipped-gain' || event === 'flipped-loss') { signSurgeRef.current = event === 'flipped-gain' ? 15 : -15; engineRef.current.bossTrigger('flipped-hit'); }
                  else engineRef.current.bossTrigger(event);
                }
              }
            }
            ability.tick(fixedStep);
            carry -= fixedStep;
          }
        }
      } catch (error) {
        const details = error instanceof Error ? error.message : String(error);
        console.error('[EyeSpiraling] Simulation loop failed; gameplay paused safely.', error);
        pausedRef.current = true;
        setPaused(true);
        setRuntimeError(details || 'Unknown simulation error');
        setMessage('The simulation hit an error and was paused. Restart the round to continue safely.');
      } finally {
        previous = now;
        frame = requestAnimationFrame(animate);
      }
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, []);

  const signSurgeRef = useRef(15);
  /** Side games cost Hearts, except while RuleFlip turns losing into winning. */
  const loseHeartToBoard = (amount: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.bossBoards.ruleFlip) engine.awardSouls(1 + Math.floor(Math.random() * 15), 'RULEFLIP');
    else engine.loseExternalHearts(amount);
  };
  const createMines = (config: MinesConfig) => new MinaMinesGame(config, () => { if (firstTriggerGateRef.current.trigger === null) loseHeartToBoard(1); });
  const shuffleInventory = () => {
    shopRef.current?.randomizeInventory();
    engineRef.current?.setModifiers(currentModifierEntries());
    syncInventory();
  };
  const transitionTo = (next: GameState) => {
    if (machineRef.current.state !== next) machineRef.current.transition(next);
    if (next === 'SHOP') { setPinballShopOffers(savedPartOffersRef.current ?? rollPinballBoonOffers()); savedPartOffersRef.current = null; }
    setGamePhase(next);
    const freeze = next === 'SHOP' || next === 'DRAFT' || next === 'RESET' || next === 'ROUND_ENDING' || next === 'GAUNTLET_TRANSITION';
    if (!shopOverlayOpen) { pausedRef.current = freeze; setPaused(freeze); }
  };

  /** Everything owned for good, and the shop it came from. Souls are saved next to it, so the two always match. */
  const ownedProgress = (closed = false) => {
    const shop = shopRef.current, owned = shop?.permanent();
    return {
      boons: [...(owned?.boons ?? inventory.boons)], blights: [...(owned?.blights ?? inventory.hazards)],
      pinballBoard: (pinballRef.current?.board ?? pinballBoardRef.current)?.serialize() ?? null,
      shop: shop ? { ...shop.saveShop(closed || machineRef.current.state === 'SHOP', closed), parts: pinballShopOffers.map(part => part.type) } : null,
    };
  };
  const castFortune = (key: '1' | '2'): boolean => {
    const cast = engineRef.current?.castFortuneHotkey(key) ?? false;
    if (cast && key === '1' && runSetupRef.current) runSetupRef.current.heartsBought += 1;
    return cast;
  };
  const putBoard = (saved: PinballBoardSave | null) => {
    const board = saved ? new PinballBoard() : null;
    if (board && saved) board.restore(saved);
    pinballBoardRef.current = board; pinballRef.current = null;
    pinballPartPurchasesRef.current.clear();
    for (const part of board?.acquiredParts ?? []) pinballPartPurchasesRef.current.set(part.type, (pinballPartPurchasesRef.current.get(part.type) ?? 0) + 1);
  };
  const launchRound = (chosen: CultId, roundNumber: number, souls: number, isBoss: boolean, isGauntlet = false, isAzathoth = false, homecomingPercentElapsed = 0, initialHearts?: number, selectedTestCults: readonly CultId[] = [], deferInitialSpawns = false) => {
    if (chosen === 'TEST' && (isGauntlet || isAzathoth || isBoss)) throw new Error('TEST mode is isolated from patron and Homecoming encounters');
    if (chosen !== 'TEST' && metaRef.current.run && !metaRef.current.run.played) putMeta({ ...metaRef.current, run: { ...metaRef.current.run, played: true } });
    shopSoulsSnapshotRef.current = snapshotShopSouls(soulWalletRef.current.balance);
    dropPurseHexes(); if (isGauntlet || isAzathoth) borrowSin(roundNumber);
    const start: RoundStart = { run: metaRef.current.run, souls: soulWalletRef.current.balance, ...ownedProgress(true), events: eventsRef.current.state, nyaRcoleptic: nyaRcolepticScheduleRef.current };
    // A round that is quit starts again from here, so this is the last thing saved about what you own until it ends.
    // Azathoth resumes at the sixth round instead, so that round's save stays.
    if (activeSaveId && !isAzathoth) updateStoredSaveFile(activeSaveId, { progress: { lastCult: chosen, runCultId: runCultId ?? (chosen === 'TEST' ? null : chosen), lastRound: roundNumber, round: roundNumber, souls, shopSoulsSnapshot: shopSoulsSnapshotRef.current, homecomingRound: null, homecomingTimePercent: null, runActive: true, vesselWardSpent: vesselWardStateRef.current.spent, ...(chosen === 'TEST' ? {} : ownedProgress(true)) } });
    firstTriggerGateRef.current.reset();
    bossPhaseTriggerResetPendingRef.current = false;
    const mechanicByCult: Readonly<Record<CultId, string>> = { LILITH: 'Fecundity', CTHULHU: 'Girly-Pop', TECH: 'Spot the Difference', HASTUR: 'OddOut', BROTHERHOOD: 'Pinball', NYARLATHOTEP: 'EyeSpy', TEST: '' };
    const activeCults = isGauntlet || isAzathoth ? GAUNTLET_CULTS.slice(0, isAzathoth ? GAME_CONFIG.gauntlet.roundCount : roundNumber) : chosen === 'TEST' ? selectedTestCults : [chosen];
    const mechanicPool = [
      ...activeCults.map(activeCult => mechanicByCult[activeCult]).filter(Boolean),
    ];
    shopRef.current?.configureDraft(roundNumber, isGauntlet || isAzathoth, { cult: chosen, boss: isBoss ? chosen : undefined, mechanics: mechanicPool });
    if (!catalog.length || !fieldSizeRef.current.width) return;
    const nextSeed = metaRef.current.run?.daily ? `${metaRef.current.run.daily}-${roundNumber}` : crypto.randomUUID();
    const roundEvents = new EventBus();
    runSetupRef.current = { cult: chosen, round: roundNumber, souls, hearts: initialHearts, isBoss, isGauntlet, isAzathoth, homecomingTimePercent: homecomingPercentElapsed, start, heartsBought: 0 };
    setSeed(nextSeed);
    const bossEngine = isBoss || isAzathoth || isGauntlet ? new BossEngine(`${nextSeed}-boss`, roundEvents, undefined, BLIGHT_CATALOG.map(item => item.id), isGauntlet || isAzathoth, () => shopRef.current?.eligibleBlightIds() ?? BLIGHT_CATALOG.map(item => item.id)) : null;
    const fullMs = isGauntlet ? homecomingInitialRemainingMs(homecomingPercentElapsed, GAME_CONFIG.gauntlet.durationMs) : isAzathoth && eventsRef.current.has(70) ? GAME_CONFIG.azathoth.durationMs : undefined;
    // Last Rites: Homecoming starts with some of it already gone.
    const eclipse = isAzathoth && hasSin('HOMECOMING7') ? 10_000 : 0, base = fullMs ?? (eclipse ? GAME_CONFIG.azathoth.durationMs : undefined);
    const initialRemainingMs = base !== undefined && (eclipse || eventsRef.current.has(70)) ? Math.max(5_000, base - eclipse - (eventsRef.current.has(70) ? isAzathoth ? 10_000 : 5_000 : 0)) : base;
    const events = eventsRef.current;
    if (bossEngine) { bossEngine.setEvents({ waitMs: events.state.round.bossWait, halfTricks: !!events.state.round.bossHalf, skipTricks: events.has(64) ? 1 : 0 });
      bossEngine.setSins({ sooner: hasSin('HOMECOMING3') ? .15 : 0, twoCycles: hasSin('HOMECOMING1'), longDays: hasSin('NYARLATHOTEP4') });
      const boss = isAzathoth ? 'AZATHOTH' : chosen === 'BROTHERHOOD' ? 'DAGON' : chosen === 'TEST' ? 'NYARLATHOTEP' : chosen; bossEngine.start(boss, initialRemainingMs); bossRef.current = bossEngine; bossPhaseRef.current = bossEngine.snapshot().phase; nyarlaRandomizeMsRef.current = 0; }
    else bossRef.current = null;
    const pinball = shouldActivatePinball({ brotherhoodCult: chosen === 'BROTHERHOOD' || chosen === 'TEST' && selectedTestCults.includes('BROTHERHOOD') || isGauntlet && GAUNTLET_CULTS.slice(0, roundNumber).includes('BROTHERHOOD'), pinballBlight: currentModifierEntries().some(entry => entry.modifier.id === 'PINBALL_BLIGHT'), pinballBoon: currentModifierEntries().some(entry => entry.modifier.id === 'PINBALL_PARTS_BOON' || entry.modifier.id === 'PINBALL_SECOND_FLOOR_BOON'), homecomingRound: isGauntlet ? roundNumber : 0, azathoth: isAzathoth })
      ? createPinballWidget(isAzathoth || isBoss && chosen === 'BROTHERHOOD' || isGauntlet && chosen === 'BROTHERHOOD' ? GAME_CONFIG.dagon.startingPoints - (hasSin('BROTHERHOOD1') ? 100 : 0) : 0) : null;
    pinball?.beginRound();
    if (pinball) seedPinballShopBlights(chosen, roundNumber, isGauntlet ? 'homecoming' : 'campaign');
    if ((isGauntlet || isBoss) && chosen === 'NYARLATHOTEP' && shopRef.current && !metaRef.current.run?.daily) {
      setShopOverlayOpen(true); pausedRef.current = true; setPaused(true);
      setReselectionBoonsRemaining(Math.max(1, shopRef.current.inventory().boons.length));
      const currentInventory = shopRef.current.inventory();
      const permanent = shopRef.current.permanent().blights;
      const vaultStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'VAULT_LOCK').length;
      const volatileStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'VOLATILE_DECK').length;
      const protectedBoons = shopRef.current.protectedBoons();
      const preserveOneBoon = protectedBoons.length ? protectedBoons : vaultStacks ? currentInventory?.boons.filter(item => item.id !== 'VAULT_LOCK').slice(0, 1).map(item => item.id) ?? [] : [];
      shopRef.current.refundAndClearInventory([], preserveOneBoon);
      if (vaultStacks >= 3) soulWalletRef.current.add(100 * Math.max(1, volatileStacks));
      if (soulWalletRef.current.balance < 5) soulWalletRef.current.set(5);
      shopRef.current.setForcedHazardPicks(permanent.length);
      setTemporaryHazardIds([]);
      syncInventory();
      setMessage(`Nyarlathotep strips your loadout. Pick ${permanent.length} new Blight${permanent.length === 1 ? '' : 's'} and buy your Boons back.`);
    }
    pinballRef.current = pinball;
    if (pinball) { applyPinballBoardModifiers(pinball, shopRef.current?.inventory().boons.map(item => item.id) ?? inventory.boons); 
      // Sunken Purse: a Hex for this round only.
      if (carry().hexes) { const hex = pinball.board.addPart(rollPinballBlightParts(Math.random, 1)[0]!); if (pinball.board.placeAnywhere(hex)) purseHexesRef.current = [hex.id]; else pinball.board.removeHex(hex.id); }
      pinball.setEvents({ ...events.table, houseEdge: hasSin('BROTHERHOOD1') ? 100 : 0, crooked: hasSin('BROTHERHOOD2'), doubleDrain: hasSin('BROTHERHOOD3'), heavyBall: hasSin('BROTHERHOOD4'), rusted: hasSin('BROTHERHOOD7') }); }
    const chesterStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'CHESTER_S_FAVORITE_GAME').length;
    const backlineStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'CHESTER_BACKLINE_BLIGHT').length;
    const pawnStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'CHESTER_PAWN_BLIGHT').length;
    const boonBacklineStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'CHESTER_BACKLINE_BOON').length;
    const boonPawnStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'CHESTER_PAWN_BOON').length;
    const promotionStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'CHESTER_RANDOM_PROMOTION_BOON').length;
    const opponentWhite = currentModifierEntries().some(entry => entry.modifier.id === 'OPPONENT_WHITE_BLIGHT');
    const paulStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'PAUL_S_FAVORITE_GAME').length;
    const eightBallPenalty = currentModifierEntries().some(entry => entry.modifier.id === 'EIGHT_BALL_BLIGHT');
    const poolDragStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'POOL_DRAG_REDUCTION').length;
    const poolBallBounceStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'POOL_BALL_BOUNCE').length;
    const poolWallBounceStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'POOL_WALL_BOUNCE').length;
    const pocketRemovalStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'POOL_POCKET_REMOVAL').length;
    const poolOpponent = currentModifierEntries().some(entry => entry.modifier.id === 'POOL_OPPONENT');
    chessRef.current = chesterStacks ? new ChesterChessGame(chesterStacks, undefined, backlineStacks, pawnStacks, opponentWhite ? 'black' : 'white', boonBacklineStacks, boonPawnStacks, promotionStacks) : null;
    poolRef.current = paulStacks ? new PaulPoolGame(paulStacks, eightBallPenalty,
      () => { if (firstTriggerGateRef.current.trigger === null) loseHeartToBoard(1); },
      amount => engineRef.current?.awardSouls(amount, 'PAUL_POOL'),
      () => { if (firstTriggerGateRef.current.claim('POOL_LOSS')) restartCurrentRound(engineRef.current?.snapshot().hearts); }, { dragStacks: poolDragStacks, ballBounceStacks: poolBallBounceStacks, wallBounceStacks: poolWallBounceStacks }, poolOpponent, pocketRemovalStacks) : null;
    const minesConfig = minesConfigOf(id => currentModifierEntries().filter(entry => entry.modifier.id === id).length);
    minesRef.current = minesConfig ? createMines(minesConfig) : null;
    setPinballView({ score: pinball?.score ?? 0, active: pinball?.isActive ?? false, cooldownMs: 0 });
    const hazyBlightStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'HALIA_S_HAZY_BLIGHTS').length;
    if (hazyBlightStacks) {
      shopRef.current?.addRandomTemporaryHazards(hazyBlightStacks, `round-${roundNumber}`);
      syncInventory();
    }
    if (carry().blights) { shopRef.current?.addRandomTemporaryHazards(carry().blights!, `banquet-${roundNumber}`); syncInventory(); }
    if (shopRef.current) { events.lend(shopRef.current); syncInventory(); }
    let spared = events.has(10) && isBoss && chosen === 'LILITH' ? 3 : 0;
    const handledChessOutcomes = new WeakSet<object>();
    const chaoticTempTag = `chaotic-decay-${nextSeed}`;
    const engine = new RoundEngine(catalog, nextSeed, {
      eventBus: roundEvents,
      ...(isAzathoth ? { roundDurationMs: GAME_CONFIG.azathoth.durationMs, shrinkDurationMs: targetExpiryMs('AZATHOTH') }
        : isGauntlet ? { roundDurationMs: GAME_CONFIG.gauntlet.durationMs, shrinkDurationMs: GAME_CONFIG.gauntlet.intruderShrinkMs }
          : isBoss ? { roundDurationMs: GAME_CONFIG.bossRound.durationMs, shrinkDurationMs: targetExpiryMs('BOSS') } : {}),
      ...(initialRemainingMs !== undefined ? { initialRemainingMs } : {}),
      events: events.engineOptions({
        onSwarm: () => { const manager = shopRef.current; if (!manager) return; manager.removeTemporaryBoonForIntruder(SWARM_TAG); manager.lendBoon(SWARM_TAG, {}); engineRef.current?.setModifiers(currentModifierEntries()); syncInventory(); },
        onTempBlight: () => { shopRef.current?.addRandomTemporaryHazards(1, 'spore-tithe'); engineRef.current?.setModifiers(currentModifierEntries()); syncInventory(); },
        pinballEarned: () => pinballRef.current?.earned ?? 0,
        onClear: () => { if (events.has(50)) pinballRef.current?.addScore(50); },
      }),
      sins: { active: chosen === 'TEST' ? [] : sinKeys(), carry: carry(), onTempBlight: () => { shopRef.current?.addRandomTemporaryHazards(1, 'second-shadow'); engineRef.current?.setModifiers(currentModifierEntries()); syncInventory(); } },
      initialSouls: souls, initialHearts, soulWallet: soulWalletRef.current, roundNumber, vesselWardState: vesselWardStateRef.current,
      onTemporaryBlightSynergies: (count, tripleVolatileDeck) => {
        shopRef.current?.addTemporarySynergies(count, chaoticTempTag, tripleVolatileDeck);
        engineRef.current?.setModifiers(currentModifierEntries()); syncInventory();
      },
      onTemporaryBlightSynergiesExpire: () => {
        shopRef.current?.removeTemporaryHazardForIntruder(chaoticTempTag);
        engineRef.current?.setModifiers(currentModifierEntries()); syncInventory();
      },
      onNyaRcolepticShop: () => {
        const manager = shopRef.current;
        if (!manager || manager.isNyaRcolepticShopOpen || !['ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND'].includes(machineRef.current.state)) return;
        shopSoulsSnapshotRef.current = snapshotShopSouls(soulWalletRef.current.balance);
        manager.openNyaRcolepticShop();
        engineRef.current?.notifyShopRefresh();
        setShopOverlayOpen(true);
        pausedRef.current = true; setPaused(true); pinballRef.current?.setEnabled(false);
        setMessage('Nyarcoleptic Shop opened. The ritual is paused while you browse.');
      },
      ...(bossEngine ? { advanceBossPhase: () => {
        const remainingMs = bossEngine.advancePhaseForInstantClear();
        if (remainingMs !== null) {
          bossPhaseTriggerResetPendingRef.current = true;
          const chess = chessRef.current; chess?.reset(); if (chess) handledChessOutcomes.delete(chess);
          const pool = poolRef.current; pool?.resetRack(); if (pool) handledPoolOutcomesRef.current.delete(pool);
          minesRef.current?.reset();
        }
        return remainingMs;
      } } : {}),
      ...(chosen === 'TEST' ? { cultStack: selectedTestCults, deferInitialSpawns } : {}),
      modifiers: currentModifierEntries(),
      onPlayerClick: () => {
        const manager = shopRef.current;
        const rolls = manager?.inventory().hazards.filter(item => item.id === 'RA_NYA_OMIZER_RUN').length ?? 0;
        if (manager && rolls > 0 && manager.randomizeActiveModifierOnClick(rolls) > 0) {
          syncInventory();
          engineRef.current?.setModifiers(currentModifierEntries());
        }
      },
      ...(isGauntlet ? { cultStack: GAUNTLET_CULTS.slice(0, roundNumber) } : isAzathoth ? { cultStack: GAUNTLET_CULTS } : {}),
      ...(bossEngine ? {
        bossPhase: () => bossEngine.snapshot().phase,
        isGodMachineBoss: () => bossEngine.snapshot().boss === 'TECH',
      } : {}),
      ...((isBoss && chosen === 'HASTUR') || (isGauntlet && chosen === 'HASTUR') ? { hasturBossEncounter: true } : {}),
      ...(isGauntlet && chosen === 'HASTUR' ? { homecoming: true } : {}),
      ...(bossEngine ? { cthulhuTentaclesActive: () => !!bossEngine.snapshot().patrons.CoC } : {}),
      onBossInventory: action => {
        const touched = shopRef.current?.applyBossAction(action) ?? 0;
        if (touched) { engineRef.current?.setModifiers(currentModifierEntries()); syncInventory(); }
        return touched;
      },
      onBossBoard: action => {
        if (action === 'flip-one-sign') pinballRef.current?.flipOnePart();
        else if (action === 'move-pocket') poolRef.current?.movePocket();
      },
      onIntruderSpawned: (intruderId, primary) => {
        const spawnRewards = bossEngine?.onIntruderSpawned(primary);
        if (shopRef.current && spawnRewards && spawnRewards.temporaryHazards.length + spawnRewards.permanentHazards.length) {
          spawnRewards.temporaryHazards.forEach((id) => { if (spared > 0) spared -= 1; else shopRef.current?.addTemporaryHazardToInventory(id, intruderId); });
          if (isBoss || isGauntlet || isAzathoth) spawnRewards.permanentHazards.forEach((id) => shopRef.current?.addHazardToInventory(id));
          engineRef.current?.setModifiers(currentModifierEntries());
          syncInventory();
        }
      },
      onIntruderResolved: (intruderId) => {
        shopRef.current?.removeTemporaryHazardForIntruder(intruderId);
        shopRef.current?.removeTemporaryBoonForIntruder(intruderId);
        engineRef.current?.setModifiers(currentModifierEntries());
        syncInventory();
      },
      onTemporaryBoonGranted: (intruderId, count) => {
        shopRef.current?.addTemporaryBoonForIntruder(intruderId, count);
        engineRef.current?.setModifiers(currentModifierEntries());
        syncInventory();
      },
      onPermanentBlightGenerated: count => {
        shopRef.current?.addRandomPermanentHazards(count);
        engineRef.current?.setModifiers(currentModifierEntries());
        syncInventory();
      },
      onTemporaryBlightsConverted: count => {
        shopRef.current?.convertTemporaryHazardsToPermanent(count);
        engineRef.current?.setModifiers(currentModifierEntries());
        syncInventory();
      },
      onTemporaryBlightsLocked: count => { shopRef.current?.lockTemporaryHazardsForRound(count); },
      onLedgerLockProtection: () => { shopRef.current?.protectRandomBoon(); },
      onScannerRefresh: () => {
        shopRef.current?.randomizeActiveScannerBlight();
        engineRef.current?.setModifiers(currentModifierEntries());
        syncInventory();
      },
      onOneShotBoonResolved: (id, refund, consumedCopies = 1) => {
        const returned = shopRef.current?.resolveOneShotBoon(id, refund, consumedCopies) ?? 0;
        syncInventory();
        engineRef.current?.setModifiers(currentModifierEntries());
        if (returned > 0) {
          setRound(current => ({ ...current, souls: soulWalletRef.current.balance }));
          setMessage(`${id === 'UN_RE_CUNDITY' ? '(Un/Re)cundity' : id} refunded ${returned} Banked Souls and refreshed the shop.`);
        }
      },
      onTargetExcised: () => {
        bossEngine?.onIntruderCleared();
        if (bossEngine?.snapshot().patrons.TB && (bossEngine.snapshot().phase === 1 || isAzathoth)) {
          pinball?.addScore(GAME_CONFIG.dagon.p1ExciseBonusPoints);
          if (pinball?.consumeScoreThreshold()) resolveFirstMinigameTrigger(0);
        }
        const chess = chessRef.current;
        if (chess) {
          const slowStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'MINIGAME_TIME_DILATION').length;
          const result = chess.validTargetCleared(minigameAbilityRef.current.active ? minigameSlowFactor(slowStacks) : 1);
          engineRef.current?.setChamberClockPaused(chess.chamberClockPaused);
          if (!handledChessOutcomes.has(chess) && result === 'CHECKMATE_WIN') { handledChessOutcomes.add(chess); resolveFirstMinigameTrigger(chess.rewardSouls, 'CHESS_WIN'); }
          else if (!handledChessOutcomes.has(chess) && result === 'CHECKMATE_LOSS' && firstTriggerGateRef.current.claim('CHESS_LOSS')) {
            handledChessOutcomes.add(chess);
            const losingEngine = engineRef.current;
            if (losingEngine?.bossBoards.ruleFlip) { chess.reset(); handledChessOutcomes.delete(chess); firstTriggerGateRef.current.reset(); losingEngine.awardSouls(chess.rewardSouls, 'RULEFLIP'); return; }
            losingEngine?.loseExternalHearts(1);
            const remainingHearts = losingEngine?.snapshot().hearts;
            window.setTimeout(() => restartCurrentRound(remainingHearts), 0);
          }
        }
      },
      onEnding: (ending) => {
        shopRef.current?.clearTemporaryBoons();
        shopRef.current?.clearTemporaryHazards();
        setTemporaryHazardIds([]);
        const returned = ending !== 'BAD_END' && shopRef.current ? events.endRound(shopRef.current) : '';
        if (returned) syncInventory();
        if (ending !== 'BAD_END' && chosen !== 'TEST') settleSins(); else dropPurseHexes();
        if (ending === 'BAD_END') { events.reset(); }
        if (ending === 'BAD_END') {
          clearInventoryAfterCollapse(chosen, () => shopRef.current?.clearInventory());
          syncInventory();
          if (chosen === 'TEST') {
            const saved = shopRef.current?.testInventorySnapshot();
            if (saved) persistTestInventory(saved.boons, saved.hazards);
          }
          if (isAzathoth) gauntletRef.current?.finishAzathoth(0, false);
          else if (isGauntlet) gauntletRef.current?.finishRound(0);
          else if (isBoss) campaignRef.current?.finishBoss(false);
          transitionTo(isAzathoth ? 'TRUE_BAD_END' : 'BAD_END');
          if (chosen !== 'TEST') endRun(false);
          setMessage('The ritual collapsed. Choose a patron to begin again.');
          return;
        }
        if (isAzathoth) {
          shopRef.current?.clearInventory(); syncInventory();
          gauntletRef.current?.finishAzathoth(engineRef.current?.endedByFlippedRules ? 1 : engineRef.current?.snapshot().hearts ?? 0, true);
          transitionTo('TRUE_GOOD_END');
          endRun(true);
          setMessage('The Final Stage is complete.');
          return;
        }
        if (isGauntlet) {
          shopRef.current?.clearTemporaryHazards(); setTemporaryHazardIds([]);
          const items = shopRef.current?.inventory();
          if (items) setInventory({ boons: items.boons.map((item) => item.id), hazards: items.hazards.map((item) => item.id) });
          const progress = gauntletRef.current?.finishRound(engineRef.current?.endedByFlippedRules ? 1 : engineRef.current?.snapshot().hearts ?? 0);
          if (progress?.step === 'AZATHOTH') {
            transitionTo('AZATHOTH');
            setMessage('Six rounds survived. Azathoth awaits.');
          } else if (progress?.step === 'TRANSITION') {
            const nextRound = roundNumber + 1;
            const nextCult = GAUNTLET_CULTS[nextRound - 1] ?? chosen;
            seedPinballShopBlights(nextCult, nextRound, 'homecoming');
            const mechanics = GAUNTLET_CULTS.slice(0, nextRound).flatMap(activeCult => {
              const byCult: Partial<Record<CultId, string>> = { LILITH: 'Fecundity', CTHULHU: 'Girly-Pop', TECH: 'Spot the Difference', HASTUR: 'OddOut', BROTHERHOOD: 'Pinball', NYARLATHOTEP: 'EyeSpy' };
              return byCult[activeCult] ? [byCult[activeCult]!] : [];
            });
            shopRef.current?.configureDraft(nextRound, true, { cult: nextCult, mechanics });
            transitionTo('GAUNTLET_TRANSITION');
            events.schedule(nextRound, false); saveEvents();
            setMessage(`Gauntlet round ${roundNumber} survived. The cult effects stack for the next round.${returned ? ` ${returned}` : ''}`);
          }
          return;
        }
        if (chosen === 'TEST') {
          const earnedSouls = engineRef.current?.snapshot().souls ?? souls;
          soulWalletRef.current.set(earnedSouls);
          shopSoulsSnapshotRef.current = earnedSouls;
          const nextTestRound = nextTestRoundNumber(roundNumber);
          shopRef.current?.configureDraft(nextTestRound, false, { cult: 'TEST' });
          shopRef.current?.setForcedHazardPicks(0);
          setTestShopActive(true);
          transitionTo('SHOP');
          pausedRef.current = true; setPaused(true);
          setMessage(`TEST round ${roundNumber} complete. Add or remove modifiers and cult mechanics before round ${nextTestRound}.`);
          // Let the completed engine notify its final snapshot before replacing it with the next deferred ritual.
          window.setTimeout(() => {
            engineRef.current = null;
            launchRound('TEST', nextTestRound, earnedSouls, false, false, false, 0, undefined, testCultStack, true);
          }, 0);
          return;
        }
        if (isBoss) {
          shopRef.current?.clearInventory(); syncInventory();
          setCampaign(campaignRef.current?.finishBoss(true) ?? null);
          transitionTo('GOOD_END');
          const hollow = !!engineRef.current?.endedByFlippedRules;
          setHollowEnding(hollow);
          recordDaily({ bestRound: DAILY_BOONS.length, cleared: true });
          endRun(true, !hollow);
          setMessage(hollow ? 'You lost while the rules were flipped, so you won. It unlocks nothing.' : 'The boss has fallen. Your campaign is complete.');
        } else {
          const earnedSouls = engineRef.current?.snapshot().souls ?? souls;
          soulWalletRef.current.set(earnedSouls);
          const nextShopRound = roundNumber + 1;
          shopRef.current?.configureDraft(nextShopRound, false, {
            cult: chosen,
            ...(roundNumber === GAME_CONFIG.standardRound.count ? { boss: chosen } : {}),
          });
          const shopState = campaignRef.current?.finishRound(earnedSouls) ?? null;
          if (shopState) shopRef.current?.setForcedHazardPicks(shopState.draftPicks);
          setCampaign(shopState);
          transitionTo('ROUND_ENDING');
          recordDaily({ bestRound: roundNumber });
          events.schedule(nextShopRound, false); saveEvents();
          shopSoulsSnapshotRef.current = snapshotShopSouls(earnedSouls);
          setMessage(`Round ${roundNumber} complete. ${metaRef.current.run?.daily ? 'The next Boons and Blights are waiting.' : 'Spend your Souls, then continue.'}${returned ? ` ${returned}` : ''}`);
        }
      },
    });
    engineRef.current = engine;
    const puzzleOpen = () => bossEngine?.snapshot().boss === 'TECH' && puzzlePrisonRef.current;
    const setPuzzle = (open: boolean) => { puzzlePrisonRef.current = open; setPuzzlePrisonActive(open); };
    roundEvents.on('BOSS_INTERVENTION', event => {
      if (event.id === 'pay-to-win' || event.id === 'down-payment') {
        if (event.id === 'down-payment' && engine.snapshot().hearts <= 1 && soulWalletRef.current.balance < 100) return; // Never an offer with no way out.
        const id = event.id as BlockingModalId;
        const gate = bossModalGateRef.current;
        if (gate.request(id, undefined, 10_000)) {
          const active = gate.snapshot().active;
          if (active) {
            syncBossRules(true);
            pausedRef.current = true; setPaused(true); setBossPrompt({ id: active.id, expiresAt: Date.now() + active.expiresAt - gate.snapshot().now });
          }
        }
        return;
      }
      if (event.id === 'puzzle-prison') { setPuzzle(true); bossEngine?.evictCycle('pin-cycle'); return; }
      if (event.id === 'sign-surge') { if (signSurgeRef.current > 0) engine.awardSouls(15, 'SIGN_SURGE'); else engine.spendSouls(Math.min(15, soulWalletRef.current.balance)); }
      engine.applyBossIntervention(event.id, event.label, event.text);
    });
    roundEvents.on('PHASE_CHANGED', () => {
      const boss = bossEngine?.snapshot();
      if (boss) setBossHud({ phase: boss.phase, overdrive: boss.overdrive });
      if (boss?.boss !== 'TECH' || boss.phase !== 2) setPuzzle(false);
    });
    roundEvents.on('OVERDRIVE_STARTED', () => setBossHud(current => current ? { ...current, overdrive: true } : current));
    roundEvents.on('OVERDRIVE_ENDED', () => setBossHud(current => current ? { ...current, overdrive: false } : current));
    roundEvents.on('BOSS_CYCLE_STATE', event => {
      // A pinned cursor cannot solve the puzzle, so the two never overlap.
      if (puzzleOpen() && event.active.some(cycle => cycle.id === 'pin-cycle')) { bossEngine?.evictCycle('pin-cycle'); return; }
      syncBossRules();
    });
    roundEvents.on('AZATHOTH_CYCLES_CHANGED', () => syncBossRules());
    setPuzzle(bossEngine?.snapshot().boss === 'TECH' && bossEngine.snapshot().phase === 2);
    syncBossRules(false);
    setBossHud(bossEngine ? { phase: bossEngine.snapshot().phase, overdrive: bossEngine.snapshot().overdrive } : null);
    engine.subscribe(setRound);
    if (roundNumber === 1 || chosen === 'TEST') nyaRcolepticScheduleRef.current = initialNyaRcolepticSchedule;
    engine.startRound(fieldSizeRef.current.width, fieldSizeRef.current.height, chosen, deferInitialSpawns);
    if (chessRef.current) engine.setChamberClockPaused(chessRef.current.chamberClockPaused);
    const vaultStacks = currentModifierEntries().filter(entry => entry.modifier.id === 'VAULT_LOCK').length;
    if (vaultStacks > 0) {
      pausedRef.current = true; setPaused(true);
      setVaultProtectionSelection([]);
      setVaultProtectionOpen(true);
    }
    setCult(chosen);
    setMessage(isBoss ? 'Final cult boss encounter. Survive the boss timer.' : 'Find the intruder shown by the scanner. Avoid ambient spirits.');
  };

  const seenScenes = (): readonly string[] => activeSaveId ? findSaveFile(activeSaveId)?.progress.scenesSeen ?? [] : [];
  const noteScene = (scene: Cutscene): Cutscene => { const seen = seenScenes(); if (activeSaveId && !seen.includes(scene.id)) updateStoredSaveFile(activeSaveId, { progress: { scenesSeen: [...seen, scene.id] } }); return scene; };
  /** The opening cutscene of a ritual this save has never begun, or nothing. */
  const firstTime = (key: CultKey): Cutscene | null => { const scene = ritualScene(key, 'open'); return seenScenes().includes(scene.id) ? null : noteScene(scene); };
  const endingScene = (key: CultKey, won: boolean): Cutscene | null => {
    const beat = endingBeat(key, won, metaRef.current.cults[key].goodEndingCleared, seenScenes());
    return beat && (beat === 'good' ? noteScene(ritualScene(key, beat)) : ritualScene(key, beat));
  };
  const cannotStart = (chosen: CultId, daily: string | null) => gamePhase !== 'CULT_SELECT' || runCultId !== null || chosen !== 'TEST' && !daily && isLocked(chosen) || !catalog.length || !fieldSizeRef.current.width || !!engineRef.current;
  /** A click on Initialize Ritual. A Daily Run may lend a patron that is still locked, so it gives no opening away. */
  const beginRitual = (chosen: CultId, daily: string | null = null) => {
    if (eyes.busy || cannotStart(chosen, daily)) return;
    eyes.play('chamber', chosen === 'TEST' || daily ? null : firstTime(chosen), () => startRound(chosen, false, daily));
  };
  const startRound = (chosen: CultId, restarting = false, daily: string | null = null) => {
    if (!restarting && (gamePhase !== 'CULT_SELECT' || runCultId !== null || chosen !== 'TEST' && !daily && isLocked(chosen)) || !catalog.length || !fieldSizeRef.current.width || engineRef.current) return;
    const savedFile = activeSaveId ? findSaveFile(activeSaveId) : null;
    const savedProgress = savedFile?.progress;
    vesselWardStateRef.current = { spent: false };
    const manager = chosen === 'TEST' ? null : new CampaignManager();
    campaignRef.current = manager;
    const startingSouls = GAME_CONFIG.shop.initialSouls;
    const started = manager?.start(chosen, startingSouls) ?? { souls: startingSouls };
    if (activeSaveId) {
      const save = findSaveFile(activeSaveId);
      updateStoredSaveFile(activeSaveId, { progress: { ritualsStarted: (save?.progress.ritualsStarted ?? 0) + 1, lastCult: chosen, runCultId: chosen === 'TEST' ? null : chosen, lastRound: 1, round: 1, souls: started.souls, shopSoulsSnapshot: started.souls, runActive: true, vesselWardSpent: false } });
    }
    soulWalletRef.current.set(started.souls);
    setRunCultId(chosen === 'TEST' ? null : chosen);
    setTestShopActive(false);
    if (chosen !== 'TEST') setTestCultStack([]);
    if (chosen !== 'TEST' && activeSaveId) updateStoredSaveFile(activeSaveId, { progress: { testSetup: null } });
    shopSoulsSnapshotRef.current = started.souls;
    setCampaign(manager ? started as CampaignSnapshot : null);
    setRunSummary(null);
    putMeta({ ...metaRef.current, run: chosen === 'TEST' ? null : newRun(chosen, { daily, sins: daily ? [] : chosenSins(metaRef.current.cults[chosen]) }) });
    recordDaily({ attempts: 1 });
    shopRef.current = newShop();
    if (savedProgress?.ritualsStarted) {
      shopRef.current.restoreInventory({ boons: savedProgress.boons ?? [], hazards: savedProgress.blights ?? [] });
      setInventory(validModifierInventory(savedProgress.boons ?? [], savedProgress.blights ?? []));
    } else if (chosen !== 'TEST') setInventory({ boons: [], hazards: [] });
    setTemporaryHazardIds([]);
    savedPinballFloorRef.current = 1;
    if (pinballRef.current) pinballRef.current.floor = 1;
    if (machineRef.current.state === 'TITLE') transitionTo('CULT_SELECT');
    if (chosen === 'TEST') {
      shopRef.current.setTestCult(true);
      let savedTestSetup = savedProgress?.testSetup;
      if (!savedTestSetup) {
        try {
          const legacy = parseSavedTestInventory(localStorage.getItem(TEST_INVENTORY_STORAGE_KEY));
          if (legacy.boons.length || legacy.hazards.length || legacy.cultStack?.length) {
            savedTestSetup = { boons: [...legacy.boons], hazards: [...legacy.hazards], cultStack: [...(legacy.cultStack ?? [])], shopActive: true };
            if (activeSaveId) updateStoredSaveFile(activeSaveId, { progress: { testSetup: savedTestSetup } });
            localStorage.removeItem(TEST_INVENTORY_STORAGE_KEY);
          }
        } catch { /* Existing saves without a legacy TEST setup start with an empty configuration. */ }
      }
      savedTestSetup ??= { boons: [], hazards: [], cultStack: [], shopActive: true };
      shopRef.current.restoreTestInventory(savedTestSetup);
      const restoredCultStack = [...savedTestSetup.cultStack] as CultId[];
      setTestCultStack(restoredCultStack);
      syncInventory();
      setTestShopActive(savedTestSetup.shopActive ?? true);
      transitionTo('SHOP');
      pausedRef.current = true; setPaused(true);
      launchRound('TEST', 1, started.souls, false, false, false, 0, undefined, restoredCultStack, true);
      setMessage('TEST ritual initialized. Add modifiers and select active cults, then start the ritual.');
      return;
    }
    eventsRef.current.reset(); eventsRef.current.schedule(1, true);
    if (activeSaveId) updateStoredSaveFile(activeSaveId, { progress: { events: eventsRef.current.state } });
    shopRef.current.configureDraft(1, false, { cult: chosen });
    shopRef.current.setForcedHazardPicks(manager ? (started as CampaignSnapshot).draftPicks : 0);
    if (chosen === 'BROTHERHOOD') { pinballBoardRef.current ??= new PinballBoard(); seedPinballShopBlights(chosen, 1, 'campaign'); } // The Hex to place shows from the start.
    setRound({ ...emptyRound, status: 'READY', cult: chosen, roundNumber: 1, souls: started.souls });
    transitionTo('SHOP');
    const said = openSinShop();
    equipDaily(1);
    if (daily) { setCult(chosen); setMessage(`Daily Run · ${dailyLabel(daily)}. No shops: every round brings its own Boons and Blights.`); }
    else setMessage(`Shop 1 · Round 1. Prepare your loadout before the first ritual.${said}`);
  };

  const beginTestRitual = () => {
    const engine = engineRef.current;
    if (!engine || !testShopActive) return;
    engine.setActiveCultStack(testCultStack);
    engine.beginDeferredRound();
    setTestShopActive(false);
    transitionTo('ROUND_ACTIVE');
    pausedRef.current = false; setPaused(false);
    setMessage('TEST ritual active. Open the TEST shop from the contract panel to adjust the setup.');
  };

  /** TEST shop: play any event, then deal the next ritual again so its effects are in it. */
  const tryEvent = () => {
    const event = eventById(testEventId);
    if (!event || !shopRef.current) return;
    setLiveEvent({ event, access: { ...eventAccess(event.when, round.roundNumber, false), rounds: 99 }, seed: `test-${Date.now()}`, done: () => {
      const souls = soulWalletRef.current.balance; engineRef.current = null;
      launchRound('TEST', round.roundNumber, souls, false, false, false, 0, undefined, testCultStack, true);
      setMessage(`${event.name} is in this TEST ritual.`);
    } });
  };

  const openTestShop = () => {
    if (cult !== 'TEST' || !engineRef.current || testShopActive) return;
    setTestShopActive(true);
    shopSoulsSnapshotRef.current = snapshotShopSouls(soulWalletRef.current.balance);
    transitionTo('SHOP');
    pausedRef.current = true; setPaused(true);
  };

  const openShop = () => {
    if (machineRef.current.state === 'ROUND_ENDING') {
      const nextShopRound = campaignRef.current?.snapshot().shopRound ?? round.roundNumber + 1;
      if (offerEvent('post', nextShopRound, false, openShop)) return;
      seedPinballShopBlights(cult, nextShopRound, 'campaign');
      equipDaily(nextShopRound);
      const said = openSinShop(); if (said) setMessage(said.trim());
      if (shopRef.current) eventsRef.current.openShop(shopRef.current, nextShopRound);
      shopSoulsSnapshotRef.current = snapshotShopSouls(soulWalletRef.current.balance);
      transitionTo('SHOP');
    }
    else if (['ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND'].includes(machineRef.current.state)) { setShopOverlayOpen(true); pausedRef.current = true; setPaused(true); pinballRef.current?.setEnabled(false); }
  };
  const openHomecomingShop = () => {
    const done = gauntletRef.current?.snapshot().round ?? 1;
    if (offerEvent('post', done + 1, true, openHomecomingShop)) return;
    shopRef.current?.setForcedHazardPicks(GAME_CONFIG.gauntlet.hazardPicksPerShop[done] ?? 0);
    if (shopRef.current) eventsRef.current.openShop(shopRef.current, done + 1);
    transitionTo('SHOP');
  };
  const closeShopOverlay = () => {
    if (pinballRef.current && !pinballRef.current.board.canContinue) return;
    setRound(current => ({ ...current, souls: soulWalletRef.current.balance })); // What was bought was paid for.
    setReselectionBoonsRemaining(0); // Buying Boons back is a choice: a player who cannot afford one must still be able to play.
    shopRef.current?.closeNyaRcolepticShop(); setShopOverlayOpen(false); setModifierPreview(null); pausedRef.current = false; setPaused(false);
  };
  const confirmVaultProtection = () => {
    shopRef.current?.setProtectedBoons(vaultProtectionSelection, shopRef.current.protectedBoonCapacity());
    setVaultProtectionOpen(false);
    pausedRef.current = false; setPaused(false);
  };

  const buyModifier = (kind: 'boon' | 'hazard', id?: string, slotIndex?: number) => {
    const shop = shopRef.current;
    if (!shop) return;
    const selected = kind === 'boon' ? shop.offeredBoons.find(item => item.id === id) : shop.offeredHazards.find(item => item.id === id);
    const bought = kind === 'boon' ? selected ? shop.buyBoon(selected.id, undefined, slotIndex) : false : selected ? shop.buyHazard(selected.id) : false;
    if (!bought) {
      setMessage(kind === 'boon' ? 'Not enough Banked Souls for that Boon.' : 'Take the required Blight picks to continue.');
      return;
    }
    const items = shop.inventory();
    if (kind === 'boon' && reselectionBoonsRemaining > 0) setReselectionBoonsRemaining((count) => Math.max(0, count - 1));
    setInventory({ boons: items.boons.map((item) => item.id), hazards: items.hazards.map((item) => item.id) });
    engineRef.current?.setModifiers(currentModifierEntries());
    setRound((current) => ({ ...current, souls: soulWalletRef.current.balance }));
    setMessage(`${kind === 'boon' ? 'Boon' : 'Blight'} added to inventory.`);
  };

  const editTestInventory = (remove: boolean) => {
    const shop = shopRef.current;
    if (!shop || !testModifierId) return;
    const success = remove ? shop.testRemoveModifier(testModifierKind, testModifierId) : shop.testAddModifier(testModifierKind, testModifierId);
    if (!success) return;
    const items = shop.inventory();
    setInventory({ boons: items.boons.map(item => item.id), hazards: items.hazards.map(item => item.id) });
    const saved = shop.testInventorySnapshot();
    if (saved) persistTestInventory(saved.boons, saved.hazards);
    engineRef.current?.setModifiers(currentModifierEntries());
    engineRef.current?.setActiveCultStack(testCultStack);
    setMessage(`${remove ? 'Removed' : 'Added'} ${testModifierId} ${remove ? 'from' : 'to'} TEST inventory.`);
  };

  const toggleTestCult = (activeCult: CultId) => {
    const next = toggleTestActiveCult(testCultStack, activeCult);
    setTestCultStack(next);
    const saved = shopRef.current?.testInventorySnapshot();
    persistTestInventory(saved?.boons ?? inventory.boons, saved?.hazards ?? inventory.hazards, next);
    engineRef.current?.setActiveCultStack(next);
    const run = runSetupRef.current;
    const keepPinball = shouldActivatePinball({
      brotherhoodCult: cult === 'BROTHERHOOD' || (cult === 'TEST' && next.includes('BROTHERHOOD')) || (run?.isGauntlet === true && (run.round >= 5 || GAUNTLET_CULTS.slice(0, run.round).includes('BROTHERHOOD'))),
      pinballBlight: inventory.hazards.includes('PINBALL_BLIGHT'),
      pinballBoon: inventory.boons.some(id => id === 'PINBALL_PARTS_BOON' || id === 'PINBALL_SECOND_FLOOR_BOON'),
      homecomingRound: run?.isGauntlet ? run.round : 0,
      azathoth: run?.isAzathoth === true,
    });
    if (!keepPinball && pinballRef.current) {
      pinballRef.current.setEnabled(false);
      pinballRef.current = null;
      setPinballView({ score: 0, active: false, cooldownMs: 0 });
    } else if (keepPinball && !pinballRef.current) {
      pinballRef.current = createPinballWidget(0);
      applyPinballBoardModifiers(pinballRef.current, inventory.boons);
      setPinballView({ score: 0, active: pinballRef.current.isActive, cooldownMs: pinballRef.current.cooldownRemainingMs });
    }
    setMinigameVersion(version => version + 1);
  };

  const buyNyarlathotepBundle = (offerIndex: number) => {
    const shop = shopRef.current;
    const offer = shop?.nyarlathotepOfferAt(offerIndex);
    if (!shop || !offer || !shop.buyNyarlathotepOffer(offer, offerIndex)) return;
    const items = shop.inventory();
    setInventory({ boons: items.boons.map(item => item.id), hazards: items.hazards.map(item => item.id) });
    engineRef.current?.setModifiers(currentModifierEntries());
    setReselectionBoonsRemaining(count => Math.max(0, count - offer.stacks));
    setRound(current => ({ ...current, souls: soulWalletRef.current.balance }));
    setMessage(`${offer.boon.name} ×${offer.stacks} purchased for ${offer.price} Banked Souls.`);
  };

  const buyNyaHeartRecovery = (slot: number) => {
    const shop = shopRef.current;
    const engine = engineRef.current;
    if (!shop || !engine || !shop.canBuyHeartRecovery(slot) || engine.snapshot().hearts >= engine.maximumHearts) return;
    if (!shop.buyHeartRecovery(slot)) return;
    if (!engine.restoreHeart()) { soulWalletRef.current.add(10); return; }
    if (runSetupRef.current) runSetupRef.current.heartsBought += 1;
    setRound(engine.snapshot());
    setMessage('Heart recovery purchased for 10 Banked Souls. +1 Heart restored and corruption cleared.');
  };

  const toggleBoonFreeze = (index: number, priced = false) => {
    const nowFrozen = shopRef.current?.toggleBoonSlotFreeze(index, priced) ?? false;
    setMinigameVersion(version => version + 1);
    setMessage(nowFrozen ? 'Boon held through rerolls and the next round shop.' : 'Boon unfrozen.');
  };

  const rerollBoons = () => {
    const shop = shopRef.current;
    if (!shop) return;
    const cost = shop.boonRerollCost;
    if (!shop.rerollBoons()) { setMessage(`Not enough Banked Souls to reroll Boons (${cost} required).`); return; }
    setRound(current => ({ ...current, souls: soulWalletRef.current.balance }));
    setMessage(`Boon offers rerolled for ${cost} Banked Soul${cost === 1 ? '' : 's'}.`);
  };

  const continueCampaign = () => {
    const manager = campaignRef.current;
    const shop = shopRef.current;
    if (eyes.busy || !manager || !shop || machineRef.current.state !== 'SHOP') return;
    seedPinballShopBlights(cult, manager.snapshot().shopRound, 'campaign');
    if (pinballRef.current && !pinballRef.current.board.canContinue) { setMessage('Place every Hex on Floor 1, and at least half of the Hexes on Floor 2 if you have one.'); return; }
    if (shop.hazardsRemainingToTake > 0) {
      setMessage(`You must take ${shop.hazardsRemainingToTake} more Hazard pick${shop.hazardsRemainingToTake === 1 ? '' : 's'} before continuing.`);
      return;
    }
    if (offerEvent('pre', manager.snapshot().shopRound, false, continueCampaign)) return;
    const boss = manager.snapshot().shopRound > GAME_CONFIG.standardRound.count;
    eyes.play('chamber', boss ? ritualScene(cult as PatronKey, 'boss') : null, () => {
      eventsRef.current.leaveShop(shop); saveEvents(); leaveSinShop();
      const next = manager.finishShop(soulWalletRef.current.balance);
      setCampaign(next);
      shopSoulsSnapshotRef.current = snapshotShopSouls(soulWalletRef.current.balance);
      engineRef.current = null;
      savedPinballFloorRef.current = 1;
      if (pinballRef.current) { pinballRef.current.floor = 1; setMinigameVersion(version => version + 1); }
      if (next.step === 'BOSS') {
        transitionTo('BOSS_ACTIVE');
        launchRound(cult, GAME_CONFIG.standardRound.count + 1, next.souls, true);
      } else {
        transitionTo('ROUND_ACTIVE');
        launchRound(cult, next.round, next.souls, false);
      }
    });
  };

  const startGauntlet = () => {
    // A challenge plays Homecoming from the start, all of it.
    if (challenge) { setHomecomingStartRound(1); setHomecomingTimePercent(0); }
    setHomecomingSetupError('');
    setShowHomecomingSetup(true);
  };

  const beginGauntlet = () => {
    if (eyes.busy) return;
    // A finished campaign leads here too; only a run still being played blocks it.
    if (gamePhase !== 'GOOD_END' && (gamePhase !== 'CULT_SELECT' || runCultId !== null)) return;
    const blockReason = homecomingLaunchBlockReason(catalog.length, fieldSizeRef.current.width);
    if (isLocked('HOMECOMING')) return;
    if (blockReason) {
      setHomecomingSetupError(blockReason);
      return;
    }
    // The entry panel would cover the chamber, and the cutscene in it.
    setShowHomecomingSetup(false);
    eyes.play('chamber', firstTime('HOMECOMING'), () => {
      const manager = new GauntletManager();
      setTestShopActive(false);
      setTestCultStack([]);
      gauntletRef.current = manager;
      const openingShop = beginHomecomingOpeningShop(homecomingStartRound, homecomingTimePercent, soulWalletRef.current.balance, GAME_CONFIG.gauntlet.roundCount);
      const selectedRound = openingShop.round;
      nyaRcolepticScheduleRef.current = initialNyaRcolepticSchedule;
      manager.startAt(selectedRound, homecomingInitialRemainingMs(homecomingTimePercent, GAME_CONFIG.gauntlet.durationMs));
      const carriedSouls = soulWalletRef.current.balance;
      vesselWardStateRef.current = { spent: false };
      if (machineRef.current.state === 'TITLE') transitionTo('CULT_SELECT');
      setCampaign(null);
      const startCult = GAUNTLET_CULTS[selectedRound - 1] ?? 'NYARLATHOTEP';
      setRunCultId(startCult);
      setCult(startCult);
      setRunSummary(null);
      putMeta({ ...metaRef.current, run: newRun('HOMECOMING', { baseline: carriedSouls, sins: chosenSins(metaRef.current.cults.HOMECOMING) }) });
      if (!shopRef.current) shopRef.current = newShop(); else shopRef.current.setLocked(lockedIds(metaRef.current, 'HOMECOMING'));
      homecomingOpeningItemsRef.current = { ...shopRef.current.permanent(), board: (pinballRef.current?.board ?? pinballBoardRef.current)?.serialize() ?? null };
      const mechanics = [
        'Fecundity', 'Girly-Pop', 'Spot the Difference', 'OddOut', 'Pinball', 'EyeSpy',
      ].slice(0, selectedRound);
      shopRef.current.configureDraft(selectedRound, true, { cult: startCult, mechanics });
      shopRef.current.setForcedHazardPicks(GAME_CONFIG.gauntlet.hazardPicksPerShop[selectedRound - 1] ?? 0);
      eventsRef.current.reset(); eventsRef.current.schedule(selectedRound, true);
      if (activeSaveId) updateStoredSaveFile(activeSaveId, { progress: { events: eventsRef.current.state } });
      if (mechanics.includes('Pinball')) { pinballBoardRef.current ??= new PinballBoard(); seedPinballShopBlights(startCult, selectedRound, 'homecoming'); } // The Hexes to place show from the start.
      homecomingOpeningShopRef.current = true;
      homecomingOpeningPercentRef.current = openingShop.elapsedPercent;
      homecomingOpeningCheckpointRef.current = openingShop;
      shopSoulsSnapshotRef.current = openingShop.shopSoulsSnapshot;
      if (activeSaveId) {
        const saved = findSaveFile(activeSaveId);
        updateStoredSaveFile(activeSaveId, { progress: {
          ritualsStarted: (saved?.progress.ritualsStarted ?? 0) + 1,
          lastCult: startCult,
          runCultId: startCult,
          lastRound: selectedRound,
          round: selectedRound,
          souls: shopSoulsSnapshotRef.current,
          shopSoulsSnapshot: shopSoulsSnapshotRef.current,
          homecomingRound: selectedRound,
          homecomingTimePercent: openingShop.elapsedPercent,
          runActive: true,
          vesselWardSpent: false,
        } });
      }
      const items = shopRef.current.inventory();
      setInventory({ boons: items.boons.map((item) => item.id), hazards: items.hazards.map((item) => item.id) });
      setRound({ ...emptyRound, status: 'READY', cult: startCult, roundNumber: selectedRound, souls: carriedSouls });
      setShowHomecomingSetup(false);
      transitionTo('SHOP');
      setMessage(`Homecoming Shop · Round ${selectedRound}. Prepare your loadout before the ritual.`);
    });
  };

  const continueGauntlet = () => {
    if (eyes.busy) return;
    const manager = gauntletRef.current;
    const nextPinballShopRound = homecomingOpeningShopRef.current
      ? homecomingOpeningCheckpointRef.current?.round ?? manager?.snapshot().round ?? 1
      : manager?.snapshot().step === 'TRANSITION' ? (manager.snapshot().round + 1) : manager?.snapshot().round ?? 1;
    const nextPinballShopCult = GAUNTLET_CULTS[nextPinballShopRound - 1] ?? cult;
    seedPinballShopBlights(nextPinballShopCult, nextPinballShopRound, 'homecoming');
    if (pinballRef.current && !pinballRef.current.board.canContinue) { setMessage('Place every Hex on Floor 1, and at least half of the Hexes on Floor 2 if you have one.'); return; }
    if (!manager || (gamePhase !== 'GAUNTLET_TRANSITION' && gamePhase !== 'SHOP')) return;
    if ((shopRef.current?.hazardsRemainingToTake ?? 0) > 0) { setMessage(`Take ${shopRef.current?.hazardsRemainingToTake} required Hazard picks.`); return; }
    if (offerEvent('pre', nextPinballShopRound, true, continueGauntlet)) return;
    eyes.blink('chamber', () => {
      if (shopRef.current) { eventsRef.current.leaveShop(shopRef.current); saveEvents(); }
      if (homecomingOpeningShopRef.current) {
        const checkpoint = homecomingOpeningCheckpointRef.current;
        const launch = checkpoint ? launchHomecomingOpeningShop(checkpoint, soulWalletRef.current.balance, GAME_CONFIG.gauntlet.durationMs) : null;
        const selectedRound = launch?.round ?? manager.snapshot().round;
        const startCult = GAUNTLET_CULTS[selectedRound - 1] ?? 'NYARLATHOTEP';
        homecomingOpeningShopRef.current = false;
        homecomingOpeningCheckpointRef.current = null;
        transitionTo('GAUNTLET_ROUND');
        setCult(startCult);
        launchRound(startCult, selectedRound, launch?.souls ?? soulWalletRef.current.balance, false, true, false, launch?.elapsedPercent ?? homecomingOpeningPercentRef.current);
        return;
      }
      if (gamePhase === 'SHOP') transitionTo('GAUNTLET_TRANSITION');
      const next = manager.advance();
      const nextCult = GAUNTLET_CULTS[next.round - 1] ?? 'NYARLATHOTEP';
      setCult(nextCult);
      transitionTo('GAUNTLET_ROUND');
      launchRound(nextCult, next.round, soulWalletRef.current.balance, false, true);
    });
  };

  const cancelHomecomingOpeningShop = () => {
    if (!homecomingOpeningShopRef.current || gamePhase !== 'SHOP') return;
    const checkpoint = homecomingOpeningCheckpointRef.current;
    soulWalletRef.current.set(checkpoint ? rollbackHomecomingOpeningShop(checkpoint) : rollbackShopSouls(shopSoulsSnapshotRef.current));
    setRound(current => ({ ...current, souls: soulWalletRef.current.balance }));
    homecomingOpeningShopRef.current = false;
    homecomingOpeningCheckpointRef.current = null;
    gauntletRef.current = null;
    // The Souls go back, so whatever they bought goes back too.
    const opening = homecomingOpeningItemsRef.current;
    if (opening) {
      shopRef.current?.restoreInventory({ boons: opening.boons, hazards: opening.blights });
      putBoard(opening.board);
      homecomingOpeningItemsRef.current = null;
    }
    shopRef.current?.setForcedHazardPicks(0);
    setInventory({ boons: shopRef.current?.inventory().boons.map(item => item.id) ?? [], hazards: shopRef.current?.inventory().hazards.map(item => item.id) ?? [] });
    setRunCultId(null);
    if (activeSaveId) updateStoredSaveFile(activeSaveId, { progress: { lastCult: null, runCultId: null, lastRound: 0, round: 1, souls: soulWalletRef.current.balance, shopSoulsSnapshot: soulWalletRef.current.balance, homecomingRound: null, homecomingTimePercent: null, runActive: false, vesselWardSpent: vesselWardStateRef.current.spent } });
    transitionTo('CULT_SELECT');
    setMessage('Homecoming entry canceled. Shop Souls restored to the opening balance.');
  };

  const enterAzathoth = () => {
    if (gamePhase !== 'AZATHOTH' || eyes.busy) return;
    eyes.play('chamber', ritualScene('HOMECOMING', 'boss'), () => {
      setCult('NYARLATHOTEP');
      launchRound('NYARLATHOTEP', GAME_CONFIG.gauntlet.roundCount + 1, soulWalletRef.current.balance, false, false, true);
    });
  };

  const flipPinball = (side: 'left' | 'right', pressed: boolean) => {
    const pinball = pinballRef.current;
    if (!pinball) return;
    if (pinballInputBlocked()) { pinball.setEnabled(false); return; }
    pinball.setEnabled(true);
    if (pressed) pinball.pressFlipper(side); else pinball.releaseFlipper(side);
    setPinballView({ score: pinball.score, active: pinball.isActive, cooldownMs: pinball.cooldownRemainingMs });
  };

  // A Magnetic catch lends you Circuitwright for as long as it holds the ball.
  const circuitwrightOwned = inventory.boons.includes('PINBALL_PARTS_BOON') || pinballRef.current?.ballCaught === true;
  const pinballEditorAllowed = canEditPinballBoard(!!pinballRef.current, gamePhase, round.status, paused, shopOverlayOpen, circuitwrightOwned);
  const releasePinballCatch = () => {
    if (!pinballRef.current?.releaseCatch()) return;
    setPinballEditMode(false);
    setPlacingPinballPart(null);
    setMinigameVersion(version => version + 1);
  };
  const buyPinballPart = (type: PinballPartType) => {
    const pinball = pinballRef.current;
    const outsideLiveShop = gamePhase === 'SHOP' || shopOverlayOpen || round.status === 'READY' || ['ROUND_ENDING', 'GAUNTLET_TRANSITION', 'GOOD_END', 'BAD_END'].includes(gamePhase);
    if (!pinball || !canAccessPinballShop(!!pinball, outsideLiveShop, circuitwrightOwned, gamePhase, round.status, paused)) return;
    const count = pinballPartPurchasesRef.current.get(type) ?? 0;
    const cost = pinballPartCost(type, count);
    const part = purchasePinballPart(pinball.board, soulWalletRef.current, pinballPartPurchasesRef.current, type);
    if (!part) { setMessage(`Pinball part requires ${cost} Souls.`); return; }
    setPlacingPinballPart(part.id);
    setPinballEditMode(true);
    setRound(current => ({ ...current, souls: soulWalletRef.current.balance }));
    setMessage(`${part.label} purchased for ${cost} Souls. Place it on the Pinball board.`);
    setMinigameVersion(version => version + 1);
  };
  const placePinballPart = (id: number, x: number, y: number) => {
    const pinball = pinballRef.current;
    if (!pinballEditorAllowed) return;
    if (!pinball || !pinball.board.place(id, pinball.floor, x, y)) return;
    setPlacingPinballPart(current => current === id ? null : current);
    setMinigameVersion(version => version + 1);
  };
  const movePinballAttachmentPoint = (id: number, x: number, y: number) => {
    const pinball = pinballRef.current;
    if (pinballEditorAllowed && pinball?.board.moveAttachmentPoint(id, x, y, pinball.floor)) setMinigameVersion(version => version + 1);
  };
  const pickupPinballPart = (id: number) => {
    const pinball = pinballRef.current;
    if (!pinballEditorAllowed || !pinball?.board.pickupPlacedPart(id, pinball.floor)) return;
    setPlacingPinballPart(id);
    setMinigameVersion(version => version + 1);
  };
  const removePinballPart = (id: number) => {
    const pinball = pinballRef.current;
    if (pinballEditorAllowed && pinball?.board.pickupPlacedPart(id, pinball.floor)) setMinigameVersion(version => version + 1);
  };
  const removePinballSocket = (id: number) => {
    const pinball = pinballRef.current;
    if (pinballEditorAllowed && pinball?.board.removeAttachmentPoint(id, pinball.floor)) setMinigameVersion(version => version + 1);
  };
  const restorePinballSocket = (id: number, x: number, y: number) => {
    const pinball = pinballRef.current;
    if (!pinballEditorAllowed || !pinball?.board.restoreAttachmentPoint(id, x, y, pinball.floor)) return;
    setPlacingPinballSocket(current => current === id ? null : current);
    setMinigameVersion(version => version + 1);
  };
  const transformPinballPart = (id: number, action: 'rotate' | 'flipX' | 'flipY') => {
    const pinball = pinballRef.current;
    if (pinballEditorAllowed && pinball?.board.transform(id, action, pinball.floor)) setMinigameVersion(version => version + 1);
  };
  const beginPartRotation = (part: PinballPart, event: PointerEvent) => {
    if (!pinballEditorAllowed) return;
    event.preventDefault();
    (event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId);
    const startDeg = pinballPartRotationDeg(part);
    setRotationDial(beginRotationDial(part.id, startDeg));
    previewPinballPart(part);
  };
  const movePartRotation = (part: PinballPart, event: PointerEvent) => {
    if (!rotationDial || rotationDial.partId !== part.id) return;
    const rect = (event.currentTarget as HTMLButtonElement).getBoundingClientRect();
    const raw = rotationDialAngle(event.clientX, event.clientY, rect.left + rect.width / 2, rect.top + rect.height / 2);
    const next = updateRotationDial(rotationDial, raw, event.shiftKey);
    setRotationDial(next);
    pinballRef.current?.board.setRotationDeg(part.id, next.currentDeg, pinballRef.current.floor);
    setMinigameVersion(version => version + 1);
    previewPinballPart({ ...part, rotationDeg: next.currentDeg, rotation: next.currentDeg });
  };
  const finishPartRotation = (part: PinballPart, cancelled = false) => {
    if (!rotationDial || rotationDial.partId !== part.id) return;
    const result = finishRotationDial(rotationDial, cancelled);
    if (result.restoreDeg !== undefined) {
      pinballRef.current?.board.setRotationDeg(part.id, result.restoreDeg, pinballRef.current.floor);
      setMinigameVersion(version => version + 1);
    }
    setRotationDial(null);
  };
  const setPinballFloor = (floor: 1 | 2) => {
    const pinball = pinballRef.current;
    if (pinball?.board.secondFloor) { pinball.floor = floor; setMinigameVersion(version => version + 1); }
  };
  const togglePinballEditor = () => {
    const pinball = pinballRef.current;
    if (!pinball || !pinballEditorAllowed) return;
    setPinballEditMode(editing => !editing);
  };
  const resolveFirstMinigameTrigger = (souls = 0, trigger: MinigameTrigger = 'PINBALL_SCORE'): boolean => {
    if (!firstTriggerGateRef.current.claim(trigger)) return false;
    engineRef.current?.completeMinigame(souls);
    return true;
  };
  const handleChessChange = () => {
    const game = chessRef.current, engine = engineRef.current;
    if (!game || !engine) return;
    engine.setChamberClockPaused(game.chamberClockPaused);
    if (game.outcome === 'CHECKMATE_WIN') resolveFirstMinigameTrigger(game.rewardSouls);
    else if (game.outcome === 'CHECKMATE_LOSS' && firstTriggerGateRef.current.claim('CHESS_LOSS')) {
      engine.loseExternalHearts(1);
      restartCurrentRound(engine.snapshot().hearts);
    }
    setMinigameVersion(version => version + 1);
  };

  const startAgain = (destination: GameState = 'TITLE') => {
    setPinnedPreview(null);
    const left = cult === 'TEST' ? null : endRun(false);
    if (activeSaveId) updateStoredSaveFile(activeSaveId, { progress: { runActive: false, runCultId: null, events: null, boons: [], blights: [], pinballBoard: null, shop: null } });
    eventsRef.current.reset(); setLiveEvent(null);
    engineRef.current = null;
    bossRef.current = null;
    campaignRef.current = null;
    shopRef.current = null;
    gauntletRef.current = null;
    pinballRef.current = null;
    pinballBoardRef.current = null;
    firstTriggerGateRef.current.reset();
    bossPhaseTriggerResetPendingRef.current = false;
    pinballPartPurchasesRef.current.clear();
    runSetupRef.current = null;
    nyaRcolepticScheduleRef.current = initialNyaRcolepticSchedule;
    setTestShopActive(false);
    pausedRef.current = false;
    setPaused(false);
    setShowMenu(false);
    machineRef.current = new GameStateMachine();
    if (destination === 'CULT_SELECT') machineRef.current.returnToCultSelect();
    setGamePhase(machineRef.current.state);
    setCampaign(null);
    setRunCultId(null);
    setRound(emptyRound);
    setInventory({ boons: [], hazards: [] });
    setTemporaryHazardIds([]);
    setShowSaveFiles(false);
    if (metaRef.current.run) putMeta({ ...metaRef.current, run: null });
    setRunSummary(null);
    if (cult !== 'TEST' && !metaRef.current.cults[cult].unlocked) setCult('LILITH');
    setMessage(`${left ? `${cultName(metaRef.current, left.cult)} gained ${left.gained} XP from that run. ${left.mina ? 'Mina’s Favorite Game is open! ' : ''}` : ''}${destination === 'CULT_SELECT' ? 'Choose a patron to begin another ritual.' : 'Choose a patron to begin your first ritual.'}`);
  };
  /** A click that leads somewhere else. A second one before the eyes are open again does nothing. */
  const leave = (area: EyeArea, change: () => void) => { if (!eyes.busy) eyes.blink(area, change); };
  /** A death where death is for good. The save goes at once, so closing the tab on the bad ending saves nothing. */
  const eraseChallenge = () => {
    if (!challenge) return;
    const id = activeSaveId!;
    noteChallenge(challenge.id, { beaten: beatenCount(metaRef.current), died: true, playerName });
    saveIdRef.current = null; setActiveSaveId(null);
    persistChallengeSlots(deleteSaveFile(loadChallengeSlots(), id)); dropMeta(id);
  };
  const bootToTitle = () => { startAgain('TITLE'); setCult('LILITH'); };
  /** Leaving a run early ends it, and with permadeath that is a death, so it asks first. */
  const orGiveUp = (go: () => void) => () => {
    const { run } = metaRef.current;
    if (!challenge?.permadeath || !run?.played || run.paid) { go(); return; }
    setGivingUp(() => () => { setGivingUp(null); leave('screen', () => { eraseChallenge(); bootToTitle(); }); });
  };
  const toCultSelect = () => leave('screen', () => startAgain('CULT_SELECT'));

  const openCodex = (start?: PatronKey, synergy?: string) => { pausedRef.current = true; setPaused(true); pinballRef.current?.setEnabled(false); setCodex({ start, synergy }); };
  const openMenu = () => { pausedRef.current = true; setPaused(true); pinballRef.current?.setEnabled(false); setShowMenu(true); };
  const resumeGame = () => {
    setGivingUp(null);
    setShowMenu(false); setCodex(null);
    const remainPaused = shopOverlayOpen || vaultProtectionOpen || !!runtimeError;
    pausedRef.current = remainPaused;
    setPaused(remainPaused);
  };
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      const action = escapeMenuAction(event.key, event.target, showMenu);
      if (action === 'IGNORE' || event.repeat || practice || eyes.busy) return;
      if (codex) { event.preventDefault(); resumeGame(); return; }
      if (showSins) { event.preventDefault(); setShowSins(null); return; }
      if (showDaily) { event.preventDefault(); setShowDaily(false); return; }
      if (showHomecomingSetup) { event.preventDefault(); setShowHomecomingSetup(false); return; }
      if (showGallery) { event.preventDefault(); setShowGallery(false); return; }
      if (vaultProtectionOpen || liveEvent) return;
      event.preventDefault();
      if (action === 'OPEN_MENU') openMenu(); else resumeGame();
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [showMenu, codex, practice, showSins, showDaily, showHomecomingSetup, showGallery, vaultProtectionOpen, shopOverlayOpen, runtimeError, liveEvent]);
  const restartRun = () => {
    const chosen = cult, daily = metaRef.current.run?.daily ?? null;
    startAgain();
    startRound(chosen, true, daily);
  };
  /** From the menu this undoes the round: Souls, purchases, events. A lost Chess or Pool board (`heartsOverride`) replays it at the price of a Heart and keeps the rest. */
  const restartCurrentRound = (heartsOverride?: number) => {
    const setup = runSetupRef.current;
    if (!setup) { resumeGame(); return; }
    if (setup.cult === 'TEST') {
      if (heartsOverride !== undefined && heartsOverride <= 0) return;
      if (heartsOverride === undefined) soulWalletRef.current.set(setup.start.souls);
      const currentSouls = soulWalletRef.current.balance;
      engineRef.current = null;
      setTestShopActive(true);
      if (machineRef.current.state !== 'SHOP') {
        if (!machineRef.current.canTransition('SHOP')) transitionTo('CULT_SELECT');
        transitionTo('SHOP');
      }
      pausedRef.current = true; setPaused(true);
      launchRound('TEST', setup.round, currentSouls, false, false, false, 0, undefined, testCultStack, true);
      return;
    }
    const currentRound = engineRef.current?.snapshot();
    const heartsNow = currentRound?.hearts ?? setup.hearts;
    if ((heartsOverride ?? heartsNow ?? 1) <= 0) return;
    // Hearts lost stay lost, but one bought with Souls that are handed back goes back too.
    const hearts = heartsOverride ?? (heartsNow === undefined ? undefined : Math.max(1, heartsNow - setup.heartsBought));
    if (heartsOverride === undefined) {
      const { start } = setup, shop = shopRef.current;
      shop?.restoreInventory({ boons: start.boons, hazards: start.blights }); shop?.loadShop(start.shop);
      putBoard(start.pinballBoard);
      eventsRef.current.reset(start.events); saveEvents();
      if (start.run) putMeta({ ...metaRef.current, run: { ...start.run, paid: !!metaRef.current.run?.paid } });
      nyaRcolepticScheduleRef.current = start.nyaRcoleptic;
      soulWalletRef.current.set(start.souls);
      setShopOverlayOpen(false); setReselectionBoonsRemaining(0); setModifierPreview(null);
      syncInventory();
    }
    const souls = soulWalletRef.current.balance;
    if (setup.isAzathoth) gauntletRef.current?.restartAzathoth();
    else if (setup.isGauntlet) gauntletRef.current?.restartCurrentRound();
    else if (campaignRef.current) setCampaign(campaignRef.current.restartEncounter(setup.isBoss, souls));
    engineRef.current = null;
    // Clear every pause first: a boss that opens with a shop pauses again as it launches.
    setShowMenu(false); setVaultProtectionOpen(false); pausedRef.current = false; setPaused(false);
    const nextState: GameState = setup.isAzathoth ? 'AZATHOTH' : setup.isGauntlet ? 'GAUNTLET_ROUND' : setup.isBoss ? 'BOSS_ACTIVE' : 'ROUND_ACTIVE';
    if (machineRef.current.state !== nextState) transitionTo(nextState);
    launchRound(setup.cult, setup.round, souls, setup.isBoss, setup.isGauntlet, setup.isAzathoth, setup.homecomingTimePercent, hearts);
  };
  const goToTitle = () => leave('screen', () => startAgain('TITLE'));
  // The chamber shuts its eyes on every ending: on a round, to open them on the shop, and on a run, to show how it went.
  const phaseBeforeRef = useRef(gamePhase);
  useLayoutEffect(() => {
    const before = phaseBeforeRef.current, setup = runSetupRef.current;
    phaseBeforeRef.current = gamePhase;
    if (before === gamePhase) return;
    const won = gamePhase === 'GOOD_END' || gamePhase === 'TRUE_GOOD_END', died = gamePhase === 'BAD_END' || gamePhase === 'TRUE_BAD_END';
    if (won && challenge) noteChallenge(challenge.id, { beaten: beatenCount(metaRef.current), won: beatenCount(metaRef.current) === BEATEN_MAX });
    if (died && challenge?.permadeath && setup) {
      const scene = endingScene(setup.isGauntlet || setup.isAzathoth ? 'HOMECOMING' : setup.cult as PatronKey, false);
      eraseChallenge(); eyes.play('screen', scene, bootToTitle);
      return;
    }
    if (gamePhase === 'ROUND_ENDING') eyes.blink('chamber', openShop);
    else if (gamePhase === 'GAUNTLET_TRANSITION') eyes.blink('chamber', openHomecomingShop);
    else if (won || died) eyes.play('chamber', !setup || setup.cult === 'TEST' ? null : endingScene(setup.isGauntlet || setup.isAzathoth ? 'HOMECOMING' : setup.cult, won), () => {});
    else if (gamePhase === 'AZATHOTH' && before === 'GAUNTLET_ROUND' || gamePhase === 'SHOP' && before === 'ROUND_ACTIVE' && cult === 'TEST' && !eyes.busy) eyes.blink('chamber', () => {});
  }, [gamePhase]);

  const cultLabel = (id: CultId) => id === 'TEST' ? 'TEST' : cultName(meta, id);
  const selectedCult = { ...(CULTS.find((entry) => entry.id === cult) ?? CULTS[0]!), name: cultLabel(cult) };
  // What the scanner shows follows the loadout the boss has left you, not the one you own.
  const suspended = round.boss?.suspended;
  const liveInventory = suspended ? {
    boons: suspended.boons ? [] : inventory.boons.filter(id => !suspended.ids.includes(id)),
    hazards: suspended.blights ? [] : inventory.hazards.filter(id => !suspended.ids.includes(id)),
  } : inventory;
  const blindspotStacks = liveInventory.hazards.filter(id => id === 'BLINDSPOT').length;
  const subTagScrambleStacks = liveInventory.hazards.filter(id => id === 'SUB_TAG_SCRAMBLE').length;
  const subTagTetherStacks = liveInventory.boons.filter(id => id === 'SUB_TAG_TETHER').length;
  const sealBreakerStacks = liveInventory.hazards.filter(id => id === 'SEAL_BREAKER').length;
  const blindspotOverridesScannerBoons = blindspotOverridesScannerProtection(blindspotStacks);
  const comboTrueSight = round.activeSynergies.some(item => item.id === 'OMNISCIENT_SIGHTLINE');
  const trueSightMatrixOwned = liveInventory.boons.includes('TRUE_SIGHT_MATRIX') && !blindspotOverridesScannerBoons;
  const scannerImmune = trueSightMatrixOwned || (comboTrueSight && !blindspotOverridesScannerBoons);
  const crispTelemetry = liveInventory.boons.includes('CRISP_TELEMETRY') && !blindspotOverridesScannerBoons;
  const scannerCategoryMode = scannerInventoryForcesCategoryMode(liveInventory.boons, liveInventory.hazards);
  const chromaticStacks = scannerImmune ? 0 : liveInventory.hazards.filter(id => id === 'CHROMATIC_BLINDNESS').length;
  const entities = [...round.ambient, ...round.additionalTargets, ...(round.target ? [round.target] : [])];
  const inventoryModifierItems = modifierInventoryPreviewItems(inventory.boons, inventory.hazards, temporaryHazardIds);
  const boonPreviewItems = inventoryModifierItems.filter(item => item.kind === 'BOON');
  const hazardPreviewItems = inventoryModifierItems.filter(item => item.kind === 'HAZARD');
  const visibleBoonPreviewItems = cult === 'TEST' ? sortTestModifiers(boonPreviewItems.map(item => ({ ...item, name: item.modifier.name }))) : boonPreviewItems;
  const visibleHazardPreviewItems = cult === 'TEST' ? sortTestModifiers(hazardPreviewItems.map(item => ({ ...item, name: item.modifier.name }))) : hazardPreviewItems;
  const heartSrc = assetRegistry.resolve('UI_HEART_FULL')?.src;
  const soulSrc = assetRegistry.resolve('UI_SOUL_ICON')?.src;
  const ready = round.status === 'READY';
  const canChooseRunCult = ready && gamePhase === 'CULT_SELECT' && runCultId === null;
  const ended = round.status === 'COMPLETE' || round.status === 'BAD_END';
  const inShop = shopPausesGameplay(gamePhase, shopOverlayOpen);
  // The first time something is taken in a shop, offer to practice it. Older saves only hear about what is new to them from here on.
  useEffect(() => {
    if (!activeSaveId || cult === 'TEST' || !meta.run) return;
    const fresh = [...new Set([...inventory.boons, ...inventory.hazards])].filter(id => !metaRef.current.codex.seenBoons.includes(id) && !metaRef.current.codex.seenBlights.includes(id));
    if (!fresh.length) return;
    putMeta(noteCodex(metaRef.current, { boons: fresh.filter(id => MODIFIER_REGISTRY.getBoon(id)), blights: fresh.filter(id => MODIFIER_REGISTRY.getHazard(id)) }));
    if (settings.tutorialsEnabled_eyespiraling && gamePhase === 'SHOP') setOffers(current => [...current, ...fresh].slice(-3));
  }, [inventory.boons, inventory.hazards]);
  useEffect(() => { if (gamePhase !== 'SHOP') setOffers([]); }, [gamePhase]);
  // A synergy is discovered the first time every part is held at once, in the shop or mid-round.
  const heldNow = new Set([...inventory.boons, ...inventory.hazards, ...temporaryHazardIds]), synergiesNow = [...new Set([...SYNERGY_CATALOG.filter(one => one.members.every(id => heldNow.has(id))).map(one => one.id), ...(round.status === 'ACTIVE' ? round.activeSynergies.map(one => one.id) : [])])].sort().join(' ');
  useEffect(() => {
    if (!activeSaveId || cult === 'TEST' || !meta.run || !synergiesNow) return;
    const fresh = synergiesNow.split(' ').filter(id => !metaRef.current.codex.seenSynergies.includes(id));
    if (!fresh.length) return;
    putMeta(noteCodex(metaRef.current, { synergies: fresh })); setFoundSynergies(current => [...current, ...fresh].slice(-3));
  }, [synergiesNow, activeSaveId, !!meta.run]);
  useEffect(() => { if (!foundSynergies.length) return; const timer = window.setTimeout(() => setFoundSynergies([]), 9_000); return () => window.clearTimeout(timer); }, [foundSynergies]);
  const dailyNow = meta.run?.daily ? dailyOf(meta.run.daily) : null;
  const runSins = meta.run && !meta.run.paid ? sinKeys().flatMap(key => sinByKey(key) ?? []) : [], shuffling = inShop && hasSin('NYARLATHOTEP6');
  useEffect(() => { if (!shuffling) return; const timer = window.setInterval(() => setStallTurn(turn => turn + 1), 3_000); return () => window.clearInterval(timer); }, [shuffling]);
  const pinballShopOpen = !dailyNow && canAccessPinballShop(!!pinballRef.current, inShop || shopOverlayOpen || round.status === 'READY' || ['ROUND_ENDING', 'GAUNTLET_TRANSITION', 'GOOD_END', 'BAD_END'].includes(gamePhase), circuitwrightOwned, gamePhase, round.status, paused);
  const pinballContinueBlocked = !!pinballRef.current && !pinballRef.current.board.canContinue;
  const nyarlathotepBossDraft = (gamePhase === 'BOSS_ACTIVE' || gamePhase === 'GAUNTLET_ROUND') && bossRef.current?.snapshot().boss === 'NYARLATHOTEP';
  const nyarlathotepShopActive = usesPricedBoonBundleShop(!!shopRef.current?.isNyaRcolepticShopOpen, nyarlathotepBossDraft, shopOverlayOpen);
  const canOpenShopMidRound = canOpenMidRoundShop(gamePhase, {
    cult,
    bossActive: !!bossRef.current && ['BOSS_ACTIVE', 'GAUNTLET_ROUND'].includes(gamePhase),
    modifierTrigger: currentModifierEntries().some(({ modifier }) => modifier.opensShopMidRound === true),
  });
  const nyarlathotepOffers = nyarlathotepShopActive ? Array.from({ length: shopRef.current?.offerSlots.boons ?? 3 }, (_, index) => shopRef.current?.nyarlathotepOfferAt(index) ?? null) : [];
  const sortedTestModifierCatalog = testModifierKind === 'boon' ? sortTestModifiers(BOON_CATALOG) : sortTestModifiers(BLIGHT_CATALOG);
  const gauntletRound = gauntletRef.current?.snapshot().round ?? 1;
  const testRunActive = cult === 'TEST' || runSetupRef.current?.cult === 'TEST';
  const currentRound = testRunActive ? round.roundNumber : (['GAUNTLET_ROUND', 'GAUNTLET_TRANSITION', 'AZATHOTH', 'TRUE_GOOD_END', 'TRUE_BAD_END'].includes(gamePhase) || (gamePhase === 'SHOP' && !!gauntletRef.current))
    ? (gamePhase === 'AZATHOTH' || gamePhase.startsWith('TRUE_') ? GAME_CONFIG.gauntlet.roundCount + 1 : gauntletRound)
    : campaign?.step === 'BOSS' || gamePhase === 'BOSS_ACTIVE' || gamePhase === 'GOOD_END' ? GAME_CONFIG.standardRound.count + 1 : campaign?.round ?? 1;
  const roundMode = testRunActive ? 'TEST' : gauntletRef.current ? 'HOMECOMING' : 'NORMAL';
  const roundIndicator = gamePhase === 'AZATHOTH' || gamePhase.startsWith('TRUE_')
    ? 'AZATHOTH' : roundCounterText(currentRound, roundMode, round.status === 'READY');
  const godMachineBossPhaseTwo = (gamePhase === 'BOSS_ACTIVE' || gamePhase === 'GAUNTLET_ROUND')
    && bossRef.current?.snapshot().boss === 'TECH' && bossRef.current.snapshot().phase >= 1;
  const bossScanner = round.boss?.scanner;
  const monochromeField = godMachineBossPhaseTwo || !!round.boss?.monochrome;
  const godMachineHomecomingP2 = gamePhase === 'GAUNTLET_ROUND' && cult === 'TECH' && bossRef.current?.snapshot().phase === 2;
  const directionalIndicationStacks = inventory.hazards.filter(id => id === 'DIRECTIONAL_INDICATION').length;
  const directionalRules = directionalIndicationRules(directionalIndicationStacks);
  const godMachinePhaseTwo = ((gamePhase === 'BOSS_ACTIVE' || gamePhase === 'GAUNTLET_ROUND')
    && bossRef.current?.snapshot().boss === 'TECH' && bossRef.current.snapshot().phase === 2) || directionalRules.directionalCluesOnly;
  const cthulhuEncounter = bossRef.current?.snapshot();
  const setup = runSetupRef.current;
  const hasturEncounterScanner = !!setup && setup.cult === 'HASTUR'
    && ((setup.isBoss && gamePhase === 'BOSS_ACTIVE') || (setup.isGauntlet && gamePhase === 'GAUNTLET_ROUND'));
  const hasturHomecomingPhaseTwo = !!setup?.isGauntlet && gamePhase === 'GAUNTLET_ROUND'
    && setup.cult === 'HASTUR' && bossRef.current?.snapshot().phase === 2;
  const homecomingCthulhuActive = !!setup?.isGauntlet && setup.cult === 'CTHULHU';
  const cthulhuPhaseTwo = shouldShowCoralLines(cthulhuEncounter?.boss, cthulhuEncounter?.phase, homecomingCthulhuActive);
  const showCoralLines = cthulhuPhaseTwo || round.coralLine !== null;
  const spotDifferenceActive = setup?.isBoss
    ? setup.cult === 'TECH'
    : setup?.isGauntlet
      ? GAUNTLET_CULTS.slice(0, setup.round).includes('TECH')
      : setup?.isAzathoth === true;
  const spotDifferenceDirection = shouldShowSpotDifferenceDirection(spotDifferenceActive || modeCompositionHas(round.modeComposition, 'StD') || round.modeComposition.spatialLayer === 'StD', cthulhuEncounter?.phase) || directionalRules.activatesSpotDifference;
  const arenaTheme = setup?.isGauntlet || setup?.isAzathoth ? 'HOMECOMING' : cult;
  const roundLive = round.status === 'ACTIVE' && !inShop;
  // The shop's start button can be far down the page. Play begins with the whole field in view.
  useEffect(() => { if (!roundLive) return; const frame = requestAnimationFrame(() => document.querySelector('.game-shell .field-frame')?.scrollIntoView({ block: 'nearest' })); return () => cancelAnimationFrame(frame); }, [roundLive]);
  useEffect(() => { reflowDocks(); }, [roundLive, gamePhase]);
  const roundLeft = round.status === 'ACTIVE' ? Math.max(0, Math.min(1, round.roundRemainingMs / Math.max(1, round.roundDurationMs))) : 0;
  const background = pixelBackground ?? fieldBackground(arenaTheme, entities.map((entity) => entity.emoji), monochromeField);
  const activeAbilityStacks = inventory.boons.filter(id => id === 'MINIGAME_TIME_DILATION').length;
  const activateMinigameAbility = () => {
    const encounter = setup?.isAzathoth ? 'AZATHOTH' : setup?.isBoss ? 'BOSS' : 'STANDARD';
    const expiryTimerStartDuration = targetExpiryMs(encounter);
    minigameAbilityRef.current.activate(activeAbilityStacks, expiryTimerStartDuration);
    setAbilityView({ activeMs: minigameAbilityRef.current.activeRemainingMs, cooldownMs: minigameAbilityRef.current.cooldownRemainingMs });
  };
  useEffect(() => {
    const timer = window.setInterval(() => setAbilityView({ activeMs: minigameAbilityRef.current.activeRemainingMs, cooldownMs: minigameAbilityRef.current.cooldownRemainingMs }), 100);
    return () => window.clearInterval(timer);
  }, []);
  const patronKey: PortraitKey | null = cult === 'TEST' ? null : setup?.isAzathoth || gamePhase === 'AZATHOTH' ? 'AZATHOTH' : cult, mood = patronMood(gamePhase, round.status, round.hearts);
  const patron = patronKey && { name: patronKey === 'AZATHOTH' ? 'Azathoth' : CULT_NAMES[patronKey], src: portraitSrc(patronKey), line: lineFor(PATRON_LINES[patronKey][mood], `${patronKey}-${mood}-${round.roundNumber}`) };
  const iconForModifier = (name: string) => {
    const emoji = name.match(/^\p{Extended_Pictographic}(?:\uFE0F)?/u)?.[0];
    if (!emoji) return undefined;
    const hex = Array.from(emoji).map(char => char.codePointAt(0)!.toString(16).toUpperCase()).join('-');
    return assetRegistry.resolve(emojiAssetId(hex))?.src;
  };
  const previewModifier = (modifier: { id?: string; name: string; description?: string; summary?: string; statDeltas?: Readonly<Record<string, number>>; expiryDeltaSeconds?: number }) => {
    const inferred = Object.entries(modifier.statDeltas ?? {}).map(([stat, delta]) => `${delta >= 0 ? 'Adds' : 'Removes'} ${Math.abs(delta)} ${stat.replace(/([A-Z])/g, ' $1').toLowerCase()} per stack.`);
    if (modifier.expiryDeltaSeconds) inferred.push(`${modifier.expiryDeltaSeconds > 0 ? 'Adds' : 'Removes'} ${Math.abs(modifier.expiryDeltaSeconds)} seconds to target expiry per stack.`);
    const mechanic = modifier as typeof modifier & { mechanic?: string; activatesMechanic?: string };
    if (mechanic.mechanic) inferred.push(`Requires the ${mechanic.mechanic} mechanic to be active.`);
    if (mechanic.activatesMechanic) inferred.push(`Activates the ${mechanic.activatesMechanic} mechanic.`);
    const description = modifier.summary ?? modifier.description ?? 'Changes the ritual rules while this modifier is in your inventory.';
    const mechanicNote = [mechanic.mechanic && `Prerequisite: ${mechanic.mechanic}.`, mechanic.activatesMechanic && `Activates: ${mechanic.activatesMechanic}.`].filter(Boolean).join(' ');
    const ownedSynergyIds = [...inventory.boons, ...inventory.hazards, ...temporaryHazardIds];
    setModifierPreview(modifierPreviewState({ ...modifier, description: mechanicNote ? `${description} ${mechanicNote}` : description === 'Changes the ritual rules while this modifier is in your inventory.' && inferred.length ? inferred.join(' ') : description }, iconForModifier(modifier.name), formatComponentSynergies(modifier.id ?? '', ownedSynergyIds)));
  };
  const previewPinballPart = (part: PinballPartSpec & Partial<Pick<PinballPart, 'rotationDeg' | 'rotation' | 'flipX' | 'flipY'>>) => setModifierPreview({ ...modifierPreviewState({ name: `${pinballPartKindLabel(part.kind)} · ${part.label}`, description: `${pinballPartSockets(part)}. ${part.description}` }), partPreview: { icon: part.icon, color: part.color, rotationDeg: pinballPartRotationDeg(part), flipX: part.flipX ?? false, flipY: part.flipY ?? false } });
  const pinballEditorState = pinballRef.current?.board.getEditorState(pinballRef.current.floor) ?? null;
  const homecomingShopRound = homecomingOpeningShopRef.current
    ? homecomingOpeningCheckpointRef.current?.round ?? round.roundNumber
    : gauntletRef.current?.snapshot().step === 'TRANSITION'
      ? (gauntletRef.current.snapshot().round + 1)
      : gauntletRef.current?.snapshot().round;
  const pinballShopNumber = gamePhase === 'SHOP' && campaign ? campaign.shopRound
    : gamePhase === 'SHOP' && homecomingShopRound ? homecomingShopRound
      : runSetupRef.current?.round ?? round.roundNumber;
  const pinballBlightQuota = requiredPinballBlights(cult, pinballShopNumber);
  const currentPinballRailMode = pinballRailMode(pinballEditMode);
  const mountingSocketPart = PINBALL_PARTS.find(part => part.type === 'ATTACHMENT_POINT')!;
  const mountingSocketCost = pinballPartCost('ATTACHMENT_POINT', pinballPartPurchasesRef.current.get('ATTACHMENT_POINT') ?? 0);
  useEffect(() => { let current = true; void fieldBackgroundFromAssets(arenaTheme, entities.map((entity) => entity.emoji), monochromeField).then((value) => { if (current) setPixelBackground(value); }); return () => { current = false; }; }, [arenaTheme, entities.map((entity) => entity.emoji.hexcode).join(','), monochromeField]);
  // A Homecoming run resumes at the shop before the round it had reached; Azathoth resumes at the sixth.
  const homecomingStep = gauntletRef.current?.snapshot();
  const homecomingRunLive = homecomingOpeningShopRef.current || !!homecomingStep && ['ROUND', 'TRANSITION', 'AZATHOTH'].includes(homecomingStep.step) && !['BAD_END', 'TRUE_GOOD_END', 'TRUE_BAD_END', 'CULT_SELECT', 'TITLE', 'GOOD_END'].includes(gamePhase);
  const homecomingCheckpoint = Math.min(GAME_CONFIG.gauntlet.roundCount, (homecomingStep?.round ?? 1) + (homecomingStep?.step === 'TRANSITION' ? 1 : 0));
  useEffect(() => {
    if (activeSaveId && round.status !== 'READY') {
      const targetRound = campaign?.step === 'SHOP' ? campaign.shopRound : round.roundNumber;
      updateStoredSaveFile(activeSaveId, { progress: { lastCult: round.cult, lastRound: targetRound, round: targetRound, runActive: homecomingRunLive || !!campaign && !['GOOD_END', 'BAD_END'].includes(campaign.step) && !['GOOD_END', 'BAD_END', 'TRUE_GOOD_END', 'TRUE_BAD_END'].includes(gamePhase), vesselWardSpent: vesselWardStateRef.current.spent } });
    }
  }, [activeSaveId, campaign?.step, campaign?.round, campaign?.shopRound, gamePhase, round.status, round.cult, round.roundNumber]);

  /** The shop as it was left. One that had not opened yet still gets this round's Blights and gifts. */
  const reopenShop = (shop: DraftManager, saved: unknown, shopRound: number) => {
    applyShopSins(shop);
    const owed = shop.hazardsRemainingToTake, reopened = shop.loadShop(saved) && (saved as SavedShop).opened;
    if (!reopened) { shop.setForcedHazardPicks(owed); if (metaRef.current.run?.cult !== 'HOMECOMING') { shopRef.current = shop; openSinShop(); } }
    const parts = reopened ? (saved as { parts?: unknown }).parts : null;
    if (Array.isArray(parts)) savedPartOffersRef.current = PINBALL_PARTS.filter(part => parts.includes(part.type));
    eventsRef.current.openShop(shop, shopRound, reopened);
  };
  const enterSave = (slot: SaveFile) => {
    setActiveSaveId(slot.id);
    saveIdRef.current = slot.id;
    setPlayerName(slot.playerName);
    metaRef.current = loadMeta(slot.id); setMeta(metaRef.current); setRunSummary(null);
    setShowSaveFiles(false);
    const progress = slot.progress;
    const chosen = (progress.lastCult as CultId | null) ?? 'LILITH';
    const restoredRunCultId = (progress.runActive ? progress.runCultId ?? (chosen !== 'TEST' ? chosen : null) : null) as CultId | null;
    setRunCultId(restoredRunCultId);
    const savedTestSetup = chosen === 'TEST' ? progress.testSetup ?? (() => {
      try {
        const legacy = parseSavedTestInventory(localStorage.getItem(TEST_INVENTORY_STORAGE_KEY));
        if (!legacy.boons.length && !legacy.hazards.length && !legacy.cultStack?.length) return null;
        const migrated = { boons: [...legacy.boons], hazards: [...legacy.hazards], cultStack: [...(legacy.cultStack ?? [])], shopActive: true };
        updateStoredSaveFile(slot.id, { progress: { testSetup: migrated } });
        localStorage.removeItem(TEST_INVENTORY_STORAGE_KEY);
        return migrated;
      } catch { return null; }
    })() : null;
    if (chosen !== 'TEST' && progress.testSetup) updateStoredSaveFile(slot.id, { progress: { testSetup: null } });
    setTestCultStack((savedTestSetup?.cultStack ?? []) as CultId[]);
    setTestShopActive(savedTestSetup?.shopActive ?? false);
    const savedRound = Math.max(1, progress.round ?? progress.lastRound ?? 1);
    // A run from before there was XP starts being counted here. Homecoming only counts what it earns from now on.
    if (progress.runActive && chosen !== 'TEST' && !metaRef.current.run) putMeta({ ...metaRef.current, run: newRun(progress.homecomingRound !== null ? 'HOMECOMING' : chosen as PatronKey, { baseline: progress.homecomingRound !== null ? progress.shopSoulsSnapshot : 0, played: savedRound > 1 }) });
    vesselWardStateRef.current = { spent: progress.vesselWardSpent };
    const resumedSouls = progress.runActive ? progress.shopSoulsSnapshot : progress.souls;
    soulWalletRef.current.set(resumedSouls);
    shopSoulsSnapshotRef.current = resumedSouls;
    setInventory(validModifierInventory(chosen === 'TEST' ? savedTestSetup?.boons ?? [] : progress.boons ?? [], chosen === 'TEST' ? savedTestSetup?.hazards ?? [] : progress.blights ?? []));
    setTemporaryHazardIds([]);
    if (progress.pinballBoard) {
      const board = new PinballBoard();
      try {
        board.restore(progress.pinballBoard as PinballBoardSave);
        pinballBoardRef.current = board;
        pinballPartPurchasesRef.current.clear();
        for (const part of board.acquiredParts) pinballPartPurchasesRef.current.set(part.type, (pinballPartPurchasesRef.current.get(part.type) ?? 0) + 1);
      } catch { pinballBoardRef.current = new PinballBoard(); }
    } else pinballBoardRef.current = null;
    savedPinballFloorRef.current = progress.pinballFloor === 2 ? 2 : 1;
    pinballRef.current = null;
    if (chosen === 'TEST' && progress.runActive) {
      const testShop = newShop();
      testShop.setTestCult(true);
      testShop.restoreTestInventory(savedTestSetup ?? { boons: [], hazards: [] });
      testShop.configureDraft(savedRound, false, { cult: 'TEST' });
      testShop.setForcedHazardPicks(0);
      shopRef.current = testShop;
      campaignRef.current = null;
      setCampaign(null);
      setCult('TEST');
      setTestShopActive(true);
      setRound({ ...emptyRound, status: 'READY', cult: 'TEST', roundNumber: savedRound, souls: resumedSouls });
      if (machineRef.current.state === 'TITLE') transitionTo('CULT_SELECT');
      transitionTo('SHOP');
      pausedRef.current = true;
      setPaused(true);
      setMessage(`TEST round ${savedRound}. Restore this save's sandbox setup and continue.`);
      return;
    }
    if (progress.runActive && progress.homecomingRound !== null) {
      const openingShop = beginHomecomingOpeningShop(progress.homecomingRound, progress.homecomingTimePercent ?? 0, resumedSouls, GAME_CONFIG.gauntlet.roundCount);
      const homecoming = new GauntletManager();
      homecoming.startAt(openingShop.round, homecomingInitialRemainingMs(openingShop.elapsedPercent, GAME_CONFIG.gauntlet.durationMs));
      seedPinballShopBlights(GAUNTLET_CULTS[openingShop.round - 1] ?? 'NYARLATHOTEP', openingShop.round, 'homecoming');
      gauntletRef.current = homecoming;
      homecomingOpeningShopRef.current = true;
      homecomingOpeningPercentRef.current = openingShop.elapsedPercent;
      homecomingOpeningCheckpointRef.current = openingShop;
      shopSoulsSnapshotRef.current = openingShop.shopSoulsSnapshot;
      const homecomingCult = GAUNTLET_CULTS[openingShop.round - 1] ?? 'NYARLATHOTEP';
      setCampaign(null);
      setCult(homecomingCult);
      const homecomingShop = newShop();
      homecomingShop.restoreInventory({ boons: progress.boons ?? [], hazards: progress.blights ?? [] });
      homecomingShop.configureDraft(openingShop.round, true, { cult: homecomingCult, mechanics: ['Fecundity', 'Girly-Pop', 'Spot the Difference', 'OddOut', 'Pinball', 'EyeSpy'].slice(0, openingShop.round) });
      homecomingShop.setForcedHazardPicks(GAME_CONFIG.gauntlet.hazardPicksPerShop[openingShop.round - 1] ?? 0);
      shopRef.current = homecomingShop;
      eventsRef.current.reset(progress.events ?? undefined); eventsRef.current.schedule(openingShop.round, true); reopenShop(homecomingShop, progress.shop, openingShop.round);
      homecomingOpeningItemsRef.current = { ...homecomingShop.permanent(), board: pinballBoardRef.current?.serialize() ?? null };
      setInventory(validModifierInventory(progress.boons ?? [], progress.blights ?? []));
      setRound({ ...emptyRound, status: 'READY', cult: homecomingCult, roundNumber: openingShop.round, souls: resumedSouls });
      if (machineRef.current.state === 'TITLE') transitionTo('CULT_SELECT');
      transitionTo('SHOP');
      pausedRef.current = true;
      setPaused(true);
      setMessage(`Homecoming Shop · Round ${openingShop.round}. Prepare your loadout before the ritual.`);
      return;
    }
    if (saveResumeDestination(progress) === 'CULT_SELECT') {
      setCult(chosen === 'TEST' || metaRef.current.cults[chosen].unlocked ? chosen : 'LILITH');
      transitionTo('CULT_SELECT');
      return;
    }
    const manager = new CampaignManager();
    const resumedCampaign = manager.resumeBeforeRound(chosen, savedRound, resumedSouls);
    seedPinballShopBlights(chosen, resumedCampaign.shopRound, 'campaign');
    campaignRef.current = manager;
    setCampaign(resumedCampaign);
    soulWalletRef.current.set(resumedSouls);
    const shop = newShop();
    if (chosen === 'TEST') {
      shop.setTestCult(true);
      shop.restoreTestInventory(savedTestSetup ?? { boons: [], hazards: [] });
    } else shop.restoreInventory({ boons: progress.boons ?? [], hazards: progress.blights ?? [] });
    shop.configureDraft(Math.max(1, savedRound - 1), false, { cult: chosen });
    shop.setForcedHazardPicks(resumedCampaign.draftPicks);
    eventsRef.current.reset(progress.events ?? undefined); eventsRef.current.schedule(resumedCampaign.shopRound, true); reopenShop(shop, progress.shop, resumedCampaign.shopRound);
    shopRef.current = shop;
    if (dailyRun()) shop.setForcedHazardPicks(0);
    setInventory(validModifierInventory(chosen === 'TEST' ? savedTestSetup?.boons ?? [] : progress.boons ?? [], chosen === 'TEST' ? savedTestSetup?.hazards ?? [] : progress.blights ?? []));
    setTemporaryHazardIds([]);
    setCult(chosen);
    setRound({ ...emptyRound, status: 'READY', cult: chosen, roundNumber: savedRound, souls: resumedSouls });
    if (machineRef.current.state === 'TITLE') transitionTo('CULT_SELECT');
    transitionTo('SHOP');
    pausedRef.current = true;
    setPaused(true);
    if (chosen === 'TEST') setTestShopActive(savedTestSetup?.shopActive ?? true);
    setMessage(chosen === 'TEST' ? `TEST round ${savedRound}. Restore this save's TEST setup and continue.` : `Round ${savedRound} shop. Spend Souls, prepare the board, then continue to Floor 1.`);
    if (dailyRun()) { equipDaily(resumedCampaign.shopRound); setMessage(`Daily Run · Round ${resumedCampaign.shopRound}. No shops: every round brings its own Boons and Blights.`); }
  };

  useEffect(() => {
    if (!activeSaveId) return;
    // Mid-round, what you own and your Souls stay as they were when the round began: that is where it restarts.
    const midRound = cult !== 'TEST' && ['ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND', 'AZATHOTH'].includes(gamePhase);
    if (!midRound) shopSoulsSnapshotRef.current = snapshotShopSouls(soulWalletRef.current.balance);
    updateStoredSaveFile(activeSaveId, { progress: {
      lastCult: cult,
      runCultId: runCultId ?? (cult === 'TEST' ? null : cult),
      lastRound: campaign?.step === 'SHOP' ? campaign.shopRound : round.roundNumber,
      round: campaign?.step === 'SHOP' ? campaign.shopRound : round.roundNumber,
      ...(midRound ? {} : { souls: soulWalletRef.current.balance, shopSoulsSnapshot: shopSoulsSnapshotRef.current, ...ownedProgress() }),
      homecomingRound: homecomingOpeningShopRef.current ? round.roundNumber : homecomingRunLive ? homecomingCheckpoint : null,
      homecomingTimePercent: homecomingOpeningShopRef.current ? homecomingOpeningPercentRef.current : null,
      runActive: cult === 'TEST' || homecomingRunLive || !!campaign && !['GOOD_END', 'BAD_END'].includes(campaign.step) && !['GOOD_END', 'BAD_END', 'TRUE_GOOD_END', 'TRUE_BAD_END'].includes(gamePhase),
      vesselWardSpent: vesselWardStateRef.current.spent,
      pinballFloor: pinballRef.current?.floor ?? savedPinballFloorRef.current,
    } });
  }, [activeSaveId, cult, runCultId, gamePhase, message, liveEvent, campaign?.step, campaign?.round, round.status, round.roundNumber, round.souls, inventory.boons, inventory.hazards, pinballView, pinballEditMode, minigameVersion]);

  return (
  <main class={`game-shell${roundLive ? ' round-live' : ''}`} data-patron={arenaTheme}>
      {gamePhase === 'TITLE' && titleDestination === 'EYESPIRALING' && <TitleScreen onPlay={() => leave('screen', () => setShowSaveFiles('SAVES'))} onOpenChallenges={() => leave('screen', () => setShowSaveFiles('CHALLENGES'))} onOpenRandall={() => leave('screen', () => setTitleDestination('RANDALL_DUNGEONS'))} onSkip={() => recordAchievementFlag('impatient_patient')} />}
      {gamePhase === 'TITLE' && titleDestination === 'RANDALL_DUNGEONS' && <RandallsPinballDungeons onBack={() => leave('screen', () => setTitleDestination('EYESPIRALING'))} />}
      {gamePhase === 'TITLE' && titleDestination === 'EYESPIRALING' && showSaveFiles && <SaveFileFlow key={showSaveFiles} challenges={showSaveFiles === 'CHALLENGES'} eyes={eyes} onNamed={setPlayerName} onClose={() => leave('screen', () => setShowSaveFiles(false))} onEnterRitual={enterSave} />}
      {runtimeError && <div class="simulation-error" role="alert"><strong>SIMULATION PAUSED</strong><span>{runtimeError}</span><button type="button" onClick={() => { setRuntimeError(''); restartCurrentRound(); }}>RESTART ROUND</button></div>}
      {shopOverlayOpen && <div class="shop-pause-notice" role="status"><strong>{inventory.boons.includes('NYA_RCOLEPTIC_SHOP') ? 'NYA-RCOLEPTIC SHOP OPEN' : 'SHOP OPEN'}</strong><span>Ritual paused · use the Contract panel to shop, then resume.</span></div>}
      <header ref={topbarDock.panelRef} class="topbar dockable-panel">
        <DragGrip handleRef={topbarDock.handleRef} label="header" />
        <SecondaryDragGrip handleRef={topbarDock.secondaryHandleRef} label="header" />
        <div class="brand-mark">E<span>👁</span></div>
        <div><p class="eyebrow">RITUAL STABILIZATION CONTRACT</p><h1>EyeSpiraling</h1></div>
        {challenge && <span class="challenge-badge" title={challenge.text}>{challenge.name}</span>}
        <button class="gallery-open" type="button" onClick={() => setShowGallery(true)}>ASSET GALLERY</button>
        {activeSaveId && <button class="gallery-open menu-open" type="button" disabled={!catalog.length} onClick={() => openCodex()}>CODEX</button>}
        <button class="gallery-open menu-open" type="button" onClick={openMenu}>MENU</button>
        <div class="topbar-status"><span class={`status-dot ${round.status === 'ACTIVE' ? 'live' : ''}`} /> {round.status === 'ACTIVE' ? 'RITUAL ACTIVE' : catalog.length ? 'SYSTEM READY' : 'LOADING CATALOG'}</div>
      </header>
      {activeAbilityStacks > 0 && <section class="minigame-ability dockable-panel" aria-label="Minigame active ability">
        <button type="button" onClick={activateMinigameAbility} disabled={abilityView.activeMs > 0 || abilityView.cooldownMs > 0} aria-label="Activate Borrowed Seconds">
          {abilityView.activeMs > 0 ? `SLOW TIME · ${(abilityView.activeMs / 1000).toFixed(1)}s` : abilityView.cooldownMs > 0 ? `COOLDOWN · ${(abilityView.cooldownMs / 1000).toFixed(1)}s` : 'SLOW TIME'}
        </button>
        <span>{abilityView.activeMs > 0 ? `MINIGAMES ${Math.round((1 - minigameSlowFactor(activeAbilityStacks)) * 100)}% SLOW` : `Borrowed Seconds · x${activeAbilityStacks}`}</span>
      </section>}
      <section class="game-layout">
        <div ref={fieldDock.panelRef as RefObject<HTMLDivElement>} class="field-column dockable-panel">
          <SecondaryDragGrip handleRef={fieldDock.secondaryHandleRef} label="ritual field" />
          <div class="field-meta"><span class="field-drag-zone"><DragGrip handleRef={fieldDock.handleRef} label="ritual field" />RITUAL CHAMBER <i>·</i> SECTOR 01</span><span>ROUND <b>{roundIndicator}</b></span></div>
          <div class={`field-frame${fieldShake && round.status === 'ACTIVE' ? ' sin-shake' : ''}${godMachineHomecomingP2 ? ' god-machine-blur' : ''}${round.boss?.flipped ? ' hastur-viewport-flipped' : ''}${shopCanvasClass(inShop) ? ` ${shopCanvasClass(inShop)}` : ''}${inShop && !dailyNow ? ' shopkeeper' : ''}`} style={{ '--phase-canvas-blur': godMachineHomecomingP2 ? `${GAME_CONFIG.godMachine.blurStrength * 4}px` : undefined }}>
            {bossHud && showsBossPhase(gamePhase) && <div class={`boss-phase-indicator${bossHud.overdrive ? ' overdrive' : ''}`} role="status">PHASE {bossHud.phase}{bossHud.overdrive ? ' · OVERDRIVE' : ''}</div>}
            <RitualCanvas sins={round.sins} theme={arenaTheme} modeComposition={round.modeComposition} entities={entities} synergyIds={round.activeSynergies.map(item => item.id)} bossPatternIndex={bossRef.current?.snapshot().patternIndex ?? 0} bossCycleIds={bossRef.current?.snapshot().activeCycles.map(cycle => cycle.id) ?? []} viewportFlipped={!!round.boss?.flipped} boss={round.boss} activeRegion={round.testActiveRegion} yarnball={round.yarnball} prideFlag={round.prideFlag} coralLine={round.coralLine} cornerTendrilProgress={round.cornerTendrilProgress} cornerTendrilTelegraph={round.cornerTendrilTelegraph} cursorLocked={round.cursorLocked} cursorMatters={round.cursorMatters} fingerMark={round.fingerMark} laserBurn={round.laserBurn} scorches={round.scorches} laserX={round.laserX} laserTelegraphing={round.laserTelegraphing} laserHalf={round.laserHalf} coralReachPx={round.coralReachPx} unlockDirection={round.unlockDirection} unlockProgress={round.unlockProgress} unlockHandleRadiusPx={round.unlockHandleRadiusPx} canvasBlur={round.canvasBlur} comboWhiteoutMs={round.comboWhiteout} omniscientStacks={inventory.boons.filter(id => id === 'OMNISCIENT_LENS').length} splitField={round.splitField} quadrantSplit={round.quadrantSplit} quadrantLock={inventory.boons.includes('QUADRANT_LOCK')} monochrome={monochromeField || !!round.comboMonochrome} background={background} showCoralLines={showCoralLines} onCoralClick={(x, y) => { if (!pausedRef.current) engineRef.current?.triggerCoralTentacle(x, y); }} onPointerDown={(x, y) => { return pausedRef.current ? false : engineRef.current?.pointerDown(x, y); }} onPointerUp={(x, y) => !pausedRef.current && !!engineRef.current?.pointerUp(x, y)} onPointerMove={(x, y, pointerType) => { if (!pausedRef.current) engineRef.current?.pointerMove(x, y, pointerType); }} onPointerLeave={(pointerType) => engineRef.current?.pointerLeave(pointerType)} onFieldClick={(x, y, end, heldMs) => {
              const engine = engineRef.current;
              if (pausedRef.current || !engine) return;
              const before = engine.snapshot();
              const grace = end === 'down' ? engine.pressAt(x, y) : engine.releaseAt(x, y, heldMs);
              if (before.status === 'ACTIVE') fieldFxRef.current?.play(x, y, clickEffect(before, engine.snapshot(), grace));
            }} onFieldResize={(width, height) => {
              fieldSizeRef.current = { width, height };
              engineRef.current?.resizeField(width, height);
            }} />
            {round.status === 'ACTIVE' && round.sins?.flash && <div class="sin-flash" aria-hidden="true" />}
            {round.status === 'ACTIVE' && round.sins?.crowd && <div class="sin-crowd" aria-hidden="true" />}
            {round.status === 'ACTIVE' && round.events?.half && <div class={`event-half ${round.events.half.toLowerCase()}`} aria-hidden="true" />}
            {round.status === 'ACTIVE' && round.events?.meter !== undefined && <div class={`event-meter${round.events.meter < .3 ? ' low' : ''}`} role="meter" aria-label="Calibration meter" aria-valuenow={Math.round(round.events.meter * 100)}><i style={{ width: `${round.events.meter * 100}%` }} /></div>}
            {round.status === 'ACTIVE' && round.events?.rival && <><svg class={`event-rival${round.events.rival.awake ? ' awake' : ''}`} viewBox="0 0 24 24" aria-hidden="true" style={{ transform: `translate(${round.events.rival.x}px, ${round.events.rival.y}px)` }}><path d="M4 2l15 11-7 1 4 7-3 1-4-7-5 5z" fill="#ef4444" stroke="#fff" stroke-width="1.6" /></svg><div class="event-rival-score" aria-label="Clears, you against the rival">YOU {round.events.rival.mine} · RIVAL {round.events.rival.score}</div></>}
            <FieldFx handle={fieldFxRef} hearts={round.hearts} live={round.status === 'ACTIVE'} flipped={!!round.boss?.flipped} />
            {round.status === 'ACTIVE' && <div class={`field-clock${round.roundRemainingMs <= 10_000 ? ' ending' : ''}`} aria-hidden="true"><i style={{ width: `${roundLeft * 100}%` }} /></div>}
            {puzzlePrisonActive && <PuzzlePrison rows={GAME_CONFIG.godMachine.puzzleRows} columns={GAME_CONFIG.godMachine.puzzleColumns} onSolved={() => { puzzlePrisonRef.current = false; setPuzzlePrisonActive(false); }} />}
            {round.boss?.flipped && <button class="hastur-flip-toggle" type="button" onClick={() => engineRef.current?.flipBossViewport()}>FLIP VIEWPORT</button>}
            {bossRef.current && round.status === 'ACTIVE' && <BossCyclePanel cycles={bossRef.current.snapshot().activeCycles} notice={round.boss?.notice ?? null} />}
            {inShop && !dailyNow && <div class="nyarl-counter"><img src={NYARL_SHOP_ART} alt="Nyarl, a messy cat with tentacles, asleep on the shop counter" /><p>{lineFor(NYARL_SHOP_LINES, `${seed}-${campaign?.shopRound ?? round.roundNumber}`)}</p></div>}
            {ready && <div class="field-prompt">{gamePhase === 'SHOP' && dailyNow ? <><span>DAILY RUN · {dailyLabel(dailyNow.dateKey).toUpperCase()}</span><strong>See what today gives you on the right, then begin</strong></> : gamePhase === 'SHOP' ? <><span>SHOP OPEN</span><strong>Pick your offers on the right, then continue</strong></> : <><span>FIRST ROUND · NO CULT EFFECTS</span><strong>Select a cult to start</strong></>}</div>}
            {ended && <div class="field-prompt result"><span>{gamePhase === 'TRUE_GOOD_END' ? 'TRUE GOOD END' : gamePhase === 'TRUE_BAD_END' ? 'TRUE BAD END' : gamePhase === 'GOOD_END' ? 'CAMPAIGN COMPLETE' : gamePhase === 'GAUNTLET_TRANSITION' ? `GAUNTLET ROUND ${gauntletRound} CLEAR` : gamePhase === 'AZATHOTH' ? 'AZATHOTH APPROACHES' : round.status === 'COMPLETE' ? 'RITUAL STABLE' : 'BAD END'}</span><strong>{round.lastOutcome}</strong>{runSummary?.gain && <XpSummary gain={runSummary.gain} meta={meta} />}{gamePhase === 'ROUND_ENDING' || gamePhase === 'GAUNTLET_TRANSITION' ? null : gamePhase === 'AZATHOTH' ? <button onClick={enterAzathoth}>ENTER AZATHOTH</button> : (gamePhase === 'BAD_END' || gamePhase === 'TRUE_BAD_END') ? <><p class="snap-line">{cult === 'HASTUR' && gamePhase === 'BAD_END' ? 'That one really happened. The tea was good.' : 'None of that is happening. It’s your anxiety, running away with you.'}</p><button onClick={toCultSelect}>SNAP OUT OF IT</button></> : gamePhase === 'SHOP' ? null : <button onClick={goToTitle}>TITLE</button>}</div>}
            <EyesLayer area="chamber" view={eyesView} eyes={eyes} name={playerName} />
            <div class="corner corner-tl" /><div class="corner corner-tr" /><div class="corner corner-bl" /><div class="corner corner-br" />
          </div>
          <div class="field-footer"><span>◈ {round.status === 'ACTIVE' ? 'TARGET FIELD LIVE' : 'TARGET FIELD STANDBY'}</span><span>SEED {seed || '————————'}</span></div>
        </div>
        <aside class="side-panel">
          <section ref={vitalsDock.panelRef} class={`vitals panel-card dockable-panel${showMenu ? ' menu-vitals-visible' : ''}`}>
            <SecondaryDragGrip handleRef={vitalsDock.secondaryHandleRef} label="vitals" />
            <div class="panel-label"><DragGrip handleRef={vitalsDock.handleRef} label="vitals" />VITAL SIGNS <span>EXORCIST</span></div>
            <div class="hearts" aria-label={`${round.hearts} hearts remaining`}>
              {Array.from({ length: round.maximumHearts }, (_, index) => {
                const isLost = index >= round.hearts;
                const corruption = round.status === 'ACTIVE' && index === round.hearts - 1 ? round.corruption : 0;
                const isTentacled = index === round.hearts - 1 && round.heartTentacled;
                const leakingLife = round.leakingLife;
                return (
                  <span class="heart-slot" key={index} onClick={() => { const engine = engineRef.current; if (leakingLife) engine?.clickHeart(index); else engine?.clearHeartTentacle(); }} title={leakingLife?.heartIndex === index ? 'Leaking Life target Heart' : round.heartTentacled ? 'Clear the tentacle overlay' : undefined}>
                    <img
                      src={heartSrc}
                      class={isLost ? 'heart-empty' : index >= GAME_CONFIG.hearts.max ? 'heart-temporary-white' : undefined}
                      style={corruption > 0 ? { filter: `brightness(${1 - corruption})` } : undefined}
                      alt={isLost ? 'Lost heart' : corruption > 0 ? `Heart, ${Math.round(corruption * 100)}% corrupted` : 'Heart'}
                    />
                    {isTentacled && <span class="heart-tentacle-x" aria-label="Heart caught by tentacles"><img src="/assets/openmoji/1F991.svg" alt=""/><img src="/assets/openmoji/1F419.svg" alt=""/></span>}
                    {leakingLife?.heartIndex === index && <>
                      <span class="leaking-life-ring" aria-label={`${leakingLife.count} of ${leakingLife.maximum} apparitions; next in ${((1 - leakingLife.cadenceProgress) * leakingLife.cadenceMs / 1000).toFixed(1)} seconds`} style={{ background: `conic-gradient(#fb7185 ${leakingLife.cadenceProgress * 360}deg, transparent 0deg)` }} />
                      {Array.from({ length: leakingLife.count }, (_, emojiIndex) => {
                        const angle = 2 * Math.PI * emojiIndex / Math.max(1, leakingLife.maximum) - Math.PI / 2;
                        return <img key={`leak-${emojiIndex}`} class="leaking-life-emoji" src="/assets/openmoji/1F47B.svg" alt="" style={{ left: `calc(50% + ${Math.cos(angle) * 29}px - 8px)`, top: `calc(50% + ${Math.sin(angle) * 29}px - 8px)` }} />;
                      })}
                    </>}
                  </span>
                );
              })}
            </div>
            {round.blueHeartShields ? <div class="blue-heart-shields" aria-label={`${round.blueHeartShields} blue heart shields`}>{Array.from({ length: round.blueHeartShields }, (_, index) => <span key={`blue-heart-${index}`} style={{ opacity: .33 }}>💙</span>)}</div> : null}
            <div class={`souls${round.boss?.soulDrainClicks ? ' souls-draining' : ''}`} role={round.boss?.soulDrainClicks ? 'button' : undefined} onClick={() => engineRef.current?.clickBankedSouls()}><span>{round.boss?.soulDrainClicks ? `DRAINING · CLICK ×${round.boss.soulDrainClicks}` : 'SOULS BANKED'}</span><strong><img src={soulSrc} alt="" /> <b>{String(round.souls).padStart(2, '0')}</b></strong></div>
            {round.activeSynergies.some(item => item.id === 'FORTUNE_OF_VAULT') && <div class="fortune-readout" aria-label="Fortune of Vault controls"><button type="button" disabled={inShop} onClick={() => castFortune('1')}>1 · HEAL {round.fortuneCooldowns?.healMs ? `${Math.ceil(round.fortuneCooldowns.healMs / 1000)}s` : 'READY'}</button><button type="button" disabled={inShop} onClick={() => castFortune('2')}>2 · FREEZE {round.fortuneCooldowns?.freezeMs ? `${Math.ceil(round.fortuneCooldowns.freezeMs / 1000)}s` : `${round.fortuneCooldowns?.freezeCost ?? 1000} SOULS`}</button></div>}
            <div class="inventory" aria-label="Active Boons and Blights">
              <span class="inventory-kind">BOONS</span>
              <div class="inventory-modifiers">{visibleBoonPreviewItems.length ? visibleBoonPreviewItems.map(item => <button key={`${item.kind}:${item.id}`} type="button" onMouseEnter={() => previewModifier(item.modifier)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewModifier(item.modifier)} onBlur={() => setModifierPreview(null)} aria-pressed={pinnedPreview?.name === item.modifier.name} onClick={togglePin}>{item.label}</button>) : <span>—</span>}</div>
              <span class="inventory-kind">{VITAL_SIGNS_BLIGHTS_LABEL}</span>
              <div class="inventory-modifiers" aria-label="Active Blights">{visibleHazardPreviewItems.length ? visibleHazardPreviewItems.map(item => <button key={`${item.kind}:${item.id}:${item.temporary}`} type="button" onMouseEnter={() => previewModifier(item.modifier)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewModifier(item.modifier)} onBlur={() => setModifierPreview(null)} aria-pressed={pinnedPreview?.name === item.modifier.name} onClick={togglePin}>{item.label}</button>) : <span>—</span>}</div>
              {runSins.length > 0 && <><span class="inventory-kind">SINS</span><div class="inventory-modifiers sins" aria-label="Draevilth sins">{runSins.map(sin => <button key={sin.key} type="button" onMouseEnter={() => previewModifier({ name: `${sin.sin} · ${sin.name}`, description: sin.text })} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewModifier({ name: `${sin.sin} · ${sin.name}`, description: sin.text })} onBlur={() => setModifierPreview(null)} aria-pressed={pinnedPreview?.name === `${sin.sin} · ${sin.name}`} onClick={togglePin}>{sin.name}</button>)}</div></>}
              {(eventsRef.current.omens.length > 0 || eventsRef.current.notes.length > 0) && <><span class="inventory-kind">EVENTS</span>
              <div class="inventory-modifiers" aria-label="Omens and event effects">{[...eventsRef.current.omens.map(omen => ({ name: omen.name, text: `Omen, for the rest of the run. ${omen.text}` })), ...eventsRef.current.notes].map(note => <button key={`${note.name}:${note.text}`} type="button" onMouseEnter={() => previewModifier({ name: note.name, description: note.text })} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewModifier({ name: note.name, description: note.text })} onBlur={() => setModifierPreview(null)} aria-pressed={pinnedPreview?.name === note.name} onClick={togglePin}>{note.name}</button>)}</div></>}
            </div>
          </section>
          <section ref={contractDock.panelRef} class="objective panel-card dockable-panel">
            <SecondaryDragGrip handleRef={contractDock.secondaryHandleRef} label="contract" />
            <div class="panel-label"><DragGrip handleRef={contractDock.handleRef} label="contract" />CURRENT CONTRACT</div>
            <div class="objective-icon">◌</div><h2>{testShopActive ? 'TEST · Shop' : inShop ? dailyNow ? `${selectedCult.name} · Daily Run` : `${selectedCult.name} · Shop` : gamePhase === 'GOOD_END' ? isLocked('HOMECOMING') ? 'Campaign Complete' : 'Final Stage Unlocked' : gamePhase === 'GAUNTLET_TRANSITION' ? `Gauntlet Round ${gauntletRound} Complete` : gamePhase === 'AZATHOTH' ? 'Azathoth Encounter' : ready ? 'First Ritual' : round.status === 'ACTIVE' ? `${selectedCult.name} Covenant` : round.status === 'COMPLETE' ? 'Contract fulfilled' : 'Ritual collapsed'}</h2>
            <p>{loadError || message}</p>
            {ready && gamePhase !== 'SHOP' && <button type="button" disabled={!catalog.length} onClick={() => beginRitual(cult)}>INITIALIZE RITUAL <span>→</span></button>}
            {setup?.cult === 'TEST' && round.status === 'ACTIVE' && !testShopActive && <button type="button" onClick={openTestShop}>OPEN TEST SHOP</button>}
            {dailyNow && inShop && gamePhase === 'SHOP' && <DailyBrief daily={dailyNow} round={campaign?.shopRound ?? 1} onPreview={item => item ? previewModifier(item) : setModifierPreview(null)} onPin={togglePin} onBegin={continueCampaign} />}
            {round.status === 'ACTIVE' && canOpenShopMidRound && !dailyNow && !inShop && <button type="button" onClick={openShop}>OPEN SHOP <span>→</span></button>}
            {gamePhase === 'GOOD_END' && <button type="button" onClick={goToTitle}>CHOOSE AGAIN <span>→</span></button>}
            {gamePhase === 'GOOD_END' && !hollowEnding && !isLocked('HOMECOMING') && <button type="button" onClick={startGauntlet}>Homecoming <span>→</span></button>}
            {round.status === 'BAD_END' && <button type="button" onClick={toCultSelect}>SNAP OUT OF IT <span>→</span></button>}
            {testShopActive && <div class="test-ritual-shop" aria-label="TEST ritual shop">
              <h3>TEST RITUAL SETUP</h3>
              <p>Ritual initialized · {round.hearts} Hearts · {round.souls} Souls · timer paused</p>
              <div class="test-inventory-controls" aria-label="TEST cult inventory controls"><label>MODIFIER SIDE<select value={testModifierKind} onChange={event => setTestModifierKind((event.currentTarget as HTMLSelectElement).value as 'boon' | 'hazard')}><option value="boon">Boon</option><option value="hazard">Blight</option></select></label><select aria-label="Modifier" value={testModifierId} onChange={event => setTestModifierId((event.currentTarget as HTMLSelectElement).value)}><option value="">Choose any modifier</option>{sortedTestModifierCatalog.map(item => <option value={item.id}>{item.name}</option>)}</select><button type="button" onClick={() => editTestInventory(false)} disabled={!testModifierId}>ADD ×1 · FREE</button><button type="button" onClick={() => editTestInventory(true)} disabled={!testModifierId}>REMOVE ×1</button></div>
              <fieldset class="test-active-cults"><legend>ACTIVE CULTS · {testCultStack.length}</legend>{CULTS.filter(entry => entry.id !== 'TEST').map(entry => <label key={`test-cult-${entry.id}`}><input type="checkbox" checked={testCultStack.includes(entry.id)} onChange={() => toggleTestCult(entry.id)} />{cultLabel(entry.id)}</label>)}</fieldset>
              <div class="test-events" aria-label="Try an event"><select aria-label="Event" value={testEventId} onChange={event => setTestEventId(Number((event.currentTarget as HTMLSelectElement).value))}><option value={0}>Try an event…</option>{EVENTS.map(event => <option key={event.id} value={event.id}>{event.id}. {event.name}</option>)}</select><button type="button" disabled={!testEventId} onClick={tryEvent}>OPEN</button></div>
              <p>BOONS × {inventory.boons.length} · BLIGHTS × {inventory.hazards.length}</p>
              <button class="continue-campaign" type="button" onClick={() => leave('chamber', beginTestRitual)}>START RITUAL <span>→</span></button>
            </div>}
            {!testShopActive && (inShop || ((gamePhase === 'BOSS_ACTIVE' || gamePhase === 'GAUNTLET_ROUND') && bossRef.current?.snapshot().boss === 'NYARLATHOTEP' && ((shopRef.current?.hazardsRemainingToTake ?? 0) > 0 || reselectionBoonsRemaining > 0))) && !dailyNow && <div class="modifier-shop">
              <div class="shop-boon-toolbar"><span>BOON OFFERS</span><button class="shop-reroll-button" type="button" onClick={rerollBoons} disabled={!shopRef.current || soulWalletRef.current.balance < (shopRef.current?.boonRerollCost ?? 1)} aria-label={`Reroll Boon offers for ${shopRef.current?.boonRerollCost ?? 1} Souls`} title={`Reroll Boon offers · ${shopRef.current?.boonRerollCost ?? 1} Souls`}>↻<small>{shopRef.current?.boonRerollCost ?? 1} SOUL</small></button></div>
              {nyarlathotepShopActive ? <div class="shop-offer-grid" aria-label="Nyarlathotep Boon bundles">{nyarlathotepOffers.map((offer, index) => <div class={`shop-boon-card${offer ? '' : ' empty'}`} key={`nyarl-boon-slot-${index}`}>
                {offer ? <button class="shop-boon-buy" onMouseEnter={() => previewModifier(offer.boon)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewModifier(offer.boon)} onBlur={() => setModifierPreview(null)} onClick={() => buyNyarlathotepBundle(index)} disabled={!shopRef.current?.canBuyNyarlathotepOffer(index) || !!nyarlathotepBossDraft && reselectionBoonsRemaining === 0}><strong>{shopRef.current?.isFakeOffer(index) ? <bdo class="fake-name">{offer.boon.name}</bdo> : offer.boon.name} ×{offer.stacks}</strong><small>{shopRef.current?.freeBoonOffersRemaining ? 0 : offer.price} SOULS</small></button> : <div class="shop-boon-empty">EMPTY BOON SLOT</div>}
                {offer && <button class={`boon-freeze-button${shopRef.current?.isBoonSlotFrozen(index, true) ? ' frozen' : ''}`} type="button" aria-label={shopRef.current?.isBoonSlotFrozen(index, true) ? 'Unfreeze Boon slot' : 'Freeze Boon for next round'} aria-pressed={shopRef.current?.isBoonSlotFrozen(index, true) ?? false} title="Hold this Boon through rerolls and the next round shop" onClick={() => toggleBoonFreeze(index, true)}>❄</button>}
              </div>)}</div> : <div class="shop-offer-grid" aria-label="Boon offers">{Array.from({ length: shopRef.current?.offerSlots.boons ?? 3 }, (_, index) => {
                const item = shopRef.current?.boonOfferAt(index) ?? null;
                return <div class={`shop-boon-card${item ? '' : ' empty'}`} key={`boon-slot-${index}`}>
                  {item ? <button class="shop-boon-buy" onMouseEnter={() => previewModifier(item)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewModifier(item)} onBlur={() => setModifierPreview(null)} onClick={() => buyModifier('boon', item.id, index)} disabled={!inShop && reselectionBoonsRemaining === 0}><strong>{shopRef.current?.isFakeOffer(index) ? <bdo class="fake-name">{item.name}</bdo> : item.name}</strong><small>{shopRef.current?.boonPriceAt(index) ?? modifierBasePrice(item)} SOULS</small></button> : <div class="shop-boon-empty">EMPTY BOON SLOT</div>}
                  {item && <button class={`boon-freeze-button${shopRef.current?.isBoonSlotFrozen(index) ? ' frozen' : ''}`} type="button" aria-label={shopRef.current?.isBoonSlotFrozen(index) ? 'Unfreeze Boon slot' : 'Freeze Boon for next round'} aria-pressed={shopRef.current?.isBoonSlotFrozen(index) ?? false} title="Hold this Boon through rerolls and the next round shop" onClick={() => toggleBoonFreeze(index)}>❄</button>}
                </div>;
              })}</div>}
              {inShop && gamePhase === 'SHOP' && hasSin('LILITH5') && !carry().sated && !!shopRef.current?.hazardsRemainingToTake && <button class="sate-altar" type="button" disabled={round.souls < 15} onClick={sateAltar}>SATE THE ALTAR · 15 SOULS<small>One Blight fewer to take</small></button>}
              {!shopRef.current?.isNyaRcolepticShopOpen && <div class="shop-offer-heading"><span>BLIGHT OFFERS</span><b>{shopRef.current?.hazardsRemainingToTake ? `TAKE ${shopRef.current.hazardsRemainingToTake}` : 'DONE'}</b></div>}
              {!shopRef.current?.isNyaRcolepticShopOpen && <div class="shop-offer-grid blight-offers" aria-label="Blight offers">{(shopRef.current?.offeredHazards ?? []).slice(0, shopRef.current?.offerSlots.blights ?? 3).map((item, index, all) => <button key={item.id} class={shuffling ? 'loaded' : undefined} style={shuffling ? { order: (index + stallTurn) % all.length } : undefined} onMouseEnter={() => previewModifier(item)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewModifier(item)} onBlur={() => setModifierPreview(null)} onClick={() => buyModifier('hazard', item.id)} disabled={(shopRef.current?.hazardsRemainingToTake ?? 0) === 0}><strong>{item.name}</strong><small>FREE · {shopRef.current?.hazardsRemainingToTake ?? 0} REQUIRED</small></button>)}</div>}
              {shopRef.current?.isNyaRcolepticShopOpen && <div class="shop-offer-grid heart-recovery-options" aria-label="Heart recovery options">{shopRef.current.heartRecoveryOffers.map(offer => <button key={`heart-recovery-${offer.slot}`} type="button" onClick={() => buyNyaHeartRecovery(offer.slot)} disabled={!shopRef.current?.canBuyHeartRecovery(offer.slot) || round.hearts >= (engineRef.current?.maximumHearts ?? GAME_CONFIG.hearts.max)}><strong>+1 HEART</strong><small>{offer.cost} SOULS</small></button>)}</div>}
              <p>BOONS × {inventory.boons.length}{shopRef.current?.isNyaRcolepticShopOpen ? '' : ` · BLIGHTS × ${inventory.hazards.length}`}</p>{inShop && gamePhase === 'SHOP' && <button class="continue-campaign" onClick={gauntletRef.current ? continueGauntlet : continueCampaign} disabled={(shopRef.current?.hazardsRemainingToTake ?? 0) > 0 || pinballContinueBlocked}>{gauntletRef.current ? 'CONTINUE HOMECOMING' : campaign?.round === GAME_CONFIG.standardRound.count ? 'BEGIN CULT BOSS' : 'CONTINUE CAMPAIGN'} <span>→</span></button>}{homecomingOpeningShopRef.current && <button type="button" class="continue-campaign homecoming-cancel" onClick={cancelHomecomingOpeningShop}>CANCEL HOMECOMING ENTRY</button>}{shopOverlayOpen && <button class="continue-campaign" onClick={closeShopOverlay} disabled={(shopRef.current?.hazardsRemainingToTake ?? 0) > 0 || pinballContinueBlocked}>RESUME RITUAL <span>→</span></button>}</div>}
          </section>
          <section ref={patronDock.panelRef} class="cult-card panel-card dockable-panel">
            <SecondaryDragGrip handleRef={patronDock.secondaryHandleRef} label="patron selector" />
            <div class="panel-label"><DragGrip handleRef={patronDock.handleRef} label="patron selector" />PATRON SIGNAL <span>{selectedCult.name.toUpperCase()}</span></div>
            <div class="cult-options">{CULTS.filter(entry => entry.id !== 'TEST').map((entry) => <button key={entry.id} data-patron={entry.id} data-changed={cultChanged(meta, entry.id as PatronKey) || undefined} class={`cult-button ${cult === entry.id ? 'selected' : ''}${isLocked(entry.id as PatronKey) ? ' locked' : ''}`} disabled={!canChooseRunCult || !catalog.length || isLocked(entry.id as PatronKey)} title={isLocked(entry.id as PatronKey) ? 'Clear the patron before this one to open it' : undefined} onClick={() => { if (canChooseRunCult) setCult(entry.id); }} aria-pressed={cult === entry.id}><img src={`/assets/openmoji/${isLocked(entry.id as PatronKey) ? '1F512' : CULT_BADGES[entry.id as PatronKey]}.svg`} alt={isLocked(entry.id as PatronKey) ? 'Locked:' : ''} /><span>{cultLabel(entry.id)}</span></button>)}</div>
            {cult !== 'TEST' && canChooseRunCult && <CultLevel cult={meta.cults[cult]} id={cult} meta={meta} />}
            {cult !== 'TEST' && canChooseRunCult && draevilLimit(meta.cults[cult]) > 0 && <button class="homecoming-button draevilth-button" type="button" onClick={() => setShowSins(cult)}>Draevilth <span>{chosenSins(meta.cults[cult]).length} / 7 →</span></button>}
            {gamePhase === 'CULT_SELECT' && <button class="homecoming-button" type="button" disabled={!canChooseRunCult || isLocked('HOMECOMING')} title={isLocked('HOMECOMING') ? 'Clear all six patrons to open it' : undefined} onClick={startGauntlet}>{isLocked('HOMECOMING') ? '🔒 Homecoming · clear all six patrons' : <>Homecoming <span>→</span></>}</button>}
            {gamePhase === 'CULT_SELECT' && !challenge && <button class="homecoming-button daily-button" type="button" disabled={!canChooseRunCult || !catalog.length} onClick={() => setShowDaily(true)}>Daily Run · {dailyLabel(dateKeyOf())} <span>→</span></button>}
            {!challenge && <button class={`test-cult-button${cult === 'TEST' ? ' selected' : ''}`} type="button" disabled={!canChooseRunCult || !catalog.length} onClick={() => { if (canChooseRunCult) setCult('TEST'); }} aria-pressed={cult === 'TEST'}>TEST</button>}
            <p>{runCultId ? `RUN LOCKED · ${runCultId}` : canChooseRunCult ? 'SELECT A PATRON TO START' : selectedCult.description.toUpperCase()}</p>
            {round.activeSynergies.some(item => item.id === 'FORTUNE_OF_VAULT') && <small class="fortune-patron-signal">FORTUNE · {round.fortuneCooldowns?.healMs ? 'HEAL COOLING' : '1 HEAL READY'} · {round.fortuneCooldowns?.freezeMs ? 'FREEZE COOLING' : `2 FREEZE · ${round.fortuneCooldowns?.freezeCost ?? 1000} SOULS`}</small>}
          </section>
          {pinballRef.current && <section ref={pinballDock.panelRef} class="pinball-card panel-card dockable-panel" data-pinball-rail-mode={currentPinballRailMode}><SecondaryDragGrip handleRef={pinballDock.secondaryHandleRef} label="pinball" /><div class="panel-label"><DragGrip handleRef={pinballDock.handleRef} label="pinball" />RANDALL'S FAVORITE GAME <span>{pinballView.active ? 'BALL LIVE' : 'RELAUNCHING'}</span></div><strong class="pinball-score">{String(pinballView.score).padStart(5, '0')}</strong>
            <PinballTable model={pinballRef.current} floor={pinballRef.current.floor} editMode={pinballEditMode && pinballEditorAllowed} interactionAllowed={pinballEditorAllowed} placingPartId={placingPinballPart} placingSocketId={placingPinballSocket} onPlacePart={placePinballPart} onPickupPart={pickupPinballPart} onMoveAttachmentPoint={movePinballAttachmentPoint} onRestoreSocket={restorePinballSocket} onReleaseCatch={releasePinballCatch} />
            {pinballShopOpen && currentPinballRailMode === 'shop-board' && <div class="pinball-machine-shop"><header class="pinball-shop-header"><strong>IN-MACHINE PARTS SHOP</strong><button type="button" class="pinball-shop-toggle" aria-label={pinballShopExpanded ? 'Collapse Pinball parts shop' : 'Expand Pinball parts shop'} aria-expanded={pinballShopExpanded} onClick={() => setPinballShopExpanded(expanded => !expanded)}>{pinballShopExpanded ? '▾' : '▴'}</button></header><button type="button" class="pinball-edit-board-button" onClick={event => { event.stopPropagation(); togglePinballEditor(); }} disabled={!pinballEditorAllowed} aria-pressed={pinballEditMode}>{pinballEditMode ? 'EXIT BOARD EDIT' : 'EDIT BOARD'}</button>{pinballShopExpanded && <><small>5 random Charms · Shop {pinballShopNumber} Hex quota: {pinballBlightQuota} · other Hexes are seeded automatically · Mounting Socket is a separate slot and doubles in price</small><div class="pinball-machine-shop-list">{pinballShopOffers.map(part => { const count = pinballPartPurchasesRef.current.get(part.type) ?? 0; const cost = pinballPartCost(part.type, count); const centered = pinballPartCenterLabel({ ...part, floor: pinballRef.current?.floor ?? 1 }); return <button type="button" key={part.type} title={part.description} onMouseEnter={() => previewPinballPart(part)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewPinballPart(part)} onBlur={() => setModifierPreview(null)} onClick={() => buyPinballPart(part.type)} disabled={soulWalletRef.current.balance < cost}><span class="pinball-part-card-name"><i class="pinball-part-icon" style={{ color: part.color }}>{part.icon}</i>{part.label}</span><span class="pinball-part-center-badge">{centered.value && <strong>{centered.value}</strong>}<small>{centered.tag}</small><small class={`pinball-part-sockets sockets-${part.sockets ?? 1}`}>{pinballPartSockets(part)}</small></span><small>{cost} SOULS · {pinballPartKindLabel(part.kind)}</small></button>; })}</div><div class="pinball-mounting-socket-slot"><strong>SEPARATE · ALWAYS AVAILABLE SLOT</strong><button type="button" aria-label={`Buy Mounting Socket for ${mountingSocketCost} Souls`} title={mountingSocketPart.description} onMouseEnter={() => previewPinballPart(mountingSocketPart)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewPinballPart(mountingSocketPart)} onBlur={() => setModifierPreview(null)} onClick={() => buyPinballPart('ATTACHMENT_POINT')} disabled={soulWalletRef.current.balance < mountingSocketCost}><span class="pinball-part-card-name"><i class="pinball-part-icon" style={{ color: mountingSocketPart.color }}>{mountingSocketPart.icon}</i>Mounting Socket</span><span class="pinball-part-center-badge"><small>SOCKET</small></span><small>{mountingSocketCost} SOULS · CHARM</small></button></div></>}</div>}
            {currentPinballRailMode === 'board-editor' && pinballEditorAllowed && pinballEditorState && <div class="pinball-editor"><strong>BOARD EDITOR · FLOOR {pinballEditorState.floor} · INVENTORY {pinballEditorState.inventoryParts.length} PARTS · HEXES {pinballEditorState.inventoryBlights} · REQUIRED HEXES {pinballEditorState.requiredBlights} · REQUIRED REMAINING {pinballEditorState.requiredBlightsRemaining}</strong><button class="pinball-editor-exit" type="button" onClick={() => setPinballEditMode(false)}>EXIT BOARD EDIT</button>{pinballRef.current.board.secondFloor && <div class="pinball-floor-switch"><button type="button" class={pinballEditorState.floor === 1 ? 'active' : ''} aria-pressed={pinballEditorState.floor === 1} onClick={() => setPinballFloor(1)}>FLOOR 1</button><button type="button" class={pinballEditorState.floor === 2 ? 'active' : ''} aria-pressed={pinballEditorState.floor === 2} onClick={() => setPinballFloor(2)}>FLOOR 2 · {pinballEditorState.floorTwoPlaced}/{pinballEditorState.floorTwoRequired}</button></div>}
              {(['BLIGHT', 'SOCKET', 'BOON'] as const).map(bucket => {
                const parts = bucket === 'SOCKET' ? [] : pinballEditorState.inventoryParts.filter(part => part.kind === bucket);
                return <section class={bucket === 'BLIGHT' ? 'pinball-inventory-bucket pinball-inventory-blight' : bucket === 'SOCKET' ? 'pinball-inventory-bucket pinball-inventory-socket' : 'pinball-inventory-bucket pinball-inventory-boon'} aria-label={`${bucket === 'BLIGHT' ? 'Hexes' : bucket === 'SOCKET' ? 'Sockets' : 'Charms'} inventory`} key={bucket}>
                  <strong>{bucket === 'BLIGHT' ? `HEXES · ${parts.length}` : bucket === 'SOCKET' ? `SOCKETS · ${pinballEditorState.socketInventory.length} AVAILABLE · ${pinballEditorState.sockets.length} ON BOARD` : `CHARMS · ${parts.length}`}</strong>
                  {bucket === 'SOCKET' ? <>
                    {pinballEditorState.socketInventory.map(point => <button type="button" key={point.id} title={mountingSocketPart.description} disabled={!pinballEditorAllowed} class={`pinball-inventory-item${placingPinballSocket === point.id ? ' selected' : ''}`} onMouseEnter={() => previewPinballPart(mountingSocketPart)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewPinballPart(mountingSocketPart)} onBlur={() => setModifierPreview(null)} onPointerDown={() => setPlacingPinballSocket(point.id)} onClick={() => setPlacingPinballSocket(point.id)}><span class="pinball-part-card-name"><i class="pinball-part-icon" style={{ color: point.color }}>{point.icon}</i>{point.label}</span><span class="pinball-part-center-badge"><small>PLACE SOCKET</small></span></button>)}
                    {pinballEditorState.sockets.map(point => <div class="pinball-socket-row" key={point.id}><span class="pinball-socket-label"><i style={{ color: point.color }}>{point.icon}</i>{point.label} · {point.x.toFixed(2)}, {point.y.toFixed(2)}</span><small>{pinballEditorState.placedParts.find(part => part.attachmentPointId === point.id)?.label ?? 'OPEN'}</small><button type="button" disabled={!pinballEditorAllowed} onClick={() => removePinballSocket(point.id)}>REMOVE</button></div>)}
                  </> : parts.map(part => <button type="button" key={part.id} title={part.description} disabled={!pinballEditorAllowed} onMouseEnter={() => previewPinballPart(part)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewPinballPart(part)} onBlur={() => setModifierPreview(null)} onPointerDown={() => { if (pinballEditorAllowed) setPlacingPinballPart(part.id); }} onClick={() => { if (pinballEditorAllowed) setPlacingPinballPart(part.id); }} class={`pinball-inventory-item${placingPinballPart === part.id ? ' selected' : ''}`}><span class="pinball-part-card-name"><i class="pinball-part-icon" style={{ color: part.color }}>{part.icon}</i>{part.label}</span><span class="pinball-part-center-badge">{pinballPartCenterLabel(part).value && <strong>{pinballPartCenterLabel(part).value}</strong>}<small>{pinballPartCenterLabel(part).tag}</small><small class={`pinball-part-sockets sockets-${part.sockets ?? 1}`}>{pinballPartSockets(part)}</small></span></button>)}
                </section>;
              })}
              {pinballEditorState.placedParts.map(part => <div class="pinball-part-tools" key={part.id}><span class="pinball-part-row-name" tabIndex={0} onClick={togglePin} title={part.description} onMouseEnter={() => previewPinballPart(part)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewPinballPart(part)} onBlur={() => setModifierPreview(null)}><i class="pinball-part-icon" style={{ color: part.color }}>{part.icon}</i><span>{part.label}</span></span><span class="pinball-part-center-badge">{pinballPartCenterLabel(part).value && <strong>{pinballPartCenterLabel(part).value}</strong>}<small>{pinballPartCenterLabel(part).tag}</small><small class={`pinball-part-sockets sockets-${part.sockets ?? 1}`}>{pinballPartSockets(part)}</small></span><span class="pinball-part-actions"><button disabled={!pinballEditorAllowed} aria-label={`Rotate ${part.label}`} onPointerDown={event => beginPartRotation(part, event)} onPointerMove={event => movePartRotation(part, event)} onPointerUp={() => finishPartRotation(part)} onPointerCancel={() => finishPartRotation(part, true)} onKeyDown={event => { if (event.key === 'Escape') finishPartRotation(part, true); }} onMouseEnter={() => previewPinballPart(part)} onFocus={() => previewPinballPart(part)} onBlur={() => { if (!rotationDial) setModifierPreview(null); }}>{rotationDial?.partId === part.id ? `${rotationDial.currentDeg}°` : `ROTATE ${pinballPartRotationDeg(part)}°`}{rotationDial?.partId === part.id && <span class="pinball-rotation-dial" style={{ background: `conic-gradient(#67e8f9 0deg ${rotationDial.currentDeg}deg,#0b1720 ${rotationDial.currentDeg}deg 360deg)` }} role="status" aria-label={`Rotation ${rotationDial.currentDeg} degrees`}><span>{rotationDial.currentDeg}°</span></span>}</button><button disabled={!pinballEditorAllowed} onClick={() => transformPinballPart(part.id,'flipX')}>FLIP H</button><button disabled={!pinballEditorAllowed} onClick={() => transformPinballPart(part.id,'flipY')}>FLIP V</button><button disabled={!pinballEditorAllowed} onClick={() => removePinballPart(part.id)}>REMOVE</button></span></div>)}
              {!pinballRef.current.board.canContinue && <p>Floor 1: {pinballRef.current.board.blightsRemaining} Hexes in inventory, {pinballRef.current.board.requiredBlightsRemaining} required Hex placements remaining. Floor 2: {pinballEditorState.floorTwoPlaced}/{pinballEditorState.floorTwoRequired} required Hexes placed.</p>}
            </div>}
            <div class="pinball-controls"><button onPointerDown={() => flipPinball('left', true)} onPointerUp={() => flipPinball('left', false)} onPointerLeave={() => flipPinball('left', false)} aria-label="Left flipper">◀ FLIPPER</button><button onPointerDown={() => flipPinball('right', true)} onPointerUp={() => flipPinball('right', false)} onPointerLeave={() => flipPinball('right', false)} aria-label="Right flipper">FLIPPER ▶</button></div><p>{pinballView.active ? 'A / D or the flipper buttons flip · the ball launches automatically.' : `Ball relaunches after ${(pinballView.cooldownMs / 1000).toFixed(1)}s.`}</p></section>}
          {chessRef.current && <ChessWidget game={chessRef.current} panelRef={chessDock.panelRef} handleRef={chessDock.handleRef} secondaryHandleRef={chessDock.secondaryHandleRef} onChange={handleChessChange} />}
          {poolRef.current && <PoolWidget game={poolRef.current} panelRef={poolDock.panelRef} handleRef={poolDock.handleRef} secondaryHandleRef={poolDock.secondaryHandleRef} onChange={() => setMinigameVersion(version => version + 1)} />}
          {minesRef.current && <MinesWidget game={minesRef.current} live={round.status === 'ACTIVE' && !paused} panelRef={minesDock.panelRef} handleRef={minesDock.handleRef} secondaryHandleRef={minesDock.secondaryHandleRef} onChange={() => setMinigameVersion(version => version + 1)} />}
        </aside>
      </section>
      <footer ref={footerDock.panelRef} class="bottom-bar dockable-panel"><SecondaryDragGrip handleRef={footerDock.secondaryHandleRef} label="status bar" /><DragGrip handleRef={footerDock.handleRef} label="status bar" /><span class={round.status === 'ACTIVE' && round.roundRemainingMs <= 10_000 ? 'stability-ending' : ''}>FIELD STABILITY <b>{round.status === 'ACTIVE' ? `${Math.ceil(round.roundRemainingMs / 1000)}s` : '—'}</b></span><span>{round.lastOutcome || 'CLICK THE SCANNER MATCH TO EXCISE'}</span><span>BUILD 0.8 // CAMPAIGN</span></footer>
      {bossPrompt && <div class="menu-backdrop boss-prompt-backdrop"><section class="menu-panel boss-prompt" role="dialog" aria-modal="true" aria-labelledby="boss-prompt-title"><h2 id="boss-prompt-title">{bossPrompt.id === 'pay-to-win' ? 'PAY TO WIN' : 'DOWN PAYMENT'}</h2><p>{bossPrompt.id === 'pay-to-win' ? `Spend ${runSetupRef.current?.isGauntlet ? '99,666' : '9,666'} Souls to end the encounter now. Refusing runs the last 50 seconds again, once.` : 'Pay 100 Souls for a Heart and a Boon for 10 seconds. Refusing costs a Heart and adds 10 seconds to the clock.'}</p><small>No answer counts as refusing · {Math.max(0, Math.ceil((bossPrompt.expiresAt - Date.now()) / 1000))}s</small><div><button type="button" disabled={round.souls < (bossPrompt.id === 'pay-to-win' ? engineRef.current?.payToWinPrice ?? 0 : 100)} onClick={() => closeBossPrompt(true)}>{bossPrompt.id === 'pay-to-win' ? `PAY ${runSetupRef.current?.isGauntlet ? '99,666' : '9,666'} SOULS` : 'PAY 100 SOULS'}</button><button type="button" onClick={() => closeBossPrompt(false)}>REFUSE</button></div></section></div>}
      <BottomScanner crispCopies={liveInventory.boons.filter(id => id === 'CRISP_TELEMETRY').length} modifierPreview={modifierPreview} previewPinned={previewPinned} onUnpin={() => { setPinnedPreview(null); setModifierPreview(null); }} modeComposition={round.modeComposition} bossCycleIds={bossRef.current?.snapshot().activeCycles.map(cycle => cycle.id) ?? []} synergyIds={round.activeSynergies.map(item => item.id)} ownedModifierIds={[...inventory.boons, ...inventory.hazards, ...temporaryHazardIds]} target={round.target && bossScanner?.swap ? { ...round.target, emoji: bossScanner.swap } : round.target} additionalTargets={[...round.additionalTargets, ...round.scannerAdditionalTargets]} remainingMs={round.targetRemainingMs} status={round.status} clue={round.scannerClue} visible={!round.events?.clueHidden && (round.scannerVisible || round.scannerOpacity >= 1) && !bossScanner?.blank && !bossScanner?.flicker && !round.scannerFlicker?.blank} flickering={!!round.scannerFlicker} keepMain={round.events?.mainClue} guard={round.events?.guard} guardedText={round.events?.guarded} afterimage={round.events?.afterimage} fade={(bossScanner?.fade ?? 1) * (round.sins?.dim ? .5 : 1)} oddOutVisible={round.scannerOddOutVisible} comboVisualFlip={round.comboScannerFlip} hint={round.scannerHint} showTaxonomy={scannerCategoryMode} showAllCategories={liveInventory.hazards.includes('SCRAMBLED_FREQUENCIES')} forceCategoryMode={scannerCategoryMode} scrambledFrequencies={liveInventory.hazards.includes('SCRAMBLED_FREQUENCIES')} chromaticStacks={chromaticStacks} maskedBadges={[...round.synergyMaskedBadges, ...(bossScanner?.masked ?? [])]} subTagScrambleStacks={scannerImmune ? 0 : subTagScrambleStacks} subTagTetherStacks={subTagTetherStacks} scannerDisabled={!scannerImmune && liveInventory.hazards.includes('COMPLETE_ECLIPSE')} oddOutClues={round.scannerOddOutClues} direction={spotDifferenceDirection && !round.directionalClueMasked ? round.target?.side : undefined} directionalOnly={godMachinePhaseTwo} emojiOnly={hasturEncounterScanner} scannerEmoji={round.scannerEmoji} blindspotStacks={scannerImmune ? 0 : blindspotStacks} attributeLock={liveInventory.boons.includes('ATTRIBUTE_LOCK')} sealBreakerStacks={scannerImmune ? 0 : sealBreakerStacks} crispTelemetry={crispTelemetry} emojiCatalog={catalog} blank={((gamePhase === 'GAUNTLET_ROUND' || gamePhase === 'BOSS_ACTIVE') && bossRef.current?.snapshot().boss === 'NYARLATHOTEP' && bossRef.current.snapshot().phase === 2) || hasturHomecomingPhaseTwo} blights={inventory.hazards} temporaryBlightIds={temporaryHazardIds} arenaBackground={background} monochrome={monochromeField || !!round.comboMonochrome} hideAllScanners={hideAllScanners} patron={patron} />
      {liveEvent && <EventOverlay key={liveEvent.event.id} event={liveEvent.event} seed={liveEvent.seed} fee={eventFee()} desk={() => eventsRef.current.desk(liveEvent.access)} onAnswer={(option, picked) => { if (!eventTakenRef.current) { eventTakenRef.current = true; if (eventFee()) soulWalletRef.current.spend(eventFee()); } const said = eventsRef.current.answer(liveEvent.event, option, eventsRef.current.desk(liveEvent.access), picked); syncInventory(); return said; }} onClose={closeEvent} />}
      {showSins && <DraevilthPanel cult={showSins} meta={meta.cults[showSins]} onChange={draevil => putMeta(withCult(metaRef.current, showSins, { draevil }))} onClose={() => setShowSins(null)} />}
      {showDaily && <DailyPanel meta={meta} daily={dailyOf(dateKeyOf())} record={dailyRecord(meta, dateKeyOf())} onClose={() => setShowDaily(false)} onStart={daily => { setShowDaily(false); beginRitual(daily.cult, daily.dateKey); }} />}
      {runSummary?.opened && !runSummary.seen && !eyesView.busy && <RevealScreen meta={meta} opened={runSummary.opened} gain={runSummary.gain} onContinue={() => setRunSummary({ ...runSummary, seen: true })} onCodex={runSummary.opened === 'HOMECOMING' ? undefined : () => { const { opened } = runSummary; setRunSummary({ ...runSummary, seen: true }); openCodex(opened as PatronKey); }} />}
      {codex && <Codex meta={meta} catalog={catalog} start={codex.start} synergy={codex.synergy} onPractice={setPractice} onClose={resumeGame} />}
      {practice && <PracticeScreen key={practice} id={practice} catalog={catalog} onDone={id => putMeta(noteCodex(metaRef.current, { practiced: id }))} onClose={() => setPractice(null)} />}
      {foundSynergies.length > 0 && !practice && !codex && !liveEvent && <aside class={`new-offer new-synergy${offers.length > 0 && gamePhase === 'SHOP' ? ' above-offers' : ''}${roundLive ? ' hands-off' : ''}`} role="status"><small>SYNERGY DISCOVERED</small>{foundSynergies.map(id => <div key={id}><strong>{SYNERGY_CATALOG.find(one => one.id === id)?.name}</strong>{!roundLive && <><button type="button" onClick={() => { setFoundSynergies([]); setPractice(id); }}>PLAY TUTORIAL</button><button type="button" onClick={() => { setFoundSynergies([]); openCodex(undefined, id); }}>READ</button></>}</div>)}{roundLive && <span>It is in the Codex now.</span>}</aside>}
      {offers.length > 0 && gamePhase === 'SHOP' && !practice && !codex && !liveEvent && <aside class="new-offer" role="status"><small>NEW TO YOU</small>{offers.map(id => <div key={id}><strong>{(MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id))?.name}</strong><button type="button" onClick={() => { setOffers(current => current.filter(other => other !== id)); setPractice(id); }}>PLAY TUTORIAL</button><button type="button" aria-label="Not now" onClick={() => setOffers(current => current.filter(other => other !== id))}>×</button></div>)}<button type="button" class="quiet" onClick={() => { setOffers([]); saveSettings({ tutorialsEnabled_eyespiraling: false }); }}>Turn off tutorial pop-ups<span>You can turn them back on in the Menu. Every tutorial stays in the Codex.</span></button></aside>}
      {showGallery && <AssetGallery onClose={() => setShowGallery(false)} />}
      {vaultProtectionOpen && <div class="menu-backdrop vault-protection-backdrop"><section class="menu-panel vault-protection" role="dialog" aria-modal="true" aria-labelledby="vault-protection-title"><header><h2 id="vault-protection-title">PAWS OFF · PROTECT BOONS</h2></header><p>Select up to {shopRef.current?.protectedBoonCapacity() ?? 0} Boons to protect for this round.</p><div class="vault-boon-options">{inventory.boons.filter(id => id !== 'VAULT_LOCK').map((id, index) => {
        const modifier = MODIFIER_REGISTRY.getBoon(id);
        if (!modifier) return null;
        const selected = vaultProtectionSelection.includes(id);
        return <button key={`${id}-${index}`} type="button" class={selected ? 'selected' : ''} aria-pressed={selected} onMouseEnter={() => previewModifier(modifier)} onMouseLeave={() => setModifierPreview(null)} onFocus={() => previewModifier(modifier)} onBlur={() => setModifierPreview(null)} onClick={() => setVaultProtectionSelection(current => selected ? current.filter(item => item !== id) : current.length < (shopRef.current?.protectedBoonCapacity() ?? 0) ? [...current, id] : current)}>{modifier.name}</button>;
      })}</div><button type="button" class="homecoming-start" onClick={confirmVaultProtection}>BEGIN ROUND <span>→</span></button></section></div>}
      {showHomecomingSetup && <div class="menu-backdrop homecoming-setup-backdrop" role="presentation"><section class="menu-panel homecoming-setup" role="dialog" aria-modal="true" aria-labelledby="homecoming-setup-title"><header><h2 id="homecoming-setup-title">HOMECOMING ENTRY</h2><button type="button" onClick={() => setShowHomecomingSetup(false)} aria-label="Close Homecoming setup">×</button></header>{!challenge && <><label class="homecoming-round-choice">STARTING ROUND / CULT STACK<select value={homecomingStartRound} onChange={(event) => setHomecomingStartRound(Number((event.currentTarget as HTMLSelectElement).value))}>{GAUNTLET_CULTS.map((entry, index) => <option value={index + 1}>ROUND {index + 1} · {CULTS.find((cultEntry) => cultEntry.id === entry)?.name ?? entry}</option>)}</select></label><label class="homecoming-phase-choice"><span>RITUAL START TIME · {homecomingTimePercent}% ELAPSED<small>{Math.ceil(homecomingInitialRemainingMs(homecomingTimePercent, GAME_CONFIG.gauntlet.durationMs) / 1000)}s / {Math.round(GAME_CONFIG.gauntlet.durationMs / 1000)}s remaining</small></span><input aria-label="Homecoming ritual time" type="range" min="0" max="100" step="1" value={homecomingTimePercent} onInput={(event) => setHomecomingTimePercent(Number((event.currentTarget as HTMLInputElement).value))} onChange={(event) => setHomecomingTimePercent(Number((event.currentTarget as HTMLInputElement).value))} /></label></>}{draevilLimit(meta.cults.HOMECOMING) > 0 && <button type="button" class="draevilth-button" onClick={() => setShowSins('HOMECOMING')}>Draevilth <span>{chosenSins(meta.cults.HOMECOMING).length} / 7 →</span></button>}{homecomingSetupError && <p role="alert" class="homecoming-setup-error">{homecomingSetupError}</p>}<button type="button" class="homecoming-start" disabled={!catalog.length} onClick={beginGauntlet}>BEGIN HOMECOMING <span>→</span></button></section></div>}
          {showMenu && <div class="menu-backdrop"><section ref={menuDock.panelRef} class="menu-panel dockable-panel"><SecondaryDragGrip handleRef={menuDock.secondaryHandleRef} label="menu" /><header><DragGrip handleRef={menuDock.handleRef} label="menu" /><h2>PAUSED</h2><button type="button" onClick={resumeGame} aria-label="Close menu">×</button></header><label class="hud-collision-toggle"><input type="checkbox" checked={hudCollision} onChange={event => { const enabled = (event.currentTarget as HTMLInputElement).checked; setHudCollision(enabled); setHudCollisionEnabled(enabled); }} /><span><strong>HUD COLLISION</strong><small>Push overlapping panels apart while dragging.</small></span></label><label class="hud-collision-toggle"><input type="checkbox" checked={hudSnapToWalls} onChange={event => { const enabled = (event.currentTarget as HTMLInputElement).checked; setHudSnapToWalls(enabled); setHudSnapToWallsEnabled(enabled); }} /><span><strong>HUD WALL SNAP</strong><small>{hudSnapToWalls ? 'Clamp panels to the viewport and snap within 12 px of an edge.' : 'Allow free placement beyond the viewport; edge snapping and clamping are off.'}</small></span></label><label class="hud-collision-toggle"><input type="checkbox" checked={!hideAllScanners} onChange={event => setHideAllScanners(!(event.currentTarget as HTMLInputElement).checked)} /><span><strong>SHOW ALL SCANNERS</strong><small>Show every intruder scanner panel.</small></span></label>{([['tutorialsEnabled_eyespiraling', 'EYESPIRALING TUTORIAL POP-UPS'], ['tutorialsEnabled_rpd', 'PINBALL DUNGEONS TUTORIAL POP-UPS']] as const).map(([key, label]) => <label class="hud-collision-toggle" key={key}><input type="checkbox" checked={settings[key]} onChange={event => saveSettings({ [key]: (event.currentTarget as HTMLInputElement).checked })} /><span><strong>{label}</strong><small>Offer a tutorial when you get something new. Practice from the Codex always works.</small></span></label>)}<button onClick={resumeGame}>RESUME</button>{challenge && gamePhase === 'SHOP' && <button onClick={() => leave('screen', () => window.location.reload())}>SAVE AND QUIT</button>}<button onClick={orGiveUp(toCultSelect)}>TO CULT SELECT</button><button onClick={orGiveUp(goToTitle)}>TITLE</button>{!challenge?.permadeath && <><button onClick={() => leave('screen', restartRun)}>RESTART RUN</button><button onClick={() => leave('screen', restartCurrentRound)} disabled={!runSetupRef.current}>RESTART ROUND</button></>}{givingUp && <div class="unlock-ask" ref={panel => panel?.scrollIntoView({ block: 'nearest' })} role="alertdialog" aria-label="Give up this run"><p>Leaving this run counts as dying. {challenge?.name} ends here, and its save is erased.</p><div class="event-pair"><button type="button" onClick={() => setGivingUp(null)}>STAY</button><button type="button" class="event-go" onClick={givingUp}>GIVE UP</button></div></div>}<button onClick={() => window.dispatchEvent(new Event('eyespiraling-reset-hud'))}>RESET HUD POSITIONS · RECOVERY</button>{activeSaveId && !challenge && <UnlockEverything done={meta.unlockAllUsed} onUnlock={() => { putMeta(unlockEverything(metaRef.current)); shopRef.current?.setLocked(new Set()); }} />}</section></div>}
      <EyesLayer area="screen" view={eyesView} eyes={eyes} name={playerName} />
      <EyesShield view={eyesView} eyes={eyes} />
    </main>
  );
}
