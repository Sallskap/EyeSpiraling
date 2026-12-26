/** The Invocation Tab is full and you want one more thing: choose what to throw away. Leftover parts tidying themselves up never ask. */
import type { Game } from './core';
import { TIERS } from './data';
import { PRICE, TAB_SLOTS, stash, tabInfo } from './items';
import type { Sale } from './npcs';

/** No free slot, and none already holding this. */
export const bagFull = (g: Game, key: string): boolean => g.tab.length >= TAB_SLOTS && !g.tab.some(s => s.key === key);
/** The Invocation Tab key something on sale would take up. */
export const tabKey = (sale?: Sale): string | undefined => sale?.kind === 'loot' && sale.loot.kind === 'consumable' ? sale.loot.key : sale?.kind === 'part' ? `part:${sale.key}` : sale?.kind === 'sockets' ? 'socket' : undefined;

/** Ask. `then` runs once a slot is free; walking away runs `no`. */
export function makeRoom(g: Game, key: string, then: (g: Game) => void, leave: string, no?: (g: Game) => void): void {
  const want = tabInfo(key);
  g.dialog = {
    who: 'Your bag is full', icon: '1F392', plain: true, leave, onLeave: no,
    line: `${want.name}, ${TIERS[want.tier]}. ${want.text}. Throw something away to make room for it?`,
    options: g.tab.map(slot => { const info = tabInfo(slot.key); return { label: `${info.name}${slot.n > 1 ? ` x${slot.n}` : ''}`, hint: `Throw away: ${TIERS[info.tier]}. ${info.text}`, run: h => { h.tab = h.tab.filter(s => s.key !== slot.key); then(h); } }; }),
  };
}
/** Things won or picked up with nowhere to go wait here and are asked about one at a time. */
export function askAboutSurplus(g: Game): void {
  while (g.surplus?.length && !g.dialog && !g.chess && !['won', 'lost'].includes(g.phase)) {
    const key = g.surplus[0], info = tabInfo(key), souls = Math.ceil(PRICE[info.tier] / 2);
    if (!bagFull(g, key)) { g.surplus.shift(); stash(g, key); continue; }
    makeRoom(g, key, h => { h.surplus!.shift(); stash(h, key); h.message = `Kept ${info.name}`; }, `Keep everything and take ${souls} Souls instead`, h => { h.surplus!.shift(); h.souls += souls; h.message = `${info.name} went for ${souls} Souls`; });
  }
}
