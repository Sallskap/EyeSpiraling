import { GAME_CONFIG } from '../config/GameConfig';
import type { IMinigameDrain } from './IMinigameDrain';

/** Deterministic pinball score/drain model used by the Brotherhood HUD. */
export class PinballWidget implements IMinigameDrain {
  readonly id = 'pinball';
  score: number;
  baseDrainRatePerSecond = 0;
  currentMultiplier = 1;
  isActive = true;
  private enabled = true;
  private drainRemainder = 0;
  private soulRemainder = 0;
  private cooldownMs = 0;
  private heartLosses = 0;
  ball = { x: 0.86, y: 0.82, vx: 0, vy: 0, radius: 0.018 };
  leftFlipper = false;
  rightFlipper = false;
  private bumperCooldowns = [0, 0, 0, 0];

  constructor(startingScore = 0) { this.score = startingScore; this.launch(); }

  tick(deltaMs: number): void {
    if (!this.enabled || deltaMs <= 0) return;
    if (this.cooldownMs > 0) {
      this.cooldownMs = Math.max(0, this.cooldownMs - deltaMs);
      if (this.cooldownMs === 0) { this.isActive = true; this.launch(); }
      return;
    }
    if (!this.isActive) return;
    this.stepPhysics(deltaMs / 1000);
    this.drainRemainder += this.baseDrainRatePerSecond * this.currentMultiplier * deltaMs / 1_000;
    const drain = Math.floor(this.drainRemainder);
    this.drainRemainder -= drain;
    if (drain > 0 && this.score > 0) {
      this.score = Math.max(0, this.score - drain);
      if (this.score === 0) {
        this.heartLosses += GAME_CONFIG.pinball.zeroScoreHeartLoss;
        this.score = GAME_CONFIG.pinball.scoreBufferAfterHeartLoss;
        this.cooldownMs = GAME_CONFIG.pinball.drainCooldownMs;
        this.isActive = false;
      }
    }
  }

  private launch(): void { this.ball = { x: 0.86, y: 0.82, vx: -0.25, vy: -0.72, radius: 0.018 }; }
  private stepPhysics(seconds: number): void {
    const substeps = Math.max(1, Math.ceil(seconds / 0.003));
    const dt = seconds / substeps;
    const bumpers = [{ x: .34, y: .25, r: .065 }, { x: .66, y: .27, r: .065 }, { x: .5, y: .43, r: .07 }, { x: .27, y: .52, r: .05 }];
    for (let i = 0; i < substeps; i += 1) {
      this.ball.vy += 1.05 * dt;
      this.ball.x += this.ball.vx * dt; this.ball.y += this.ball.vy * dt;
      // Angled upper rails and side walls.
      if (this.ball.y < .08 && (this.ball.x < .18 || this.ball.x > .82)) { this.ball.vy = Math.abs(this.ball.vy) * .78; this.ball.y = .08; }
      if (this.ball.x < .09) { this.ball.x = .09; this.ball.vx = Math.abs(this.ball.vx) * .82; }
      if (this.ball.x > .91) { this.ball.x = .91; this.ball.vx = -Math.abs(this.ball.vx) * .82; }
      // Slingshots send the ball toward the upper playfield.
      if (this.ball.y > .59 && this.ball.y < .72 && (this.ball.x < .25 || this.ball.x > .75)) { this.ball.vy = -Math.abs(this.ball.vy) * .92; this.ball.vx += this.ball.x < .5 ? .22 : -.22; }
      bumpers.forEach((b, index) => {
        this.bumperCooldowns[index] = Math.max(0, this.bumperCooldowns[index] - dt);
        const dx = this.ball.x - b.x; const dy = this.ball.y - b.y; const distance = Math.hypot(dx, dy); const min = b.r + this.ball.radius;
        if (distance < min && distance > 0) {
          const nx = dx / distance; const ny = dy / distance; const dot = this.ball.vx * nx + this.ball.vy * ny;
          if (dot < 0) { this.ball.vx -= 1.8 * dot * nx; this.ball.vy -= 1.8 * dot * ny; }
          this.ball.x = b.x + nx * min; this.ball.y = b.y + ny * min;
          if (this.bumperCooldowns[index] === 0) { this.addScore(GAME_CONFIG.pinball.bumperPoints); this.bumperCooldowns[index] = .18; }
        }
      });
      // Flippers are paddles swept upward while held; the central gap remains a drain.
      for (const side of ['left', 'right'] as const) {
        if (!(side === 'left' ? this.leftFlipper : this.rightFlipper)) continue;
        const cx = side === 'left' ? .37 : .63; const cy = .79;
        if (Math.hypot(this.ball.x - cx, this.ball.y - cy) < .19 && this.ball.y > .69) {
          this.ball.vy = -Math.max(.72, Math.abs(this.ball.vy) * .85);
          this.ball.vx += (this.ball.x < .5 ? -.25 : .25);
          this.ball.y = .68;
        }
      }
      if (this.ball.y > 1.04) { this.drainBall(); return; }
      this.ball.vx = Math.max(-1.2, Math.min(1.2, this.ball.vx)); this.ball.vy = Math.max(-1.5, Math.min(1.5, this.ball.vy));
    }
  }
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) { this.leftFlipper = false; this.rightFlipper = false; }
  }
  pressFlipper(side: 'left' | 'right'): void {
    if (!this.enabled) return;
    if (side === 'left') this.leftFlipper = true; else this.rightFlipper = true;
  }
  releaseFlipper(side: 'left' | 'right'): void { if (side === 'left') this.leftFlipper = false; else this.rightFlipper = false; }

  applyDrainMultiplier(multiplier: number): void { this.currentMultiplier = Math.max(0, multiplier); }
  addScore(points: number): void {
    this.score = Math.max(0, this.score + points);
    this.soulRemainder += Math.max(0, points);
  }
  flip(): boolean {
    if (!this.enabled || !this.isActive || this.cooldownMs > 0) return false;
    this.addScore(GAME_CONFIG.pinball.bumperPoints);
    return true;
  }
  consumeSoulMilestones(): number {
    const amount = Math.floor(this.soulRemainder / GAME_CONFIG.pinball.pointsPerSoul);
    this.soulRemainder %= GAME_CONFIG.pinball.pointsPerSoul;
    return amount;
  }
  drainBall(): boolean {
    if (!this.enabled || !this.isActive || this.cooldownMs > 0) return false;
    this.heartLosses += GAME_CONFIG.pinball.drainHeartPenalty;
    this.cooldownMs = GAME_CONFIG.pinball.drainCooldownMs;
    this.isActive = false;
    return true;
  }
  relaunch(): void { if (this.enabled && this.cooldownMs === 0) this.isActive = true; }
  consumeHeartLosses(): number { const amount = this.heartLosses; this.heartLosses = 0; return amount; }
  get cooldownRemainingMs(): number { return this.cooldownMs; }
}

export type PinballWidgetModel = IMinigameDrain;
