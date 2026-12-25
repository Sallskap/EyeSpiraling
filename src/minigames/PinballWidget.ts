import { GAME_CONFIG } from '../config/GameConfig';
import type { IMinigameDrain } from './IMinigameDrain';
import { PINBALL_BALL_RADIUS, PinballBoard, pinballPartFlipperSegment, pinballPartKickVector, pinballPartLinearSegment, type PinballPart } from '../mechanics/PinballBoard';
import { PinballExtraParts, isExtraPart, type ExtraPartsHost } from '../mechanics/PinballExtraParts';
import { SeededRng, type ISeededRng } from '../core/Rng';

export interface PinballBall { x: number; y: number; vx: number; vy: number; radius: number; angle: number; spin: number; ax?: number; ay?: number; }
export type PinballBallMode = 'LAUNCHER' | 'PLAYFIELD';
export type PinballSide = 'left' | 'right';
export const PINBALL_GEOMETRY = {
  leftWall: .09, rightWall: .89, topWall: .055, lowerWallY: .59,
  playfieldCenterX: .49,
  launcherLeft: .91, launcherRight: .985, launcherX: .9475, launcherStartY: .86, launcherReleaseY: .105,
  leftGuide: [[.09, .59], [.24, .80]] as const,
  rightGuide: [[.89, .59], [.76, .80]] as const,
  leftHinge: [.24, .80] as const, rightHinge: [.76, .80] as const,
  drainY: 1.02,
} as const;
export const PINBALL_SCORE_CLEAR_THRESHOLD = 99_999;
export const PINBALL_SCORE_AFTER_CLEAR = 45_454;
export const PINBALL_STUCK_WINDOW_MS = 8_000;
export const PINBALL_STUCK_MOVEMENT_THRESHOLD = .035;
/** Radius is only about 1.4 times the ball radius, keeping bumpers compact. */
export const PINBALL_BUMPERS = [
  { x: .34, y: .25, radius: .029 }, { x: .66, y: .27, radius: .029 },
  { x: .50, y: .43, radius: .030 }, { x: .27, y: .52, radius: .028 },
] as const;

const BALL_RADIUS = PINBALL_BALL_RADIUS;
const LAUNCHER_RISE_SPEED = .9;
const FLIPPER_SWING_RATE = 14;
const FLIPPER_LENGTH = .22;
const FLIPPER_COLLISION_RADIUS = .010;
let pinballInstanceSeed = 0;

export function pinballNeedsCenterRescue(x: number, y: number): boolean {
  if (x < PINBALL_GEOMETRY.leftWall || x > PINBALL_GEOMETRY.rightWall) return true;
  if (y < PINBALL_GEOMETRY.lowerWallY) return false;
  const guideProgress = clamp((y - PINBALL_GEOMETRY.lowerWallY) / (PINBALL_GEOMETRY.leftGuide[1][1] - PINBALL_GEOMETRY.leftGuide[0][1]), 0, 1);
  const leftRailX = PINBALL_GEOMETRY.leftGuide[0][0] + (PINBALL_GEOMETRY.leftGuide[1][0] - PINBALL_GEOMETRY.leftGuide[0][0]) * guideProgress;
  const rightRailX = PINBALL_GEOMETRY.rightGuide[0][0] + (PINBALL_GEOMETRY.rightGuide[1][0] - PINBALL_GEOMETRY.rightGuide[0][0]) * guideProgress;
  return x < leftRailX || x > rightRailX;
}

/** Deterministic pinball score and physics model used by the Brotherhood HUD. */
export interface PinballBossRules { readonly signFlip: boolean; readonly charmsOff: boolean; readonly ruleShift: boolean; readonly half: boolean; readonly jitter: boolean; }
export interface PinballEventRules { readonly points?: number; readonly freeDrains?: number; readonly instantRelaunches?: number; readonly fastRelaunch?: boolean; readonly friendlyHex?: boolean; /** Every 5 Charm hits without a drain pay a Soul. */ readonly charmRun?: boolean;
  /** Draevilth: fewer points to start and to come back with, one Charm that scores like a Hex, faster drains after a lost ball, a slower relaunch and flippers, and poorer Charms. */
  readonly houseEdge?: number; readonly crooked?: boolean; readonly doubleDrain?: boolean; readonly heavyBall?: boolean; readonly rusted?: boolean }
export type PinballBossEvent = 'flipped-gain' | 'flipped-loss' | 'drain' | 'floors-2' | 'jam' | 'score-beat';

