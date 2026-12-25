import { bounce, heading, teleport } from '../core/edges';
import type { MutableFieldEntity } from '../core/RoundEngine';
import type { ISeededRng } from '../core/Rng';
import type { ITimerChannel } from '../core/TimerManager';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import type { IModifierDefinition } from '../modifiers/ModifierHooks';
import type { PatronId } from './BossBlueprint';

/** Per-entity boss state. Everything here is dropped when the entity leaves the field. */
export interface EntityFx {
  layers?: number; holdMs?: number; tether?: { x: number; y: number; dragging: boolean };
  inverted?: boolean; ambush?: 'target' | 'trap'; aura?: 'gold' | 'sick';
  lookalike?: boolean; illusion?: boolean; flicker?: boolean; dropAt?: number; burnUntil?: number;
  spin?: 1 | -1; offset?: { x: number; y: number }; swirl?: { id: string; until: number; from: number };
  glide?: { vx: number; vy: number; until: number }; bloom?: number;
}
export interface BossCoralLine { x1: number; y1: number; x2: number; y2: number; warnUntil: number; until: number; sweep?: { vx: number; vy: number }; squid?: boolean; }
export interface BossArrow { readonly x: number; readonly y: number; readonly tx: number; readonly ty: number; readonly kind: 'lie' | 'pick' | 'tether'; }
/** Everything the field, scanner and side boards need to draw the current boss rules. */
export interface BossView {
  readonly cycles: readonly string[];
  readonly notice: { readonly title: string; readonly text: string } | null;
  readonly flipped: boolean;
  readonly sun: { readonly angle: number; readonly telegraphing: boolean } | null;
  readonly coral: readonly (BossCoralLine & { readonly telegraphing: boolean; readonly fall: number })[];
  /** Clock of the rippling Homecoming chains, or null for straight ones. */
  readonly coralWave: number | null;
  readonly arrows: readonly BossArrow[];
  readonly sector: { readonly index: number; readonly progress: number } | null;
  readonly kelp: number;
  readonly trace: { readonly axis: 'H' | 'V'; readonly telegraphing: boolean } | null;
  readonly harpoon: number | null;
  readonly blast: number | null;
  readonly monochrome: boolean;
  readonly scanner: { readonly blank: boolean; readonly fade: number; readonly flicker: boolean; readonly masked: readonly ('MAIN' | 'SUB' | 'COLOR')[]; readonly swap: EmojiEntity | null };
  readonly soulDrainClicks: number;
  readonly boards: { readonly signFlip: boolean; readonly charmsOff: boolean; readonly ruleFlip: boolean; readonly ruleShift: boolean; readonly half: boolean; readonly jitter: boolean; readonly pinballDrain: number; readonly poolDrain: number };
  readonly suspended: { readonly boons: boolean; readonly blights: boolean; readonly ids: readonly string[] };
}
export type BossInventoryAction =
  | { readonly kind: 'temp-blight' | 'temp-boon'; readonly count: number; readonly tag: string; readonly notFrom?: string }
  | { readonly kind: 'clear'; readonly tag: string }
  | { readonly kind: 'permanent-blight' | 'permanent-boon' | 'strip-blight' | 'grow-blight' | 'mutate-blight'; readonly count: number }
  | { readonly kind: 'shuffle' };
export type BossBoardAction = 'flip-one-sign' | 'move-pocket' | 'shift-rules';

/** The slice of the round engine that boss rules may touch. */
export interface BossHost {
  readonly now: number; readonly width: number; readonly height: number; readonly mouse: { x: number; y: number } | null;
  readonly souls: number; readonly boonCount: number; readonly coralReach: number; readonly catalog: readonly EmojiEntity[]; readonly rng: ISeededRng;
  targets(): MutableFieldEntity[]; ambients(): MutableFieldEntity[];
  timerOf(target: MutableFieldEntity): ITimerChannel | undefined; shrinkTimers(): ITimerChannel[];
  register(entity: MutableFieldEntity): void;
  addAmbients(count: number, lifetimeMs: number, emoji?: EmojiEntity): MutableFieldEntity[];
  addCopies(count: number): MutableFieldEntity[];
  dropTarget(target: MutableFieldEntity): void; demote(target: MutableFieldEntity, lifetimeMs: number): void; removeAmbient(entity: MutableFieldEntity): void;
  skipWave(): void; hurt(): void; heal(): boolean; corrupt(thirds: number): void; grabHeart(): void;
  addSouls(amount: number): void; spendSouls(amount: number): void; pin(ms: number): void; pinned(): boolean; snapTethers(): void;
  rerollClue(): void; outcome(text: string): void; trigger(name: string): void;
  inventory(action: BossInventoryAction): number; board(action: BossBoardAction): void;
  modifier(kind: 'BOON' | 'BLIGHT'): IModifierDefinition | undefined; ownedModifiers(): readonly IModifierDefinition[]; rebuildModifiers(): void;
}
export interface BossRulesState { readonly cycles: readonly string[]; readonly patrons: Readonly<Partial<Record<PatronId, 1 | 2>>>; readonly azathoth?: boolean; readonly homecoming?: boolean; }

const TAU = Math.PI * 2;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const segmentDistance = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
  const dx = bx - ax, dy = by - ay, t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
};
/** HELLO WORLD in Morse as on/off slots of MORSE_UNIT_MS. The whole message fits inside one 8 s Scan Strobe. */
export const MORSE_UNIT_MS = 67;
export const MORSE_HELLO_WORLD: readonly boolean[] = (() => {
  const letters = ['....', '.', '.-..', '.-..', '---', ' ', '.--', '---', '.-.', '.-..', '-..'];
  const slots: boolean[] = [];
  const push = (on: boolean, units: number) => { for (let i = 0; i < units; i += 1) slots.push(on); };
  for (const letter of letters) {
    if (letter === ' ') { push(false, 4); continue; }
    for (const mark of letter) { push(true, mark === '-' ? 3 : 1); push(false, 1); }
    push(false, 2);
  }
  push(false, 4);
  return slots;
})();
/** A wave never loses more than this share of its clock to boss tricks, however many fire at once. Azathoth throws ten times as many, so each wave gives up less. */
export const BOSS_TRIM_SHARE = .45;
export const AZATHOTH_TRIM_SHARE = .25;
const TRIM_FLOOR_MS = 800;
const SECTOR_AUTO_OPEN_MS = 4_000;

/** Turns the boss blueprint into live rules on the field. Owns no timers of its own: the engine ticks it. */
export class BossRules {
  private cycles = new Set<string>();
  private cycleAge = new Map<string, number>();
  private patrons: BossRulesState['patrons'] = {};
  private azathoth = false; private homecoming = false;
  private readonly until = new Map<string, number>();
  private coral: BossCoralLine[] = [];
  private arrows: { x: number; y: number; targetId: string; kind: 'lie' | 'pick'; until: number }[] = [];
  private sector: { index: number; openAt: number; progress: number; dragging: boolean } | null = null;
  private nextSectorAt = 0; private nextPinAt = 0;
  private flippedView = false; private nextFlipAt = 0;
  private waveSize = 0; private waveStart = 0; private waveMs = 1; private waveCleared = 0; private waveTrimmed = 0; private waveTrimNext = 0; private stalled = false;
  /** Tricks set off by the end of a wave land on the next one. */
  private betweenWaves = false;
  private bonusCopies = 0; private cleanRun = 0; private fullClears = 0; private overdraftClears = -1; private targetClears = 0; private lastClearAt = -Infinity;
  private pops: number[] = []; private autoClicks = 0;
  private hoverId: string | null = null; private hoverMs = 0; private pickedId: string | null = null; private invertDone = false;
  private accretionAt = 0; private squidAt = 0; private sweepAt = 0; private auraAt = 0; private mutateAt = 0; private disableAt = 0; private growAt = 0;
  private sunHitAt = 0; private sunExtraMs = 0;
  private disabledIds: string[] = [];
  private grants: { modifier: IModifierDefinition; stacks: number }[] = [];
  private soulCarry = 0; private hurtCarry = 0; private escrow: { amount: number; at: number } | null = null; private escrowArmed = false;
  private drain: { clicks: number; nextAt: number; step: number; left: number } | null = null;
  private reveal = 0; private boonGrantDouble = false; private driftNext = false; private badge: 'MAIN' | 'SUB' | 'COLOR' = 'MAIN';
  private swap: EmojiEntity | null = null; private traceAxis: 'H' | 'V' = 'H'; private driftSign: 1 | -1 = 1; private charter: 'pinball' | 'pool' = 'pinball';
  private noticeValue: { title: string; text: string; until: number } | null = null;
  private healAt = 0;

