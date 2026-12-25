/** The run's side of events: when one turns up, what it can reach, and what it leaves for the next round and shop. */
import type { DraftManager } from '../modifiers/DraftManager';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { modifierBasePrice } from '../modifiers/ShopEngine';
import type { ISoulWallet } from '../core/SoulWallet';
import type { CultId } from '../core/RoundEngine';
import type { PinballBoard } from '../mechanics/PinballBoard';
import type { PinballEventRules } from '../minigames/PinballWidget';
import { PINBALL_PARTS, type PinballPartType } from '../data/pinballParts';
import { drawEvent, eventById, type EventDef, type EventDesk, type EventOption, type EventPool, type Item } from './EventCatalog';
import type { EventRulesOptions } from './EventRules';
import { addPerks, freshEvents, parseEvents, type RoundPerks, type RunEventState, type ShopPerks } from './perks';

export const ROUND_TAG = 'event-round', SWARM_TAG = 'event-swarm';
export interface DeskAccess {
  readonly shop: DraftManager; readonly wallet: ISoulWallet; readonly board: PinballBoard | null; readonly when: 'pre' | 'post';
  /** The round this event leads into, and how many the run has before its finale. */ readonly round: number; readonly rounds: number;
  /** Rolls the shop after the coming round and answers with its Boons. */ readonly foresee: () => readonly string[];
  readonly random?: () => number;
}
const label = (id: string) => (MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id))?.name ?? id;

export class RunEvents {
  state: RunEventState = freshEvents();
  private roundTouched = false;
  /** What this round's events are doing, for the panel. */
  get notes(): readonly { name: string; text: string }[] { return this.state.notes; }
  reset(saved?: unknown): void { this.state = saved ? parseEvents(saved) : freshEvents(); }
  has(omen: number): boolean { return this.state.omens.includes(omen); }
  get omens(): readonly EventDef[] { return this.state.omens.flatMap(id => eventById(id) ?? []); }

  static poolOf(cult: CultId, homecoming: boolean): EventPool { return homecoming || cult === 'TEST' ? 'HOMECOMING' : cult; }
  /** One event a shop: this decides whether it comes before the shop opens or as you leave it. */
  schedule(round: number, opening: boolean, random: () => number = Math.random): void { if (this.state.doneFor === round) return; this.state = { ...this.state, later: opening || random() < .5 }; }
  /** The event for this moment, if it has one. The same event waits if you come back to it. */
  next(when: 'pre' | 'post', pool: EventPool, access: DeskAccess): EventDef | undefined {
    if (this.state.doneFor === access.round) return undefined;
    const waiting = eventById(this.state.pending);
    if (waiting && waiting.when === when && waiting.pool === pool) return waiting;
    if (when === 'post' && this.state.later) return undefined;
    let event = drawEvent(pool, when, access.round, this.state.seen, this.desk(access), access.random ?? Math.random);
    // A long run can see everything it is able to see. Altars and choices come round again; omens never do.
    const omens = this.state.seen.filter(id => eventById(id)?.kind === 'omen');
    for (const recent of [this.state.seen.slice(-3), []]) event ??= drawEvent(pool, when, access.round, [...omens, ...recent], this.desk(access), access.random ?? Math.random);
    if (event) this.state = { ...this.state, pending: event.id };
    else if (when === 'post') this.state = { ...this.state, later: true };
    return event;
  }
  /** Take one of its answers. */
  answer(event: EventDef, option: EventOption, desk: EventDesk, picked: readonly string[]): string {
    this.roundTouched = false;
    if (event.kind === 'omen') { this.state = { ...this.state, omens: [...this.state.omens.filter(id => id !== event.id), event.id] }; return 'It stays with you for the rest of the run'; }
    const said = option.run(desk, picked);
    if (this.roundTouched) { const had = this.state.notes.find(note => note.name === event.name); this.state = { ...this.state, notes: [...this.state.notes.filter(note => note !== had), { name: event.name, text: had ? `${had.text}. ${option.text}` : option.text }] }; }
    return said || (event.kind === 'altar' ? 'The bargain is struck' : option.text);
  }
  /** Done with it, taken or not. */
  close(event: EventDef, round: number): void { this.state = { ...this.state, pending: undefined, doneFor: round, seen: [...this.state.seen.filter(id => id !== event.id), event.id] }; }

