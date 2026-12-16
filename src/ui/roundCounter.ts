export type RoundCounterMode = 'NORMAL' | 'HOMECOMING' | 'TEST';

export function roundCounterText(round: number, mode: RoundCounterMode, ready = false): string {
  const total = mode === 'TEST' ? '∞' : mode === 'HOMECOMING' ? '6' : '5';
  const current = ready ? '—' : String(Math.max(1, Math.floor(Number.isFinite(round) ? round : 1)));
  return `${current} / ${total}`;
}
