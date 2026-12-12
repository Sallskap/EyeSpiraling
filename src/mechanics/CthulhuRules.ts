import type { BossId, BossPhase } from './BossEngine';
import type { FieldEntity } from '../core/RoundEngine';

export function shouldShowCoralLines(boss: BossId | undefined, phase: BossPhase | undefined, cthulhuEffectActive = false): boolean {
  return (boss === 'CTHULHU' || cthulhuEffectActive) && phase === 2;
}

export function isPointOnCoralLine(x: number, y: number, entities: readonly Pick<FieldEntity, 'x' | 'y' | 'tentacled'>[], tolerance = 12): boolean {
  const tentacled = entities.filter((entity) => entity.tentacled);
  for (let index = 1; index < tentacled.length; index += 1) {
    const from = tentacled[index - 1]!;
    const to = tentacled[index]!;
    const dx = to.x - from.x; const dy = to.y - from.y;
    const t = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(x - (from.x + t * dx), y - (from.y + t * dy)) <= tolerance) return true;
  }
  return false;
}
