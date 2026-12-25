/** What events and omens do inside a round. The engine calls in at each moment, and reads back what to show. */
import type { MutableFieldEntity } from '../core/RoundEngine';
import type { Clue, RoundPerks } from './perks';

export interface EventRulesOptions {
  readonly perks: RoundPerks; readonly omens: readonly number[]; readonly guard?: Clue;
  /** Lends a random Boon until the next one, or takes it back. */ readonly onSwarm?: () => void;
  readonly onTempBlight?: () => void;
  /** Something owed to the round after this one. */ readonly onCarry?: (perks: RoundPerks) => void;
  readonly pinballEarned?: () => number; readonly onClear?: () => void;
}
export interface EventHost {
  readonly now: number; readonly round: number; readonly width: number; readonly height: number; readonly blights: number; readonly hurt: boolean;
  targets(): MutableFieldEntity[]; prime(id: string): void; addSouls(n: number): void; spend(n: number): void; heal(): void; corrupt(thirds: number): void; reveal(): void;
  extend(ms: number): void; trim(ms: number): void; sweepDecoys(): void; steal(): void; say(text: string): void;
}
export interface EventView { readonly meter?: number; readonly rival?: { x: number; y: number; score: number; mine: number; awake: boolean }; readonly half?: 'LEFT' | 'RIGHT'; readonly mainClue: boolean; readonly guard?: Clue; readonly afterimage: boolean }
const METER_MS = 14_000, METER_REFILL = .35, RIVAL_PACE = 110, RIVAL_DELAY_MS = 1_000;

export class EventRules {
  private readonly perks: RoundPerks; private readonly omens: ReadonlySet<number>;
  private clears = 0; private waves = 0; private groups = 0; private streak = 0; private cleanClicks = 0; private spawnedAt = 0; private waveFirstClear = -1; private waveSize = 0;
  private edgePaid = 0; private pairPaid = 0; private fadeUntil = 0; private ignoreUntil = 0; private clueAt = 0; private nextDesyncAt = 10_000; private desync = false; private nextPrimed = false; private nextLonger = false; private shorter = false;
  private used = new Set<string>(); private freeWrong: number; private lastHeartAt = -1e9; private meter = 1; private emptied = false;
  private rival = { x: 0, y: 0, score: 0, mine: 0 }; private halfUntil = 0; private half: 'LEFT' | 'RIGHT' = 'LEFT'; private readonly popped = new Set<string>(); private shownUntil = 0;

  constructor(private readonly options: EventRulesOptions, private readonly host: EventHost) { this.perks = options.perks; this.omens = new Set(options.omens); this.freeWrong = this.perks.freeWrong ?? 0; }
  private once(key: string): boolean { if (this.used.has(key)) return false; this.used.add(key); return true; }

  /* Fixed for the round. */
  get targetMs(): number { return this.perks.targetMs ?? 0; }
  get hearts(): number { return this.perks.hearts ?? 0; }
  get whiteHearts(): number { return this.perks.white ?? 0; }
  get startingCorruption(): number { return Math.min(2, this.perks.corrupt ?? 0); }
  get ambient(): number { return this.perks.ambient ?? 0; }
  get flashMs(): number { return this.perks.flashMs ?? 0; }
  get bossClueMs(): number { return this.omens.has(40) ? 350 : 0; }
  /** Apogee Resonance: extra Hearts never follow the first. */
  get oneHeartOnly(): boolean { return this.omens.has(65); }

  start(): void { this.rival.x = this.host.width / 2; this.rival.y = this.host.height; }

  /* Groups, in Hastur's rounds. */
  groupTrim(): number { const n = (this.perks.trim ?? 0) + (this.shorter ? 2 : 0); this.shorter = false; return n; }
  dropsDecoy(): boolean { this.groups += 1; return !!this.perks.noDecoy && this.groups % 4 === 0; }
  get shownMembers(): number { return this.perks.member ?? 0; }

