export type RoomActivity = 'active' | 'calm' | 'vendor' | 'campfire' | 'hidden' | 'cleared';
export type CooldownKind = 'timer' | 'charge';

/** Next-room effects wait through safe rooms until an objective room begins. */
export function appliesToNextRoom(room: RoomActivity): boolean {
  return room === 'active';
}

export function shouldConsumeNextActiveEffect(room: RoomActivity): boolean {
  return room === 'active';
}

/** Heart refills belong to room transitions; crack damage is independent. */
export function transitionVitals(hearts: number, maxHearts: number, cracks: number) {
  void hearts;
  return { hearts: Math.max(0, maxHearts), cracks: Math.max(0, cracks) };
}

/** One modifier multiplier is deliberately shared by timer and charge cooldowns. */
export function cooldownDuration(baseMs: number, rateMultiplier: number, kind: CooldownKind): number {
  void kind;
  if (!Number.isFinite(baseMs) || baseMs < 0 || !Number.isFinite(rateMultiplier) || rateMultiplier <= 0) {
    throw new RangeError('Cooldown duration and rate must be finite; rate must be positive.');
  }
  return baseMs / rateMultiplier;
}

export function echoCapacity(isAncient: boolean): number { return isAncient ? 4 : 1; }
export function echoProcInheritance(isAncient: boolean): number { return isAncient ? 1 : 0; }
export function echoRespawnsOnLoss(isAncient: boolean): number { return isAncient ? 1 : 0; }

export interface Escalation { enemyHp: number; bossHp: number; moveSpeed: number; projectileSpeed: number; waveBonus: number; procBonus: number; payout: number }
export function levelEscalation(level: number, worldJump = 0): Escalation {
  const floors = Math.max(0, Math.floor(level) - 1);
  const jumps = Math.max(0, Math.floor(worldJump));
  return {
    enemyHp: 1.18 ** floors * 1.45 ** jumps,
    bossHp: 1.22 ** floors * 1.55 ** jumps,
    moveSpeed: Math.min(1.65, 1 + 0.04 * floors + 0.10 * jumps),
    projectileSpeed: Math.min(1.5, 1 + 0.03 * floors + 0.08 * jumps),
    waveBonus: Math.floor(floors / 2) + 2 * jumps,
    procBonus: Math.min(1, 0.005 * floors + 0.02 * jumps),
    payout: 1.12 ** floors * 1.3 ** jumps,
  };
}

export function bossSpiritPayout(bossNumber: number, additive = 0, multiplier = 1): number {
  return Math.ceil((Math.max(1, Math.floor(bossNumber)) + additive) * Math.max(0, multiplier));
}

export function hiddenRoomSide(side: 'A-Side' | 'B-Side'): 'A-Side' | 'B-Side' { return side; }