export class PinballWidget implements IMinigameDrain {
  readonly id = 'pinball';
  score: number;
  private readonly roundStartingScore: number;
  baseDrainRatePerSecond = 0;
  currentMultiplier = 1;
  isActive = true;
  ballMode: PinballBallMode = 'LAUNCHER';
  private enabled = true;
  private drainRemainder = 0;
  private soulRemainder = 0;
  private cooldownMs = 0;
  private heartLosses = 0;
  /** Randall's long courses reach far above the usual ceiling, and look after stuck balls themselves. */
  topWall?: number;
  ball: PinballBall = { x: PINBALL_GEOMETRY.launcherX, y: PINBALL_GEOMETRY.launcherStartY, vx: 0, vy: -LAUNCHER_RISE_SPEED, radius: BALL_RADIUS, angle: 0, spin: 0, ax: 0, ay: 1.05 };
  leftFlipper = false;
  rightFlipper = false;
  leftFlipperProgress = 0;
  rightFlipperProgress = 0;
  readonly board: PinballBoard;
  floor: 1 | 2 = 1;
  private scoreThresholdReached = false;
  private readonly partCooldowns = new Map<number, number>();
  private readonly stuckRng: ISeededRng;
  private stuckElapsedMs = 0;
  private stuckStartX = 0;
  private stuckStartY = 0;
  private stuckPath = 0;
  private stuckTeleportCountValue = 0;
  private physicsTravelledThisStep = 0;
  /** The Charms and Hexes this table shares with Randall's Pinball Dungeons. */
  readonly extras: PinballExtraParts;
  /** The Brotherhood's boss rules, set by the round every step. */
  private bossRules: PinballBossRules = { signFlip: false, charmsOff: false, ruleShift: false, half: false, jitter: false };
  private readonly shiftedValues = new Map<number, number>();
  private readonly flippedParts = new Set<number>();
  private bossEvents: PinballBossEvent[] = [];
  /** What this run's events do to the table. */
  events: PinballEventRules = {};
  private friendlyHex: number | null = null;
  private drains = 0; private charmRun = 0; private charmSouls = 0; private charmSoulsPaid = 0; private earnedValue = 0;
  /** Points scored this round, before any drain. */
  get earned(): number { return this.earnedValue; }
  private crookedCharm: { id: number; points: number } | null = null;
  get crookedCharmId(): number | null { return this.crookedCharm?.id ?? null; }
  /** Balls lost this round. */
  get ballsLost(): number { return this.drains; }
  get friendlyHexId(): number | null { return this.friendlyHex; }
  consumeCharmSouls(): number { const souls = this.charmSouls; this.charmSouls = 0; return souls; }
  /** Hand the table its rules for the round, once the board is ready. */
  setEvents(rules: PinballEventRules): void {
    this.events = rules;
    this.drains = this.charmRun = this.charmSouls = this.charmSoulsPaid = this.earnedValue = 0;
    const hexes = this.board.floors[1].filter(part => part.placed && part.kind === 'BLIGHT' && part.points !== null);
    this.friendlyHex = rules.friendlyHex && hexes.length ? hexes[Math.floor(this.stuckRng.next() * hexes.length)]!.id : null;
    const charms = this.board.floors[1].filter(part => part.placed && part.kind === 'BOON' && part.points !== null);
    this.crookedCharm = rules.crooked && hexes.length && charms.length ? { id: charms[Math.floor(this.stuckRng.next() * charms.length)]!.id, points: hexes[Math.floor(this.stuckRng.next() * hexes.length)]!.points! } : null;
    if (rules.points) this.addScore(rules.points);
  }
  private floorMoves = 0;
  private jamAtMs = 0;
  setBossRules(rules: PinballBossRules): void {
    if (rules.ruleShift && !this.bossRules.ruleShift) this.shiftValues();
    if (!rules.ruleShift) this.shiftedValues.clear();
    this.bossRules = rules;
    this.extras.charmsOff = rules.charmsOff;
  }
  /** Every scoring part swaps its value with another's, and may change sign. */
  shiftValues(): void {
    const scoring = [...this.board.floors[1], ...this.board.floors[2]].filter(part => part.placed && part.points !== null);
    for (const part of scoring) this.shiftedValues.set(part.id, scoring[Math.floor(this.stuckRng.next() * scoring.length)]!.points! * (this.stuckRng.next() < .5 ? -1 : 1));
  }
  flipOnePart(): void {
    const parts = this.board.floors[this.floor].filter(part => part.placed && part.points !== null);
    const part = parts[Math.floor(this.stuckRng.next() * parts.length)];
    if (part && !this.flippedParts.delete(part.id)) this.flippedParts.add(part.id);
  }
  consumeBossEvents(): readonly PinballBossEvent[] { const events = this.bossEvents; this.bossEvents = []; return events; }

  constructor(startingScore = 0, board = new PinballBoard(), stuckRng: ISeededRng = new SeededRng(`pinball-stuck-${++pinballInstanceSeed}`)) { this.score = startingScore; this.roundStartingScore = startingScore; this.board = board; this.stuckRng = stuckRng; this.extras = new PinballExtraParts(this.extrasHost()); this.launch(); }

  /** Begin a new ritual on Floor 1 without changing either saved board layout. */
  beginRound(): void {
    this.floor = 1;
    this.score = this.roundStartingScore;
    this.soulRemainder = 0;
    this.scoreThresholdReached = false;
    this.partCooldowns.clear();
    this.flippedParts.clear(); this.shiftedValues.clear(); this.bossEvents = []; this.floorMoves = 0;
    this.extras.beginRound();
    this.launch();
  }

