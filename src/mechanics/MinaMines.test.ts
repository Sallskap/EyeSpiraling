import { describe, expect, it } from 'vitest';
import { SeededRng } from '../core/Rng';
import { minesTileFace } from '../ui/MinesWidget';
import { MINES_BLAST_MS, MINES_TILES, MinaMinesGame, minesConfigOf, minesDigSeconds, minesDigsPerMove, minesOnBoard, type MinesConfig } from './MinaMines';
const PLAIN: MinesConfig = { stacks: 1, crowded: 0, smudged: 0, restless: 0, marked: 0, steady: 0, softSoil: 0 };
const deal = (over: Partial<MinesConfig> = {}, seed = 'mina') => { const rng = new SeededRng(seed), lost = { hearts: 0 }; return { lost, game: new MinaMinesGame({ ...PLAIN, ...over }, () => { lost.hearts += 1; }, () => rng.next()) }; };
const mines = (game: MinaMinesGame) => game.tiles.flatMap((tile, at) => tile.mine ? [at] : []);
const safe = (game: MinaMinesGame) => game.tiles.flatMap((tile, at) => !tile.mine && !tile.open ? [at] : []);
describe('Mina’s Favorite Game', () => {
  it('needs its own Blight, and counts every copy', () => {
    expect(minesConfigOf(() => 0)).toBeNull();
    expect(minesConfigOf(id => ({ MINA_S_FAVORITE_GAME: 2, MINA_EXTRA_FIZZ: 3, MINA_RIBBONS: 1 }[id] ?? 0))).toEqual({ ...PLAIN, stacks: 2, crowded: 3, marked: 1 });
    expect([1, 2, 5].map(minesDigSeconds)).toEqual([14, 12, 6]); expect([0, 1, 4, 9].map(minesOnBoard)).toEqual([8, 10, 16, 16]); expect([0, 1, 2, 3].map(minesDigsPerMove)).toEqual([0, 4, 3, 2]);
  });
  it('is always safe on the first pop, wherever it is, and lays the right number of mines', () => {
    for (let at = 0; at < MINES_TILES; at += 1) for (const crowded of [0, 4]) { const { game, lost } = deal({ crowded }, `first-${at}`); expect(game.dig(at)).toBe(true); expect([lost.hearts, mines(game).length, game.near(at)]).toEqual([0, 8 + crowded * 2, 0]); }
  });
  it('is won by popping everything that is not a mine, for 40 Souls a copy', () => {
    for (let seed = 0; seed < 40; seed += 1) { const { game, lost } = deal({ stacks: 3, crowded: seed % 5, restless: seed % 4, softSoil: seed % 6, smudged: seed % 6 }, `win-${seed}`); game.dig(27); for (let n = 0; n < 64 && game.outcome === 'PLAYING'; n += 1) game.dig(safe(game)[0]!); expect([game.outcome, lost.hearts, game.rewardSouls, mines(game).length]).toEqual(['CLEAR', 0, 120, game.mineCount]); }
  });
  it('costs a Heart for a mine, once, and deals a new board', () => {
    const { game, lost } = deal(); game.dig(0); const mine = mines(game)[0]!; game.dig(mine);
    expect([game.outcome, lost.hearts, game.consumeBlast(), game.consumeBlast(), minesTileFace(game, mine).glyph]).toEqual(['BLOWN', 1, true, false, '💥']); expect(game.dig(safe(game)[0]!)).toBe(false);
    game.tick(MINES_BLAST_MS); expect([game.outcome, game.tiles.some(tile => tile.open || tile.mine), lost.hearts]).toEqual(['PLAYING', false, 1]);
  });
  it('lets Mina pop one when you take too long, mines and all', () => {
    const { game, lost } = deal({ stacks: 5 }); game.tick(5_999); expect(game.minaDug).toBeNull(); game.tick(1); expect(game.minaDug).not.toBeNull(); expect([game.digRemainingMs, lost.hearts]).toEqual([6_000, 0]);
    for (let n = 0; n < 4_000 && !lost.hearts; n += 1) game.tick(100); expect(lost.hearts).toBe(1);
  });
  it('keeps ribbons from being popped, and pops around a number that has all of its own', () => {
    const { game, lost } = deal({}, 'chord'); game.dig(0); const at = game.tiles.findIndex((tile, index) => tile.open && game.near(index) > 0 && game.around(index).some(other => !game.tiles[other]!.open && !game.tiles[other]!.mine)); expect(at).toBeGreaterThanOrEqual(0);
    expect(game.dig(at)).toBe(false); for (const other of game.around(at)) if (game.tiles[other]!.mine) { game.toggleFlag(other); expect(game.dig(other)).toBe(false); }
    expect(game.dig(at)).toBe(true); expect(game.around(at).every(other => game.tiles[other]!.open || game.tiles[other]!.mine)).toBe(true); expect(lost.hearts).toBe(0);
  });
  it('Mina’s Ribbons are always right and cannot come off; Fresh Manicure defuses one mine a copy, each board', () => {
    const { game, lost } = deal({ marked: 3, steady: 2 }); game.dig(0); const marked = game.tiles.flatMap((tile, at) => tile.marked ? [at] : []); expect([marked.length, marked.every(at => game.tiles[at]!.mine), game.toggleFlag(marked[0]!)]).toEqual([3, true, false]);
    const bare = mines(game).filter(at => !game.tiles[at]!.flag); game.dig(bare[0]!); game.dig(bare[1]!); expect([game.shields, lost.hearts, game.outcome]).toEqual([0, 0, 'PLAYING']); game.dig(bare[2]!); expect(lost.hearts).toBe(1);
    game.tick(MINES_BLAST_MS); expect(game.shields).toBe(2);
  });
  it('Butterfly Mines never move one with a ribbon, or onto something already popped; a rule shift moves one every pop', () => {
    for (let seed = 0; seed < 20; seed += 1) { const { game } = deal({ restless: 3 }, `fly-${seed}`); game.setRuleShift(seed % 2 === 0); game.dig(0); const pinned = mines(game)[0]!; if (game.tiles[pinned]!.flag === false) game.toggleFlag(pinned); for (let n = 0; n < 12 && game.outcome === 'PLAYING'; n += 1) { game.dig(safe(game)[0]!); expect(game.tiles[pinned]!.mine).toBe(true); expect(game.tiles.some(tile => tile.mine && tile.open)).toBe(false); expect(mines(game).length).toBe(8); } }
    const { game } = deal(); game.dig(0); const was = mines(game).join(); game.setRuleShift(true); game.dig(safe(game)[0]!); expect(mines(game).join()).not.toBe(was);
  });
  it('Smudged Lipstick hides about a tenth of the numbers a copy, and Chain Pop pops about a tenth more', () => {
    let hidden = 0, numbers = 0, extra = 0, pops = 0;
    for (let seed = 0; seed < 200; seed += 1) {
      const { game } = deal({ smudged: 5 }, `smudge-${seed}`); game.dig(27); for (const [at, tile] of game.tiles.entries()) if (tile.open && game.near(at)) { numbers += 1; hidden += tile.smudged ? 1 : 0; }
      const chain = deal({ softSoil: 5 }, `chain-${seed}`).game; chain.dig(27); const next = safe(chain).find(at => chain.near(at) > 0)!; const open = chain.tiles.filter(tile => tile.open).length; chain.dig(next); pops += 1; if (chain.tiles.filter(tile => tile.open).length > open + 1) extra += 1;
    }
    expect(hidden / numbers).toBeGreaterThan(.42); expect(hidden / numbers).toBeLessThan(.58); expect(extra / pops).toBeGreaterThan(.38); expect(extra / pops).toBeLessThan(.62);
  });
});
