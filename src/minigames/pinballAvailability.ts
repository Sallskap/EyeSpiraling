/** Pinball stops when its host round is paused or has reached a bad ending. */
export function canPinballAdvance(paused: boolean, hearts: number, status: string, phase: string): boolean {
  return !paused && hearts > 0 && status !== 'BAD_END' && phase !== 'BAD_END' && phase !== 'TRUE_BAD_END';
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