  tick(deltaMs: number): void {
    if (!this.enabled || deltaMs <= 0) return;
    if (this.cooldownMs > 0) {
      this.cooldownMs = Math.max(0, this.cooldownMs - deltaMs);
      if (this.cooldownMs === 0) { this.isActive = true; this.launch(); }
      return;
    }
    if (!this.isActive) return;
    const before = { x: this.ball.x, y: this.ball.y };
    const floorBefore = this.floor, scoreBefore = this.score;
    const caught = this.extras.holdBall(deltaMs);
    if (this.bossRules.jitter && !caught && this.ballMode === 'PLAYFIELD') { this.ball.vx += (this.stuckRng.next() - .5) * deltaMs * .0025; this.ball.vy += (this.stuckRng.next() - .5) * deltaMs * .0025; }
    this.jamAtMs = Math.max(0, this.jamAtMs - deltaMs);
    if (this.bossRules.charmsOff && this.jamAtMs === 0 && this.board.floors[this.floor].some(part => part.placed && part.kind === 'BOON' && Math.hypot((part.x - this.ball.x) * 1.5, part.y - this.ball.y) < .05)) { this.jamAtMs = 1_500; this.bossEvents.push('jam'); }
    if (caught) this.resetStuckTracking();
    else { this.stepPhysics(deltaMs / 1000); this.updateStuckBallWatchdog(deltaMs, before); }
    if (this.floor !== floorBefore && ++this.floorMoves % 2 === 0) this.bossEvents.push('floors-2');
    // The score clock waits while a catch or hole holds the ball.
    if (caught && this.baseDrainRatePerSecond > 0) return;
    this.drainRemainder += this.baseDrainRatePerSecond * this.currentMultiplier * (this.events.doubleDrain && this.drains > 0 ? 1.25 : 1) * deltaMs / 1_000;
    const drain = Math.floor(this.drainRemainder);
    this.drainRemainder -= drain;
    if (this.baseDrainRatePerSecond > 0 && Math.floor(this.score / 500) > Math.floor(scoreBefore / 500)) this.bossEvents.push('score-beat');
    if (drain > 0 && (this.score > 0 || scoreBefore > 0)) {
      this.score = Math.max(0, this.score - drain);
      if (this.score === 0) {
        this.heartLosses += GAME_CONFIG.pinball.zeroScoreHeartLoss;
        this.score = GAME_CONFIG.pinball.scoreBufferAfterHeartLoss - (this.events.houseEdge ?? 0);
        this.cooldownMs = GAME_CONFIG.pinball.drainCooldownMs;
        this.isActive = false;
      }
    }
  }

  private extrasHost(): ExtraPartsHost {
    const table = this;
    return {
      get ball() { return table.ball; }, set ball(ball) { table.ball = ball; },
      board: table.board, get floor() { return table.floor; },
      scorePart: (part, points) => table.scorePart(part, points), addScore: points => table.addScore(points),
      rescueBall: () => { table.teleportStuckBall(); table.stuckTeleportCountValue += 1; table.resetStuckTracking(); }, random: () => table.stuckRng.next(), coolPart: (id, seconds) => { table.partCooldowns.set(id, seconds); },
    };
  }
  /** Pays one part hit: doubled for Charms on Floor 2, then the Combo arch and Circuit links have their say. */
  private scorePart(part: PinballPart, base = part.points): void {
    if (base === null) return;
    const crooked = this.crookedCharm?.id === part.id ? this.crookedCharm.points : undefined;
    if (crooked !== undefined) this.crookedCharm = null; // One hit breaks it.
    const face = crooked ?? (part.id === this.friendlyHex ? 150 : this.shiftedValues.get(part.id) ?? base), value = this.events.rusted && part.kind === 'BOON' && face > 0 ? Math.round(face * .75) : face;
    if (this.events.charmRun && part.kind === 'BOON' && ++this.charmRun % 5 === 0 && this.charmSoulsPaid < 6) { this.charmSoulsPaid += 1; this.charmSouls += 1; }
    let points = this.extras.adjust(part, part.floor === 2 && part.kind === 'BOON' ? value * 2 : value);
    if (this.bossRules.signFlip !== this.flippedParts.has(part.id)) { points = -points; if (points) this.bossEvents.push(points > 0 ? 'flipped-gain' : 'flipped-loss'); }
    this.addScore(this.bossRules.half ? Math.trunc(points / 2) : points);
  }
  /** Fires a ball held by a Magnetic catch, ending the building window early. */
  releaseCatch(): boolean { return this.extras.releaseCatch(); }
  get ballCaught(): boolean { return this.extras.caughtBy !== null; }
  /** Ghost balls bounce and score on bumpers and flippers, and cost nothing when they drain. */
  private stepGhosts(dt: number, leftOmega: number, rightOmega: number): void {
    const real = this.ball, ghosts = this.extras.ghosts;
    for (const ghost of [...ghosts]) {
      const ball = ghost.ball;
      ghost.left -= dt;
      if (ghost.left <= 0 || ball.y > PINBALL_GEOMETRY.drainY) { ghosts.splice(ghosts.indexOf(ghost), 1); continue; }
      ball.vy += 1.05 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.angle += Math.hypot(ball.vx, ball.vy) / ball.radius * dt;
      this.ball = ball;
      this.resolveOuterWalls();
      this.resolveBumpers();
      this.resolveFlipper('left', this.leftFlipperProgress, leftOmega);
      this.resolveFlipper('right', this.rightFlipperProgress, rightOmega);
      ball.vx = clamp(ball.vx, -1.2, 1.2); ball.vy = clamp(ball.vy, -1.5, 1.5);
    }
    this.ball = real;
  }

