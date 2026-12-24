import type { BossId, BossPhase } from './BossEngine';
import type { FieldEntity } from '../core/RoundEngine';

export function shouldShowCoralLines(boss: BossId | undefined, phase: BossPhase | undefined, cthulhuEffectActive = false): boolean {
  return (boss === 'CTHULHU' || cthulhuEffectActive) && phase === 2;
}

/** Homecoming chains ripple. Drawing and clicking both read the chain through here, so they always agree. */
export function coralChainPoint(from: { readonly x: number; readonly y: number }, to: { readonly x: number; readonly y: number }, t: number, waveMs: number | null = null): { x: number; y: number } {
  const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t;
  if (waveMs === null) return { x, y };
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const swing = Math.sin(t * Math.PI) * 16 * Math.sin(t * length / 34 + waveMs / 260);
  return { x: x - (to.y - from.y) / length * swing, y: y + (to.x - from.x) / length * swing };
}

export function isPointOnCoralLine(x: number, y: number, entities: readonly Pick<FieldEntity, 'x' | 'y' | 'tentacled'>[], tolerance = 12, waveMs: number | null = null): boolean {
  const tentacled = entities.filter((entity) => entity.tentacled);
  for (let index = 1; index < tentacled.length; index += 1) {
    const steps = waveMs === null ? 1 : 24;
    let from = coralChainPoint(tentacled[index - 1]!, tentacled[index]!, 0, waveMs);
    for (let step = 1; step <= steps; step += 1) {
      const to = coralChainPoint(tentacled[index - 1]!, tentacled[index]!, step / steps, waveMs);
      const dx = to.x - from.x, dy = to.y - from.y;
      const t = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(x - (from.x + t * dx), y - (from.y + t * dy)) <= tolerance) return true;
      from = to;
    }
  }
  return false;
}
