/** Mina's Favorite Game: a minefield beside the round. Pure rules; the widget only draws them. */
export const MINES_SIDE = 6, MINES_BASE = 6;
/** How long a blown board stays in view before Mina deals the next one. */
export const MINES_BLAST_MS = 1_200;
const whole = (value: number, high: number): number => Number.isFinite(value) ? Math.min(high, Math.max(0, Math.floor(value))) : 0;
export const minesDigSeconds = (stacks: number): number => Math.max(6, 16 - 2 * whole(stacks, 99));
export const minesVictorySouls = (stacks: number): number => 40 * whole(stacks, 99);
/** Bubbles along each edge: 6, and one more per Bubble Bath. */
export const minesSide = (roomy: number): number => MINES_SIDE + whole(roomy, 3);
/** A bigger board brings 2 mines with every step, so it stays about as crowded. */
export const minesOnBoard = (crowded: number, roomy = 0): number => MINES_BASE + whole(crowded, 4) + 2 * whole(roomy, 3);
export const minesSmudgeChance = (smudged: number): number => whole(smudged, 5) * .1;
export const minesSoftSoilChance = (softSoil: number): number => whole(softSoil, 5) * .1;

export interface MinesConfig { readonly stacks: number; readonly crowded: number; readonly smudged: number; readonly roomy: number; readonly marked: number; readonly steady: number; readonly softSoil: number }
/** The board a loadout asks for, or null without Mina's Favorite Game. */
export function minesConfigOf(copies: (id: string) => number): MinesConfig | null {
  const stacks = copies('MINA_S_FAVORITE_GAME');
  return stacks ? { stacks, crowded: copies('MINA_EXTRA_FIZZ'), smudged: copies('MINA_SMUDGED_LIPSTICK'), roomy: copies('MINA_BUBBLE_BATH'), marked: copies('MINA_RIBBONS'), steady: copies('MINA_FRESH_MANICURE'), softSoil: copies('MINA_CHAIN_POP') } : null;
}
export interface MinesTile { mine: boolean; open: boolean; flag: boolean; /** Flagged by Mina, and right. */ marked: boolean; /** A mine that was dug up and did not go off. */ defused: boolean; /** Its number cannot be read. */ smudged: boolean }
export type MinesOutcome = 'PLAYING' | 'BLOWN' | 'CLEAR';