  constructor(private readonly host: BossHost) {}

  // ---- state -------------------------------------------------------------
  has(id: string): boolean { return this.cycles.has(id); }
  phaseOf(patron: PatronId): 0 | 1 | 2 { return this.patrons[patron] ?? 0; }
  get active(): boolean { return this.cycles.size > 0 || Object.keys(this.patrons).length > 0; }
  private on(key: string): boolean { return (this.until.get(key) ?? 0) > this.host.now; }
  private left(key: string): number { return Math.max(0, (this.until.get(key) ?? 0) - this.host.now); }
  private set(key: string, ms: number): void { this.until.set(key, Math.max(this.until.get(key) ?? 0, this.host.now + ms)); }
  private pick<T>(items: readonly T[]): T | undefined { return items.length ? items[this.host.rng.int(0, items.length)] : undefined; }
  private fx(entity: MutableFieldEntity): EntityFx { return entity.fx ??= {}; }

  setState(state: BossRulesState): void {
    const previous = this.cycles;
    const before = this.patrons;
    this.cycles = new Set(state.cycles);
    this.patrons = state.patrons;
    this.azathoth = !!state.azathoth; this.homecoming = !!state.homecoming;
    for (const id of previous) if (!this.cycles.has(id)) this.endCycle(id);
    for (const id of this.cycles) if (!previous.has(id)) { this.cycleAge.set(id, 0); this.startCycle(id); }
    if (this.phaseOf('CoH') === 2 && before.CoH !== 2) this.nextFlipAt = this.host.now + 9_000;
    if (this.phaseOf('CoH') !== 2 && before.CoH === 2 && !this.on('whiplash')) this.flippedView = false;
  }

  private startCycle(id: string): void {
    const { host } = this, now = host.now;
    switch (id) {
      case 'cohort-quota': this.bonusCopies = 0; break;
      case 'tithe-conversion': host.inventory({ kind: 'temp-blight', count: Math.min(6, Math.ceil(host.boonCount / 2)), tag: 'boss-tithe' }); break;
      case 'bubble-accretion': this.accretionAt = now + 1_000; break;
      case 'tidal-sweep': this.sweepAt = now; break;
      case 'held-pressure': for (const target of host.targets()) this.rollHold(target); break;
      case 'peppering-squids': this.squidAt = now; break;
      case 'monochro-manic': for (const ambient of host.ambients()) if (!ambient.modifierMarker) this.makeLookalike(ambient); break;
      case 'the-sun': this.sunExtraMs = this.on('baud') ? 700 : 0; this.sunHitAt = now; break;
      case 'pin-cycle': this.grant('W4Y', 1); this.nextPinAt = now + 4_000; this.nextSectorAt = now + 1_500; break;
      case 'tethered-arrows': this.grant('BUBBLE_DRIFT', 2); for (const target of host.targets()) this.tether(target); break;
      case 'inverted-spotlight': this.addSpotlightCopies(); break;
      case 'weekend': this.auraAt = now + 500; break;
      case 'tuesday': this.mutateAt = now + 4_000; break;
      case 'monday': this.growAt = now + 2_000; break;
      case 'thursday': case 'friday': this.disableAt = now + 1_000; break;
      case 'wednesday': this.rollWednesday(); break;
      case 'circle-hex-again': host.rebuildModifiers(); break;
      case 'rule-shift': host.board('shift-rules'); break;
    }
  }
  private endCycle(id: string): void {
    const { host } = this;
    this.cycleAge.delete(id);
    switch (id) {
      case 'cohort-quota': this.bonusCopies = 0; break;
      case 'cross-cult-ledger': host.inventory({ kind: 'clear', tag: 'boss-ledger-blight' }); host.inventory({ kind: 'clear', tag: 'boss-ledger-boon' }); break;
      case 'tithe-conversion': host.inventory({ kind: 'clear', tag: 'boss-tithe' }); break;
      case 'spiral-undertow': for (const entity of [...host.targets(), ...host.ambients()]) this.bringInside(entity); break;
      case 'tidal-sweep': case 'peppering-squids': this.coral = this.coral.filter(line => id === 'tidal-sweep' ? !line.sweep : !!line.sweep); break;
      case 'held-pressure': for (const target of host.targets()) if (target.fx) target.fx.holdMs = undefined; break;
      case 'pin-cycle': this.sector = null; this.grant('W4Y', 0); break;
      case 'tethered-arrows': this.grant('BUBBLE_DRIFT', 0); for (const target of host.targets()) if (target.fx) target.fx.tether = undefined; break;
      case 'inverted-spotlight': for (const target of host.targets()) if (target.fx) target.fx.inverted = undefined; break;
      case 'collapse-bloom': for (const entity of [...host.targets(), ...host.ambients()]) if (entity.fx) entity.fx.bloom = undefined; break;
      case 'thursday': case 'friday': this.disabledIds = []; host.rebuildModifiers(); break;
      case 'wednesday': this.grants = this.grants.filter(entry => entry.modifier.id === 'W4Y' || entry.modifier.id === 'BUBBLE_DRIFT'); host.rebuildModifiers(); break;
      case 'circle-hex-again': host.rebuildModifiers(); break;
    }
  }
  /** What the owned loadout looks like once disabled Boons/Blights and borrowed ones are applied. */
  applyToLoadout<T extends { readonly modifier: IModifierDefinition; readonly stacks?: number }>(entries: readonly T[]): readonly { readonly modifier: IModifierDefinition; readonly stacks?: number }[] {
    const suspended = this.suspended;
    if (!suspended.boons && !suspended.blights && !suspended.ids.length && !this.grants.length) return entries;
    const kept = entries.filter(({ modifier }) => !(modifier.kind === 'BOON' ? suspended.boons : suspended.blights) && !suspended.ids.includes(modifier.id));
    return [...kept, ...this.grants];
  }
  private get suspended(): BossView['suspended'] {
    const all = this.has('wednesday');
    return { boons: all || this.has('circle-hex-again'), blights: all, ids: this.disabledIds };
  }
  private grant(id: string, stacks: number): void {
    this.grants = this.grants.filter(entry => entry.modifier.id !== id);
    const modifier = stacks ? this.lookup?.(id) : undefined;
    if (modifier) this.grants.push({ modifier, stacks });
    this.host.rebuildModifiers();
  }
  /** Set by the engine so this file stays free of the catalog. */
  lookup?: (id: string) => IModifierDefinition | undefined;
  private rollWednesday(): void {
    const owned = this.host.ownedModifiers();
    this.grants = this.grants.filter(entry => entry.modifier.id === 'W4Y' || entry.modifier.id === 'BUBBLE_DRIFT');
    for (let index = 0; index < Math.min(8, owned.length); index += 1) {
      const modifier = this.host.modifier(this.host.rng.next() < .5 ? 'BOON' : 'BLIGHT');
      if (modifier) this.grants.push({ modifier, stacks: 1 });
    }
    this.host.rebuildModifiers();
  }
  private disableRandom(both: boolean): void {
    const owned = this.host.ownedModifiers();
    const ids = [this.pick(owned.filter(item => item.kind === 'BOON'))?.id, both ? this.pick(owned.filter(item => item.kind !== 'BOON'))?.id : undefined].filter((id): id is string => !!id);
    this.disabledIds = ids;
    this.host.rebuildModifiers();
    if (ids.length) this.host.trigger('disable');
  }