  private launch(): void {
    this.resetStuckTracking();
    this.extras.ballLost();
    this.ballMode = 'LAUNCHER';
    this.leftFlipperProgress = 0;
    this.rightFlipperProgress = 0;
    this.ball = { x: PINBALL_GEOMETRY.launcherX, y: PINBALL_GEOMETRY.launcherStartY, vx: 0, vy: -LAUNCHER_RISE_SPEED, radius: BALL_RADIUS, angle: 0, spin: 0, ax: 0, ay: 1.05 };
  }

  private updateStuckBallWatchdog(deltaMs: number, before: { x: number; y: number }): void {
    if (this.ballMode !== 'PLAYFIELD' || this.cooldownMs > 0 || !this.isActive || this.topWall !== undefined) {
      this.resetStuckTracking();
      return;
    }
    if (this.stuckElapsedMs === 0) {
      this.stuckStartX = before.x;
      this.stuckStartY = before.y;
    }
    this.stuckPath += this.physicsTravelledThisStep;
    this.stuckElapsedMs += deltaMs;
    if (this.stuckElapsedMs < PINBALL_STUCK_WINDOW_MS) return;
    const netMovement = Math.hypot(this.ball.x - this.stuckStartX, this.ball.y - this.stuckStartY);
    if (this.stuckPath <= PINBALL_STUCK_MOVEMENT_THRESHOLD && netMovement <= PINBALL_STUCK_MOVEMENT_THRESHOLD) {
      this.teleportStuckBall();
      this.stuckTeleportCountValue += 1;
    }
    this.resetStuckTracking();
  }

  private teleportStuckBall(): void {
    const parts = this.board.floors[this.floor].filter(part => part.placed);
    const sockets = this.board.attachmentPointsByFloor[this.floor];
    let position: { x: number; y: number } | null = null;
    for (let attempt = 0; attempt < 96; attempt += 1) {
      const candidate = { x: .14 + this.stuckRng.next() * .70, y: .12 + this.stuckRng.next() * .44 };
      if (pinballNeedsCenterRescue(candidate.x, candidate.y)) continue;
      const clearOfBumpers = PINBALL_BUMPERS.every(item => Math.hypot((candidate.x - item.x) * 1.5, candidate.y - item.y) > item.radius + BALL_RADIUS + .025);
      const clearOfParts = parts.every(item => Math.hypot((candidate.x - item.x) * 1.5, candidate.y - item.y) > .085);
      const clearOfSockets = sockets.every(item => Math.hypot((candidate.x - item.x) * 1.5, candidate.y - item.y) > .065);
      if (clearOfBumpers && clearOfParts && clearOfSockets) { position = candidate; break; }
    }
    // The open upper-center area is a safe fallback if an edited board densely covers candidates.
    position ??= { x: .50, y: .12 };
    this.ball.x = position.x;
    this.ball.y = position.y;
    this.ball.vx = (this.stuckRng.next() - .5) * .12;
    this.ball.vy = -.24;
    this.ball.ax = 0;
    this.ball.ay = 1.05;
    this.ball.spin = 0;
  }

  private resetStuckTracking(): void {
    this.stuckElapsedMs = 0;
    this.stuckPath = 0;
    this.stuckStartX = this.ball.x;
    this.stuckStartY = this.ball.y;
  }

  get stuckTeleportCount(): number { return this.stuckTeleportCountValue; }
  get stuckTrackingElapsedMs(): number { return this.stuckElapsedMs; }

