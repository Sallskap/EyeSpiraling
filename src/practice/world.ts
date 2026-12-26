/** A practice scene in motion: its own round, purse, shop and boards. Nothing here touches a save or a run. */
import { GAME_CONFIG } from '../config/GameConfig';
import { EventBus } from '../core/EventBus';
import { RoundEngine, type RoundSnapshot } from '../core/RoundEngine';
import { SoulWallet } from '../core/SoulWallet';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { MECHANIC_OF } from '../meta/daily';
import type { PatronKey } from '../meta/progress';
import { ActiveMinigameAbility, ChesterChessGame, PaulPoolGame, minigameSlowFactor } from '../mechanics/TestMinigames';
import { MinaMinesGame, minesConfigOf } from '../mechanics/MinaMines';
import { PinballBoard } from '../mechanics/PinballBoard';
import { PinballWidget } from '../minigames/PinballWidget';
import { DraftManager } from '../modifiers/DraftManager';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { SYNERGY_CATALOG } from '../modifiers/SynergyCatalog';
import { VOLLEY_POOL } from '../mechanics/BossBlueprint';
import { mechanicOf, type MechanicScene } from './mechanics';
import { MORE_SCENES } from './moreScenes';
import { SCENES, SYNERGY_SCENES, type Step, type Task } from './scenes';

const PURSE = 60, ROUND_MS = 600_000, AGAIN_MS = 1_400;
let sceneSeed = 0;
const CYCLE_REST_MS = 1_500, TRICK_MS = 4_000, DAGON_POINTS = 1_000;
/** Every part of a tutorial, in order. */
export const partsOf = (id: string): readonly MechanicScene[] => { const first = SCENES[id] ?? SYNERGY_SCENES[id] ?? mechanicOf(id)?.scene; return first ? [first, ...(MORE_SCENES[id] ?? [])] : []; };
const stackOf = (id: string): number => (MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id))?.stackLimit ?? 1;
/** What a scene is about: one Boon or Blight, or every part of a synergy. */
export const taught = (id: string): readonly string[] => SYNERGY_CATALOG.find(one => one.id === id)?.members ?? (mechanicOf(id) ? [] : [id]);
export class PracticeWorld {
  readonly scene: MechanicScene; readonly copies: number; private seen: { health: number; souls: number; blights: number } | null = null; /** Boons still to be picked before the loadout goes. */ choosing = false; /** The field is in pieces until the tiles are back. */ jumbled = false; private bossClock = 0; private trickClock = 0; readonly ability = new ActiveMinigameAbility();
  wallet!: SoulWallet; shop!: DraftManager; engine: RoundEngine | null = null; chess: ChesterChessGame | null = null; pool: PaulPoolGame | null = null; mines: MinaMinesGame | null = null; pinball: PinballWidget | null = null;
  at = 0; count = 0;  private overFor = 0; private over: 'COMPLETE' | 'BAD_END' | null = null; private hovering = false; private shotMoving = false; private lastScore = 0; private minesSeen = { flags: 0, defused: 0 }; private shopRound = 6;
  constructor(readonly id: string, private readonly catalog: readonly EmojiEntity[], copies?: number, /** The field on screen; a room that starts over keeps it. */ public size = { width: 900, height: 480 }, readonly part = 0) { this.scene = partsOf(id)[part]!; this.copies = copies ?? this.scene.copies ?? 1; this.build(); }

  get step(): Step | undefined { return this.scene.steps[this.at]; }
  get done(): boolean { return this.at >= this.scene.steps.length; }
  get ending(): string | null { return this.over === 'BAD_END' ? 'Out of Hearts. Nothing lost here: starting over' : this.over === 'COMPLETE' ? 'Round over' : null; }
  private mark(task: Task, amount = 1): void {
    const step = this.step;
    if (!step || step.task !== task) return;
    this.count += amount;
    if (this.count >= step.n) { this.at += 1; this.count = 0; }
  }
  private entries() { const { boons, hazards } = this.shop.inventory(); return [...boons, ...hazards].map(modifier => ({ modifier })); }
  private own(id: string): number { return this.entries().filter(entry => entry.modifier.id === id).length; }
  private sync(): void { this.engine?.setModifiers(this.entries()); }