  // ---- clock -------------------------------------------------------------
  /** Shared targets pause only when every one of them is burning. */
  frozenTimerIds(): readonly string[] {
    const { host } = this;
    const running = new Set<string>(), all = new Set<string>();
    for (const target of host.targets()) {
      const id = host.timerOf(target)?.id;
      if (!id) continue;
      all.add(id);
      if (!((target.fx?.burnUntil ?? 0) > host.now)) running.add(id);
    }
    return [...all].filter(id => !running.has(id));
  }
  private clockFactor(id: string): number {
    let factor = 1;
    if (this.has('clock-skew')) {
      let phase = 0; for (const char of id) phase += char.charCodeAt(0);
      factor += .5 * Math.sin(this.host.now / 900 + phase);
    }
    if (this.on('clock-drift')) factor += .15 * this.driftSign;
    return factor;
  }
  trim(ms: number): void {
    if (this.betweenWaves) { this.waveTrimNext += ms; return; }
    const taken = Math.min(ms, Math.max(0, this.waveMs * (this.azathoth ? AZATHOTH_TRIM_SHARE : BOSS_TRIM_SHARE) - this.waveTrimmed));
    this.waveTrimmed += taken;
    for (const timer of this.host.shrinkTimers()) if (timer.remainingMs > TRIM_FLOOR_MS) timer.remainingMs = Math.max(TRIM_FLOOR_MS, timer.remainingMs - taken);
  }

  tick(deltaMs: number): void {
    if (!this.active && !this.escrow && !this.until.size && !this.drain) return;
    const { host } = this, now = host.now, seconds = deltaMs / 1_000;
    for (const id of this.cycles) this.cycleAge.set(id, (this.cycleAge.get(id) ?? 0) + deltaMs);
    for (const [key, end] of this.until) if (end <= now) { this.until.delete(key); this.finishEffect(key); }
    if (this.noticeValue && this.noticeValue.until <= now) this.noticeValue = null;
    if (this.escrow && this.escrow.at <= now) { host.addSouls(this.escrow.amount); this.escrow = null; }
    this.tickDrain();
    for (const timer of host.shrinkTimers()) {
      const factor = this.clockFactor(timer.id);
      if (factor !== 1 && !timer.isFrozen && timer.remainingMs > 1) timer.remainingMs = Math.max(1, timer.remainingMs - deltaMs * (factor - 1));
    }
    const lead = host.shrinkTimers()[0];
    if (lead && !this.stalled && lead.remainingMs < lead.totalDurationMs * .3) { this.stalled = true; host.trigger('stall'); }
    this.moveEntities(seconds);
    this.tickCoral(seconds);
    this.tickHover(deltaMs);
    this.tickSun();
    this.tickSector();
    if (this.has('bubble-accretion') && now >= this.accretionAt) { this.accretionAt += 1_000; for (const target of host.targets()) this.addLayer(target); }
    if (this.has('weekend') && now >= this.auraAt) {
      this.auraAt = now + 4_000;
      const free = host.ambients().filter(entity => entity.role === 'AMBIENT' && !entity.modifierMarker && !entity.fx?.aura);
      const chosen = this.pick(free);
      if (chosen) { this.fx(chosen).aura = host.rng.next() < .5 ? 'gold' : 'sick'; chosen.ambientLifetimeMs = Math.max(chosen.ambientLifetimeMs, chosen.ambientElapsedMs + 4_000); }
    }
    if (this.has('tuesday') && now >= this.mutateAt) { this.mutateAt = now + 4_000; host.inventory({ kind: host.rng.next() < .5 ? 'grow-blight' : 'mutate-blight', count: 1 }); host.trigger('disable'); }
    if (this.has('monday') && now >= this.growAt) { this.growAt = now + 2_000; host.inventory({ kind: 'grow-blight', count: 1 }); }
    if (this.has('thursday') && now >= this.disableAt) { if (this.disabledIds.length) { this.disabledIds = []; host.rebuildModifiers(); this.disableAt = now + 1_500; } else { this.disableRandom(true); this.disableAt = now + 3_000; } }
    if (this.has('friday') && now >= this.disableAt) { this.disableRandom(false); this.disableAt = now + 5_000; }
    if (this.phaseOf('CoH') === 2 && now >= this.nextFlipAt && !this.on('whiplash')) { this.flippedView = !this.flippedView; this.nextFlipAt = now + 9_000 + host.rng.int(0, 5_000); }
    if (this.flippedView && host.pinned()) host.trigger('flip');
    for (const target of [...host.targets()]) if ((target.fx?.dropAt ?? Infinity) <= now) host.dropTarget(target);
    this.arrows = this.arrows.filter(arrow => arrow.until > now && host.targets().concat(host.ambients()).some(entity => entity.id === arrow.targetId));
    const bloomAge = this.cycleAge.get('collapse-bloom');
    if (bloomAge !== undefined && this.has('collapse-bloom')) {
      const wave = .5 + .5 * Math.cos(bloomAge / 4_000 * TAU);
      for (const entity of [...host.targets(), ...host.ambients()]) this.fx(entity).bloom = .08 + 1.12 * wave;
    }
  }
  private finishEffect(key: string): void {
    if (key === 'audit') this.boonGrantDouble = true;
    if (key === 'loan') { this.host.inventory({ kind: 'clear', tag: 'boss-loan' }); }
    if (key === 'gift') { this.host.inventory({ kind: 'clear', tag: 'boss-gift' }); }
    if (key === 'trace') for (const target of this.host.targets()) {
      const away = this.traceAxis === 'H' ? Math.abs(target.y - this.host.height / 2) : Math.abs(target.x - this.host.width / 2);
      const timer = away <= Math.max(28, target.size) ? this.host.timerOf(target) : undefined;
      if (timer) { timer.remainingMs += 400; timer.totalDurationMs += 400; this.set('trace-flash', 250); }
    }
    if (key === 'illusion') {
      const lingering = this.host.ambients().filter(entity => entity.fx?.illusion);
      for (const entity of lingering) this.host.removeAmbient(entity);
      for (const target of this.host.targets()) target.opacity = undefined;
      if (lingering.length) this.trim(500);
    }
    if (key === 'mirror') for (const entity of [...this.host.targets(), ...this.host.ambients()]) if (entity.opacity !== undefined && !entity.modifierMarker) entity.opacity = undefined;
  }
  private tickDrain(): void {
    if (!this.drain || this.host.now < this.drain.nextAt) return;
    const amount = Math.min(this.drain.step, this.drain.left, this.host.souls);
    if (amount <= 0) { this.drain = null; return; }
    this.host.spendSouls(amount);
    this.drain = { ...this.drain, step: this.drain.step * 2, left: this.drain.left - amount, nextAt: this.host.now + 1_000 };
  }
  clickSouls(): boolean {
    if (!this.drain) return false;
    this.drain.clicks -= 1;
    if (this.drain.clicks <= 0) this.drain = null;
    return true;
  }