  private stepPhysics(seconds: number): void {
    this.physicsTravelledThisStep = 0;
    const substeps = Math.max(1, Math.ceil(seconds / .003));
    const dt = seconds / substeps;
    for (let i = 0; i < substeps; i += 1) {
      const movementStartX = this.ball.x;
      const movementStartY = this.ball.y;
      for (const [id, cooldown] of this.partCooldowns) this.partCooldowns.set(id, Math.max(0, cooldown - dt));
      if (this.ballMode === 'LAUNCHER') {
        this.ball.x = PINBALL_GEOMETRY.launcherX;
        this.ball.y -= LAUNCHER_RISE_SPEED * dt;
        this.ball.angle += (LAUNCHER_RISE_SPEED / this.ball.radius) * dt;
        if (this.ball.y <= PINBALL_GEOMETRY.launcherReleaseY) {
          this.ballMode = 'PLAYFIELD';
          this.ball.x = PINBALL_GEOMETRY.rightWall - this.ball.radius * 1.5;
          this.ball.y = PINBALL_GEOMETRY.launcherReleaseY;
          this.ball.vx = -.38;
          this.ball.vy = .02;
        }
        if (this.ballMode === 'PLAYFIELD') this.physicsTravelledThisStep += Math.hypot(this.ball.x - movementStartX, this.ball.y - movementStartY);
        continue;
      }

      const leftBefore = this.leftFlipperProgress;
      const rightBefore = this.rightFlipperProgress;
      let previousBallX = this.ball.x;
      let previousBallY = this.ball.y;
      this.leftFlipperProgress = approach(this.leftFlipperProgress, this.leftFlipper ? 1 : 0, FLIPPER_SWING_RATE * (this.events.heavyBall ? .6 : 1) * dt);
      this.rightFlipperProgress = approach(this.rightFlipperProgress, this.rightFlipper ? 1 : 0, FLIPPER_SWING_RATE * (this.events.heavyBall ? .6 : 1) * dt);
      const leftOmega = (flipperAngle('left', this.leftFlipperProgress) - flipperAngle('left', leftBefore)) / dt;
      const rightOmega = (flipperAngle('right', this.rightFlipperProgress) - flipperAngle('right', rightBefore)) / dt;

      this.ball.vx += (this.ball.ax ?? 0) * dt;
      this.ball.vy += (this.ball.ay ?? 1.05) * dt;
      this.ball.x += this.ball.vx * dt;
      this.ball.y += this.ball.vy * dt;
      this.ball.angle += (Math.hypot(this.ball.vx, this.ball.vy) / this.ball.radius) * dt + this.ball.spin * dt;
      this.ball.spin *= Math.pow(.995, dt * 60);

      if (pinballNeedsCenterRescue(this.ball.x, this.ball.y)) {
        this.ball.x = PINBALL_GEOMETRY.playfieldCenterX;
        // Treat the rescue as a teleport rather than a swept table crossing.
        previousBallX = this.ball.x;
        previousBallY = this.ball.y;
      }

      // Touching Floor 1's ceiling routes through the Floor 2 bottom hole.
      // The board helper launches the ball upward while preserving x and acceleration.
      if (this.floor === 1 && this.board.secondFloor && this.ball.vy < 0 && this.ball.y - this.ball.radius <= PINBALL_GEOMETRY.topWall) {
        this.floor = this.board.transitionFloor(this.ball, 1);
        previousBallX = this.ball.x;
        previousBallY = this.ball.y;
      }

      this.resolveOuterWalls();
      this.extras.updateNulls();
      this.resolveBumpers();
      this.resolveBoardParts(leftBefore, rightBefore, dt, previousBallX, previousBallY);
      if (!this.isActive) return;
      this.extras.step(dt);
      if (this.extras.ghosts.length) this.stepGhosts(dt, leftOmega, rightOmega);
      if (this.extras.caughtBy !== null) return;
      this.resolveFlipper('left', this.leftFlipperProgress, leftOmega);
      this.resolveFlipper('right', this.rightFlipperProgress, rightOmega);

      if (this.ball.y > PINBALL_GEOMETRY.drainY) {
        if (this.floor === 2 && this.board.secondFloor) this.floor = this.board.transitionFloor(this.ball, 2);
        else { this.drainBall(); return; }
      }
      this.ball.vx = clamp(this.ball.vx, -1.2, 1.2);
      this.ball.vy = clamp(this.ball.vy, -1.5, 1.5);
      this.physicsTravelledThisStep += Math.hypot(this.ball.x - movementStartX, this.ball.y - movementStartY);
    }
  }

  private resolveOuterWalls(): void {
    const left = PINBALL_GEOMETRY.leftWall, right = PINBALL_GEOMETRY.rightWall;
    const top = this.topWall ?? PINBALL_GEOMETRY.topWall, lower = PINBALL_GEOMETRY.lowerWallY;
    if (this.ball.y < lower) {
      resolveStaticSegment(this.ball, left, top, right, top);
      resolveStaticSegment(this.ball, left, top, left, lower);
      resolveStaticSegment(this.ball, right, top, right, lower);
    }
    resolveStaticSegment(this.ball, ...PINBALL_GEOMETRY.leftGuide[0], ...PINBALL_GEOMETRY.leftGuide[1]);
    resolveStaticSegment(this.ball, ...PINBALL_GEOMETRY.rightGuide[0], ...PINBALL_GEOMETRY.rightGuide[1]);
  }
  private resolveBumpers(): void {
    this.board.floors[this.floor].filter(part => part.placed && (part.type === 'BUMPER' || part.type === 'NEGATIVE_BUMPER') && !this.extras.isMuted(part)).forEach(part => this.resolveBumper({ x: part.x, y: part.y, radius: .029 }, part.id, () => this.scorePart(part, part.points ?? GAME_CONFIG.pinball.bumperPoints)));
  }

