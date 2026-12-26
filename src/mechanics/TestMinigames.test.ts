import { describe, expect, it, vi } from 'vitest';
import { ActiveMinigameAbility, ChesterChessGame, PAUL_AIM_MS, PAUL_DRAW_MS, PaulPoolGame, initialChessBoard, minigameSlowFactor, poolBounceRestitution, poolDragReductionPercent } from './TestMinigames';

describe("Chester's Favorite Game", () => {
  it('adds Blight backline progression only to the opponent and caps unsafe stack values', () => {
    const bishopBoard = initialChessBoard(1);
    expect(bishopBoard.filter(piece => piece?.kind === 'B')).toHaveLength(2);
    expect(bishopBoard.filter(piece => piece?.kind === 'B').every(piece => piece?.side === 'black')).toBe(true);
    expect(bishopBoard.filter(piece => piece?.kind === 'N' || piece?.kind === 'R')).toHaveLength(0);
    const knightBoard = initialChessBoard(2);
    expect(knightBoard.filter(piece => piece?.kind === 'B')).toHaveLength(2);
    expect(knightBoard.filter(piece => piece?.kind === 'N')).toHaveLength(2);
    expect(knightBoard.filter(piece => piece?.kind === 'R')).toHaveLength(0);
    const rookBoard = initialChessBoard(99);
    expect(rookBoard.filter(piece => piece?.kind === 'R')).toHaveLength(2);
    expect(initialChessBoard(-5)).toEqual(initialChessBoard());
  });

  it('resolves player/opponent orientation and applies Boon pieces to both sides', () => {
    const swappedBlightBoard = initialChessBoard(1, 1, () => 0, 'black');
    expect(swappedBlightBoard.filter(piece => piece?.kind === 'B').map(piece => piece?.side)).toEqual(['white', 'white']);
    expect(swappedBlightBoard.filter(piece => piece?.kind === 'P').every(piece => piece?.side === 'white')).toBe(true);
    const boonBoard = initialChessBoard(0, 0, () => 0, 'black', 1, 1);
    expect(boonBoard.filter(piece => piece?.kind === 'B').map(piece => piece?.side).sort()).toEqual(['black', 'black', 'white', 'white']);
    expect(boonBoard.filter(piece => piece?.kind === 'P').filter(piece => piece?.side === 'black')).toHaveLength(2);
    expect(boonBoard.filter(piece => piece?.kind === 'P').filter(piece => piece?.side === 'white')).toHaveLength(2);
    const game = new ChesterChessGame(1, () => 0, 1, 1, 'black');
    expect(game.opponentSide).toBe('white');
    expect(game.evaluatePlayerPosition()).toBe('PLAYING');
  });

  it('starts the player as White, keeps White first, and gives the opponent the White opening at one Blight stack', () => {
    const playerWhite = new ChesterChessGame(1);
    expect(playerWhite.playerSide).toBe('white');
    expect(playerWhite.playerTurn).toBe(true);
    expect(playerWhite.board[3]?.side).toBe('white');
    const opponentWhite = new ChesterChessGame(1, () => 0, 1, 1, 'black');
    expect(opponentWhite.opponentSide).toBe('white');
    expect(opponentWhite.playerSide).toBe('black');
    expect(opponentWhite.board.filter(piece => piece?.kind === 'B').every(piece => piece?.side === 'white')).toBe(true);
    expect(opponentWhite.board.filter(piece => piece?.kind === 'P').every(piece => piece?.side === 'white')).toBe(true);
    expect(opponentWhite.validClearCount).toBe(0);
    expect(opponentWhite.playerTurn).toBe(true);
  });

  it('adds exactly two random open-frontline pawns per stack per round, capped at four', () => {
    for (const stacks of [1, 2, 3, 4]) {
      const game = new ChesterChessGame(1, () => .5, 0, stacks);
      const pawns = game.board.flatMap((piece, square) => piece?.kind === 'P' ? [{ piece, square }] : []);
      expect(pawns).toHaveLength(stacks * 2);
      expect(pawns.every(({ piece, square }) => piece.side === 'black' && Math.floor(square / 8) === 6)).toBe(true);
      expect(new Set(pawns.map(item => item.square)).size).toBe(pawns.length);
      game.reset();
      expect(game.board.filter(piece => piece?.kind === 'P')).toHaveLength(stacks * 2);
    }
    expect(new ChesterChessGame(1, () => .5, 0, 100).board.filter(piece => piece?.kind === 'P')).toHaveLength(8);
  });

  it('randomly promotes an eligible player pawn to an orthodox promotion piece and no-ops without a pawn', () => {
    const game = new ChesterChessGame(1, () => .1, 0, 0, 'white', 0, 1, 1);
    const playerPawns = game.board.filter(piece => piece?.side === 'white' && piece.kind === 'P');
    const playerPromotions = game.board.filter(piece => piece?.side === 'white' && ['Q', 'R', 'B', 'N'].includes(piece.kind));
    expect(playerPawns).toHaveLength(1);
    expect(playerPromotions).toHaveLength(2); // King/Queen base pieces plus the promoted pawn.
    expect(game.board.filter(piece => piece?.side === 'white' && piece.kind === 'Q')).toHaveLength(2);
    expect(game.promoteRandomPlayerPawn()).toBe(1);
    const noPawn = new ChesterChessGame(1);
    expect(noPawn.promoteRandomPlayerPawn()).toBe(0);
  });

  it('starts with kings and queens only, pauses the chamber clock on the player turn, and counts target clears toward the enemy move', () => {
    const game = new ChesterChessGame(2, () => 0);
    expect(game.board.filter(Boolean)).toHaveLength(4);
    expect(game.chamberClockPaused).toBe(true);
    expect(game.move(3, 11)).toBe('PLAYING');
    expect(game.chamberClockPaused).toBe(false);
    expect(game.validTargetCleared()).toBe('PLAYING');
    expect(game.validClearCount).toBe(1);
    game.validTargetCleared(); game.validTargetCleared(); game.validTargetCleared(); game.validTargetCleared(); game.validTargetCleared(); game.validTargetCleared();
    expect(game.validClearCount).toBe(7);
    game.validTargetCleared();
    expect(game.playerTurn).toBe(true);
    expect(game.waitingForTargetClears).toBe(false);
    expect(game.chamberClockPaused).toBe(true);
  });
  it('slows the enemy turn-clear timer proportionally while Borrowed Seconds is active', () => {
    const game = new ChesterChessGame(8);
    game.move(3, 11);
    game.validTargetCleared(.4);
    expect(game.validClearProgress).toBeCloseTo(.4);
    expect(game.validClearCount).toBe(0);
    game.validTargetCleared(1);
    expect(game.validClearProgress).toBeCloseTo(1.4);
  });
  it('resets a stalemate cleanly and recognizes player checkmate wins and losses', () => {
    const stalemate = new ChesterChessGame(1);
    stalemate.board = Array(64).fill(null); stalemate.board[45] = { side: 'white', kind: 'K' }; stalemate.board[46] = { side: 'white', kind: 'Q' }; stalemate.board[63] = { side: 'black', kind: 'K' };
    expect(stalemate.enemyMove()).toBe('STALEMATE');
    expect(stalemate.board).toEqual(initialChessBoard());
    const win = new ChesterChessGame(2);
    win.board = Array(64).fill(null); win.board[45] = { side: 'white', kind: 'K' }; win.board[46] = { side: 'white', kind: 'Q' }; win.board[63] = { side: 'black', kind: 'K' };
    expect(win.move(46, 54)).toBe('CHECKMATE_WIN'); expect(win.rewardSouls).toBe(80);
    const loss = new ChesterChessGame(1);
    loss.board = Array(64).fill(null); loss.board[0] = { side: 'white', kind: 'K' }; loss.board[18] = { side: 'black', kind: 'K' }; loss.board[9] = { side: 'black', kind: 'Q' };
    expect(loss.evaluatePlayerPosition()).toBe('CHECKMATE_LOSS');
  });
});

