export function homecomingLaunchBlockReason(catalogLength: number, fieldWidth: number): string | null {
  if (catalogLength <= 0) return 'The emoji catalog is still loading.';
  if (!Number.isFinite(fieldWidth) || fieldWidth <= 0) return 'The ritual field is not ready yet.';
  return null;
}