  private resolveBumper(bumper: { x: number; y: number; radius: number }, id: number, pay: () => void): void {
    const px = this.ball.x * 1.5;
    const bx = bumper.x * 1.5;
    let dx = px - bx;
    let dy = this.ball.y - bumper.y;
    let distance = Math.hypot(dx, dy);
    const contactRadius = bumper.radius + this.ball.radius;
    if (distance >= contactRadius) return;
    if (distance < 1e-8) { dx = 0; dy = -1; distance = 1; }
    const nx = dx / distance, ny = dy / distance;
    const normalVelocity = this.ball.vx * 1.5 * nx + this.ball.vy * ny;
    if (normalVelocity < 0) {
      const restitution = .92;
      const impulse = -(1 + restitution) * normalVelocity;
      this.ball.vx += impulse * nx / 1.5;
      this.ball.vy += impulse * ny;
      this.ball.spin += (nx * this.ball.vy - ny * this.ball.vx * 1.5) * 1.25;
    }
    const resolvedDistance = contactRadius;
    this.ball.x = bumper.x + nx * resolvedDistance / 1.5;
    this.ball.y = bumper.y + ny * resolvedDistance;
    if ((this.partCooldowns.get(id) ?? 0) === 0) {
      pay();
      this.partCooldowns.set(id, .18);
    }
  }

  private resolveBoardParts(leftBefore: number, rightBefore: number, dt: number, previousBallX: number, previousBallY: number): void {
    for (const part of this.board.floors[this.floor]) {
      if (!part.placed) continue;
      if (part.type === 'BUMPER' || part.type === 'NEGATIVE_BUMPER' || isExtraPart(part.type)) continue;
      if (this.extras.isMuted(part) || this.extras.covered(part)) continue;
      if (part.flipperSide) {
        this.resolveBoardFlipper(part, part.flipperSide === 'left' ? this.leftFlipperProgress : this.rightFlipperProgress, part.flipperSide === 'left' ? leftBefore : rightBefore, dt);
        continue;
      }
      const currentX = this.ball.x * 1.5, currentY = this.ball.y;
      const previousX = previousBallX * 1.5, previousY = previousBallY;
      const linear = pinballPartLinearSegment(part);
      const closest = linear
        ? closestPoint(currentX, currentY, linear[0] * 1.5, linear[1], linear[2] * 1.5, linear[3])
        : closestPoint(part.x * 1.5, part.y, previousX, previousY, currentX, currentY);
      let dx = linear ? closest.x - currentX : closest.x - part.x * 1.5, dy = linear ? closest.y - currentY : closest.y - part.y;
      let distance = Math.hypot(dx, dy);
      const passThrough = part.type === 'PASS_THROUGH' || part.type === 'SPEED_KICK' || part.type === 'BOOST_RAIL' || part.type === 'DRAIN_HOLE' || part.type === 'SPEED_DAMPER';
      const partRadius = passThrough ? .04 : .03;
      const contactRadius = partRadius + this.ball.radius;
      if (distance > contactRadius) continue;
      if (distance < 1e-8) {
        const travelX = currentX - previousX, travelY = currentY - previousY;
        const travel = Math.hypot(travelX, travelY) || 1;
        dx = -travelX / travel; dy = -travelY / travel; distance = 1;
      }
      const nx = dx / distance, ny = dy / distance;
      // Cooldowns suppress repeated effects, never the physical collision.
      if (!passThrough) {
        this.ball.x = (part.x * 1.5 + nx * contactRadius) / 1.5;
        this.ball.y = part.y + ny * contactRadius;
        const normalVelocity = this.ball.vx * 1.5 * nx + this.ball.vy * ny;
        if (normalVelocity < 0) {
          const restitution = part.type === 'TWO_WAY_PISTON' ? .45 : .15;
          const impulse = -(1 + restitution) * normalVelocity;
          this.ball.vx += impulse * nx / 1.5;
          this.ball.vy += impulse * ny;
        }
      }
      if ((this.partCooldowns.get(part.id) ?? 0) > 0) continue;
      if (part.points !== null) this.scorePart(part);
      if ((part.type === 'DRAIN' && part.y > .7) || part.type === 'DRAIN_HOLE') { this.drainBall(); return; }
      if (part.type === 'TWO_WAY_PISTON') {
        const kick = part.floor === 2 ? 1.5 : 1;
        this.ball.vx += (nx || (part.x < .5 ? 1 : -1)) * .32 * kick;
        this.ball.vy -= Math.abs(ny || 1) * .24 * kick;
      } else if (part.type === 'SPEED_KICK') {
        const kick = part.floor === 2 ? 1.5 : 1;
        const speed = Math.hypot(this.ball.vx * 1.5, this.ball.vy);
        const directionX = speed > 1e-8 ? this.ball.vx * 1.5 / speed : 0;
        const directionY = speed > 1e-8 ? this.ball.vy / speed : -1;
        const boost = this.bossRules.signFlip ? -Math.min(speed * .5, .18 * kick) : .18 * kick;
        this.ball.vx += directionX * boost / 1.5;
        this.ball.vy += directionY * boost;
      } else if (part.type === 'BOOST_RAIL') {
        const kick = part.floor === 2 ? 1.5 : 1;
        const direction = pinballPartKickVector(part);
        const speed = Math.max(.05, Math.hypot(this.ball.vx * 1.5, this.ball.vy) + (this.bossRules.signFlip ? -.18 : .18) * kick);
        this.ball.vx = direction.x * speed / 1.5;
        this.ball.vy = direction.y * speed;
      } else if (part.type === 'SPEED_DAMPER') {
        const slowdown = .45 * (part.floor === 2 ? 1.5 : 1);
        const factor = this.bossRules.signFlip ? 1 + slowdown * .5 : 1 - slowdown;
        this.ball.vx *= factor;
        this.ball.vy *= factor;
      } else if (part.type === 'PASS_THROUGH') {
        const kick = part.floor === 2 ? 1.5 : 1;
        const direction = pinballPartKickVector(part);
        this.ball.vx += direction.x * .18 * kick;
        this.ball.vy += direction.y * .18 * kick - .24 * kick;
      } else if (part.type === 'DRAIN') {
        this.ball.vx += (part.x < .5 ? 1 : -1) * .12;
        this.ball.vy += .18;
      }
      if (part.type === 'PASS_THROUGH' && this.board.secondFloor) {
        this.floor = this.board.transitionFloor(this.ball, this.floor);
        this.ball.vy = this.floor === 2 ? -Math.abs(this.ball.vy) : Math.abs(this.ball.vy);
      }
      this.partCooldowns.set(part.id, .2);
    }
  }