  waveSpawned(oddOut: boolean): void {
    const { host } = this, targets = host.targets(), lead = targets[0];
    this.waves += 1; this.spawnedAt = host.now; this.waveFirstClear = -1; this.waveSize = targets.length; this.popped.clear(); this.desync = false;
    if (!lead) return;
    if (this.nextPrimed || this.perks.third && this.waves % 3 === 0) for (const target of targets) host.prime(target.id);
    this.nextPrimed = false;
    if (this.waves <= (this.perks.glow ?? 0)) for (const target of targets) target.highlightUntilMs = host.now + 1_000;
    if (this.perks.halfGlow) { this.half = lead.x < host.width / 2 ? 'LEFT' : 'RIGHT'; this.halfUntil = host.now + 1_200; }
    if (this.omens.has(24) && host.now >= this.nextDesyncAt) { this.nextDesyncAt = host.now + 10_000; this.desync = true; this.clueAt = host.now + 1_000; }
    if (this.omens.has(40) && oddOut && this.waves % 5 === 0) lead.wobbleUntilMs = host.now + 1_000;
    if (this.nextLonger) { this.nextLonger = false; host.extend(500); }
  }
  get clueHidden(): boolean { return this.desync && this.host.now < this.clueAt; }
  /** Low-Tide Bargain: the first click on each target counts twice. */
  extraPops(id: string): number { if (!this.perks.extraPop || this.popped.has(id)) return 0; this.popped.add(id); return 1; }
  bubblePopped(): void { if (!this.perks.popGlow) return; const targets = this.host.targets(), target = targets[targets.length - 1]; if (target) target.highlightUntilMs = this.host.now + 1_000; }

  /** A target was cleared. `waveOver` when it was the last one standing. */
  cleared(target: MutableFieldEntity | undefined, waveOver: boolean): void {
    const { host } = this, took = host.now - this.spawnedAt;
    let pay = 0;
    this.clears += 1; this.streak += 1; this.cleanClicks += 1; this.rival.mine += 1; this.options.onClear?.();
    if (this.perks.clearSouls) pay += 1;
    if (this.perks.secondSouls && this.clears % 2 === 0) pay += 1;
    if (this.omens.has(55) && host.round % 2 === 1 && this.clears <= 10) pay += 1;
    if (this.omens.has(15) && target && this.edgePaid < 5 && Math.min(target.x / host.width, 1 - target.x / host.width, target.y / host.height, 1 - target.y / host.height) < .15) { this.edgePaid += 1; pay += 1; }
    if (this.omens.has(5) && this.waveSize > 1) { if (this.waveFirstClear < 0) this.waveFirstClear = host.now; else if (host.now - this.waveFirstClear <= 1_000 && this.pairPaid < 8) { this.pairPaid += 1; pay += 1; } }
    if (this.omens.has(9) && this.clears % 8 === 0) pay += Math.min(3, host.blights);
    if (this.omens.has(25) && this.cleanClicks % 10 === 0) pay += 3;
    if (this.clueHidden) { pay += 5; this.desync = false; }
    if (pay) host.addSouls(pay);
    if (this.omens.has(10) && this.clears % 10 === 0) this.options.onSwarm?.();
    if (this.omens.has(14)) this.fadeUntil = host.now + 700;
    if (this.omens.has(19) && this.streak >= 10 && host.hurt && this.once('undertow')) host.heal();
    if (this.omens.has(20) && this.clears % 8 === 0) this.nextPrimed = true;
    if (this.omens.has(39)) this.ignoreUntil = host.now + 500;
    if (this.perks.meter) this.meter = Math.min(1, this.meter + METER_REFILL);
    if (waveOver && this.omens.has(30) && took <= 2_000) this.nextLonger = true;
    if (waveOver && this.omens.has(34) && took <= 3_000) this.shorter = true;
  }
  /** Suture Ledger: one copy settles the wave. */
  get waveSettled(): boolean { return this.waves <= (this.perks.oneCopy ?? 0); }

