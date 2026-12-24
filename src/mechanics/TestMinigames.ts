import { chessMovesPerTurn, chessVictorySouls, poolShotSeconds, poolVictorySouls } from './MinigameRules';

export const minigameSlowFactor = (stacks: number): number => 1 - Math.min(3, Math.max(0, Math.floor(stacks))) * .2;
export class ActiveMinigameAbility {
  activeRemainingMs = 0;
  cooldownRemainingMs = 0;
  readonly effectDurationMs = 3_000;
  activate(stacks: number, cooldownDurationMs: number): boolean {
    if (stacks < 1 || this.cooldownRemainingMs > 0 || this.activeRemainingMs > 0) return false;
    this.activeRemainingMs = this.effectDurationMs;
    this.cooldownRemainingMs = Math.max(1, Number.isFinite(cooldownDurationMs) ? cooldownDurationMs : 1);
    return true;
  }
  tick(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    this.activeRemainingMs = Math.max(0, this.activeRemainingMs - deltaMs);
    this.cooldownRemainingMs = Math.max(0, this.cooldownRemainingMs - deltaMs);
  }
  get active(): boolean { return this.activeRemainingMs > 0; }
}

export type ChessSide = 'white' | 'black';
export type ChessPieceKind = 'K' | 'Q' | 'B' | 'N' | 'R' | 'P';
export type ChessPromotionPiece = Exclude<ChessPieceKind, 'K' | 'P'>;
export interface ChessPiece { readonly side: ChessSide; readonly kind: ChessPieceKind; }
export type ChessBoard = (ChessPiece | null)[];
export type ChessOutcome = 'PLAYING' | 'STALEMATE' | 'CHECKMATE_WIN' | 'CHECKMATE_LOSS';
export const initialChessBoard = (backlineStacks = 0, pawnStacks = 0, random: () => number = Math.random, playerSide: ChessSide = 'white', boonBacklineStacks = 0, boonPawnStacks = 0): ChessBoard => {
  const board: ChessBoard = Array(64).fill(null);
  const opponentSide: ChessSide = playerSide === 'white' ? 'black' : 'white';
  const playerBackRank = playerSide === 'white' ? 0 : 7;
  const opponentBackRank = opponentSide === 'white' ? 0 : 7;
  board[playerBackRank * 8 + 3] = { side: playerSide, kind: 'Q' }; board[playerBackRank * 8 + 4] = { side: playerSide, kind: 'K' };
  board[opponentBackRank * 8 + 3] = { side: opponentSide, kind: 'Q' }; board[opponentBackRank * 8 + 4] = { side: opponentSide, kind: 'K' };
  const backline = Number.isFinite(backlineStacks) ? Math.max(0, Math.min(3, Math.floor(backlineStacks))) : 0;
  const boonBackline = Number.isFinite(boonBacklineStacks) ? Math.max(0, Math.min(3, Math.floor(boonBacklineStacks))) : 0;
  const backlinePieces: readonly (readonly [number, ChessPieceKind])[] = [
    ...(backline >= 1 ? [[2, 'B'], [5, 'B']] as const : []),
    ...(backline >= 2 ? [[1, 'N'], [6, 'N']] as const : []),
    ...(backline >= 3 ? [[0, 'R'], [7, 'R']] as const : []),
  ];
  const boonBacklinePieces: readonly (readonly [number, ChessPieceKind])[] = [
    ...(boonBackline >= 1 ? [[2, 'B'], [5, 'B']] as const : []),
    ...(boonBackline >= 2 ? [[1, 'N'], [6, 'N']] as const : []),
    ...(boonBackline >= 3 ? [[0, 'R'], [7, 'R']] as const : []),
  ];
  for (const [column, kind] of backlinePieces) {
    const square = (opponentSide === 'white' ? 0 : 7) * 8 + column;
    if (!board[square]) board[square] = { side: opponentSide, kind };
  }
  for (const side of [playerSide, opponentSide]) {
    const backRank = side === 'white' ? 0 : 7;
    for (const [column, kind] of boonBacklinePieces) {
      const square = backRank * 8 + column;
      if (!board[square]) board[square] = { side, kind };
    }
  }
  const pawnStacksSafe = Number.isFinite(pawnStacks) ? Math.max(0, Math.min(4, Math.floor(pawnStacks))) : 0;
  const boonPawnStacksSafe = Number.isFinite(boonPawnStacks) ? Math.max(0, Math.min(4, Math.floor(boonPawnStacks))) : 0;
  const addRandomPawns = (side: ChessSide, count: number) => {
    const frontlineRank = side === playerSide ? 1 : 6;
    const open = Array.from({ length: 8 }, (_, column) => frontlineRank * 8 + column).filter(square => board[square] === null);
    const pawnCount = Math.min(open.length, count);
    for (let index = 0; index < pawnCount; index += 1) {
      const roll = random();
      const pick = Math.min(open.length - 1, Math.max(0, Math.floor((Number.isFinite(roll) ? roll : 0) * open.length)));
      const [square] = open.splice(pick, 1);
      if (square !== undefined && !board[square]) board[square] = { side, kind: 'P' };
    }
  };
  addRandomPawns(opponentSide, 2 * pawnStacksSafe);
  for (const side of [playerSide, opponentSide]) {
    addRandomPawns(side, 2 * boonPawnStacksSafe);
  }
  return board;
};
const file = (square: number) => square % 8;
const rank = (square: number) => Math.floor(square / 8);
const inside = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8;

