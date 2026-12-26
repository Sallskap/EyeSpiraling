export const TITLE_MENU_ITEMS = ['Play Button', 'Settings', 'Challenges', "Randall's Pinball Dungeon!", 'Exit'] as const;
export const TITLE_MENU_ACTIONS = ['play', 'settings', 'challenges', 'randall', 'exit'] as const;
export const TITLE_TRANSITION_COMPLETE_MS = 7_000;
export function titleBackgroundClickSkipsTransition(clickedButton: boolean): boolean { return !clickedButton; }
export function titleArtOpacity(elapsedMs: number): number {
  if (elapsedMs < 1_000) return .25;
  if (elapsedMs < 2_000) return .5;
  return 1;
}
export function titleMenuOpacity(elapsedMs: number, index: number): number {
  const ticks = Math.max(0, Math.floor((elapsedMs - 2_000) / 10) - Math.max(0, index) * 100);
  return Math.min(1, ticks / 100);
}
export function activateTitleAction(action: typeof TITLE_MENU_ACTIONS[number], closeWindow: () => void): 'SAVE_FILES' | 'CHALLENGES' | 'RANDALLS_DUNGEONS' | 'INERT' | 'CLOSE_BLOCKED' {
  if (action === 'play') return 'SAVE_FILES';
  if (action === 'randall') return 'RANDALLS_DUNGEONS';
  if (action === 'challenges') return 'CHALLENGES';
  if (action === 'settings') return 'INERT';
  closeWindow();
  return 'CLOSE_BLOCKED';
}
