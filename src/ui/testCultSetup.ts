import type { CultId } from '../core/RoundEngine';

/** TEST setup accepts zero or more real cult mechanics, never the TEST patron itself. */
export function toggleTestActiveCult(current: readonly CultId[], cult: CultId): CultId[] {
  if (cult === 'TEST') return [...current];
  return current.includes(cult) ? current.filter(item => item !== cult) : [...current, cult];
}