/** Small playable king/queen chess position used by Chester's Favorite Game. */
export class ChesterChessGame {
  board: ChessBoard;
  outcome: ChessOutcome = 'PLAYING';
  playerTurn = true;
  waitingForTargetClears = false;
  validClearProgress = 0;
  /** RuleShift: which piece each piece moves like this turn, one table per side. */
  shift: Readonly<Record<ChessSide, Readonly<Record<ChessPieceKind, ChessPieceKind>>>> | null = null;
  private shifting = false;
  setRuleShift(active: boolean): void {
    if (active === this.shifting) return;
    this.shifting = active;
    if (active) this.rollShift(); else this.shift = null;
  }
  private rollShift(): void {
    const kinds: ChessPieceKind[] = ['Q', 'R', 'B', 'N'];
    const table = (offset: number) => ({ K: 'K', P: 'P', ...Object.fromEntries(kinds.map((kind, index) => [kind, kinds[(index + offset) % 4]!])) }) as Record<ChessPieceKind, ChessPieceKind>;
    const own = 1 + Math.min(2, Math.floor(this.random() * 3)), other = own % 3 + 1;
    this.shift = { white: table(own), black: table(other) };
    // A table that would leave either side without a move is skipped for this turn.
    if (this.outcome === 'PLAYING' && (!this.hasMoves(this.playerSide) || !this.hasMoves(this.opponentSide))) this.shift = null;
  }
  private movesLike(piece: ChessPiece): ChessPieceKind { return this.shift?.[piece.side][piece.kind] ?? piece.kind; }
  get validClearCount(): number { return Math.floor(this.validClearProgress); }
  constructor(readonly stacks: number, private readonly random: () => number = () => 0, readonly backlineStacks = 0, readonly pawnStacks = 0, readonly playerSide: ChessSide = 'white', readonly boonBacklineStacks = 0, readonly boonPawnStacks = 0, readonly randomPromotionStacks = 0) {
    this.board = initialChessBoard(backlineStacks, pawnStacks, random, playerSide, boonBacklineStacks, boonPawnStacks);
    if (this.opponentSide === 'white') this.enemyMove(); // White opens, even when the AI owns White.
    this.promoteRandomPlayerPawn(randomPromotionStacks);
  }
  get opponentSide(): ChessSide { return this.playerSide === 'white' ? 'black' : 'white'; }
  promoteRandomPlayerPawn(stacks = 1): number {
    const pawns = this.board.flatMap((piece, square) => piece?.side === this.playerSide && piece.kind === 'P' ? [square] : []);
    const count = Math.min(pawns.length, Math.max(0, Math.floor(Number.isFinite(stacks) ? stacks : 0)));
    const promotionKinds: readonly ChessPromotionPiece[] = ['Q', 'R', 'B', 'N'];
    let promoted = 0;
    for (let index = 0; index < count; index += 1) {
      const pawnIndex = Math.min(pawns.length - 1, Math.max(0, Math.floor(this.random() * pawns.length)));
      const [square] = pawns.splice(pawnIndex, 1);
      if (square === undefined) break;
      const kindIndex = Math.min(promotionKinds.length - 1, Math.max(0, Math.floor(this.random() * promotionKinds.length)));
      this.board[square] = { side: this.playerSide, kind: promotionKinds[kindIndex]! };
      promoted += 1;
    }
    return promoted;
  }
  get movesPerEnemyTurn(): number { return chessMovesPerTurn(this.stacks); }
  get chamberClockPaused(): boolean { return this.playerTurn && !this.waitingForTargetClears && this.outcome === 'PLAYING'; }
  legalMoves(from: number, side: ChessSide = this.playerSide): number[] {
    const piece = this.board[from]; if (!piece || piece.side !== side) return [];
    const result: number[] = [];
    const kind = this.movesLike(piece);
    const add = (f: number, r: number) => {
      if (!inside(f, r)) return false;
      const to = r * 8 + f, occupied = this.board[to];
      if (!occupied || occupied.side !== side && occupied.kind !== 'K') result.push(to);
      return !occupied;
    };
    if (kind === 'P') {
      const direction = side === 'white' ? 1 : -1;
      const nextRank = rank(from) + direction;
      if (inside(file(from), nextRank) && !this.board[nextRank * 8 + file(from)]) {
        result.push(nextRank * 8 + file(from));
        const startRank = side === 'white' ? 1 : 6;
        const doubleRank = nextRank + direction;
        if (rank(from) === startRank && inside(file(from), doubleRank) && !this.board[doubleRank * 8 + file(from)]) result.push(doubleRank * 8 + file(from));
      }
      for (const df of [-1, 1]) {
        const f = file(from) + df, r = nextRank;
        if (!inside(f, r)) continue;
        const target = this.board[r * 8 + f];
        if (target && target.side !== side && target.kind !== 'K') result.push(r * 8 + f);
      }
    } else if (kind === 'N') {
      for (const [df, dr] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) add(file(from) + df!, rank(from) + dr!);
    } else {
      const dirs = kind === 'K' ? [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]
        : kind === 'R' ? [[-1,0],[0,-1],[0,1],[1,0]]
          : kind === 'B' ? [[-1,-1],[-1,1],[1,-1],[1,1]]
            : [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
      for (const [df, dr] of dirs) {
        let f = file(from) + df!, r = rank(from) + dr!;
        while (inside(f, r)) {
          const clear = add(f, r);
          if (kind === 'K' || !clear) break;
          f += df!; r += dr!;
        }
      }
    }
    return result.filter(to => {
      const copy = [...this.board]; copy[to] = copy[from]!; copy[from] = null;
      const king = copy.findIndex(item => item?.side === side && item.kind === 'K');
      return king >= 0 && !this.isAttacked(king, side === 'white' ? 'black' : 'white', copy);
    });
  }
  private isAttacked(square: number, by: ChessSide, board: ChessBoard): boolean {
    for (let from = 0; from < 64; from++) {
      const piece = board[from]; if (!piece || piece.side !== by) continue;
      const kind = this.movesLike(piece);
      const df = Math.abs(file(square) - file(from)), dr = Math.abs(rank(square) - rank(from));
      if (kind === 'K' && Math.max(df, dr) === 1) return true;
      if (kind === 'N' && df * dr === 2) return true;
      if (kind === 'P' && dr === 1 && df === 1 && rank(square) - rank(from) === (by === 'white' ? 1 : -1)) return true;
      const straight = df === 0 || dr === 0, diagonal = df === dr;
      if ((kind === 'Q' && (straight || diagonal)) || (kind === 'R' && straight) || (kind === 'B' && diagonal)) {
        const sf = Math.sign(file(square) - file(from)), sr = Math.sign(rank(square) - rank(from));
        let f = file(from) + sf, r = rank(from) + sr, clear = true;
        while (f !== file(square) || r !== rank(square)) { if (board[r * 8 + f]) { clear = false; break; } f += sf; r += sr; }
        if (clear) return true;
      }
    }
    return false;
  }
  private hasMoves(side: ChessSide): boolean { return this.board.some((piece, from) => piece?.side === side && this.legalMoves(from, side).length > 0); }
  private resolveNoMoves(side: ChessSide): ChessOutcome {
    const king = this.board.findIndex(piece => piece?.side === side && piece.kind === 'K');
    const checked = king >= 0 && this.isAttacked(king, side === 'white' ? 'black' : 'white', this.board);
    if (checked) this.outcome = side === this.playerSide ? 'CHECKMATE_LOSS' : 'CHECKMATE_WIN';
    else { this.reset(); return 'STALEMATE'; }
    return this.outcome;
  }
  evaluatePlayerPosition(): ChessOutcome { return this.hasMoves(this.playerSide) ? 'PLAYING' : this.resolveNoMoves(this.playerSide); }
  move(from: number, to: number): ChessOutcome {
    if (this.outcome !== 'PLAYING' || !this.playerTurn || !this.legalMoves(from, this.playerSide).includes(to)) return this.outcome;
    this.board[to] = this.board[from]; this.board[from] = null;
    if (!this.hasMoves(this.opponentSide)) return this.resolveNoMoves(this.opponentSide);
    this.playerTurn = false; this.waitingForTargetClears = true; this.validClearProgress = 0;
    return this.outcome;
  }
  validTargetCleared(timeScale = 1): ChessOutcome {
    if (!this.waitingForTargetClears || this.outcome !== 'PLAYING') return this.outcome;
    this.validClearProgress += Math.max(0, Math.min(1, Number.isFinite(timeScale) ? timeScale : 1));
    if (this.validClearProgress < this.movesPerEnemyTurn) return this.outcome;
    this.waitingForTargetClears = false;
    this.enemyMove();
    this.validClearProgress = 0;
    this.playerTurn = true;
    if (this.shifting && this.outcome === 'PLAYING') this.rollShift();
    return this.outcome;
  }
  /** Resolve an enemy move; when no reply exists, distinguish stalemate from mate. */
  enemyMove(): ChessOutcome {
    const moves = this.board.flatMap((piece, from) => piece?.side === this.opponentSide ? this.legalMoves(from, this.opponentSide).map(to => ({ from, to })) : []);
    if (!moves.length) {
      return this.resolveNoMoves(this.opponentSide);
    }
    const move = moves[Math.min(moves.length - 1, Math.floor(this.random() * moves.length))]!;
    this.board[move.to] = this.board[move.from]; this.board[move.from] = null;
    if (!this.hasMoves(this.playerSide)) return this.resolveNoMoves(this.playerSide);
    return this.outcome;
  }
  reset(): void { this.board = initialChessBoard(this.backlineStacks, this.pawnStacks, this.random, this.playerSide, this.boonBacklineStacks, this.boonPawnStacks); this.outcome = 'PLAYING'; this.playerTurn = true; this.waitingForTargetClears = false; this.validClearProgress = 0; if (this.opponentSide === 'white') this.enemyMove(); this.promoteRandomPlayerPawn(this.randomPromotionStacks); }
  get rewardSouls(): number { return chessVictorySouls(this.stacks); }
}

export interface PoolBall { readonly id: number; readonly value: number; x: number; y: number; vx: number; vy: number; pocketed: boolean; }
export interface PoolPhysicsBonuses { readonly dragStacks?: number; readonly dragReductionPerStack?: number; readonly ballBounceStacks?: number; readonly ballBouncePerStack?: number; readonly wallBounceStacks?: number; readonly wallBouncePerStack?: number; }
export function poolDragReductionPercent(stacks: number): number { return Math.min(50, Math.max(0, Math.floor(Number.isFinite(stacks) ? stacks : 0)) * 10); }
export function poolBounceRestitution(stacks: number, base: number): number { return Math.min(1, base * (1 + Math.min(5, Math.max(0, Math.floor(Number.isFinite(stacks) ? stacks : 0))) * .05)); }
export type PoolPocket = readonly [number, number];
export const POOL_POCKETS: readonly PoolPocket[] = [[.05,.08],[.5,.055],[.95,.08],[.05,.92],[.5,.945],[.95,.92]];
export type PoolOutcome = 'PLAYING' | 'CLEAR' | 'SCRATCH' | 'EARLY_EIGHT_RESET' | 'OPPONENT_WIN';
export function initialPoolBalls(): PoolBall[] {
  const balls: PoolBall[] = [{ id: 0, value: 0, x: .25, y: .5, vx: 0, vy: 0, pocketed: false }];
  let id = 1;
  for (let row = 0; row < 5; row += 1) {
    for (let column = 0; column <= row; column += 1) {
      const ballDiameter = .042;
      balls.push({ id, value: id, x: .66 + row * ballDiameter * Math.sqrt(3) / 2, y: .5 + (column - row / 2) * ballDiameter * 1000 / 560, vx: 0, vy: 0, pocketed: false });
      id += 1;
    }
  }
  return balls;
}
export const POOL_DRAIN_BUFFER = 8;
/** Solo pool simulation with pointer pull-back power, friction, pockets, scoring, and shot timer. */
export class PaulPoolGame {
  readonly balls: PoolBall[] = initialPoolBalls();
  shotRemainingMs: number;
  aiming = false;
  aimAngle = 0;
  power = 0;
  score = 0;
  opponentScore = 0;
  pockets: readonly PoolPocket[];
  /** The Brotherhood's Pool clock: 8 points, one lost each second, a Heart at zero. */
  bossScore = POOL_DRAIN_BUFFER;
  private bossRemainder = 0;
  private shifting = false;
  private wasMoving = false;
  private shiftedPhysics: PoolPhysicsBonuses | null = null;
  private missedTurn = false;
  private pendingOpponentTurn = false;
  private playerPocketCount = 0;
  private opponentPocketCount = 0;
  outcome: PoolOutcome = 'PLAYING';
  private anchor: { x: number; y: number } | null = null;
  constructor(readonly stacks: number, readonly eightBallBlight = false, private readonly onHeartLoss: () => void = () => {}, private readonly onAwardSouls: (amount: number) => void = () => {}, private readonly onRoundReset: () => void = () => {}, readonly physics: PoolPhysicsBonuses = {}, readonly opponentBlight = false, pocketRemovalStacks = 0, private readonly random: () => number = Math.random) {
    this.shotRemainingMs = poolShotSeconds(stacks) * 1_000;
    const removable = Math.min(POOL_POCKETS.length - 1, Math.max(0, Math.floor(Number.isFinite(pocketRemovalStacks) ? pocketRemovalStacks : 0)));
    const remaining = [...POOL_POCKETS];
    for (let index = 0; index < removable; index += 1) remaining.splice(Math.min(remaining.length - 1, Math.max(0, Math.floor(this.random() * remaining.length))), 1);
    this.pockets = remaining;
  }
  /** Runs the boss drain. Returns true when it just cost a Heart. Waits while a shot is being drawn or the balls roll. */
  drainBossScore(deltaMs: number, perSecond: number): boolean {
    if (this.anyMoving || this.aiming || this.outcome !== 'PLAYING' || perSecond <= 0) return false;
    this.bossRemainder += perSecond * deltaMs / 1_000;
    const whole = Math.floor(this.bossRemainder);
    this.bossRemainder -= whole;
    this.bossScore -= whole;
    if (this.bossScore > 0) return false;
    this.bossScore = POOL_DRAIN_BUFFER;
    return true;
  }
  consumeMissedTurn(): boolean { const missed = this.missedTurn; this.missedTurn = false; return missed; }
  setRuleShift(active: boolean): void { if (active === this.shifting) return; this.shifting = active; if (active) this.shiftTable(); else this.shiftedPhysics = null; }
  /** Moves one pocket somewhere else along the rail. */
  movePocket(index = Math.floor(this.random() * this.pockets.length)): void {
    const along = .12 + this.random() * .76, side = Math.floor(this.random() * 4);
    const spot: PoolPocket = side === 0 ? [along, .055] : side === 1 ? [along, .945] : side === 2 ? [.05, along] : [.95, along];
    this.pockets = this.pockets.map((pocket, at) => at === index ? spot : pocket);
  }
  private shiftTable(): void {
    for (let index = 0; index < this.pockets.length; index += 1) this.movePocket(index);
    const stacks = () => Math.floor(this.random() * 6);
    this.shiftedPhysics = { dragStacks: stacks(), ballBounceStacks: stacks(), wallBounceStacks: stacks() };
  }
  private get livePhysics(): PoolPhysicsBonuses { return this.shiftedPhysics ?? this.physics; }
  get wallRestitution(): number { return poolBounceRestitution(this.livePhysics.wallBounceStacks ?? 0, .8); }
  get ballRestitution(): number { return poolBounceRestitution(this.livePhysics.ballBounceStacks ?? 0, .85); }
  get shotSeconds(): number { return poolShotSeconds(this.stacks); }
  get striker(): PoolBall { return this.balls[0]!; }
  get cueStickGeometry(): { buttX: number; buttY: number; tipX: number; tipY: number } {
    const axisX = Math.cos(this.aimAngle), axisY = Math.sin(this.aimAngle);
    const pullback = Math.max(0, Math.min(1, this.power)) * .09;
    const tipOffset = .025 + pullback;
    const buttOffset = tipOffset + .24;
    return {
      tipX: this.striker.x - axisX * tipOffset, tipY: this.striker.y - axisY * tipOffset,
      buttX: this.striker.x - axisX * buttOffset, buttY: this.striker.y - axisY * buttOffset,
    };
  }
  pointerMove(x: number, y: number): void {
    if (x < 0 || x > 1 || y < 0 || y > 1 || this.anyMoving) return;
    const dx = x - this.striker.x, dy = y - this.striker.y;
    if (!this.aiming) this.aimAngle = Math.atan2(dy, dx);
    if (this.aiming && this.anchor) this.power = Math.min(1, Math.hypot(x - this.anchor.x, y - this.anchor.y) * 2);
  }
  pointerDown(x: number, y: number): void { if (x < 0 || x > 1 || y < 0 || y > 1 || this.anyMoving) return; this.aimAngle = Math.atan2(y - this.striker.y, x - this.striker.x); this.aiming = true; this.anchor = { x, y }; this.power = 0; }
  pointerUp(): boolean {
    if (!this.aiming || !this.anchor) return false;
    this.aiming = false; this.striker.vx = Math.cos(this.aimAngle) * this.power * .9; this.striker.vy = Math.sin(this.aimAngle) * this.power * .9; this.anchor = null; this.shotRemainingMs = this.shotSeconds * 1_000;
    if (this.opponentBlight) this.pendingOpponentTurn = true;
    return true;
  }
  cancelAim(): void { this.aiming = false; this.anchor = null; this.power = 0; }
  tick(deltaMs: number): void {
    if (this.outcome !== 'PLAYING' || deltaMs <= 0) return;
    if (!this.anyMoving && !this.aiming) {
      this.shotRemainingMs = Math.max(0, this.shotRemainingMs - deltaMs);
      if (this.shotRemainingMs === 0) { this.missedTurn = true; this.onHeartLoss(); this.shotRemainingMs = this.shotSeconds * 1_000; }
    }
    const dt = deltaMs / 1_000;
    for (const ball of this.balls) if (!ball.pocketed) {
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      const dragReduction = poolDragReductionPercent(this.livePhysics.dragStacks ?? 0) / 100;
      const retention = 1 - (1 - .985) * (1 - dragReduction);
      ball.vx *= Math.pow(retention, deltaMs / 16); ball.vy *= Math.pow(retention, deltaMs / 16);
      if (Math.hypot(ball.vx, ball.vy) < .018) { ball.vx = 0; ball.vy = 0; }
      const pocket = this.pockets.some(([x,y]) => Math.hypot(ball.x - x, ball.y - y) < .048);
      if (pocket) this.pocket(ball);
      else { if (ball.x < .04 || ball.x > .96) ball.vx *= -this.wallRestitution; if (ball.y < .04 || ball.y > .96) ball.vy *= -this.wallRestitution; ball.x = Math.max(.04, Math.min(.96, ball.x)); ball.y = Math.max(.04, Math.min(.96, ball.y)); }
    }
    for (let i = 0; i < this.balls.length; i++) for (let j = i + 1; j < this.balls.length; j++) {
      const a = this.balls[i]!, b = this.balls[j]!; if (a.pocketed || b.pocketed) continue;
      const dx = b.x - a.x, dy = b.y - a.y, physicalDy = dy * 560 / 1000, distance = Math.hypot(dx, physicalDy);
      if (distance >= .042 || distance < 1e-8) continue;
      const nx = dx / distance, ny = physicalDy / distance;
      const relative = (a.vx - b.vx) * nx + (a.vy - b.vy) * 560 / 1000 * ny;
      if (relative > 0) { const impulse = (1 + this.ballRestitution) * relative / 2; a.vx -= impulse * nx; a.vy -= impulse * ny * 1000 / 560; b.vx += impulse * nx; b.vy += impulse * ny * 1000 / 560; }
      const overlap = (.042 - distance) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap * 1000 / 560; b.x += nx * overlap; b.y += ny * overlap * 1000 / 560;
    }
    if (this.shifting && this.wasMoving && !this.anyMoving) this.shiftTable();
    this.wasMoving = this.anyMoving;
    if (this.opponentBlight && this.pendingOpponentTurn && !this.anyMoving && this.outcome === 'PLAYING') this.playOpponentTurn();
  }
  private pocket(ball: PoolBall): void {
    ball.pocketed = true; ball.vx = 0; ball.vy = 0;
    if (ball.id === 0) { this.missedTurn = true; this.onHeartLoss(); this.resetStriker(); this.shotRemainingMs = this.shotSeconds * 1_000; return; }
    const otherObjectsLeft = this.balls.some(item => item.id > 0 && item.id !== ball.id && !item.pocketed);
    if (ball.value === 8 && otherObjectsLeft && this.eightBallBlight) { this.outcome = 'EARLY_EIGHT_RESET'; this.onHeartLoss(); this.onRoundReset(); return; }
    this.score += ball.value; this.bossScore += ball.value; this.playerPocketCount += 1;
    if (!this.opponentBlight) this.onAwardSouls(ball.value);
    if (!this.balls.some(item => item.id > 0 && !item.pocketed)) {
      if (this.opponentBlight) this.resolveOpponentRack();
      else { this.outcome = 'CLEAR'; this.onAwardSouls(poolVictorySouls(this.stacks)); }
    }
  }
  private playOpponentTurn(): void {
    this.pendingOpponentTurn = false;
    const remaining = this.balls.filter(ball => ball.id > 0 && !ball.pocketed);
    if (!remaining.length) { this.resolveOpponentRack(); return; }
    const index = Math.min(remaining.length - 1, Math.max(0, Math.floor(this.random() * remaining.length)));
    const ball = remaining[index]!;
    ball.pocketed = true; ball.vx = 0; ball.vy = 0;
    this.opponentScore += ball.value; this.opponentPocketCount += 1;
    if (!this.balls.some(item => item.id > 0 && !item.pocketed)) this.resolveOpponentRack();
  }
  private resolveOpponentRack(): void {
    if (this.outcome !== 'PLAYING') return;
    if (this.opponentScore > this.score) {
      this.outcome = 'OPPONENT_WIN';
      this.onHeartLoss();
      this.onRoundReset();
    } else if (this.opponentScore === this.score) {
      this.resetRack();
    } else { this.outcome = 'CLEAR'; this.onAwardSouls(this.score); }
  }
  resolveRack(): void { this.resolveOpponentRack(); }
  resetRack(): void {
    this.balls.splice(0, this.balls.length, ...initialPoolBalls());
    this.shotRemainingMs = this.shotSeconds * 1_000;
    this.aiming = false; this.aimAngle = 0; this.power = 0; this.score = 0; this.opponentScore = 0;
    this.playerPocketCount = 0; this.opponentPocketCount = 0; this.pendingOpponentTurn = false; this.anchor = null; this.outcome = 'PLAYING';
  }
  get scoreboard(): { readonly playerScore: number; readonly opponentScore: number; readonly playerPocketCount: number; readonly opponentPocketCount: number } {
    return { playerScore: this.score, opponentScore: this.opponentScore, playerPocketCount: this.playerPocketCount, opponentPocketCount: this.opponentPocketCount };
  }
  private resetStriker(): void { this.striker.pocketed = false; this.striker.x = .25; this.striker.y = .5; }
  get anyMoving(): boolean { return this.balls.some(ball => !ball.pocketed && Math.hypot(ball.vx, ball.vy) >= .018); }
  get opponentTurnPending(): boolean { return this.pendingOpponentTurn; }
  get rewardSouls(): number { return poolVictorySouls(this.stacks); }
}