export class MinaMinesGame {
  tiles: MinesTile[] = [];
  outcome: MinesOutcome = 'PLAYING';
  digRemainingMs = 0;
  /** Mines that can still be dug up on this board without harm. */
  shields = 0;
  /** The last tile Mina dug because you took too long. */
  minaDug: number | null = null;
  /** The mine that went off. */
  blast: number | null = null;
  private laid = false;
  private blastMs = 0;
  private blown = false;
  private shifting = false;
  constructor(readonly config: MinesConfig, private readonly onHeartLoss: () => void = () => {}, private readonly random: () => number = Math.random) { this.reset(); }
  get digSeconds(): number { return minesDigSeconds(this.config.stacks); }
  get side(): number { return minesSide(this.config.roomy); }
  get mineCount(): number { return minesOnBoard(this.config.crowded, this.config.roomy); }
  get rewardSouls(): number { return minesVictorySouls(this.config.stacks); }
  /** Mines without a flag on them, if every flag is right. */
  get minesLeft(): number { return this.mineCount - this.tiles.filter(tile => tile.flag || tile.defused).length; }
  get safeLeft(): number { return this.laid ? this.tiles.filter(tile => !tile.mine && !tile.open).length : this.tiles.length - this.mineCount; }
  same(config: MinesConfig): boolean { return (Object.keys(config) as (keyof MinesConfig)[]).every(key => config[key] === this.config[key]); }
  around(at: number): number[] {
    const { side } = this, x = at % side, y = Math.floor(at / side), found: number[] = [];
    for (let row = Math.max(0, y - 1); row <= Math.min(side - 1, y + 1); row += 1) for (let column = Math.max(0, x - 1); column <= Math.min(side - 1, x + 1); column += 1) if (row !== y || column !== x) found.push(row * side + column);
    return found;
  }
  near(at: number): number { return this.around(at).filter(other => this.tiles[other]!.mine).length; }
  reset(): void {
    this.tiles = Array.from({ length: this.side ** 2 }, () => ({ mine: false, open: false, flag: false, marked: false, defused: false, smudged: false }));
    this.outcome = 'PLAYING'; this.laid = false; this.blastMs = 0; this.blast = null; this.minaDug = null;
    this.shields = whole(this.config.steady, 3); this.digRemainingMs = this.digSeconds * 1_000;
  }
  /** RuleShift: a mine moves after every dig. */
  setRuleShift(active: boolean): void { this.shifting = active; }
  /** True once after each mine that went off. */
  consumeBlast(): boolean { const { blown } = this; this.blown = false; return blown; }
  toggleFlag(at: number): boolean {
    const tile = this.tiles[at];
    if (this.outcome !== 'PLAYING' || !tile || tile.open || tile.defused || tile.marked) return false;
    tile.flag = !tile.flag;
    return true;
  }
  /** Digs a covered tile. On a number with all its flags down, digs the rest of its neighbors. */
  dig(at: number): boolean {
    const tile = this.tiles[at];
    if (this.outcome !== 'PLAYING' || !tile || tile.flag || tile.defused) return false;
    if (!tile.open) return this.take([at], false);
    const near = this.near(at), others = this.around(at), known = others.filter(other => this.tiles[other]!.flag || this.tiles[other]!.defused).length;
    const rest = others.filter(other => { const next = this.tiles[other]!; return !next.open && !next.flag && !next.defused; });
    return !tile.smudged && near > 0 && known === near && rest.length > 0 && this.take(rest, false);
  }
  tick(deltaMs: number): void {
    if (deltaMs <= 0 || this.outcome === 'CLEAR') return;
    if (this.outcome === 'BLOWN') { this.blastMs -= deltaMs; if (this.blastMs <= 0) this.reset(); return; }
    this.digRemainingMs = Math.max(0, this.digRemainingMs - deltaMs);
    if (this.digRemainingMs > 0) return;
    const covered = this.pick(tile => !tile.open && !tile.flag && !tile.defused) ?? this.pick(tile => !tile.open && !tile.defused && !tile.marked);
    if (covered === undefined) { this.digRemainingMs = this.digSeconds * 1_000; return; }
    this.tiles[covered]!.flag = false;
    this.take([covered], true);
  }
  private pick(fits: (tile: MinesTile) => boolean): number | undefined {
    const found = this.tiles.flatMap((tile, at) => fits(tile) ? [at] : []);
    return found[Math.min(found.length - 1, Math.floor(this.random() * found.length))];
  }
  private take(tiles: readonly number[], byMina: boolean): boolean {
    this.digRemainingMs = this.digSeconds * 1_000;
    this.minaDug = byMina ? tiles[0]! : null;
    if (!this.laid) this.lay(tiles[0]!);
    for (const at of tiles) {
      const tile = this.tiles[at]!;
      if (!tile.mine) { this.uncover(at); continue; }
      if (this.shields > 0) { this.shields -= 1; tile.defused = true; continue; }
      this.outcome = 'BLOWN'; this.blast = at; this.blastMs = MINES_BLAST_MS; this.blown = true; this.onHeartLoss();
      return true;
    }
    if (!byMina && this.random() < minesSoftSoilChance(this.config.softSoil)) { const extra = this.pick(tile => !tile.mine && !tile.open && !tile.flag); if (extra !== undefined) this.uncover(extra); }
    if (!this.safeLeft) { this.outcome = 'CLEAR'; return true; }
    if (this.shifting) this.moveMine();
    return true;
  }
  /** The first dig is always safe, and so is everything touching it. */
  private lay(first: number): void {
    this.laid = true;
    const clear = new Set([first, ...this.around(first)]);
    const spots = this.tiles.map((_, at) => at).filter(at => !clear.has(at));
    for (let left = this.mineCount; left > 0; left -= 1) this.tiles[spots.splice(Math.min(spots.length - 1, Math.floor(this.random() * spots.length)), 1)[0]!]!.mine = true;
    for (let left = whole(this.config.marked, 5); left > 0; left -= 1) { const at = this.pick(tile => tile.mine && !tile.marked); if (at !== undefined) { this.tiles[at]!.marked = true; this.tiles[at]!.flag = true; } }
  }
  private uncover(first: number): void {
    const queue = [first];
    while (queue.length) {
      const at = queue.pop()!, tile = this.tiles[at]!;
      if (tile.open || tile.mine) continue;
      tile.open = true; tile.flag = false;
      if (this.near(at) === 0) queue.push(...this.around(at)); else tile.smudged = this.random() < minesSmudgeChance(this.config.smudged);
    }
  }
  /** One unflagged mine goes to another covered tile. The numbers follow it. */
  private moveMine(): void {
    const from = this.pick(tile => tile.mine && !tile.flag && !tile.defused), to = this.pick(tile => !tile.mine && !tile.open && !tile.flag);
    if (from === undefined || to === undefined) return;
    this.tiles[from]!.mine = false; this.tiles[to]!.mine = true;
  }
}