  private resolveBoardFlipper(part: PinballPart, progress: number, previousProgress: number, dt: number): void {
    const segment = pinballPartFlipperSegment(part, progress), priorSegment = pinballPartFlipperSegment(part, previousProgress);
    if (!segment || !priorSegment) return;
    const closest = closestPoint(this.ball.x * 1.5, this.ball.y, segment[0] * 1.5, segment[1], segment[2] * 1.5, segment[3]);
    let nx = this.ball.x * 1.5 - closest.x, ny = this.ball.y - closest.y, distance = Math.hypot(nx, ny);
    const contactRadius = this.ball.radius + (part.flipperSize === 'large' ? .014 : .009);
    if (distance >= contactRadius) return;
    if (distance < 1e-8) { nx = 0; ny = -1; distance = 1; }
    nx /= distance; ny /= distance;
    const surfaceVx = ((segment[0] - priorSegment[0]) + ((segment[2] - segment[0]) - (priorSegment[2] - priorSegment[0])) * closest.t) * 1.5 / dt;
    const surfaceVy = ((segment[1] - priorSegment[1]) + ((segment[3] - segment[1]) - (priorSegment[3] - priorSegment[1])) * closest.t) / dt;
    const relativeNormalVelocity = (this.ball.vx * 1.5 - surfaceVx) * nx + (this.ball.vy - surfaceVy) * ny;
    if (relativeNormalVelocity < 0) {
      const impulse = -relativeNormalVelocity * (this.extras.heavy > 0 ? .7 : 1);
      this.ball.vx += impulse * nx / 1.5; this.ball.vy += impulse * ny;
      this.ball.spin += (nx * (this.ball.vy - surfaceVy) - ny * (this.ball.vx * 1.5 - surfaceVx)) * 1.5;
      if ((this.partCooldowns.get(part.id) ?? 0) === 0 && part.points !== null) this.scorePart(part);
      this.partCooldowns.set(part.id, .18);
    }
    this.ball.x = (closest.x + nx * contactRadius) / 1.5; this.ball.y = closest.y + ny * contactRadius;
  }

