import type { IModifierDefinition } from './ModifierHooks';
import { applyModifierDelta } from './ModifierCatalog';
import { SYNERGY_CATALOG, synergyGroupStack, type ModifierSynergy } from './SynergyCatalog';

export interface ModifierLoadoutEntry { readonly modifier: IModifierDefinition; readonly stacks?: number; }
export interface YarnballSnapshot { readonly x: number; readonly y: number; readonly anchors: readonly { readonly x: number; readonly y: number }[]; }

export class NyaRnballRuntime {
  private x = 0; private y = 0; private vx = 145; private vy = 105;
  private readonly anchors: { x: number; y: number }[] = [];
  private initialized = false;
  reset(width: number, height: number): void { this.x = width / 2; this.y = height / 2; this.anchors.splice(0); this.initialized = true; }
  snapshot(): YarnballSnapshot { return { x: this.x, y: this.y, anchors: this.anchors.map(anchor => ({ ...anchor })) }; }
  tick(deltaMs: number, width: number, height: number, stacks: number, bounceVelocityPercent = 15, target?: { x: number; y: number; size: number }): boolean {
    if (stacks <= 0 || deltaMs <= 0 || width <= 0 || height <= 0) return false;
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
    if (!target) return false;
    const radius = target.size / 2 + 10;
    if (Math.hypot(this.x - target.x, this.y - target.y) <= radius) return true;
    const hit = this.anchors.findIndex(anchor => pointSegmentDistance(target.x, target.y, anchor.x, anchor.y, this.x, this.y) <= radius);
    if (hit >= 0) { this.anchors.splice(hit, 1); return true; }
    return false;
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
    const count = this.counts.get(id) ?? 0;
    return id === 'VOLATILE_DECK' || count === 0 ? count : count * Math.max(1, this.counts.get('VOLATILE_DECK') ?? 0);
  }
  /** Actual acquired stacks, excluding Volatile Deck's numeric effect multiplier. */
  baseCount(id: string): number {
    if ((this.disabledForMs.get(id) ?? 0) > 0) return 0;
    return this.counts.get(id) ?? 0;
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
  active(id: string): boolean { return this.count(id) > 0; }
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
  boonIds(): readonly string[] { return [...this.counts.keys()].filter(id => this.definitions.get(id)?.kind === 'BOON'); }
  disabledBoonIds(): readonly string[] { return [...this.disabledForMs.keys()]; }
  setBoonInversion(active: boolean): void { this.invertPositiveBoonDeltas = active; }
  value(key: string): number {
    let delta = 0;
    for (const [id] of this.counts) {
      const modifier = this.definitions.get(id)!;
      const rawDelta = (modifier.statDeltas?.[key] ?? 0) * this.count(id);
      delta += this.effectiveDelta(modifier, rawDelta);
      if (key === 'targetExpirySeconds' || key === 'expirySeconds') delta += this.effectiveDelta(modifier, (modifier.expiryDeltaSeconds ?? 0) * this.count(id));
    }
    return delta;
  }
  expiryDeltaMs(): number {
    let delta = 0;
    for (const [id] of this.counts) {
      const modifier = this.definitions.get(id)!;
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
    for (const [id] of this.counts) {
      const modifier = this.definitions.get(id)!;
      delta += this.effectiveDelta(modifier, (modifier.roundTimerDeltaSeconds ?? 0) * this.count(id)) * 1000;
    }
    return delta;
  }
  add(current: number, key: string, min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY): number {
    return applyModifierDelta(current, this.value(key), min, max);
  }
  entries(): readonly { modifier: IModifierDefinition; stacks: number }[] {
    return [...this.counts].map(([id, stacks]) => ({ modifier: this.definitions.get(id)!, stacks }));
  }
  private effectiveDelta(modifier: IModifierDefinition, delta: number): number {
    return this.invertPositiveBoonDeltas && modifier.kind === 'BOON' && delta > 0 ? -delta : delta;
  }
}