  desk(access: DeskAccess): EventDesk {
    const { shop, wallet, board, when } = access, random = access.random ?? Math.random, ids = (kind: 'boon' | 'blight') => (kind === 'boon' ? shop.permanent().boons : shop.permanent().blights);
    const item = (id: string): Item => { const found = MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id); return { id, label: found?.name ?? id, text: found ? `${found.tier}. ${found.summary ?? found.description ?? ''}` : '' }; };
    const patch = (next: Partial<RunEventState>) => { this.state = { ...this.state, ...next }; };
    const forge = (type: PinballPartType, place: boolean) => { const part = board!.addPart(type); if (place) board!.placeAnywhere(part, random); return part.label; };
    const charms = PINBALL_PARTS.filter(part => part.kind === 'BOON' && part.type !== 'ATTACHMENT_POINT'), draw = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
    return {
      get souls() { return wallet.balance; }, pinball: !!board, nextShop: when === 'post' || access.round < access.rounds, finale: access.round >= access.rounds,
      addSouls: n => { if (n >= 0) wallet.add(n); else wallet.spend(-n); },
      round: perks => { this.roundTouched = true; patch({ round: addPerks(this.state.round, perks) }); },
      shop: perks => patch(when === 'post' ? { shopNow: addPerks(this.state.shopNow, perks) } : { shopNext: addPerks(this.state.shopNext, perks) }),
      owned: kind => [...new Set(ids(kind))].map(id => { const count = ids(kind).filter(other => other === id).length, one = item(id); return count > 1 ? { ...one, label: `${one.label} ×${count}` } : one; }),
      worth: id => { const boon = MODIFIER_REGISTRY.getBoon(id); return boon ? modifierBasePrice(boon) : 0; },
      remove: (kind, id) => { shop.removeOne(kind, id); },
      gain: tiers => shop.gainBoon(tiers)?.name ?? 'nothing. Every Boon it could give is already yours',
      copy: id => shop.addBoonCopy(id) ? `One more ${label(id)}` : `${label(id)} is already at its limit`,
      tierOf: (kind, id) => (kind === 'boon' ? MODIFIER_REGISTRY.getBoon(id) : MODIFIER_REGISTRY.getHazard(id))?.tier ?? 'Common',
      swap: (kind, id, shift = 0) => { const other = shop.others(kind, id, 1, shift)[0]; if (!other || !shop.replaceOne(kind, id, other.id)) return `itself. Nothing else fits this run`; return other.name; },
      like: (id, count) => { const others = shop.others('blight', id, count); return others.length ? others.map(other => item(other.id)) : [item(id)]; },
      put: (id, instead) => { shop.replaceOne('blight', id, instead); return label(instead); },
      shelve: (kind, id) => { if (shop.removeOne(kind, id)) { this.roundTouched = true; const key = kind === 'boon' ? 'boons' : 'blights'; patch({ shelved: { ...this.state.shelved, [key]: [...this.state.shelved[key], id] } }); } },
      escrow: id => { if (shop.removeOne('boon', id)) { this.roundTouched = true; patch({ escrow: id }); } },
      guard: guard => patch({ guard }),
      foresee: () => { const fixed = [...access.foresee()]; patch({ shopNext: { ...this.state.shopNext, fixed } }); return fixed.map(label); },
      socket: () => board?.addSocket(random) ? 'A new socket opens on your board' : 'Your board has no room for another socket',
      // Leaving the shop, there is no time to place it yourself.
      charm: type => forge((type as PinballPartType | undefined) ?? draw(charms).type, when === 'pre'),
      charms: count => { const deck = [...charms]; return Array.from({ length: Math.min(count, deck.length) }, () => deck.splice(Math.floor(random() * deck.length), 1)[0]!).map(part => ({ id: part.type, label: part.label, text: part.description })); },
      addHex: () => forge(draw(PINBALL_PARTS.filter(part => part.kind === 'BLIGHT')).type, true),
      hexes: () => board ? [...board.floors[1], ...board.inventory].filter(part => part.kind === 'BLIGHT').map(part => ({ id: String(part.id), label: part.label, text: part.description })) : [],
      dropHex: id => { board?.removeHex(Number(id)); },
    };
  }

  /** The shop is open: hand over what was promised to it. */
  /** Coming back to a shop that was already open keeps the omens, but its gifts were handed out the first time. */
  openShop(shop: DraftManager, round: number, reopened = false): void {
    shop.midnight = this.has(59); shop.soulsPerBlight = this.has(60) ? 2 : 0;
    if (reopened) return;
    shop.applyEventPerks(this.state.shopNow, this.has(55) && round % 2 === 0 ? 2 : 0);
  }
  leaveShop(shop: DraftManager): void { this.state = { ...this.state, shopNow: {}, shopNext: addPerks<ShopPerks>(this.state.shopNext, shop.unusedDiscounts) }; }
  /** A round is about to start: lend what it was promised. */
  lend(shop: DraftManager): void {
    for (const tag of [ROUND_TAG, SWARM_TAG]) shop.removeTemporaryBoonForIntruder(tag);
    const { tempMythic, tempRare } = this.state.round;
    if (tempMythic) shop.lendBoon(ROUND_TAG, { tier: 'Mythic' });
    if (tempRare) shop.lendBoon(ROUND_TAG, { tier: 'Rare' });
    if (this.has(69)) { const id = shop.growableBoon(); if (id) shop.lendBoon(ROUND_TAG, { id }); }
  }
  engineOptions(hooks: Pick<EventRulesOptions, 'onSwarm' | 'onTempBlight' | 'pinballEarned' | 'onClear'>): EventRulesOptions {
    return { perks: this.state.round, omens: this.state.omens, guard: this.state.guard, ...hooks, onCarry: perks => { this.state = { ...this.state, carry: addPerks<RoundPerks>(this.state.carry, perks) }; } };
  }
  get table(): PinballEventRules {
    const { pinPoints, pinFast, pinInstant } = this.state.round;
    return { points: pinPoints, fastRelaunch: !!pinFast, instantRelaunches: pinInstant, freeDrains: this.has(44) ? 1 : 0, friendlyHex: this.has(45), charmRun: this.has(49) };
  }
  /** The round is over. Shelved modifiers come back, and so does whatever sat in escrow, with company. */
  endRound(shop: DraftManager): string {
    const { shelved, escrow, carry, shopNext } = this.state;
    for (const id of shelved.boons) shop.returnOne('boon', id);
    for (const id of shelved.blights) shop.returnOne('blight', id);
    let said = '';
    if (escrow) {
      const friend = shop.others('boon', escrow, 1)[0];
      shop.returnOne('boon', escrow); if (friend) shop.returnOne('boon', friend.id);
      said = friend ? `${label(escrow)} is back from escrow, and brought ${friend.name}.` : `${label(escrow)} is back from escrow.`;
    }
    this.state = { ...this.state, round: carry, carry: {}, shelved: { boons: [], blights: [] }, escrow: undefined, shopNow: shopNext, shopNext: {}, notes: carry.corrupt ? [{ name: 'A lost wager', text: 'You start the next round with 1/3 of a Heart corrupted' }] : [] };
    return said;
  }
}
