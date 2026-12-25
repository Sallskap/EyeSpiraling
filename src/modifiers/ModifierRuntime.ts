import type { IModifierDefinition } from './ModifierHooks';
import { applyModifierDelta } from './ModifierCatalog';
import { SYNERGY_CATALOG, synergyGroupStack, type ModifierSynergy } from './SynergyCatalog';

export interface ModifierLoadoutEntry { readonly modifier: IModifierDefinition; readonly stacks?: number; }
export interface ActiveModeComposition {
  readonly std: boolean;
  readonly oddOut: boolean;
  readonly eyeSpy: boolean;
  readonly activeCount: number;
  readonly composed: boolean;
  readonly spatialLayer: 'StD' | null;
  readonly targetLayer: 'OddOut' | null;
  readonly scannerLayer: 'EyeSpy' | null;
  readonly clickDamageToCorruption: boolean;
}
/** One precedence resolution shared by gameplay and presentation. */
export function resolveActiveModeComposition(std: boolean, oddOut: boolean, eyeSpy: boolean, eyeSpyStandaloneCorruption = false): ActiveModeComposition {
  const activeCount = Number(std) + Number(oddOut) + Number(eyeSpy);
  const composed = activeCount >= 2;
  return { std, oddOut, eyeSpy, activeCount, composed,
    spatialLayer: std ? 'StD' : null, targetLayer: oddOut ? 'OddOut' : null,
    scannerLayer: eyeSpy ? 'EyeSpy' : null, clickDamageToCorruption: eyeSpy && (composed || eyeSpyStandaloneCorruption) };
}
/** Canonical composition query for the engine, field, scanner, and application HUD. */
export function modeCompositionHas(composition: ActiveModeComposition | undefined, layer: 'StD'|'OddOut'|'EyeSpy'): boolean {
  if (!composition || composition.activeCount < 2) return false;
  return layer === 'StD' ? composition.spatialLayer === 'StD' : layer === 'OddOut' ? composition.targetLayer === 'OddOut' : composition.scannerLayer === 'EyeSpy';
}
export interface YarnballSnapshot { readonly x: number; readonly y: number; readonly anchors: readonly { readonly x: number; readonly y: number }[]; }

export class NyaRnballRuntime {
  private x = 0; private y = 0; private vx = 145; private vy = 105;
  private readonly anchors: { x: number; y: number }[] = [];
  private initialized = false;
  reset(width: number, height: number): void { this.x = width / 2; this.y = height / 2; this.anchors.splice(0); this.initialized = true; }
  snapshot(): YarnballSnapshot { return { x: this.x, y: this.y, anchors: this.anchors.map(anchor => ({ ...anchor })) }; }
  tick(deltaMs: number, width: number, height: number, stacks: number, bounceVelocityPercent = 15, targets: readonly { id: string; x: number; y: number; size: number }[] = []): { id: string } | null {
    if (stacks <= 0 || deltaMs <= 0 || width <= 0 || height <= 0) return null;
    if (!this.initialized) this.reset(width, height);
    const speed = 1 + Math.min(3, stacks) * bounceVelocityPercent / 100;
    this.x += this.vx * speed * deltaMs / 1000;
    this.y += this.vy * speed * deltaMs / 1000;
    if (this.x < 12 || this.x > width - 12) {
      this.x = clamp(this.x, 12, width - 12); this.vx *= -1;
      if (this.anchors.length < stacks) this.anchors.push({ x: this.x, y: this.y });
    }
    if (this.y < 12 || this.y > height - 12) {
      this.y = clamp(this.y, 12, height - 12); this.vy *= -1;
      if (this.anchors.length < stacks) this.anchors.push({ x: this.x, y: this.y });
    }
    // The first target touched by the ball or a tether, whichever one it is.
    for (const target of targets) {
      const radius = target.size / 2 + 10;
      if (Math.hypot(this.x - target.x, this.y - target.y) <= radius) return target;
      const hit = this.anchors.findIndex(anchor => pointSegmentDistance(target.x, target.y, anchor.x, anchor.y, this.x, this.y) <= radius);
      if (hit >= 0) { this.anchors.splice(hit, 1); return target; }
    }
    return null;
  }
}

function pointSegmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  if (dx === 0 && dy === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Aggregates current inventory as deltas; callers add these values to their current configuration. */
export class ModifierRuntime {
  private readonly counts = new Map<string, number>();
  private readonly definitions = new Map<string, IModifierDefinition>();
  private invertPositiveBoonDeltas = false;
  private readonly disabledForMs = new Map<string, number>();
  private readonly temporary = new Map<string, { modifier: IModifierDefinition; stacks: number }>();
  constructor(entries: readonly ModifierLoadoutEntry[] = []) {
    const volatileStacks = entries.filter(entry => entry.modifier.id === 'VOLATILE_DECK').reduce((sum, entry) => sum + (entry.stacks ?? 1), 0);
    for (const { modifier, stacks = 1 } of entries) {
      this.definitions.set(modifier.id, modifier);
      const total = (this.counts.get(modifier.id) ?? 0) + stacks;
      this.counts.set(modifier.id, modifier.id === 'VOLATILE_DECK' ? Math.min(modifier.stackLimit, total)
        : volatileStacks > 0 ? total : Math.min(modifier.stackLimit, total));
    }
  }
  count(id: string): number {
    if ((this.disabledForMs.get(id) ?? 0) > 0) return 0;
    const count = (this.counts.get(id) ?? 0) + (this.temporary.get(id)?.stacks ?? 0);
    const volatile = (this.counts.get('VOLATILE_DECK') ?? 0) + (this.temporary.get('VOLATILE_DECK')?.stacks ?? 0);
    return id === 'VOLATILE_DECK' || count === 0 ? count : count * Math.max(1, volatile);
  }
  /** Actual acquired stacks, excluding Volatile Deck's numeric effect multiplier. */
  baseCount(id: string): number {
    if ((this.disabledForMs.get(id) ?? 0) > 0) return 0;
    return (this.counts.get(id) ?? 0) + (this.temporary.get(id)?.stacks ?? 0);
  }
  /** Synergies require every member and share a cap-aware group stack value. */
  synergyActive(synergy: ModifierSynergy | string): boolean {
    const definition = typeof synergy === 'string' ? SYNERGY_CATALOG.find(item => item.id === synergy) : synergy;
    return !!definition && definition.members.every(id => this.baseCount(id) > 0);
  }
  synergyG(synergy: ModifierSynergy | string): number {
    const definition = typeof synergy === 'string' ? SYNERGY_CATALOG.find(item => item.id === synergy) : synergy;
    if (!definition || !this.synergyActive(definition)) return 0;
    const counts: Record<string, number> = {}, caps: Record<string, number> = {};
    for (const id of definition.members) { counts[id] = this.baseCount(id); caps[id] = this.definitions.get(id)?.stackLimit ?? 0; }
    return synergyGroupStack(definition, counts, caps);
  }
  activeSynergies(): readonly { readonly id: string; readonly name: string; readonly groupStack: number }[] {
    return SYNERGY_CATALOG.flatMap(synergy => this.synergyActive(synergy)
      ? [{ id: synergy.id, name: synergy.name, groupStack: this.synergyG(synergy) }] : []);
  }
  /** Runtime hook descriptors are queried at event boundaries; inactive pairs emit nothing. */
  synergyHooks(event: string): readonly { readonly synergy: ModifierSynergy; readonly groupStack: number; readonly hook: string }[] {
    return SYNERGY_CATALOG.flatMap(synergy => this.synergyActive(synergy) && synergy.hooks.includes(event)
      ? [{ synergy, groupStack: this.synergyG(synergy), hook: event }] : []);
  }
  invokeSynergyHooks(event: string, invoke: (hook: { readonly synergy: ModifierSynergy; readonly groupStack: number; readonly hook: string }) => void): number {
    const hooks = this.synergyHooks(event);
    for (const hook of hooks) invoke(hook);
    return hooks.length;
  }
  /** Named combo dispatch used by gameplay systems. Returns only active combos listening to this event. */
  executeComboHooks(event: string, execute: (combo: { readonly id: string; readonly g: number; readonly event: string }) => void): number {
    const ids = ['OMNISCIENT_SIGHTLINE','ANCHORED_SANCTUARY','FORTUNE_OF_VAULT','ARCING_BARRAGE','RETICLE_LOCK','STATIC_SPOTTER','PROLIFERATING_SWARM','GIRLY_POP_GALVANIC','MIRAGE_FLOCK','CHAOTIC_DECAY'] as const;
    let called = 0;
    for (const id of ids) {
      const synergy = SYNERGY_CATALOG.find(item => item.id === id);
      if (!synergy || !this.synergyActive(synergy) || !synergy.hooks.includes(event)) continue;
      execute({ id, g: this.synergyG(synergy), event });
      called += 1;
    }
    return called;
  }
  active(id: string): boolean { return this.count(id) > 0; }
  rumpelBoonGrantCount(activeIntruders: number): number {
    const intruders = Number.isFinite(activeIntruders) ? Math.max(0, Math.floor(activeIntruders)) : 0;
    return intruders * this.count('RUMPEL_S_BARGAIN');
  }
  tick(deltaMs: number): void {
    for (const [id, remaining] of this.disabledForMs) {
      const next = remaining - deltaMs;
      if (next <= 0) this.disabledForMs.delete(id);
      else this.disabledForMs.set(id, next);
    }
  }
  disable(id: string, durationMs: number): void {
    if (this.counts.has(id) && durationMs > 0) this.disabledForMs.set(id, Math.max(this.disabledForMs.get(id) ?? 0, durationMs));
  }
  grantTemporary(modifier: IModifierDefinition, stacks: number): void {
    const count = Math.max(0, Math.floor(stacks));
    if (!count) { this.temporary.delete(modifier.id); return; }
    this.temporary.set(modifier.id, { modifier, stacks: count });
  }
  clearTemporary(): void { this.temporary.clear(); }
  boonIds(): readonly string[] { return [...new Set([...this.counts.keys(), ...this.temporary.keys()])].filter(id => (this.definitions.get(id) ?? this.temporary.get(id)?.modifier)?.kind === 'BOON'); }
  disabledBoonIds(): readonly string[] { return [...this.disabledForMs.keys()]; }
  setBoonInversion(active: boolean): void { this.invertPositiveBoonDeltas = active; }
  value(key: string): number {
    let delta = 0;
    for (const [id, modifier] of this.allDefinitions()) {
      const rawDelta = (modifier.statDeltas?.[key] ?? 0) * this.count(id);
      delta += this.effectiveDelta(modifier, rawDelta);
      if (key === 'targetExpirySeconds' || key === 'expirySeconds') delta += this.effectiveDelta(modifier, (modifier.expiryDeltaSeconds ?? 0) * this.count(id));
    }
    return delta;
  }
  expiryDeltaMs(): number {
    let delta = 0;
    for (const [id, modifier] of this.allDefinitions()) {
      const activeCount = this.count(id);
      const seconds = ((modifier.statDeltas?.targetExpirySeconds ?? 0) + (modifier.statDeltas?.expirySeconds ?? 0)
        + (modifier.statDeltas?.targetShrinkSeconds ?? 0) + (modifier.expiryDeltaSeconds ?? 0)) * activeCount;
      delta += this.effectiveDelta(modifier, seconds) * 1000;
    }
    return delta;
  }
  targetShrinkDurationMs(baseDurationMs: number): number {
    return Math.max(500, (baseDurationMs + this.expiryDeltaMs()) * (1 + this.value('targetShrinkMultiplier')));
  }
  roundTimerDeltaMs(baseRoundDurationMs = 0): number {
    let delta = this.value('roundTimerSeconds') * 1000 + this.value('roundTimerPercent') * baseRoundDurationMs;
    for (const [id, modifier] of this.allDefinitions()) {
      delta += this.effectiveDelta(modifier, (modifier.roundTimerDeltaSeconds ?? 0) * this.count(id)) * 1000;
    }
    return delta;
  }
  add(current: number, key: string, min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY): number {
    return applyModifierDelta(current, this.value(key), min, max);
  }
  entries(): readonly { modifier: IModifierDefinition; stacks: number }[] {
    return this.allDefinitions().map(([id, modifier]) => ({ modifier, stacks: (this.counts.get(id) ?? 0) + (this.temporary.get(id)?.stacks ?? 0) }));
  }
  private allDefinitions(): readonly [string, IModifierDefinition][] {
    const definitions = new Map(this.definitions);
    for (const [id, entry] of this.temporary) if (!definitions.has(id)) definitions.set(id, entry.modifier);
    return [...definitions.entries()];
  }
  private effectiveDelta(modifier: IModifierDefinition, delta: number): number {
    return this.invertPositiveBoonDeltas && modifier.kind === 'BOON' && delta > 0 ? -delta : delta;
  }
}