  // ---- movement ----------------------------------------------------------
  private bringInside(entity: MutableFieldEntity): void {
    const pad = Math.min(entity.size, this.host.width / 2, this.host.height / 2);
    entity.x = clamp(entity.x, pad, this.host.width - pad); entity.y = clamp(entity.y, pad, this.host.height - pad);
    this.settle(entity);
  }
  private settle(entity: MutableFieldEntity): void {
    entity.normalizedX = entity.x / this.host.width; entity.normalizedY = entity.y / this.host.height;
    if (entity.modifierMarker !== 'SPOTOUT_ARROW') this.host.register(entity);
  }
  private moveEntities(seconds: number): void {
    const { host } = this, now = host.now;
    const undertow = this.has('spiral-undertow'), blastLeft = this.left('blast'), spike = this.on('drift-spike');
    const everything = [...host.targets(), ...host.ambients()];
    for (const entity of everything) {
      const fx = entity.fx;
      const wants = undertow || blastLeft > 0 || fx?.offset || fx?.swirl || fx?.glide || spike && (entity.driftX || entity.driftY);
      if (!wants || entity.modifierMarker === 'SPOTOUT_ARROW' || entity.modifierMarker === 'POINTOUT_ARROW') continue;
      const state = this.fx(entity);
      if (state.offset) { entity.x -= state.offset.x; entity.y -= state.offset.y; }
      const half = entity.size * entity.visualScale * Math.max(1, entity.fx?.bloom ?? 1) / 2, padX = Math.min(half, host.width / 2), padY = Math.min(half, host.height / 2), middle = host.width / 2;
      // Everything bounces off the edge, and off the middle of a split field. Only the undertow carries things out one side and in at the other.
      const left = !undertow && entity.side === 'RIGHT' ? Math.min(middle + padX, host.width - padX) : padX, right = !undertow && entity.side === 'LEFT' ? Math.max(middle - padX, padX) : host.width - padX, top = padY, bottom = host.height - padY;
      if (undertow) {
        // Rotate in chamber-normalised space, faster toward the rim.
        const u = (entity.x - host.width / 2) / (host.width / 2), v = (entity.y - host.height / 2) / (host.height / 2);
        const radius = Math.hypot(u, v), angle = Math.atan2(v, u) + (.2 + .5 * Math.min(1.1, radius)) * seconds * (state.spin ?? 1);
        const x = host.width / 2 * (1 + radius * Math.cos(angle)), y = host.height / 2 * (1 + radius * Math.sin(angle));
        // Past the edge because it moved there: through to the other side. Past it because it grew: just nudged in.
        const goesX = (x - middle) * (x - entity.x) > 0, goesY = (y - host.height / 2) * (y - entity.y) > 0;
        entity.x = goesX ? teleport(x, left, right) : clamp(x, left, right); entity.y = goesY ? teleport(y, top, bottom) : clamp(y, top, bottom);
        if (entity.side) entity.side = entity.x < middle ? 'LEFT' : 'RIGHT';
      }
      if (spike) { entity.x += entity.driftX * host.width * seconds * 2; entity.y += entity.driftY * host.height * seconds * 2; }
      if (state.glide) { if (state.glide.until <= now) state.glide = undefined; else { entity.x += state.glide.vx * seconds; entity.y += state.glide.vy * seconds; } }
      if (state.glide) state.glide = { ...state.glide, vx: heading(state.glide.vx, entity.x, left, right), vy: heading(state.glide.vy, entity.y, top, bottom) };
      if (spike) { entity.driftX = heading(entity.driftX, entity.x, left, right); entity.driftY = heading(entity.driftY, entity.y, top, bottom); }
      entity.x = bounce(entity.x, left, right); entity.y = bounce(entity.y, top, bottom);
      let ox = 0, oy = 0;
      if (blastLeft > 0) {
        const progress = 1 - blastLeft / 2_200, push = progress < .25 ? Math.sin(progress / .25 * Math.PI / 2) : Math.cos((progress - .25) / .75 * Math.PI / 2);
        const dx = entity.x - host.width / 2, dy = entity.y - host.height / 2, length = Math.hypot(dx, dy) || 1;
        ox += dx / length * push * host.width * .16; oy += dy / length * push * host.height * .16;
      }
      if (state.swirl) {
        const hub = everything.find(other => other.id === state.swirl!.id);
        if (!hub || state.swirl.until <= now) state.swirl = undefined;
        else {
          const dx = entity.x - hub.x, dy = entity.y - hub.y, radius = Math.max(30, Math.hypot(dx, dy)), turn = (now - state.swirl.from) / 3_000 * TAU;
          ox += hub.x + radius * Math.cos(Math.atan2(dy, dx) + turn) - entity.x; oy += hub.y + radius * Math.sin(Math.atan2(dy, dx) + turn) - entity.y;
        }
      }
      ox = bounce(entity.x + ox, left, right) - entity.x; oy = bounce(entity.y + oy, top, bottom) - entity.y;
      state.offset = ox || oy ? { x: ox, y: oy } : undefined;
      entity.x += ox; entity.y += oy;
      this.settle(entity);
    }
  }

  // ---- coral -------------------------------------------------------------
  private tickCoral(seconds: number): void {
    const { host } = this, now = host.now;
    if (this.has('tidal-sweep') && now >= this.sweepAt) {
      this.sweepAt = now + 2_600;
      const side = host.rng.int(0, 4), across = side < 2;
      const speed = (across ? host.width : host.height) / 3;
      const start = side === 0 || side === 2 ? 0 : across ? host.width : host.height;
      const sign = side === 0 || side === 2 ? 1 : -1;
      this.coral.push({ x1: across ? start : 0, x2: across ? start : host.width, y1: across ? 0 : start, y2: across ? host.height : start, warnUntil: now + 600, until: now + 3_600, sweep: { vx: across ? sign * speed : 0, vy: across ? 0 : sign * speed } });
    }
    if (this.has('peppering-squids') && now >= this.squidAt) { this.squidAt = now + 1_300; this.dropSquid(host.rng.next() < .05); }
    for (const line of this.coral) if (line.sweep && now >= line.warnUntil) { line.x1 += line.sweep.vx * seconds; line.x2 += line.sweep.vx * seconds; line.y1 += line.sweep.vy * seconds; line.y2 += line.sweep.vy * seconds; }
    this.coral = this.coral.filter(line => line.until > now);
  }
  private dropSquid(horizontal: boolean): void {
    const { host } = this;
    if (this.coral.length >= 6) return;
    const x = host.rng.int(20, Math.max(21, Math.floor(host.width) - 20)), y = host.rng.int(20, Math.max(21, Math.floor(host.height) - 20));
    this.coral.push({ x1: horizontal ? 0 : x, x2: horizontal ? host.width : x, y1: horizontal ? y : 0, y2: horizontal ? y : host.height, warnUntil: host.now + 800, until: host.now + 2_200, squid: !horizontal });
  }
  private liveLineAt(x: number, y: number): BossCoralLine | undefined {
    return this.coral.find(line => this.host.now >= line.warnUntil && segmentDistance(x, y, line.x1, line.y1, line.x2, line.y2) <= this.host.coralReach);
  }
  private snag(line: { x1: number; y1: number; x2: number; y2: number }): void {
    for (const entity of [...this.host.targets(), ...this.host.ambients()]) if (!entity.modifierMarker && segmentDistance(entity.x, entity.y, line.x1, line.y1, line.x2, line.y2) <= 30) {
      entity.tentacled = true; entity.tentacledUntilMs = this.host.now + 4_000; this.host.register(entity);
    }
  }

  /** A cycle in play follows the cursor or wants something dragged. */
  get readsCursor(): boolean { return ['inverted-spotlight', 'the-sun', 'pin-cycle', 'tethered-arrows'].some(id => this.has(id)) || this.phaseOf('CoH') === 1; }
  // ---- hover, lasers, sectors ---------------------------------------------
  private targetUnderMouse(): MutableFieldEntity | undefined {
    const mouse = this.host.mouse;
    return mouse ? this.host.targets().find(target => Math.max(Math.abs(target.x - mouse.x), Math.abs(target.y - mouse.y)) <= target.size * target.visualScale / 2) : undefined;
  }
  private tickHover(deltaMs: number): void {
    const target = this.targetUnderMouse();
    if (!target || target.id !== this.hoverId) { this.hoverId = target?.id ?? null; this.hoverMs = 0; return; }
    this.hoverMs += deltaMs;
    if (this.has('inverted-spotlight') && !this.invertDone && this.hoverMs > 500 && this.host.targets().length > 1) { this.fx(target).inverted = true; this.invertDone = true; }
    if (this.hoverMs >= 1_000 && this.pickedId !== target.id && this.phaseOf('CoH') === 1) { this.pickedId = target.id; this.host.trigger('hover'); }
  }
  /** When The Sun last caught the player. */
  sunBurnAt = -Infinity;
  private get sunLine(): { angle: number; telegraphing: boolean } | null {
    const age = this.cycleAge.get('the-sun');
    if (age === undefined || !this.has('the-sun')) return null;
    const warning = 1_000 + this.sunExtraMs, spin = Math.max(0, age - warning) / 1_000;
    return { angle: spin * .12 + spin * spin * .06, telegraphing: age < warning };
  }
  private tickSun(): void {
    const sun = this.sunLine, mouse = this.host.mouse;
    if (!sun || sun.telegraphing || !mouse || this.host.now < this.sunHitAt) return;
    const dx = mouse.x - this.host.width / 2, dy = mouse.y - this.host.height / 2;
    if (Math.hypot(dx, dy) < 14 || Math.abs(dx * Math.sin(sun.angle) - dy * Math.cos(sun.angle)) > 9) return;
    this.sunHitAt = this.host.now + 900; this.sunBurnAt = this.host.now;
    this.host.corrupt(1); this.host.outcome('The Sun caught you · +1/3 corruption');
  }
  private tickSector(): void {
    if (!this.has('pin-cycle')) return;
    const now = this.host.now;
    if (now >= this.nextPinAt) { this.nextPinAt = now + 4_000; this.host.pin(500 + (this.on('fracture') ? 500 : 0)); }
    if (this.sector && now >= this.sector.openAt) { this.sector = null; this.nextSectorAt = now + 2_000; }
    if (!this.sector && now >= this.nextSectorAt) this.sector = { index: this.host.rng.int(0, 4), openAt: now + SECTOR_AUTO_OPEN_MS, progress: 0, dragging: false };
  }
  private sectorOf(x: number, y: number): number { return (x >= this.host.width / 2 ? 1 : 0) + (y >= this.host.height / 2 ? 2 : 0); }
  /** The unlock bar of the locked sector, in chamber pixels. */
  sectorBar(index: number): { x1: number; x2: number; y: number } {
    const left = index % 2 ? this.host.width / 2 : 0, top = index >= 2 ? this.host.height / 2 : 0;
    return { x1: left + this.host.width * .1, x2: left + this.host.width * .4, y: top + this.host.height * .25 };
  }