  private resolveFlipper(side: PinballSide, progress: number, angularVelocity: number): void {
    const [x1, y1, x2, y2] = pinballFlipperSegment(side, progress);
    const closest = closestPoint(this.ball.x * 1.5, this.ball.y, x1 * 1.5, y1, x2 * 1.5, y2);
    let nx = this.ball.x * 1.5 - closest.x;
    let ny = this.ball.y - closest.y;
    let distance = Math.hypot(nx, ny);
    const contactRadius = this.ball.radius + FLIPPER_COLLISION_RADIUS;
    if (distance >= contactRadius) return;
    if (distance < 1e-8) { nx = 0; ny = -1; distance = 1; }
    nx /= distance; ny /= distance;
    const angle = flipperAngle(side, progress);
    const radiusAlong = FLIPPER_LENGTH * closest.t;
    const surfaceVx = -Math.sin(angle) * radiusAlong * 1.5 * angularVelocity;
    const surfaceVy = Math.cos(angle) * radiusAlong * angularVelocity;
    const relativeNormalVelocity = (this.ball.vx * 1.5 - surfaceVx) * nx + (this.ball.vy - surfaceVy) * ny;
    // Zero restitution: a resting flipper does not launch the ball. Only its
    // instantaneous swing velocity can add energy to a contacted ball.
    if (relativeNormalVelocity < 0) {
      const impulse = -relativeNormalVelocity * (this.extras.heavy > 0 ? .7 : 1);
      this.ball.vx += impulse * nx / 1.5;
      this.ball.vy += impulse * ny;
      this.ball.spin += (nx * (this.ball.vy - surfaceVy) - ny * (this.ball.vx * 1.5 - surfaceVx)) * 1.5;
    }
    this.ball.x = (closest.x + nx * contactRadius) / 1.5;
    this.ball.y = closest.y + ny * contactRadius;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) { this.leftFlipper = false; this.rightFlipper = false; }
  }
  pressFlipper(side: PinballSide): void {
    if (!this.enabled) return;
    if (side === 'left') this.leftFlipper = true; else this.rightFlipper = true;
  }
  releaseFlipper(side: PinballSide): void { if (side === 'left') this.leftFlipper = false; else this.rightFlipper = false; }
  applyDrainMultiplier(multiplier: number): void { this.currentMultiplier = Math.max(0, multiplier); }
  addScore(points: number): void {
    this.earnedValue += Math.max(0, points);
    this.score = Math.max(0, this.score + points);
    this.soulRemainder += Math.max(0, points);
    if (this.score >= PINBALL_SCORE_CLEAR_THRESHOLD) {
      this.score = PINBALL_SCORE_AFTER_CLEAR;
      this.scoreThresholdReached = true;
    }
  }
  consumeScoreThreshold(): boolean { const reached = this.scoreThresholdReached; this.scoreThresholdReached = false; return reached; }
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
    this.drains += 1; this.charmRun = 0;
    if (this.drains > (this.events.freeDrains ?? 0)) this.heartLosses += GAME_CONFIG.pinball.drainHeartPenalty;
    this.bossEvents.push('drain');
    this.extras.ghosts.length = 0;
    this.cooldownMs = this.drains <= (this.events.instantRelaunches ?? 0) ? 150 : GAME_CONFIG.pinball.drainCooldownMs / (this.events.fastRelaunch ? 2 : 1) + (this.events.heavyBall ? 750 : 0);
    this.isActive = false;
    return true;
  }
  relaunch(): void { if (this.enabled && this.cooldownMs === 0) { this.isActive = true; this.launch(); } }
  consumeHeartLosses(): number { const amount = this.heartLosses; this.heartLosses = 0; return amount; }
  get cooldownRemainingMs(): number { return this.cooldownMs; }
}

export function pinballFlipperSegment(side: PinballSide, raised: boolean | number): [number, number, number, number] {
  const progress = typeof raised === 'boolean' ? Number(raised) : clamp(raised, 0, 1);
  const [pivotX, pivotY] = side === 'left' ? PINBALL_GEOMETRY.leftHinge : PINBALL_GEOMETRY.rightHinge;
  const angle = flipperAngle(side, progress);
  return [pivotX, pivotY, pivotX + Math.cos(angle) * FLIPPER_LENGTH, pivotY + Math.sin(angle) * FLIPPER_LENGTH];
}

export function pinballFlipperSurfaceVelocity(side: PinballSide, progress: number, angularVelocity: number, pointT = 1): { x: number; y: number } {
  if (angularVelocity === 0) return { x: 0, y: 0 };
  const angle = flipperAngle(side, clamp(progress, 0, 1));
  const radius = FLIPPER_LENGTH * clamp(pointT, 0, 1);
  return { x: -Math.sin(angle) * radius * 1.5 * angularVelocity, y: Math.cos(angle) * radius * angularVelocity };
}

function flipperAngle(side: PinballSide, progress: number): number {
  return side === 'left' ? .04 + (-.38 - .04) * progress : Math.PI - .04 + .42 * progress;
}
function resolveStaticSegment(ball: PinballBall, ax: number, ay: number, bx: number, by: number): void {
  const closest = closestPoint(ball.x * 1.5, ball.y, ax * 1.5, ay, bx * 1.5, by);
  let nx = ball.x * 1.5 - closest.x;
  let ny = ball.y - closest.y;
  let distance = Math.hypot(nx, ny);
  if (distance >= ball.radius) return;
  if (distance < 1e-8) {
    const dx = (bx - ax) * 1.5, dy = by - ay;
    const length = Math.hypot(dx, dy) || 1;
    nx = -dy / length; ny = dx / length; distance = 1;
  }
  nx /= distance; ny /= distance;
  const normalVelocity = ball.vx * 1.5 * nx + ball.vy * ny;
  if (normalVelocity < 0) {
    ball.vx -= normalVelocity * nx / 1.5;
    ball.vy -= normalVelocity * ny;
  }
  ball.x = (closest.x + nx * ball.radius) / 1.5;
  ball.y = closest.y + ny * ball.radius;
}
function closestPoint(px: number, py: number, ax: number, ay: number, bx: number, by: number): { x: number; y: number; t: number } {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return { x: ax + dx * t, y: ay + dy * t, t };
}
function approach(value: number, target: number, amount: number): number { return value < target ? Math.min(target, value + amount) : Math.max(target, value - amount); }
function clamp(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)); }

export type PinballWidgetModel = IMinigameDrain;
