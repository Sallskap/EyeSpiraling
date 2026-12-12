export interface RoundEffectContext {
  readonly round: number;
  readonly elapsedMs: number;
}

export interface IRoundEffect {
  readonly id: string;
  readonly order: number;
  onRoundStart?(context: RoundEffectContext): void;
  onTick?(deltaMs: number, context: RoundEffectContext): void;
  onRoundEnd?(context: RoundEffectContext): void;
}