  /** A wrong click. True when something here takes the blame. */
  forgivesClick(): boolean {
    const { host } = this;
    if (host.now < this.ignoreUntil) { host.say('Afterimage · that click did not count'); return true; }
    if (this.omens.has(35) && this.once('stage')) { host.sweepDecoys(); host.say('The stage tips · every decoy slides off'); return true; }
    if (this.freeWrong > 0) { this.freeWrong -= 1; host.say('Conduit Pact · no harm done'); return true; }
    if (this.perks.wrongSecond && this.once('bus')) { host.trim(1_000); host.say('-1s · the bus took the blame'); return true; }
    if (this.omens.has(54) && this.once('dice')) { host.reveal(); host.say('Loaded Dice · a clue, and no corruption'); return true; }
    this.streak = 0; this.cleanClicks = 0;
    return false;
  }
  get revealsTwice(): boolean { return !!this.perks.reveal2; }
  /** A target got away. True when it costs no Heart. */
  forgivesEscape(): boolean {
    this.streak = 0;
    if (this.perks.broker && this.once('broker')) this.host.spend(this.perks.broker);
    if (this.omens.has(4) && this.once('spore')) { this.options.onTempBlight?.(); this.host.say('Spore Tithe · a Blight until the round ends, and no Heart lost'); return true; }
    return false;
  }
  /** Market Hedge: the next Heart waits its turn. */
  blocksHeartLoss(): boolean { if (!this.perks.guard) return false; if (this.host.now - this.lastHeartAt < 3_000) { this.host.say('Market Hedge · that one bounced'); return true; } this.lastHeartAt = this.host.now; return false; }

  tick(deltaMs: number): void {
    const { host } = this;
    if (this.perks.meter) { this.meter -= deltaMs / METER_MS; if (this.meter <= 0) { this.meter = 1; this.emptied = true; host.say('The meter ran dry · +1/3 corruption'); host.corrupt(1); } }
    if (this.perks.rival) {
      const target = host.targets()[0];
      if (target && host.now - this.spawnedAt >= RIVAL_DELAY_MS) {
        const dx = target.x - this.rival.x, dy = target.y - this.rival.y, gap = Math.hypot(dx, dy), step = RIVAL_PACE * deltaMs / 1_000;
        if (gap <= Math.max(step, target.size * .4)) { this.rival.score += 1; host.say('The rival got there first'); host.steal(); }
        else { this.rival.x += dx / gap * step; this.rival.y += dy / gap * step; }
      }
    }
  }
  /** The round was survived: settle what was wagered. */
  finish(): void {
    const { host } = this;
    if (this.perks.meter && !this.emptied) host.addSouls(20);
    const wager = (won: boolean) => { if (won) host.addSouls(25); else this.options.onCarry?.({ corrupt: 1 }); };
    if (this.perks.rival) wager(this.rival.mine > this.rival.score);
    if (this.perks.pinWager) wager((this.options.pinballEarned?.() ?? 0) >= 4_000);
  }
  get ambientOpacity(): number { return this.host.now < this.fadeUntil ? .5 : 1; }
  /** Strobe Residual keeps the clue up faintly just after it goes. */
  view(visible: boolean): EventView {
    if (visible) this.shownUntil = this.host.now + 400;
    return { meter: this.perks.meter ? Math.max(0, this.meter) : undefined, rival: this.perks.rival ? { ...this.rival, awake: this.host.now - this.spawnedAt >= RIVAL_DELAY_MS } : undefined, half: this.host.now < this.halfUntil ? this.half : undefined,
      mainClue: !!this.perks.mainClue, guard: this.options.guard, afterimage: !visible && this.omens.has(29) && this.host.now < this.shownUntil && !this.clueHidden };
  }
}
