export function homecomingLaunchBlockReason(catalogLength: number, fieldWidth: number): string | null {
  if (catalogLength <= 0) return 'The emoji catalog is still loading.';
  if (!Number.isFinite(fieldWidth) || fieldWidth <= 0) return 'The ritual field is not ready yet.';
  return null;
}

export function homecomingInitialRemainingMs(percentElapsed: number, durationMs: number): number {
  const safeDuration = Math.max(1, Math.round(durationMs));
  const safePercent = Number.isFinite(percentElapsed) ? Math.min(100, Math.max(0, percentElapsed)) : 0;
  return Math.max(1, Math.round(safeDuration * (1 - safePercent / 100)));
}