  resize(width: number, height: number): void { this.size = { width, height }; this.engine?.resizeField(width, height); }
  build(): void {
    const { scene, id } = this, seed = `practice-${id}-${sceneSeed += 1}`;
    this.seen = null; this.choosing = !!scene.strip; this.over = null; this.overFor = 0; this.bossClock = 0; this.trickClock = 0; this.jumbled = !!scene.puzzle; this.engine = this.chess = this.pool = this.mines = this.pinball = null;
    this.wallet = new SoulWallet(scene.purse ?? PURSE); this.shop = new DraftManager(seed, this.wallet);
    for (const other of [...(scene.with ?? []), ...taught(id).flatMap(part => Array<string>(Math.min(this.copies, stackOf(part))).fill(part))]) this.shop.returnOne(MODIFIER_REGISTRY.getBoon(other) ? 'boon' : 'blight', other);
    if (scene.place === 'shop') { this.openShop(); return; }
    this.shop.configureDraft(6, false, { cult: scene.cults[0], mechanics: scene.cults.map(cult => MECHANIC_OF[cult as PatronKey]) }); this.shop.setForcedHazardPicks(0);
    if (scene.place === 'pinball') { this.buildTable(); return; }
    const hazy = this.own('HALIA_S_HAZY_BLIGHTS'); if (hazy) this.shop.addRandomTemporaryHazards(hazy, 'round');
    const events = new EventBus(), temp = (act: () => void) => () => { act(); this.sync(); };
    events.on('TARGET_EXCISED', () => this.mark('clear')); events.on('TARGET_EXPIRED', () => this.mark('escape')); events.on('AMBIENT_CLICKED', () => this.mark('wrong')); events.on('ROUND_ENDED', () => { this.mark('finish'); this.shop.clearTemporaryHazards(); this.shop.clearTemporaryBoons(); });
    if (this.own('CHESTER_S_FAVORITE_GAME')) this.chess = new ChesterChessGame(this.own('CHESTER_S_FAVORITE_GAME'), Math.random, this.own('CHESTER_BACKLINE_BLIGHT'), this.own('CHESTER_PAWN_BLIGHT'), this.own('OPPONENT_WHITE_BLIGHT') ? 'black' : 'white', this.own('CHESTER_BACKLINE_BOON'), this.own('CHESTER_PAWN_BOON'), this.own('CHESTER_RANDOM_PROMOTION_BOON'));
    if (this.own('PAUL_S_FAVORITE_GAME')) this.pool = new PaulPoolGame(this.own('PAUL_S_FAVORITE_GAME'), this.own('EIGHT_BALL_BLIGHT') > 0, () => this.engine?.loseExternalHearts(1), amount => this.engine?.awardSouls(amount, 'PAUL_POOL'), () => this.pool?.resetRack(),
      { dragStacks: this.own('POOL_DRAG_REDUCTION'), ballBounceStacks: this.own('POOL_BALL_BOUNCE'), wallBounceStacks: this.own('POOL_WALL_BOUNCE') }, this.own('POOL_OPPONENT') > 0, this.own('POOL_POCKET_REMOVAL'));
    const mines = minesConfigOf(id => this.own(id)); if (mines) this.mines = new MinaMinesGame(mines, () => this.engine?.loseExternalHearts(1));
    const engine = new RoundEngine(this.catalog, seed, {
      eventBus: events, roundNumber: 1, soulWallet: this.wallet, vesselWardState: { spent: false }, cultStack: scene.cults, modifiers: this.entries(), roundDurationMs: ROUND_MS,
      ...(scene.boss ? { bossPhase: () => scene.boss!.phase ?? 1, isGodMachineBoss: () => !!scene.boss!.patrons.ToT, hasturBossEncounter: scene.cults[0] === 'HASTUR' && !!scene.boss.patrons.CoH } : {}),
      ...(scene.tentacles ? { cthulhuTentaclesActive: () => true } : {}),
      onBossInventory: action => { const touched = this.shop.applyBossAction(action); if (touched) this.sync(); return touched; },
      onIntruderSpawned: target => { if (!scene.boss?.blights) return; if (scene.boss.blights === 'temporary') this.shop.addRandomTemporaryHazards(1, target); else this.shop.addRandomPermanentHazards(1); queueMicrotask(() => this.sync()); },
      onIntruderResolved: temp1(target => { this.shop.removeTemporaryHazardForIntruder(target); this.shop.removeTemporaryBoonForIntruder(target); }, () => this.sync()),
      onTemporaryBoonGranted: (target, count) => temp(() => this.shop.addTemporaryBoonForIntruder(target, count))(),
      onPermanentBlightGenerated: count => temp(() => this.shop.addRandomPermanentHazards(count))(), onTemporaryBlightsConverted: count => temp(() => this.shop.convertTemporaryHazardsToPermanent(count))(),
      onTemporaryBlightsLocked: count => this.shop.lockTemporaryHazardsForRound(count), onScannerRefresh: temp(() => this.shop.randomizeActiveScannerBlight()),
      onOneShotBoonResolved: (boon, refund, used = 1) => temp(() => this.shop.resolveOneShotBoon(boon, refund, used))(),
      onTemporaryBlightSynergies: (count, deck) => temp(() => this.shop.addTemporarySynergies(count, 'practice-chaos', deck))(), onTemporaryBlightSynergiesExpire: temp(() => this.shop.removeTemporaryHazardForIntruder('practice-chaos')),
      onPlayerClick: () => { const rolls = this.own('RA_NYA_OMIZER_RUN'); if (rolls && this.shop.randomizeActiveModifierOnClick(rolls) > 0) this.sync(); },
      onTargetExcised: () => { if (scene.boss?.drain) this.pinball?.addScore(100); if (this.chess) { this.chess.validTargetCleared(this.pace); if (this.chess.outcome !== 'PLAYING') this.chess.reset(); } },
      onEnding: ending => { this.over = ending === 'BAD_END' ? 'BAD_END' : 'COMPLETE'; },
    });
    this.engine = engine; if (scene.boss?.blank) { this.shop.randomizeInventory(); this.sync(); } if (scene.boss?.drain) this.buildTable(); this.runBoss(0); engine.startRound(this.size.width, this.size.height, scene.cults[0] ?? 'TEST');
  }
  /** Keeps the rule coming back: on for as long as it lasts in a fight, off for a breath, and on again. */
  private runBoss(ms: number): void {
    const { boss } = this.scene; if (!boss) return;
    this.bossClock += ms;
    const { cycles = [], patrons, table } = boss, long = 12_000, live = this.bossClock % (long + CYCLE_REST_MS) < long;
    if (table) { this.pinball?.setBossRules({ signFlip: table === 'signs', charmsOff: table === 'charms', ruleShift: false, half: false, jitter: false }); return; }
    this.engine?.setBossCycleState(live ? cycles : [], false, { patrons });
    if (cycles.includes('rule-shift')) { this.chess?.setRuleShift(live); this.mines?.setRuleShift(live); }
    if (boss.tricks && (this.trickClock += ms) >= TRICK_MS) { this.trickClock = 0; const trick = VOLLEY_POOL[Math.floor(Math.random() * VOLLEY_POOL.length)]!; this.engine?.applyBossIntervention(trick.id, trick.label, trick.text ?? ''); }
  }
  solved(): void { this.jumbled = false; this.mark('puzzle'); }
  private buildTable(): void {
    const board = new PinballBoard();
    for (const type of this.scene.boss?.table ? Array<'NEGATIVE_BUMPER'>(7).fill('NEGATIVE_BUMPER') : ['BUMPER', 'BUMPER', 'BUMPER', 'NEGATIVE_BUMPER', 'SPEED_KICK'] as const) board.placeAnywhere(board.addPart(type));
    if (this.own('PINBALL_SECOND_FLOOR_BOON')) board.unlockSecondFloor();
    this.pinball = new PinballWidget(0, board); this.pinball.beginRound(); this.pinball.setEnabled(true); this.pinball.setEvents({}); if (this.scene.boss?.drain) { this.pinball.score = DAGON_POINTS; this.pinball.baseDrainRatePerSecond = this.scene.boss.drain; } if (this.scene.boss?.table) this.pinball.score = DAGON_POINTS;
    this.lastScore = this.pinball.score;
  }
  /** Another visit, on the house. */
  openShop(): void {
    this.shop.configureDraft(this.shopRound, false, { cult: this.scene.cults[0] }); this.shop.setForcedHazardPicks(2);
    if (this.wallet.balance < PURSE) this.wallet.set(PURSE);
    // Two copies of Paws Off pay on the first visit.
    if (this.scene.nap && this.shop.openNyaRcolepticShop() && this.own('VAULT_LOCK') >= 2) this.wallet.add(50);
  }
  /** Keeps one more Boon. Once every pick is used, everything else goes, as it does when Nyarlathotep's boss begins. */
  protect(id: string): void {
    if (!this.choosing) return;
    const kept = [...new Set([...this.shop.protectedBoons(), id])], room = Math.min(this.shop.protectedBoonCapacity(), new Set(this.shop.permanent().boons.filter(boon => boon !== 'VAULT_LOCK')).size);
    this.shop.setProtectedBoons(kept, room);
    if (kept.length < room) return;
    this.choosing = false;
    const { boons, blights } = this.shop.permanent(), vaults = boons.filter(boon => boon === 'VAULT_LOCK').length;
    this.shop.refundAndClearInventory([], this.shop.protectedBoons());
    if (vaults >= 3) this.wallet.add(100);
    this.shop.setForcedHazardPicks(blights.length); this.mark('protect');
  }
  /** Steps that wait for something to happen, whatever made it happen. */
  private notice(): void {
    const shot = this.over ? null : this.snapshot(); if (!shot) { this.seen = null; return; }
    const now = { health: shot.hearts - shot.corruption, souls: shot.souls, blights: this.shop.permanent().blights.length }, was = this.seen; this.seen = now;
    if (!was) return;
    if (now.health < was.health - .01) this.mark('hurt');
    if (now.health > was.health + .01) this.mark('heal');
    if (now.souls > was.souls) this.mark('earn', now.souls - was.souls);
    if (now.blights > was.blights) this.mark('cursed', now.blights - was.blights);
  }
  private get pace(): number { return this.ability.active ? minigameSlowFactor(this.own('MINIGAME_TIME_DILATION')) : 1; }
  tick(ms: number): void {
    if (this.over) { this.overFor += ms; if (this.overFor >= AGAIN_MS && !this.done) this.build(); return; }
    if (this.step?.task === 'watch') this.mark('watch', ms / 1_000);
    this.notice(); this.ability.tick(ms); this.runBoss(ms);
    if (this.engine) { this.engine.setChamberClockPaused(!!this.chess?.chamberClockPaused); this.engine.tick(ms); }
    if (this.pool) { this.pool.tick(ms * this.pace); this.pool.consumeMissedTurn(); if (this.pool.outcome !== 'PLAYING') this.pool.resetRack(); if (this.pool.anyMoving && !this.shotMoving && !this.pool.paulShooting) this.mark('pool'); this.shotMoving = this.pool.anyMoving; }
    if (this.mines) { this.watchMines(); this.mines.tick(ms * this.pace); this.watchMines(); }
    if (this.pinball) { this.pinball.tick(ms); const lost = this.pinball.consumeHeartLosses(); if (lost && this.scene.boss?.drain) { this.engine?.loseExternalHearts(lost); this.pinball.score = DAGON_POINTS; } this.pinball.consumeBossEvents(); const { score } = this.pinball; if (score !== this.lastScore) { this.lastScore = score; this.mark('pinball'); } if (this.scene.boss?.table && this.pinball.score < 400) this.lastScore = this.pinball.score = DAGON_POINTS; }
  }

