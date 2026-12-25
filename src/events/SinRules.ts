/** What Draevilth's sins do inside a round. Shops, the pinball table and the boss clock keep their own parts. */
import type { MutableFieldEntity } from '../core/RoundEngine';
import type { SinKey } from './SinCatalog';

/** What the last round, or the shop before this one, left for this round. */
export interface SinCarry { readonly ambient?: number; readonly corrupt?: number }
export interface SinOptions { readonly active: readonly SinKey[]; readonly carry?: SinCarry; readonly onTempBlight?: () => void }
export interface SinHost {
  readonly now: number; readonly width: number; readonly height: number; readonly souls: number; readonly bossPhase: number | undefined;
  /** How long after a wave appears its scanner flash ends. */ readonly flashMs: number;
  readonly split: boolean; readonly mouse: { readonly x: number; readonly y: number } | null;
  targets(): MutableFieldEntity[]; pair(): readonly [MutableFieldEntity, MutableFieldEntity] | null; ambients(): MutableFieldEntity[]; /** The OddOut group on the field now, without the odd one. */ group(): MutableFieldEntity[];
  place(entity: MutableFieldEntity, x: number, y: number): void; remove(entity: MutableFieldEntity): void; trim(ms: number): void; say(text: string): void; random(): number;
  /** Corrupts a third, unless that would take a Heart. */ taint(): void; lockCursor(ms: number): void; clampHearts(): void;
  /** Adds an ordinary background emoji and answers with it. */ stranger(like?: 'TAGS' | 'COLOR'): MutableFieldEntity | undefined;
}
export interface SinView {
  /** How many of the scanner's tags are showing yet. */ readonly tags: 1 | 2 | 3; readonly dim: boolean; readonly noHints: boolean; readonly jerky: boolean; readonly flash: boolean; readonly crowd: boolean;
  readonly smudge?: { readonly x: number; readonly y: number }; readonly links: readonly { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }[];
}
const PULL_MS = 800, CROWN_KEY = 'firstborn', PHANTOM = 'phantom';
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export class SinRules {
  private readonly on: ReadonlySet<SinKey>;
  private waves = 0; private clears = 0; private spawnedAt = 0; private pairUp = false; private shorten = 0;
  private readonly tapped = new Set<string>(); private readonly sealed = new Map<string, number>(); private readonly hovered = new Map<string, number>();
  private pull: { id: string; x: number; y: number; tx: number; ty: number; from: number } | null = null;
  private nextBadgeAt = 4_000; private blankUntil = 0; private smudge: { x: number; y: number; until: number } | null = null; private flashUntil = 0; private auditAt = -1e9; private swapAt = 0; private nearLine = false; private dim = false; private phaseThree = false; private tide = false;

  constructor(private readonly options: SinOptions, private readonly host: SinHost) { this.on = new Set(options.active); }
  has(key: SinKey): boolean { return this.on.has(key); }

  /* Fixed for the round. */
  targetMs(ms: number): number { const shorter = this.has('LILITH7') ? ms * .9 : ms; return this.has('HOMECOMING1') ? Math.max(Math.min(4_000, shorter), shorter - 500) : shorter; }
  graceMs(ms: number): number { return this.has('LILITH4') || this.has('HOMECOMING4') ? ms / 2 : ms; }
  get targetScale(): number { return this.has('CTHULHU7') ? .9 : 1; }
  get ambient(): number { return this.options.carry?.ambient ?? 0; }
  get startingCorruption(): number { return Math.min(2, this.options.carry?.corrupt ?? 0); }
  get flashDelayMs(): number { return this.has('TECH4') ? 300 : 0; }
  get eventHearts(): boolean { return !this.has('LILITH7'); }
  get endPay(): boolean { return !this.has('TECH7'); }
  get maximumHearts(): number { return this.has('HOMECOMING7') && this.host.bossPhase === 3 ? -1 : 0; }

  waveSpawned(): void {
    const { host } = this, targets = host.targets(), lead = targets[0];
    this.waves += 1; this.spawnedAt = host.now; this.tapped.clear(); this.sealed.clear(); this.pull = null;
    if (!lead) return;
    const pair = host.pair();
    this.pairUp = !!pair;
    if (pair && this.has('LILITH1')) (host.random() < .5 ? pair[0] : pair[1]).sin = CROWN_KEY;
    if (pair && this.has('LILITH4')) pair[1].telegraphUntilMs = Math.max(pair[1].telegraphUntilMs ?? 0, host.now + 600);
    if (this.has('LILITH2') && this.waves % 3 === 0) { const twin = host.stranger('TAGS'); if (twin) { twin.sin = PHANTOM; twin.opacity = .62; } }
    this.tide = this.has('CTHULHU2');
    if (this.has('CTHULHU5') && host.souls > 25) { const other = host.stranger(); if (other) other.falseBubble = true; }
    if (this.has('TECH6') && this.nearLine && host.split) for (const target of targets) {
      const middle = host.width / 2, away = target.x - middle, room = target.size;
      if (Math.abs(away) < host.width / 3) host.place(target, middle + Math.sign(away || 1) * Math.max(room, Math.abs(away) * .5), target.y);
    }
    this.nearLine = false;
    if (this.shorten) { host.trim(this.shorten); this.shorten = 0; }
    const group = host.group();
    if (group.length) {
      if (this.has('HASTUR1')) { this.trade(lead, this.middleOf(group)); this.swapAt = host.now + 1_200; }
      if (this.has('HASTUR2')) host.stranger('COLOR');
    }
  }
  /** Whoever shares the target's quadrant, or the two nearest if nobody does. */
  private neighbours(target: MutableFieldEntity): MutableFieldEntity[] {
    const { host } = this, side = (value: number, size: number) => value < size / 2;
    const near = host.ambients().filter(other => !other.modifierMarker && !other.sin).sort((a, b) => dist(a, target) - dist(b, target));
    const same = near.filter(other => side(other.x, host.width) === side(target.x, host.width) && side(other.y, host.height) === side(target.y, host.height));
    return same.length ? same : near.slice(0, 2);
  }
  private middleOf(group: readonly MutableFieldEntity[]): MutableFieldEntity {
    const centre = { x: group.reduce((sum, item) => sum + item.x, 0) / group.length, y: group.reduce((sum, item) => sum + item.y, 0) / group.length };
    return [...group].sort((a, b) => dist(a, centre) - dist(b, centre))[0]!;
  }
  private trade(a: MutableFieldEntity, b: MutableFieldEntity): void { const { x, y } = a; this.host.place(a, b.x, b.y); this.host.place(b, x, y); }

  /** A click on a target that this wave does not allow yet. True when the click is spent. */
  refuses(target: MutableFieldEntity, automatic: boolean): boolean {
    const { host } = this;
    if ((this.sealed.get(target.id) ?? 0) > host.now) return true;
    if (this.has('LILITH1') && target.sin !== CROWN_KEY && host.targets().some(other => other.sin === CROWN_KEY) && host.pair()?.includes(target)) {
      if (!automatic) { host.trim(500); host.say('The Firstborn goes first · -0.5s'); }
      return true;
    }
    if (this.has('CTHULHU1') && target.bubble && !this.tapped.has(target.id)) { this.tapped.add(target.id); host.say('The crowned shell holds · once more'); return true; }
    return false;
  }
  /** A hit landed and the target is still there. */
  bubbleHit(target: MutableFieldEntity): void { if (this.has('CTHULHU4')) this.sealed.set(target.id, this.host.now + 350); }
  /** A click on something that is not a target. True when it costs nothing more. */
  clickAmbient(entity: MutableFieldEntity): boolean {
    const { host } = this;
    if (entity.falseBubble) { entity.falseBubble = false; host.say('A false bubble'); return true; }
    if (entity.sin === PHANTOM) { host.remove(entity); this.options.onTempBlight?.(); host.say('A second shadow · a Blight until the round ends'); return true; }
    return false;
  }
  clicked(x: number): void { if (this.has('TECH6')) this.nearLine = Math.abs(x - this.host.width / 2) <= 120; }

  get readsCursor(): boolean { return (['LILITH6', 'CTHULHU2', 'CTHULHU5', 'HASTUR6'] as const).some(id => this.has(id)); }
  /** True while a clear may still pay what Boons and Omens add. */
  get bonusPay(): boolean { return !(this.has('LILITH7') && this.clears < 3) && !(this.has('TECH1') && this.host.now - this.spawnedAt > this.host.flashMs + 1_000); }
  get noSouls(): boolean { return this.has('LILITH7') && this.clears < 3; }
  cleared(target: MutableFieldEntity | undefined): void {
    const { host } = this, left = host.targets();
    this.clears += 1;
    if (target && this.has('LILITH6') && this.pairUp && host.mouse && left.length === 1) this.pull = { id: left[0]!.id, x: left[0]!.x, y: left[0]!.y, tx: host.mouse.x, ty: host.mouse.y, from: host.now };
  }
  /** The wave got away. */
  expired(count: number): void {
    const { host } = this;
    if (this.has('LILITH3') && this.pairUp && count > 0) host.taint();
    if (this.has('TECH3')) { host.lockCursor(750); this.shorten = 400; }
  }
  wrongClick(): void {
    const { host } = this;
    if (this.has('CTHULHU3')) { host.trim(500); this.flashUntil = host.now + 300; }
    if (this.has('HASTUR3')) { this.blankUntil = host.now + 1_500; const group = host.group(); if (group.length) { const middle = this.middleOf(group); this.smudge = { x: middle.x, y: middle.y, until: host.now + 1_500 }; } }
  }
  /** Auditor's Cut: a second third, now and then. */
  audits(): boolean { if (!this.has('NYARLATHOTEP3') || this.host.now - this.auditAt < 10_000) return false; this.auditAt = this.host.now; return true; }
  get hidesReveal(): boolean { return this.has('NYARLATHOTEP3'); }
  heartLost(): void { if (this.has('CTHULHU7')) this.dim = true; }

  tick(deltaMs: number): void {
    const { host } = this, step = deltaMs / 1_000;
    if (this.pull) {
      const twin = host.targets().find(target => target.id === this.pull!.id), t = Math.min(1, (host.now - this.pull.from) / PULL_MS), ease = t * t * (3 - 2 * t);
      if (!twin) this.pull = null;
      else {
        host.place(twin, this.pull.x + (this.pull.tx - this.pull.x) * ease, this.pull.y + (this.pull.ty - this.pull.y) * ease);
        if (t >= 1) { this.pull = null; const bumped = host.ambients().find(other => !other.modifierMarker && dist(other, twin) < (other.size + twin.size) / 2); if (bumped) this.trade(twin, bumped); }
      }
    }
    if (this.swapAt && host.now >= this.swapAt) { this.swapAt = 0; const lead = host.targets()[0], group = host.group(); if (lead && group.length) this.trade(lead, group[Math.floor(host.random() * group.length)]!); }
    if (this.has('TECH2') && host.split && host.now >= this.nextBadgeAt) {
      this.nextBadgeAt = host.now + 4_000;
      const lead = host.targets()[0], others = lead ? host.ambients().filter(other => !other.modifierMarker && (other.x < host.width / 2) !== (lead.x < host.width / 2)) : [];
      if (others.length) others[Math.floor(host.random() * others.length)]!.badgeUntilMs = host.now + 600;
    }
    // A tick late, so the first wave of a round finds its neighbours.
    if (this.tide) { this.tide = false; const lead = host.targets()[0]; if (lead) for (const other of this.neighbours(lead).slice(0, 4)) other.falseBubble = true; }
    if (this.has('CTHULHU2') || this.has('CTHULHU5')) for (const other of host.ambients()) {
      if (!other.falseBubble || !host.mouse || dist(other, host.mouse) > other.size * .72) { this.hovered.delete(other.id); continue; }
      const since = this.hovered.get(other.id) ?? host.now; this.hovered.set(other.id, since);
      if (host.now - since >= 300) { other.falseBubble = false; this.hovered.delete(other.id); }
    }
    if (this.has('HASTUR6') && host.mouse) for (const other of host.group()) { const gap = dist(other, host.mouse); if (gap > 90) host.place(other, other.x + (host.mouse.x - other.x) / gap * 18 * step, other.y + (host.mouse.y - other.y) / gap * 18 * step); }
    if (this.undertow) for (const entity of this.tied()) { const middle = { x: host.width / 2, y: host.height / 2 }, gap = dist(entity, middle); if (gap > 40) host.place(entity, entity.x + (middle.x - entity.x) / gap * 14 * step, entity.y + (middle.y - entity.y) / gap * 14 * step); }
    if (!this.phaseThree && this.maximumHearts) { this.phaseThree = true; host.clampHearts(); }
  }
  private get undertow(): boolean { return this.has('CTHULHU6') && this.host.bossPhase === 2; }
  /** The target and its two nearest neighbours. */
  private tied(): MutableFieldEntity[] {
    const lead = this.host.targets()[0];
    if (!lead) return [];
    return [lead, ...[...this.host.targets().slice(1), ...this.host.ambients().filter(other => !other.modifierMarker)].sort((a, b) => dist(a, lead) - dist(b, lead)).slice(0, 2)];
  }
  get clueHidden(): boolean { const { now } = this.host; return now < this.blankUntil || this.has('TECH7') && now >= 9_000 && now % 10_000 >= 9_000; }
  dark(entity: MutableFieldEntity): boolean { return this.has('CTHULHU7') && entity.role === 'TARGET' && this.host.now - this.spawnedAt < 1_500; }
  view(): SinView {
    const { host } = this, tied = this.undertow ? this.tied() : [];
    return {
      tags: this.has('HASTUR4') ? Math.min(3, 1 + Math.floor((host.now - this.spawnedAt) / 250)) as 1 | 2 | 3 : 3, dim: this.dim, noHints: this.has('HASTUR7'), jerky: this.has('TECH4'), flash: host.now < this.flashUntil, crowd: this.has('HOMECOMING6') && (host.bossPhase ?? 1) >= 2,
      smudge: this.smudge && host.now < this.smudge.until ? { x: this.smudge.x, y: this.smudge.y } : undefined,
      links: tied.slice(1).map(other => ({ x1: tied[0]!.x, y1: tied[0]!.y, x2: other.x, y2: other.y })),
    };
  }
}
