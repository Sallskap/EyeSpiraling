/** Escalation: turning a safe room into a Trial, a Trap or an Ambush for better loot. Greedy Paths are nothing but. */
import { SeededRng } from '../../core/Rng';
import { TIERS } from './data';
import { type Game } from './core';
import { growHexes, isPermanent } from './parts';
import { randomBundle } from './mods';
import { randomLoot } from './items';
import { SOCKETS, begin } from './rooms';
import { collect } from './drops';
import type { Dialog } from './npcs';
import { ramble } from './clues';

export type Push = 'trial' | 'trap' | 'ambush';
/** Start a fight where you stand. `win` hears how many Hearts it cost and whether a Trial's clock ran out. */
export function escalate(g: Game, how: Push, depth: number, win: (g: Game, lost: number, late: boolean) => void): void {
  const crowd = Math.min(7, 2 + Math.floor(g.level / 2) + (g.world - 1) + depth), had = g.hearts;
  const done = (w: Game) => { const late = w.failed; w.trial = undefined; w.failed = false; w.clockLeft = 0; win(w, Math.max(0, had - w.hearts), late); };
  g.dialog = undefined;
  if (how === 'trap') {
    // The floor grows teeth: as many Hexes as a Trap Room of this world holds, plus one a stage.
    const sockets = g.table.board.attachmentPoints.filter(isPermanent).length;
    growHexes(g, Math.floor(sockets * SOCKETS[g.world].hexes[1]) + depth);
    begin(g, g.rng.next() < .5 ? 'targets' : 'survive', 3 + depth, done);
    g.goal!.text = `Trap: ${g.goal!.text}`;
  } else if (how === 'ambush') {
    begin(g, 'kill', crowd, done);
    g.waves = 1; g.goal!.waves = 2; g.goal!.text = 'Ambush';
  } else {
    begin(g, 'kill', Math.max(2, crowd - 1), done);
    g.trial = 'timer'; g.clockLeft = 40 + 6 * crowd; g.goal!.text = 'Trial: beat the clock';
  }
  g.message = 'Now it is a fight. Launch when ready';
}

/* ------------------------------------------------------- Greedy Path */
export const TOP_RANK = 4;
interface Prize { items: number[]; bundle?: number; spirits: number; souls: number; ups: number }
export function prizeAt(g: Game, rank: number): Prize {
  const t = Math.floor(g.level / 3) + 1, cap = (n: number) => Math.min(5, n);
  return [
    { items: [cap(t)], spirits: 0, souls: 8 + 2 * g.level, ups: 0 },
    { items: [cap(t + 1)], bundle: cap(t + 1), spirits: 0, souls: 15 + 3 * g.level, ups: 0 },
    { items: [cap(t + 2), cap(t + 1)], bundle: cap(t + 1), spirits: 2, souls: 25 + 4 * g.level, ups: 0 },
    { items: [cap(t + 3), cap(t + 2)], bundle: cap(t + 2), spirits: 3, souls: 40 + 5 * g.level, ups: 1 },
    { items: [5, cap(t + 3), cap(t + 2)], bundle: 5, spirits: 5, souls: 60 + 8 * g.level, ups: 2 },
  ][Math.min(TOP_RANK, rank)];
}
export function prizeText(p: Prize): string {
  return [`${p.items.map(t => TIERS[t]).join(' + ')} item${p.items.length > 1 ? 's' : ''}`, ...(p.bundle === undefined ? [] : [`${TIERS[p.bundle]} bundle`]), ...(p.ups ? [`${p.ups} rank-up${p.ups > 1 ? 's' : ''}`] : []), ...(p.spirits ? [`${p.spirits} Spirits`] : []), `${p.souls} Souls`].join(', ');
}
function rankUp(g: Game): string { const low = [g.main, ...g.sides.filter(s => s !== null)].sort((a, b) => a.tier - b.tier)[0]; if (low.tier < g.ballTier) { low.tier++; return `a weapon reaches ${TIERS[low.tier]}`; } g.ballTier = Math.min(5, g.ballTier + 1); return `your ball reaches ${TIERS[g.ballTier]}`; }
function cashOut(g: Game): void {
  const node = g.here, p = prizeAt(g, node.greed!.rank), said: string[] = [];
  for (const t of p.items) said.push(collect(g, randomLoot(g, t)));
  if (p.bundle !== undefined) said.push(collect(g, { kind: 'bundle', bundle: randomBundle(g, p.bundle, g.rng.next() < .5 ? 0 : 3) }));
  for (let i = 0; i < p.ups; i++) said.push(rankUp(g));
  g.spirits += p.spirits; g.souls += p.souls;
  node.used = node.cleared = true; g.open = ['left', 'up', 'right']; g.npcs = [];
  g.message = said.join('. ');
}
const LINES = ['A yellow room with one small prize on a plate. The plate is on a trapdoor.', 'The plate is bigger now. So is the trapdoor.', 'Something under the floor is counting with you.', 'The walls lean in to see what you will do.', 'There is nothing left to add. Even the room looks nervous.'];
export function greedyDialog(g: Game): Dialog {
  const node = g.here, state = node.greed ??= { rank: 0, stage: 0 }, now = prizeAt(g, state.rank), next = (n: number) => prizeText(prizeAt(g, state.rank + n));
  const go = (how: Push) => (h: Game) => escalate(h, how, state.stage, (w, lost, late) => {
    const state = w.here.greed!;
    state.stage++;
    if (how === 'trial') state.rank = late ? 0 : Math.min(TOP_RANK, state.rank + 2);
    else state.rank = Math.max(0, Math.min(TOP_RANK, state.rank + 1) - (how === 'trap' ? lost : 0));
    w.open = []; w.dialog = greedyDialog(w);
    w.message = late ? 'Too slow. The plate is swept clean' : how === 'trap' && lost ? 'The trap ate some of the prize' : 'The prize grows';
  });
  const roll = new SeededRng(`${g.level}-${node.id}-${node.variant}-${state.stage}`), push: Dialog['options'] = [
    { label: 'Escalate: Ambush', hint: `Two waves. Then: ${next(1)}`, run: go('ambush') },
    { label: 'Escalate: Trap', hint: `Hexes, and each lost Heart eats a rank. Then: ${next(1)}`, run: go('trap') },
    { label: 'Escalate: Trial', hint: `Up two ranks, or lose it all if time runs out. Then: ${next(2)}`, run: go('trial') },
  ];
  // One branch is shut each time, so the road down is never quite the same.
  if (state.stage) push.splice(Math.floor(roll.next() * 3), 1);
  return {
    who: `Greedy Path, rank ${state.rank + 1} of ${TOP_RANK + 1}`, icon: '1F7E1', line: `${LINES[state.rank]} ${ramble(`${g.level}-${node.id}-${state.stage}`, 'random price')}`, leave: 'Look around first',
    options: [{ plain: true, label: 'Take it and walk', hint: prizeText(now), run: cashOut }, ...(state.rank < TOP_RANK ? push : [])],
  };
}
