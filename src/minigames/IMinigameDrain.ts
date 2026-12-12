export interface IMinigameDrain {
  id: string;
  score: number;
  baseDrainRatePerSecond: number;
  currentMultiplier: number;
  isActive: boolean;
  tick(deltaMs: number): void;
  applyDrainMultiplier(multiplier: number): void;
  addScore(points: number): void;
  consumeSoulMilestones(): number;
}