  // ---- pointer -----------------------------------------------------------
  pointerDown(x: number, y: number): boolean {
    if (this.sector && this.sectorOf(x, y) === this.sector.index) {
      const bar = this.sectorBar(this.sector.index);
      if (Math.hypot(x - bar.x1, y - bar.y) <= 30) { this.sector.dragging = true; return true; }
    }
    if (this.has('tethered-arrows')) for (const target of this.host.targets()) {
      const tether = target.fx?.tether;
      if (tether && Math.hypot(x - tether.x, y - tether.y) <= 26) { tether.dragging = true; return true; }
    }
    return false;
  }
  pointerMove(x: number, y: number): void {
    if (this.sector?.dragging) { const bar = this.sectorBar(this.sector.index); this.sector.progress = Math.abs(y - bar.y) > 40 ? 0 : clamp((x - bar.x1) / (bar.x2 - bar.x1), 0, 1); }
    for (const target of this.host.targets()) if (target.fx?.tether?.dragging) { target.fx.tether.x = x; target.fx.tether.y = y; }
  }
  /** Returns true when the release belongs to a boss control, so it must not also count as a click. */
  pointerUp(x: number, y: number): boolean {
    if (this.sector?.dragging) {
      if (this.sector.progress >= .95) { this.sector = null; this.nextSectorAt = this.host.now + 2_000; this.host.outcome('Sector unlocked'); }
      else { this.sector.dragging = false; this.sector.progress = 0; }
      return true;
    }
    const held = this.host.targets().find(target => target.fx?.tether?.dragging);
    if (!held?.fx?.tether) return false;
    held.fx.tether.dragging = false;
    if (Math.hypot(x - held.x, y - held.y) <= Math.max(24, held.size * held.visualScale / 2 + 6)) { held.fx.tether = undefined; this.host.outcome('Arrow landed · target released'); }
    else { this.placeTether(held); this.host.trigger('drag-miss'); }
    return true;
  }
  private tether(target: MutableFieldEntity): void { this.fx(target).tether = { x: target.x, y: target.y, dragging: false }; this.placeTether(target); }
  private placeTether(target: MutableFieldEntity): void {
    const tether = target.fx?.tether; if (!tether) return;
    const angle = this.host.rng.next() * TAU;
    tether.x = clamp(target.x + Math.cos(angle) * 110, 20, this.host.width - 20); tether.y = clamp(target.y + Math.sin(angle) * 110, 20, this.host.height - 20);
    if (Math.hypot(tether.x - target.x, tether.y - target.y) < 60) tether.x = clamp(target.x + (target.x < this.host.width / 2 ? 110 : -110), 20, this.host.width - 20);
  }