  /** One end of a click. True when grace covered it. */
  clickEnd(x: number, y: number, end: 'down' | 'up', heldMs: number): boolean {
    if (end === 'down') return this.click(x, y, () => this.engine?.pressAt(x, y) ?? false);
    if (heldMs < (this.engine?.clickGraceMs ?? 0)) { const covered = this.engine?.releaseAt(x, y, heldMs) ?? false; if (covered) this.mark('grace'); return covered; }
    return this.click(x, y, () => this.engine?.releaseAt(x, y, heldMs) ?? false);
  }
  click(x: number, y: number, act = (): boolean => { this.engine?.clickAt(x, y); return false; }): boolean {
    const before = `${this.at}:${this.count}`, step = this.step, shot = this.engine?.snapshot();
    const covered = act(); if (covered) this.mark('grace');
    const near = shot && [...shot.targets, ...shot.ambient].some(item => Math.hypot(item.x - x, item.y - y) < item.size * item.visualScale / 2 + 2);
    if (near && this.engine?.snapshot().lastOutcome.includes('lookalike')) this.mark('alike');
    if (step?.task === 'empty' && !near && before === `${this.at}:${this.count}`) this.mark('empty');
    return covered;
  }
  move(x: number, y: number, kind?: string): void {
    this.engine?.pointerMove(x, y, kind);
    const over = !!this.engine?.snapshot().targets.some(target => Math.hypot(target.x - x, target.y - y) < target.size * target.visualScale / 2);
    if (over && !this.hovering) this.mark('hover');
    this.hovering = over;
  }
  /** Flags, defused mines and cleared boards, however they came about. A cleared board is dealt again. */
  private watchMines(): void {
    const { mines } = this; if (!mines) return;
    const flags = mines.tiles.filter(tile => tile.flag && !tile.marked).length, defused = mines.tiles.filter(tile => tile.defused).length, was = this.minesSeen;
    if (flags > was.flags) this.mark('flag', flags - was.flags);
    if (defused > was.defused) this.mark('defuse', defused - was.defused);
    this.minesSeen = { flags, defused };
    if (mines.outcome === 'CLEAR') { this.mark('sweep'); mines.reset(); this.minesSeen = { flags: 0, defused: 0 }; }
  }
  dug(): void { this.mark('mines'); }
  built(): void { this.mark('build'); }
  chessMoved(wasPlayers: boolean): void { if (wasPlayers && this.chess && !this.chess.playerTurn) this.mark('chess'); }
  /** Fortune of Vault's two spends. */
  spend(key: '1' | '2'): boolean { const spent = this.engine?.castFortuneHotkey(key) ?? false; if (spent) this.mark('fortune'); return spent; }
  slowTime(): void { this.ability.activate(this.own('MINIGAME_TIME_DILATION'), GAME_CONFIG.standardRound.intruderShrinkMs); }
  endRound(): void { this.engine?.completeMinigame(0); }
  buy(index: number): boolean {
    const free = this.shop.isNyaRcolepticShopOpen, offer = free ? this.shop.nyarlathotepOfferAt(index) : null, boon = free ? null : this.shop.boonOfferAt(index);
    const bought = offer ? this.shop.buyNyarlathotepOffer(offer, index) : !!boon && this.shop.buyBoon(boon.id, undefined, index);
    if (bought) this.mark('buy');
    return bought;
  }
  buyHeart(slot: number): boolean { const bought = this.shop.buyHeartRecovery(slot); if (bought) this.mark('heart'); return bought; }
  take(id: string): boolean { const taken = this.shop.buyHazard(id); if (taken) this.mark('blight'); return taken; }
  reroll(): boolean { const rolled = this.shop.rerollBoons(); if (rolled) this.mark('reroll'); return rolled; }
  snapshot(): RoundSnapshot | null { return this.engine?.snapshot() ?? null; }
  get loadout(): { boons: string[]; blights: string[]; temporary: string[] } { const { boons, hazards } = this.shop.inventory(), temporary = this.shop.temporaryHazards().map(item => item.id); return { boons: boons.map(item => item.id), blights: hazards.map(item => item.id), temporary }; }
}
function temp1(act: (id: string) => void, after: () => void) { return (id: string) => { act(id); after(); }; }