describe("Paul's Favorite Game", () => {
  it('removes one random pocket per stack while leaving at least one usable hole', () => {
    const twoRemoved = new PaulPoolGame(1, false, undefined, undefined, undefined, {}, false, 2, () => 0);
    expect(twoRemoved.pockets).toHaveLength(4);
    expect(twoRemoved.pockets).not.toContainEqual([.05, .08]);
    expect(twoRemoved.pockets).not.toContainEqual([.5, .055]);
    const capped = new PaulPoolGame(1, false, undefined, undefined, undefined, {}, false, 99, () => 0);
    expect(capped.pockets).toHaveLength(1);
  });

  it('tracks both Pool pocket scores, awards player wins, restarts on opponent wins, and resets tied racks without a Heart loss', () => {
    const awardSouls = vi.fn();
    const win = new PaulPoolGame(1, false, undefined, awardSouls, undefined, {}, true);
    win.score = 23; win.opponentScore = 15; win.resolveRack();
    expect(win.outcome).toBe('CLEAR');
    expect(win.scoreboard).toMatchObject({ playerScore: 23, opponentScore: 15 });
    expect(awardSouls).toHaveBeenCalledWith(23);

    const loseHeart = vi.fn(); const restart = vi.fn();
    const loss = new PaulPoolGame(1, false, loseHeart, undefined, restart, {}, true);
    loss.score = 12; loss.opponentScore = 22; loss.resolveRack();
    expect(loss.outcome).toBe('OPPONENT_WIN');
    expect(loseHeart).toHaveBeenCalledTimes(1);
    expect(restart).toHaveBeenCalledTimes(1);

    const tiedHeartLoss = vi.fn(); const tiedRoundRestart = vi.fn();
    const tie = new PaulPoolGame(1, false, tiedHeartLoss, undefined, tiedRoundRestart, {}, true);
    tie.score = 18; tie.opponentScore = 18; tie.resolveRack();
    expect(tie.outcome).toBe('PLAYING');
    expect(tie.scoreboard).toMatchObject({ playerScore: 0, opponentScore: 0, playerPocketCount: 0, opponentPocketCount: 0 });
    expect(tie.balls.every(ball => !ball.pocketed)).toBe(true);
    expect(tiedHeartLoss).not.toHaveBeenCalled();
    expect(tiedRoundRestart).not.toHaveBeenCalled();
  });

  const settle = (game: PaulPoolGame, until: () => boolean) => { let ms = 0; for (; ms < 30_000 && !until(); ms += 16) game.tick(16); return ms; };
  const shoot = (game: PaulPoolGame, drag = .5) => { game.pointerDown(.6, .5); game.pointerMove(.6 - drag, .5); game.pointerUp(); };
  /** Leaves only these object balls, where they are put. */
  const place = (game: PaulPoolGame, spots: Record<number, [number, number]>) => { for (const ball of game.balls) if (ball.id > 0) { const spot = spots[ball.id]; if (spot) [ball.x, ball.y] = spot; else ball.pocketed = true; } };
  it('has Paul line up and strike the white ball himself, while you wait your turn', () => {
    const hearts = vi.fn(), game = new PaulPoolGame(1, false, hearts, undefined, undefined, {}, true, 0, () => .5);
    place(game, { 5: [.8, .3], 9: [.85, .2] }); [game.striker.x, game.striker.y] = [.3, .8];
    game.pointerDown(.1, .8); game.pointerUp(); game.tick(16);
    expect(game.paulShooting).toBe(true);
    expect(game.scoreboard).toMatchObject({ opponentScore: 0, opponentPocketCount: 0 }); // Nothing is his until it drops.
    game.pointerDown(.6, .5); expect(game.aiming).toBe(false);
    expect(game.drainBossScore(60_000, 1)).toBe(false);
    const clock = game.shotRemainingMs, lined = settle(game, () => game.anyMoving);
    expect(lined).toBeGreaterThanOrEqual(PAUL_AIM_MS + PAUL_DRAW_MS - 16);
    expect(Math.hypot(game.striker.vx, game.striker.vy)).toBeGreaterThan(.3);
    expect(game.shotRemainingMs).toBe(clock);
    settle(game, () => !game.opponentTurnPending);
    expect(game.scoreboard.opponentPocketCount).toBeGreaterThan(0);
    expect(game.scoreboard).toMatchObject({ playerScore: 0, playerPocketCount: 0 });
    expect(game.shotRemainingMs).toBe(game.shotSeconds * 1_000); expect(hearts).not.toHaveBeenCalled();
    if (game.outcome === 'PLAYING') { game.pointerDown(.6, .5); expect(game.aiming).toBe(true); }
  });
  it('charges you nothing for Paul’s scratch or his early 8', () => {
    const hearts = vi.fn(), reset = vi.fn(), game = new PaulPoolGame(1, true, hearts, undefined, reset, {}, true, 0, () => .5);
    game.pointerDown(.2, .5); game.pointerUp(); game.tick(16);
    [game.striker.x, game.striker.y] = [.05, .08]; [game.balls[8]!.x, game.balls[8]!.y] = [.95, .92]; game.tick(16);
    expect(game.striker).toMatchObject({ x: .25, y: .5, pocketed: false });
    expect(game.scoreboard.opponentScore).toBe(8); expect(game.outcome).toBe('PLAYING');
    expect(hearts).not.toHaveBeenCalled(); expect(reset).not.toHaveBeenCalled(); expect(game.consumeMissedTurn()).toBe(false);
  });
  it('makes Paul a rival who misses too, and takes no shots without his Blight', () => {
    let shots = 0, hits = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      let state = seed * 7919; const random = () => (state = state * 48271 % 2147483647) / 2147483647;
      const game = new PaulPoolGame(1, false, undefined, undefined, undefined, {}, true, 0, random);
      for (let turn = 0; turn < 6 && game.outcome === 'PLAYING'; turn += 1) {
        if (turn) { game.pointerDown(.02 + random() * .96, .02 + random() * .96); game.pointerUp(); } else shoot(game);
        settle(game, () => game.paulShooting); const before = game.scoreboard.opponentPocketCount;
        settle(game, () => !game.opponentTurnPending); shots += 1; if (game.scoreboard.opponentPocketCount > before) hits += 1;
      }
    }
    expect(hits / shots).toBeGreaterThan(.25); expect(hits / shots).toBeLessThan(.75);
    const solo = new PaulPoolGame(1); shoot(solo); settle(solo, () => !solo.anyMoving); expect(solo.opponentTurnPending).toBe(false);
  });

  it('cancels a captured Pool aim without firing and preserves shot timing until a valid release', () => {
    const game = new PaulPoolGame(1);
    const startingShotTime = game.shotRemainingMs;
    game.pointerDown(game.striker.x, game.striker.y);
    game.pointerMove(game.striker.x + .5, game.striker.y);
    expect(game.aiming).toBe(true);
    expect(game.power).toBe(1);
    expect(game.shotRemainingMs).toBe(startingShotTime);
    game.cancelAim();
    expect(game.aiming).toBe(false);
    expect(game.power).toBe(0);
    expect(game.striker.vx).toBe(0);
    expect(game.shotRemainingMs).toBe(startingShotTime);
    game.pointerDown(game.striker.x, game.striker.y);
    game.pointerMove(game.striker.x + .25, game.striker.y);
    expect(game.pointerUp()).toBe(true);
    expect(game.striker.vx).toBeGreaterThan(0);
    expect(game.shotRemainingMs).toBe(game.shotSeconds * 1_000);
  });

  it('applies bounded drag reduction and separate ball and wall restitution upgrades', () => {
    expect([1, 5].map(poolDragReductionPercent)).toEqual([10, 50]);
    expect(poolDragReductionPercent(100)).toBe(50);
    expect(poolBounceRestitution(1, .85)).toBeCloseTo(.8925);
    expect(poolBounceRestitution(5, .8)).toBe(1);
    const baseline = new PaulPoolGame(1);
    const upgrades = new PaulPoolGame(1, false, undefined, undefined, undefined, { dragStacks: 5, ballBounceStacks: 5, wallBounceStacks: 5 });
    expect(upgrades.wallRestitution).toBe(1);
    expect(upgrades.ballRestitution).toBe(1);
    baseline.striker.vx = upgrades.striker.vx = .5;
    baseline.tick(16); upgrades.tick(16);
    expect(upgrades.striker.vx).toBeGreaterThan(baseline.striker.vx);
    const wall = new PaulPoolGame(1, false, undefined, undefined, undefined, { wallBounceStacks: 1 });
    expect(wall.wallRestitution).toBeCloseTo(.84);
    wall.striker.x = .961; wall.striker.vx = .1; wall.tick(1);
    expect(wall.striker.vx).toBeLessThan(-.08);
    const ball = new PaulPoolGame(1, false, undefined, undefined, undefined, { ballBounceStacks: 1 });
    expect(ball.ballRestitution).toBeCloseTo(.8925);
    ball.striker.x = .4; ball.striker.y = .5; ball.striker.vx = .1;
    ball.balls[1]!.x = .44; ball.balls[1]!.y = .5; ball.tick(1);
    expect(ball.balls[1]!.vx).toBeGreaterThan(.09);
  });
  it('forms a five-row triangular rack and pulls a collinear cue stick back as shot power rises', () => {
    const game = new PaulPoolGame(1);
    const objects = game.balls.filter(ball => ball.id > 0);
    const rowCounts = [...new Set(objects.map(ball => ball.x))].sort((a, b) => a - b).map(x => objects.filter(ball => ball.x === x).length);
    expect(rowCounts).toEqual([1, 2, 3, 4, 5]);
    expect(objects.map(ball => ball.id)).toEqual(Array.from({ length: 15 }, (_, index) => index + 1));
    game.pointerDown(.6, .75);
    const lowPower = game.cueStickGeometry;
    game.pointerMove(.8, .75);
    const highPower = game.cueStickGeometry;
    expect(game.power).toBeGreaterThan(0);
    expect(Math.hypot(highPower.buttX - game.striker.x, highPower.buttY - game.striker.y))
      .toBeGreaterThan(Math.hypot(lowPower.buttX - game.striker.x, lowPower.buttY - game.striker.y));
    expect((highPower.tipX - game.striker.x) * (highPower.buttY - highPower.tipY)
      - (highPower.tipY - game.striker.y) * (highPower.buttX - highPower.tipX)).toBeCloseTo(0);
    expect(game.pointerUp()).toBe(true);
  });

  it('aims only inside the table, locks direction on down, changes power by dragging, and shoots on release', () => {
    const game = new PaulPoolGame(2);
    game.pointerMove(1.5, .5); expect(game.power).toBe(0);
    game.pointerMove(.6, .5); const angle = game.aimAngle;
    game.pointerDown(.6, .5); game.pointerMove(.8, .5);
    expect(game.aimAngle).toBe(angle); expect(game.power).toBeCloseTo(.4);
    expect(game.pointerUp()).toBe(true); expect(game.striker.vx).toBeGreaterThan(0);
    expect(game.shotRemainingMs).toBe(8_000);
  });
  it('times out shots, scratches for a Heart, scores face values, and waits for motion to stop', () => {
    const hearts = vi.fn(), souls = vi.fn();
    const game = new PaulPoolGame(8, false, hearts, souls);
    game.tick(4_000); expect(hearts).toHaveBeenCalledTimes(1); expect(game.shotRemainingMs).toBe(4_000);
    game.striker.vx = .1; expect(game.anyMoving).toBe(true); game.tick(100); expect(game.anyMoving).toBe(true);
    game.striker.vx = 0; game.balls[1]!.x = .05; game.balls[1]!.y = .08; game.tick(1);
    expect(game.balls[1]!.pocketed).toBe(true); expect(souls).toHaveBeenCalledWith(1);
    game.striker.x = .05; game.striker.y = .08; game.tick(1); expect(hearts).toHaveBeenCalledTimes(2);
  });
  it('treats the eight as ordinary by default, but the companion Blight resets early eight and awards the stack clear reward', () => {
    const normal = new PaulPoolGame(1); const eight = normal.balls[8]!; eight.x = .5; eight.y = .055; normal.tick(1); expect(normal.outcome).toBe('PLAYING');
    const hearts = vi.fn(), reset = vi.fn(); const penalty = new PaulPoolGame(2, true, hearts, () => {}, reset);
    const ball8 = penalty.balls[8]!; ball8.x = .5; ball8.y = .055; penalty.tick(1);
    expect(penalty.outcome).toBe('EARLY_EIGHT_RESET'); expect(hearts).toHaveBeenCalledTimes(1); expect(reset).toHaveBeenCalledTimes(1);
    const clearSouls: number[] = []; const clear = new PaulPoolGame(2, false, () => {}, amount => clearSouls.push(amount));
    clear.balls.filter(ball => ball.id > 0).forEach(ball => { ball.pocketed = true; }); clear.balls[1]!.pocketed = false; clear.balls[1]!.x = .5; clear.balls[1]!.y = .055;
    clear.tick(1); expect(clear.outcome).toBe('CLEAR'); expect(clearSouls).toContain(60);
  });
});

describe('Borrowed Seconds active Boon', () => {
  it('triggers once, scales slowdown per stack, observes cooldown, and can be reused', () => {
    const ability = new ActiveMinigameAbility();
    expect(minigameSlowFactor(1)).toBeCloseTo(.8);
    expect(minigameSlowFactor(3)).toBeCloseTo(.4);
    expect(minigameSlowFactor(99)).toBeCloseTo(.4);
    expect(ability.activate(2, 10_000)).toBe(true);
    expect(ability.activeRemainingMs).toBe(3_000);
    expect(ability.cooldownRemainingMs).toBe(10_000);
    expect(ability.activate(2, 10_000)).toBe(false);
    ability.tick(3_000);
    expect(ability.active).toBe(false);
    ability.tick(7_000);
    expect(ability.cooldownRemainingMs).toBe(0);
    expect(ability.activate(2, 10_000)).toBe(true);
  });
});