  // ---- clicks ------------------------------------------------------------
  /** Rules that own the whole click, before anything on the field is hit. Returns true when consumed. */
  beforeClick(x: number, y: number, automatic: boolean): boolean {
    const { host } = this;
    if (automatic) { this.autoClicks += 1; if (this.autoClicks >= 5) { this.autoClicks = 0; host.trigger('auto-5'); } return false; }
    host.trigger('click');
    if (host.pinned()) { host.trigger('pinned-click'); return false; }
    if (this.has('ambient-spill')) host.addAmbients(5, 4_000);
    if (this.sector && this.sectorOf(x, y) === this.sector.index) { host.trigger('sector-click'); host.outcome('That sector is locked · swipe its bar'); return true; }
    const pick = this.arrows.findIndex(arrow => arrow.kind === 'pick' && Math.hypot(arrow.x - x, arrow.y - y) <= 18);
    if (pick >= 0) { this.arrows.splice(pick, 1); host.outcome('Arrow cleared'); return true; }
    const line = this.liveLineAt(x, y);
    if (line) {
      host.grabHeart(); this.snag(line); this.coral = this.coral.filter(item => item !== line);
      host.trigger('coral'); host.outcome('Coral caught a Heart'); return true;
    }
    return false;
  }
  /** The phase-two chains between tentacled emojis are drawn by the field, which reports a hit here. */
  chainHit(x: number, y: number): void {
    const near = [...this.host.targets(), ...this.host.ambients()].filter(entity => entity.tentacled).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 2);
    if (near.length === 2) this.snag({ x1: near[0]!.x, y1: near[0]!.y, x2: near[1]!.x, y2: near[1]!.y });
    this.host.trigger('coral');
  }
  clickMissed(automatic: boolean): void {
    if (automatic) return;
    this.cleanRun = 0;
    this.misclick();
  }
  private misclick(): void {
    this.host.trigger('misclick');
    if (this.has('cross-cult-ledger')) {
      this.host.inventory({ kind: 'clear', tag: 'boss-ledger-boon' });
      this.host.inventory({ kind: 'temp-boon', count: 1, tag: 'boss-ledger-boon', notFrom: 'Lilith' });
    }
    if (this.has('tithe-conversion')) this.host.inventory({ kind: 'permanent-blight', count: 1 });
    if (this.has('peppering-squids')) this.dropSquid(true);
  }
  /** Returns true when a boss rule used up this click on a target. */
  clickTarget(target: MutableFieldEntity, x: number, y: number, automatic: boolean): boolean {
    const { host } = this, now = host.now, fx = target.fx;
    if (fx?.tether) { host.outcome('Drag its arrow onto it first'); return true; }
    if (!automatic && this.has('inverted-spotlight')) {
      const marked = host.targets().find(other => other.fx?.inverted);
      if (marked && marked !== target) { host.outcome('Click the inverted one first · -1 Heart'); host.hurt(); host.trigger('invert-fail'); host.skipWave(); return true; }
    }
    if (!automatic && this.on('illusion') && host.ambients().some(entity => entity.fx?.illusion)) { this.raiseIllusions(target); return true; }
    if (!automatic && this.growing && fx?.bloom !== undefined && Math.max(Math.abs(x - target.x), Math.abs(y - target.y)) > target.size * target.visualScale * fx.bloom * .28) { host.trigger('bloom-miss'); host.outcome('Click its middle'); return true; }
    if ((fx?.burnUntil ?? 0) > now) { if (!automatic) { host.corrupt(1); host.outcome('It burned · +1/3 corruption'); } return true; }
    if (!automatic && this.arrows.some(arrow => arrow.kind === 'pick' && arrow.targetId === target.id)) {
      this.arrows = this.arrows.filter(arrow => arrow.kind !== 'pick' || arrow.targetId !== target.id);
      host.outcome('Its arrows were still there · -1 Heart'); host.hurt();
      return !host.targets().includes(target);
    }
    if (fx?.layers) { fx.layers -= 1; target.bubble = fx.layers > 0; host.register(target); this.popped(target); return true; }
    return false;
  }
  popped(target: MutableFieldEntity): void {
    const now = this.host.now;
    this.pops = [...this.pops.filter(at => now - at <= 2_000), now];
    this.lastPopped = target.id;
    this.host.trigger('pop');
    if (this.pops.length >= 4) { this.pops = []; this.host.trigger('pops-4'); }
  }
  private lastPopped: string | null = null;
  /** Returns true when a boss rule decides what clicking this ambient does. */
  clickAmbient(ambient: MutableFieldEntity, automatic: boolean): boolean {
    const { host } = this, fx = ambient.fx;
    if (fx?.aura) {
      host.removeAmbient(ambient);
      if (fx.aura === 'gold') { host.addSouls(1); host.inventory({ kind: 'permanent-boon', count: 1 }); host.outcome('Gold aura · +1 Soul and a Boon'); }
      else { host.inventory({ kind: 'permanent-blight', count: 1 }); host.outcome('Sickly aura · a Blight'); }
      return true;
    }
    if (fx?.illusion) {
      host.removeAmbient(ambient);
      if (!host.ambients().some(entity => entity.fx?.illusion)) { this.until.delete('illusion'); this.finishEffect('illusion'); }
      host.outcome('Illusion cleared'); return true;
    }
    if (fx?.ambush) {
      host.removeAmbient(ambient);
      if (fx.ambush === 'target') { host.addSouls(1); host.outcome('Ambush cleared · +1 Soul'); }
      else { host.outcome('That one had an arrow · -1 Heart'); host.hurt(); }
      return true;
    }
    if (this.has('rule-flip')) {
      host.removeAmbient(ambient);
      if (host.now >= this.healAt && host.heal()) { this.healAt = host.now + 3_000; host.outcome('Rules flipped · +1 Heart'); }
      else host.outcome('Rules flipped · safe');
      return true;
    }
    if (!automatic) { this.cleanRun = 0; this.misclick(); if (ambient.modifierMarker === 'ODDOUT_DECOY') host.trigger('decoy-click'); }
    return false;
  }
  isCheapMistake(ambient: MutableFieldEntity): boolean { return this.phaseOf('ToT') === 2 && !!ambient.fx?.lookalike; }

  // ---- waves -------------------------------------------------------------
  /** Runs once per new wave, after its targets and clocks exist. */
  waveSpawned(): void {
    const { host } = this;
    this.betweenWaves = false;
    this.invertDone = false; this.pickedId = null; this.stalled = false; this.waveCleared = 0; this.waveTrimmed = 0;
    this.waveStart = host.now;
    this.waveMs = Math.max(1, host.shrinkTimers()[0]?.totalDurationMs ?? 1);
    if (this.active) {
      if (this.bonusCopies) host.addCopies(this.bonusCopies);
      if (this.has('inverted-spotlight')) this.addSpotlightCopies();
      for (const target of host.targets()) this.targetSpawned(target);
      if (this.driftNext) { this.driftNext = false; const target = host.targets()[0]; if (target) { target.driftX += .06; target.driftY += .04; } }
      if (this.on('scanner-delay') || this.on('scanner-tax')) this.set('scanner-blank', this.on('scanner-tax') ? 700 : 400);
    }
    this.waveSize = host.targets().length;
    if (this.waveTrimNext) { const ms = this.waveTrimNext; this.waveTrimNext = 0; this.trim(ms); }
    if (this.azathoth && this.cycles.size >= 3) host.trigger('stacked');
  }
  /** A lone replacement target, as Volatile Deck makes. */
  targetAdded(target: MutableFieldEntity): void { if (this.active) { this.betweenWaves = false; this.targetSpawned(target); } }
  private targetSpawned(target: MutableFieldEntity): void {
    if (this.has('held-pressure')) this.rollHold(target);
    if (this.has('tethered-arrows') && !target.fx?.tether) this.tether(target);
  }
  private rollHold(target: MutableFieldEntity): void { if (this.host.rng.next() < .5) this.fx(target).holdMs = 1_000 + (this.azathoth ? 0 : this.host.rng.int(0, 3) * 500); }
  private addSpotlightCopies(): void { const missing = 3 - this.host.targets().length; if (missing > 0) this.host.addCopies(missing); }
  addLayer(target: MutableFieldEntity): void { const fx = this.fx(target); fx.layers = Math.min(this.azathoth ? 1 : 4, (fx.layers ?? 0) + 1); target.bubble = true; this.host.register(target); }
  ambientSpawned(ambient: MutableFieldEntity): void {
    if (this.has('monochro-manic')) this.makeLookalike(ambient);
    if (this.has('ambush-targets') && !ambient.modifierMarker && !ambient.mirrorId && this.host.rng.next() < .2) {
      this.fx(ambient).ambush = this.host.rng.next() < .5 ? 'target' : 'trap';
      ambient.ambientLifetimeMs = Math.min(ambient.ambientLifetimeMs, 4_500);
    }
  }
  private lookalikeOf(target: EmojiEntity): EmojiEntity | undefined {
    const shares = (emoji: EmojiEntity) => Number(emoji.primaryCategories.some(value => target.primaryCategories.includes(value))) + Number(emoji.subCategories.some(value => target.subCategories.includes(value))) + Number(emoji.colorCategories.some(value => target.colorCategories.includes(value)));
    const others = this.host.catalog.filter(emoji => emoji.hexcode !== target.hexcode);
    const close = others.filter(emoji => shares(emoji) === 3);
    return this.pick(close.length ? close : others.filter(emoji => shares(emoji) >= 2));
  }
  private makeLookalike(ambient: MutableFieldEntity): void {
    const target = this.host.targets()[0];
    const emoji = target && this.lookalikeOf(target.emoji);
    if (!emoji || ambient.modifierMarker) return;
    ambient.emoji = emoji; this.fx(ambient).lookalike = true;
  }
  targetCleared(target: MutableFieldEntity | undefined, automatic: boolean): void {
    if (!this.active) return;
    const { host } = this, now = host.now;
    this.waveCleared += 1; this.targetClears += 1; this.cleanRun += 1;
    if (now - this.lastClearAt <= 1_000 && this.waveSize > 1) host.trigger('clears-2-fast');
    this.lastClearAt = now;
    if (!automatic && this.has('cross-cult-ledger')) {
      host.inventory({ kind: 'clear', tag: 'boss-ledger-blight' });
      host.inventory({ kind: 'temp-blight', count: 1, tag: 'boss-ledger-blight', notFrom: 'Lilith' });
    }
    if (!automatic && this.has('tithe-conversion')) host.inventory({ kind: 'strip-blight', count: 1 });
    if (this.targetClears % 3 === 0) host.trigger('clears-3');
    if (this.cleanRun && this.cleanRun % 5 === 0) host.trigger('clean-5');
    if (this.cleanRun && this.cleanRun % 3 === 0) host.trigger('clean-3');
    if (target) this.arrows = this.arrows.filter(arrow => arrow.targetId !== target.id);
    if (host.targets().length) { if (this.waveCleared === 1) host.trigger('partial-clear'); return; }
    this.fullClears += 1; this.betweenWaves = true;
    if (this.fullClears % 10 === 0) host.trigger('clears-10');
    if (this.overdraftClears >= 0 && --this.overdraftClears <= 0) { this.overdraftClears = -1; host.inventory({ kind: 'clear', tag: 'boss-overdraft' }); }
    if (this.has('cohort-quota') && now - this.waveStart <= this.waveMs / 2) this.bonusCopies = Math.min(3, this.bonusCopies + 1);
  }
  /** Returns true when the flipped rules turn this escape into a clear. */
  waveExpired(targets: readonly MutableFieldEntity[]): boolean {
    if (!this.active) return false;
    const { host } = this;
    if (this.has('rule-flip')) { host.addSouls(1); host.outcome('Rules flipped · escape counts as a clear'); return true; }
    this.cleanRun = 0; this.fullClears = 0; this.betweenWaves = true;
    host.inventory({ kind: 'clear', tag: 'boss-ledger-blight' });
    host.trigger('expire');
    host.trigger('miss');
    if (targets.some(target => target.bubble)) host.trigger('bubble-expire');
    if (this.sector && targets.some(target => this.sectorOf(target.x, target.y) === this.sector!.index)) host.trigger('sector-expire');
    return false;
  }
  ambientExpired(ambient: MutableFieldEntity): void {
    if (ambient.fx?.ambush === 'trap') { this.host.addSouls(1); this.host.outcome('Left alone · +1 Soul'); this.host.trigger('ambush-expire'); }
    else if (ambient.fx?.ambush === 'target') { this.host.corrupt(1); this.host.outcome('An ambush got away · +1/3 corruption'); }
  }
  corrupted(): void { this.host.trigger('corruption'); }
  /** Extra whole Hearts owed on top of one just lost. */
  heartLost(): number {
    this.host.trigger('heart');
    this.hurtCarry += this.has('friday') ? 1 : this.has('thursday') ? .5 : 0;
    const extra = Math.floor(this.hurtCarry); this.hurtCarry -= extra;
    return extra;
  }
  /** What a target payout is worth today. */
  payout(amount: number): number {
    if (this.has('monday') || this.has('tuesday') && this.host.rng.next() < .5) return 0;
    this.soulCarry += amount * (this.has('friday') ? 3 : this.has('thursday') ? 1.75 : 1);
    let whole = Math.floor(this.soulCarry + 1e-9); this.soulCarry -= whole;
    if (this.escrowArmed && whole) { this.escrowArmed = false; this.escrow = { amount: whole, at: this.host.now + 5_000 }; whole = 0; }
    return whole;
  }
  /** Monday needs two mistakes per clue. */
  revealsClue(): boolean { this.reveal += 1; return !this.has('monday') || this.reveal % 2 === 0; }
  adjustBoonGrant(count: number): number { if (this.on('audit')) return 0; if (!this.boonGrantDouble) return count; this.boonGrantDouble = false; return count * 2; }

  // ---- numbers the engine reads every frame --------------------------------
  private get growing(): boolean { const age = this.cycleAge.get('collapse-bloom'); return age !== undefined && this.has('collapse-bloom') && age % 4_000 >= 2_000; }
  hitboxSize(entity: MutableFieldEntity, size: number): number {
    const shrink = (this.on('barnacle') ? 3 : 0) + (this.on('snare') ? 3 : 0);
    return Math.max(8, size * (entity.fx?.bloom ?? 1) - shrink);
  }

  // ---- interventions -------------------------------------------------------
  private raiseIllusions(target: MutableFieldEntity): void {
    for (const entity of this.host.ambients().filter(item => item.fx?.illusion)) this.host.removeAmbient(entity);
    target.opacity = .5;
    for (const entity of this.host.addAmbients(3, 2_600, target.emoji)) { this.fx(entity).illusion = true; entity.opacity = .5; }
    this.until.set('illusion', this.host.now + 2_000);
  }
  /** How a down payment is settled once the player has answered. */
  gift(): void { this.host.inventory({ kind: 'temp-boon', count: 1, tag: 'boss-gift' }); this.set('gift', 10_000); }

  fire(id: string, title = '', text = ''): boolean {
    const { host } = this, now = host.now;
    const spread = (kind: 'lie' | 'pick', from: MutableFieldEntity, count: number, distance: number, ms: number) => {
      const turn = host.rng.next() * TAU;
      for (let index = 0; index < count; index += 1) this.arrows.push({ kind, targetId: from.id, until: now + ms, x: clamp(from.x + Math.cos(turn + index * TAU / count) * distance, 16, host.width - 16), y: clamp(from.y + Math.sin(turn + index * TAU / count) * distance, 16, host.height - 16) });
    };
    const plain = () => host.ambients().filter(entity => !entity.modifierMarker);
    const trade = (a?: MutableFieldEntity, b?: MutableFieldEntity) => { if (!a || !b) return; [a.x, b.x] = [b.x, a.x]; [a.y, b.y] = [b.y, a.y]; this.settle(a); this.settle(b); };
    switch (id) {
      case 'fecund-spike': for (const copy of host.addCopies(2)) { this.fx(copy).dropAt = now + 5_000; this.targetSpawned(copy); } this.trim(200); break;
      case 'hazy-loan': host.inventory({ kind: 'temp-boon', count: 1, tag: 'boss-loan' }); host.inventory({ kind: 'temp-blight', count: 1, tag: 'boss-loan' }); this.set('loan', 10_000); break;
      case 'mirror-debt': {
        const faintest = plain().sort((a, b) => (a.opacity ?? 1) - (b.opacity ?? 1))[0], clearest = host.targets().slice().sort((a, b) => (b.opacity ?? 1) - (a.opacity ?? 1))[0];
        if (!faintest || !clearest) break;
        trade(faintest, clearest); const opacity = Math.min(.6, faintest.opacity ?? 1); faintest.opacity = clearest.opacity ?? 1; clearest.opacity = opacity;
        this.set('mirror', 6_000); this.set('scanner-fade', 6_000); break;
      }
      case 'orphan-tax': { const target = host.targets()[0]; host.addAmbients(1, 6_000, target && this.lookalikeOf(target.emoji)); break; }
      case 'severed-thread': this.trim(800); break;
      case 'swarm-dividend': if (host.inventory({ kind: 'strip-blight', count: 1 }) > 0) host.addSouls(15); this.set('scanner-tax', 4_000); break;
      case 'bargain-audit': this.set('audit', 5_000); break;
      case 'copy-cull': { const copy = host.targets()[1]; if (copy) host.demote(copy, 6_000); break; }
      case 'ledger-tax': this.trim(Math.min(1_500, 400 * Math.floor(host.boonCount / 3))); break;
      case 'halia-s-overdraft': host.inventory({ kind: 'temp-blight', count: 1, tag: 'boss-overdraft' }); this.overdraftClears = 5; break;
      case 'current-shear': for (const entity of [...host.targets(), ...host.ambients()]) if (host.rng.next() < .5) { entity.driftX *= -1; entity.driftY *= -1; const fx = this.fx(entity); fx.spin = fx.spin === -1 ? 1 : -1; } break;
      case 'raining-salty-octopus': this.set('blast', 2_200); break;
      case 'pressure-check': { const target = this.pick(host.targets()); if (target) this.addLayer(target); this.trim(300); break; }
      case 'brackish-eddy': {
        const mover = this.pick(plain().filter(entity => !entity.fx?.swirl)); if (!mover) break;
        const hub = [...host.targets(), ...plain()].filter(entity => entity !== mover).sort((a, b) => Math.hypot(a.x - mover.x, a.y - mover.y) - Math.hypot(b.x - mover.x, b.y - mover.y))[0];
        if (hub) this.fx(mover).swirl = { id: hub.id, from: now, until: now + 3_000 }; break;
      }
      case 'shell-barnacle': this.set('barnacle', 5_000); break;
      case 'trench-crunch': this.trim((host.shrinkTimers()[0]?.remainingMs ?? 0) * .35); break;
      case 'kelp-curtain': this.set('kelp', 9_000); break;
      case 'brine-snag': break; // The click that touched the coral already burst it.
      case 'harpoon': for (const target of host.targets()) this.addLayer(target); host.snapTethers(); this.set('harpoon', 900); break;
      case 'abyssal-backwash': { const target = host.targets().find(item => item.id === this.lastPopped); if (target) { this.addLayer(target); this.fx(target).burnUntil = now + 300; } break; }
      case 'bus-lock': this.set('scanner-delay', 5_000); break;
      case 'laser-trace': this.traceAxis = host.rng.next() < .5 ? 'H' : 'V'; this.set('trace', 500); break;
      case 'baud-drop': this.set('baud', 4_000); this.scrambleBadge(4_000); break;
      case 'parity-check': this.set('parity', 3_000); this.scrambleBadge(3_000); break;
      case 'clock-drift': this.driftSign = host.rng.next() < .5 ? 1 : -1; this.set('clock-drift', 5_000); break;
      case 'kernel-fault': this.trim(600); break;
      case 'dma-drift': for (const target of host.targets()) {
        const cx = host.width / 2, cy = host.height / 2, split = this.has('pin-cycle') || this.phaseOf('ToT') > 0;
        const horizontal = split ? Math.abs(target.x - cx) < Math.abs(target.y - cy) : Math.min(target.x, host.width - target.x) < Math.min(target.y, host.height - target.y);
        const sign = split ? 1 : -1;
        this.fx(target).glide = { vx: horizontal ? Math.sign(cx - target.x) * 45 * sign : 0, vy: horizontal ? 0 : Math.sign(cy - target.y) * 45 * sign, until: now + 1_400 };
      } break;
      case 'watchdog-trip': host.pin(1_500); break;
      case 'swipe-interrupt': this.trim(400); break;
      case 'seekout': for (const entity of host.rng.shuffle(plain()).slice(0, 3)) spread('lie', entity, 1, 80, 3_500); break;
      case 'pickout': { const target = host.targets().find(item => item.id === this.pickedId); if (target) spread('pick', target, 3, Math.max(58, target.size * 1.5), 5_000); break; }
      case 'all-illusion': { const target = host.targets()[0]; if (target) this.raiseIllusions(target); break; }
      case 'stage-slip': this.trim(400); host.rerollClue(); break;
      case 'curtain-call': if (host.rng.next() < .5) trade(host.targets()[0], this.pick(plain())); else { const [a, b] = host.rng.shuffle(plain()); trade(a, b); } host.addAmbients(1, 5_000); break;
      case 'drag-snap': this.trim(300); this.set('drift-spike', 1_500); break;
      case 'bloom-snare': this.set('snare', 4_000); break;
      case 'false-choir': for (const entity of host.addAmbients(1, 4_000)) this.fx(entity).flicker = true; break;
      case 'mask-tear': this.set('scanner-blank', 1_200); this.set('scanner-fade', 4_000); break;
      case 'encore-lock': this.driftNext = true; break;
      case 'sign-surge': break; // Paid by the board, which knows the sign.
      case 'drain-tax': this.trim(500); break;
      case 'forge-spark': host.board('flip-one-sign'); this.waveTrimNext += 250; break;
      case 'charter-shift': this.charter = host.rng.next() < .5 ? 'pinball' : 'pool'; this.set('charter', 6_000); this.trim(300); break;
      case 'rivet-slip': this.set('rivet', 4_000); break;
      case 'socket-jam': host.addAmbients(1, 5_000); break;
      case 'pocket-shuffle': host.board('move-pocket'); this.trim(300); break;
      case 'arc-weld': this.set('weld', 4_000); this.trim(300); break;
      case 'quota-audit': this.set('quota', 4_000); this.trim(250); break;
      case 'meltdown-trim': this.waveTrimNext += 400; break;
      case 'just-a-little-off-the-top': if (host.souls >= 10 && !this.drain) this.drain = { clicks: 3, nextAt: now + 1_500, step: 1, left: Math.ceil(host.souls * .4) }; break;
      case 'pawned-clue': this.scrambleBadge(5_000); this.trim(250); break;
      case 'ledger-audit': this.escrowArmed = true; this.trim(250); break;
      case 'static-bargain': this.set('scanner-flicker', 4_000); this.trim(300); break;
      case 'debt-ripple': this.trim(350); break;
      case 'wild-reroll': this.trim(500); break;
      case 'facet-veil': this.scrambleBadge(5_000); this.set('parity', 5_000); this.trim(350); break;
      case 'covenant-break': this.waveTrimNext += 700; break;
      case 'cohort-bleed': this.trim(350); break;
      case 'mirror-slip': this.set('scanner-flicker', 4_000); break;
      case 'court-debt': host.addAmbients(1, 5_000); break;
      case 'stack-overload': this.trim(300); break;
      case 'ransom-echo': this.set('scanner-blank', 1_000); break;
      case 'fracture-lock': this.set('fracture', 3_000); if (this.on('drift-spike')) this.set('drift-spike', this.left('drift-spike') + 3_000); break;
      case 'viewport-whiplash': this.flippedView = true; this.set('whiplash', 4_000); break;
      case 'entropy-tax': this.trim(400); break;
      case 'pair-swap': case 'trio-shift': case 'apogee-mesh': case 'cross-pool-volley': case 'twin-barrage': case 'hyper-volley': break;
      default: return false;
    }
    if (title) this.noticeValue = { title, text, until: now + 2_600 };
    return true;
  }
  private scrambleBadge(ms: number): void {
    this.badge = this.pick(['MAIN', 'SUB', 'COLOR'] as const)!;
    this.set('badge', ms);
    const target = this.host.targets()[0];
    this.swap = (target && this.lookalikeOf(target.emoji)) ?? null;
  }
  flipViewport(): void { if (!this.on('whiplash')) this.flippedView = !this.flippedView; }

  /** What the side games need to know, cheap enough to ask for on every step. */
  boards(): BossView['boards'] {
    const quota = this.on('quota') ? 1.25 : 1, charter = this.on('charter') ? this.charter : null;
    return {
      signFlip: this.has('circle-hex-agon'), charmsOff: this.has('circle-hex-again'), ruleFlip: this.has('rule-flip'), ruleShift: this.has('rule-shift'),
      half: this.on('rivet'), jitter: this.on('weld'),
      pinballDrain: quota * (charter === 'pinball' ? 1.5 : 1), poolDrain: quota * (charter === 'pool' ? 1.5 : 1),
    };
  }

  // ---- view ----------------------------------------------------------------
  get flipped(): boolean { return this.flippedView; }
  view(): BossView | undefined {
    if (!this.active && !this.noticeValue && !this.drain && !this.flippedView && !this.until.size) return undefined;
    const { host } = this, now = host.now;
    const strobe = this.has('scan-strobe') ? Math.floor((this.cycleAge.get('scan-strobe') ?? 0) / MORSE_UNIT_MS) % MORSE_HELLO_WORLD.length : -1;
    // During the strobe, about one letter in six shows somebody else.
    const strobeSwap = strobe >= 0 && Math.floor(strobe / 12) % 6 === 4 ? host.catalog[(Math.floor(now / 800) * 7) % host.catalog.length] ?? null : null;
    const disagree = this.on('parity') && Math.floor(now / 500) % 2 === 1;
    const kelp = this.left('kelp');
    return {
      cycles: [...this.cycles], notice: this.noticeValue ? { title: this.noticeValue.title, text: this.noticeValue.text } : null,
      flipped: this.flippedView, sun: this.sunLine,
      coral: this.coral.map(line => ({ ...line, telegraphing: now < line.warnUntil, fall: line.squid ? clamp(1 - (line.warnUntil - now) / 800, 0, 1) : 1 })),
      coralWave: this.phaseOf('CoC') === 2 && this.homecoming ? now : null,
      arrows: [
        ...this.arrows.flatMap(arrow => { const at = host.targets().concat(host.ambients()).find(entity => entity.id === arrow.targetId); return at ? [{ x: arrow.x, y: arrow.y, tx: at.x, ty: at.y, kind: arrow.kind }] : []; }),
        ...host.targets().flatMap(target => target.fx?.tether ? [{ x: target.fx.tether.x, y: target.fx.tether.y, tx: target.x, ty: target.y, kind: 'tether' as const }] : []),
      ],
      sector: this.sector ? { index: this.sector.index, progress: this.sector.progress } : null,
      kelp: kelp > 4_000 ? 1 : kelp / 4_000,
      trace: this.on('trace') ? { axis: this.traceAxis, telegraphing: true } : this.on('trace-flash') ? { axis: this.traceAxis, telegraphing: false } : null,
      harpoon: this.on('harpoon') ? 1 - this.left('harpoon') / 900 : null,
      blast: this.on('blast') ? 1 - this.left('blast') / 2_200 : null,
      monochrome: this.phaseOf('ToT') > 0,
      scanner: {
        blank: this.on('scanner-blank') || strobe >= 0 && !MORSE_HELLO_WORLD[strobe]!,
        fade: this.on('scanner-fade') ? .4 : 1,
        flicker: this.on('scanner-flicker') && Math.floor(now / 260) % 3 === 0,
        masked: this.on('badge') ? [this.badge] : [],
        swap: strobeSwap ?? (this.on('badge') && Math.floor(now / 700) % 2 === 1 || disagree ? this.swap : null),
      },
      soulDrainClicks: this.drain?.clicks ?? 0,
      boards: this.boards(),
      suspended: this.suspended,
    };
  }
}
