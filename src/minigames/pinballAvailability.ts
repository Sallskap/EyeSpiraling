/** Pinball stops when its host round is paused or has reached a bad ending. */
const ACTIVE_PINBALL_PHASES = new Set(['ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND', 'AZATHOTH']);
export function canPinballAdvance(paused: boolean, hearts: number, status: string, phase: string, modalOrOverlayPaused = false): boolean {
  return !paused && !modalOrOverlayPaused && hearts > 0 && status === 'ACTIVE' && ACTIVE_PINBALL_PHASES.has(phase);
}

export interface PinballActivationSources {
  readonly brotherhoodCult: boolean;
  readonly pinballBlight: boolean;
  readonly pinballBoon?: boolean;
  readonly homecomingRound: number;
  readonly azathoth: boolean;
}

export function shouldActivatePinball(sources: PinballActivationSources): boolean {
  return sources.brotherhoodCult || sources.pinballBlight || sources.pinballBoon === true || sources.azathoth || sources.homecomingRound >= 5;
}
