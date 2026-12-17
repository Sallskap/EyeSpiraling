export const TITLE_MENU_ITEMS = ['Play Button', 'Settings', "Randall's Pinball Dungeon!", 'Exit'] as const;
export function titleArtOpacity(elapsedMs: number): number {
  if (elapsedMs < 1_000) return .25;
  if (elapsedMs < 2_000) return .5;
  return 1;
}
export function titleMenuOpacity(elapsedMs: number, index: number): number {
  const ticks = Math.max(0, Math.floor((elapsedMs - 2_000) / 10) - Math.max(0, index) * 100);
  return Math.min(1, ticks / 100);
}
export function activateTitleAction(action: 'play' | 'settings' | 'randall' | 'exit', closeWindow: () => void): 'CULT_SELECT' | 'INERT' | 'CLOSE_BLOCKED' {
  if (action === 'play') return 'CULT_SELECT';
  if (action === 'settings' || action === 'randall') return 'INERT';
  closeWindow();
  return 'CLOSE_BLOCKED';
}
