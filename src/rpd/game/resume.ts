/** Save a run, and pick it up again in the same room. */
import { PinballWidget } from '../../minigames/PinballWidget';
import { loseHeart, reload, type Game } from './engine';
import { buyer, openFor, pick, restock } from './npcs';
import { syncParts } from './parts';
import { settle, type Loft } from './fold';
import { pas } from './items';
import { decode, snapshot, type Snapshot } from './save';

const SLOT = 'rpd-run';
/** Would coming back cost a Heart? Only a ball that is in play in a fight has anything to lose. */
export const costsHeart = (g: Game): boolean => !g.ready && g.phase === 'fight' && !['pool', 'mines'].includes(g.goal?.kind ?? '');
export const lastHeart = (g: Game): boolean => costsHeart(g) && g.hearts <= 1 && !(pas(g, 'heartbeat') && !g.beatUsed);

/** The run exactly as it was left: same room, same ball state, nothing charged for yet. */
function rebuild(text: string): { g: Game; flying: boolean } {
  const { game, board, flying, rerolls } = decode(text) as Snapshot;
  const g = { later: [], effects: [], shots: [], bullets: [], zones: [], echoes: [], trail: [], ghosts: [], build: {}, sworn: {}, vows: {}, ...game } as Game;
  g.table = new PinballWidget(50_000, board, g.rng);
  for (const f of g.foes) { f.dashes = []; f.pull = 0; f.bond = undefined; }
  settle(g.loft);
  for (const node of g.dungeon.nodes) settle((node.frozen as { loft?: Loft } | undefined)?.loft);
  // Rooms you walked out of keep their own shelves and people.
  for (const node of g.dungeon.nodes) {
    const shop = node === g.here ? g : node.saved as Pick<Game, 'wares' | 'npcs'> | undefined;
    for (const w of shop?.wares ?? []) if (w.sale) w.buy = buyer(w.sale);
    for (const n of shop?.npcs ?? []) n.open = openFor(g, node, n.who);
  }
  if (rerolls) g.reroll = restock(g);
  if (g.challenge) {
    // A wager made in this room pays out in its own way. Make it again in a copy, and take the promise from there.
    const { before, label } = g.challenge, twin = rebuild(before).g;
    for (const n of twin.npcs) {
      twin.dialog = n.open(twin);
      const option = twin.dialog.options.find(o => o.label === label);
      if (option) { pick(twin, option); break; }
    }
    if (!twin.onWin) throw new Error(`Lost the wager: ${label}`);
    g.onWin = twin.onWin;
  }
  syncParts(g);
  return { g, flying };
}
export const packRun = snapshot;
/** Back to the room. A ball that was in play in a fight is lost on the way, and a Heart with it. */
export function unpackRun(text: string): Game {
  const { g, flying } = rebuild(text);
  if (!flying) return g;
  if (g.phase === 'fight') loseHeart(g, 'You left mid-play'); else reload(g);
  return g;
}

/** `paid` remembers whether this run already had its Soul payout. */
export function saveRun(g: Game, paid: number): boolean { try { localStorage.setItem(SLOT, JSON.stringify({ v: 1, paid, run: packRun(g) })); return true; } catch { return false; } }
/** One use only: taking the run back clears the slot. A save this version cannot read is dropped. */
export function takeRun(): { g: Game; paid: number } | undefined {
  try {
    const kept = localStorage.getItem(SLOT);
    if (!kept) return undefined;
    localStorage.removeItem(SLOT);
    const { v, paid, run } = JSON.parse(kept) as { v: number; paid: number; run: string };
    return v === 1 ? { g: unpackRun(run), paid } : undefined;
  } catch { return undefined; }
}
