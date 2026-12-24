import type { ITimerManager } from './TimerManager';

export type GameState =
  | 'TITLE'
  | 'CULT_SELECT'
  | 'ROUND_ACTIVE'
  | 'ROUND_ENDING'
  | 'SHOP'
  | 'DRAFT'
  | 'RESET'
  | 'BOSS_ACTIVE'
  | 'GAUNTLET_ROUND'
  | 'GAUNTLET_TRANSITION'
  | 'AZATHOTH'
  | 'BAD_END'
  | 'GOOD_END'
  | 'TRUE_GOOD_END'
  | 'TRUE_BAD_END';

export interface IGameStateMachine {
  readonly state: GameState;
  transition(next: GameState): void;
}

const TRANSITIONS: Readonly<Record<GameState, readonly GameState[]>> = {
  TITLE: ['CULT_SELECT'],
  CULT_SELECT: ['ROUND_ACTIVE', 'GAUNTLET_ROUND', 'SHOP'],
  ROUND_ACTIVE: ['ROUND_ACTIVE', 'ROUND_ENDING', 'BAD_END', 'SHOP'],
  ROUND_ENDING: ['ROUND_ACTIVE', 'SHOP', 'BOSS_ACTIVE', 'GOOD_END', 'BAD_END'],
  SHOP: ['DRAFT', 'ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND', 'GAUNTLET_TRANSITION', 'RESET', 'AZATHOTH', 'CULT_SELECT'],
  DRAFT: ['SHOP', 'ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND', 'GAUNTLET_TRANSITION', 'AZATHOTH'],
  RESET: ['SHOP', 'ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND', 'AZATHOTH'],
  BOSS_ACTIVE: ['BOSS_ACTIVE', 'SHOP', 'RESET', 'GOOD_END', 'BAD_END', 'GAUNTLET_TRANSITION'],
  GAUNTLET_ROUND: ['GAUNTLET_ROUND', 'DRAFT', 'RESET', 'GAUNTLET_TRANSITION', 'BAD_END', 'AZATHOTH', 'TRUE_BAD_END'],
  GAUNTLET_TRANSITION: ['GAUNTLET_ROUND', 'SHOP', 'AZATHOTH'],
  AZATHOTH: ['AZATHOTH', 'SHOP', 'RESET', 'TRUE_GOOD_END', 'TRUE_BAD_END'],
  BAD_END: ['CULT_SELECT', 'ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND', 'AZATHOTH'],
  GOOD_END: ['CULT_SELECT', 'SHOP', 'BOSS_ACTIVE', 'GAUNTLET_ROUND'],
  TRUE_GOOD_END: ['TITLE', 'CULT_SELECT', 'AZATHOTH', 'GAUNTLET_ROUND'],
  TRUE_BAD_END: ['TITLE', 'CULT_SELECT', 'AZATHOTH', 'GAUNTLET_ROUND'],
};

const TIMER_FROZEN_STATES = new Set<GameState>([
  'ROUND_ENDING', 'SHOP', 'DRAFT', 'RESET', 'GAUNTLET_TRANSITION',
  'BAD_END', 'GOOD_END', 'TRUE_GOOD_END', 'TRUE_BAD_END',
]);

export function stateFreezesTimers(state: GameState): boolean {
  return TIMER_FROZEN_STATES.has(state);
}

export class GameStateMachine implements IGameStateMachine {
  private currentState: GameState;
  private readonly timerManager?: Pick<ITimerManager, 'setGlobalFreeze'>;

  constructor(initialState: GameState = 'TITLE', timerManager?: Pick<ITimerManager, 'setGlobalFreeze'>) {
    this.currentState = initialState;
    this.timerManager = timerManager;
    this.timerManager?.setGlobalFreeze(stateFreezesTimers(initialState));
  }

  get state(): GameState {
    return this.currentState;
  }

  canTransition(next: GameState): boolean {
    return TRANSITIONS[this.currentState].includes(next);
  }

  transition(next: GameState): void {
    if (!this.canTransition(next)) {
      throw new Error(`Invalid game state transition: ${this.currentState} -> ${next}`);
    }
    this.currentState = next;
    this.timerManager?.setGlobalFreeze(stateFreezesTimers(next));
  }

  returnToCultSelect(): void {
    this.transition('CULT_SELECT');
  }
}
