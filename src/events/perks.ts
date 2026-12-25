/** What an event leaves behind. Perks last one round, omens last the run, shop perks last one shop. */
export type RoundPerk =
  | 'targetMs' | 'hearts' | 'white' | 'corrupt' | 'clearSouls' | 'secondSouls' | 'oneCopy' | 'extraPop' | 'third' | 'freeWrong' | 'popGlow' | 'mainClue' | 'glow'
  | 'meter' | 'flashMs' | 'wrongSecond' | 'halfGlow' | 'ambient' | 'rival' | 'noDecoy' | 'member' | 'trim' | 'broker' | 'reveal2' | 'guard' | 'bossWait' | 'bossHalf'
  | 'tempMythic' | 'tempRare' | 'pinWager' | 'pinPoints' | 'pinFast' | 'pinInstant';
export type RoundPerks = Partial<Record<RoundPerk, number>>;
export interface ShopPerks { boons?: number; blights?: number; rerolls?: number; half?: number; minus?: number; tierUp?: number; /** Boons already promised to the next shop. */ fixed?: string[] }
export type Clue = 'MAIN' | 'SUB' | 'COLOR';
/** Everything a run remembers about its events. Plain data, so a save file can hold it. */
export interface RunEventState {
  seen: number[]; omens: number[]; round: RoundPerks; /** For the round after that one. */ carry: RoundPerks; shopNow: ShopPerks; shopNext: ShopPerks;
  /** Taken out of play until the round ends. */ shelved: { boons: string[]; blights: string[] }; escrow?: string; guard?: Clue;
  /** The event on screen, and the shop that already had its one. */ pending?: number; doneFor?: number; /** This shop's event waits until you leave it. */ later?: boolean;
  /** What is in force this round, in words. */ notes: { name: string; text: string }[];
}
export const freshEvents = (): RunEventState => ({ seen: [], omens: [], round: {}, carry: {}, shopNow: {}, shopNext: {}, shelved: { boons: [], blights: [] }, notes: [] });
export function addPerks<T extends object>(to: T, more: T): T {
  const out = { ...to } as Record<string, unknown>;
  for (const [key, value] of Object.entries(more)) out[key] = typeof value === 'number' ? Number(out[key] ?? 0) + value : value;
  return out as T;
}
/** Read a saved state back, and start clean if it is not one. */
export function parseEvents(value: unknown): RunEventState {
  const base = freshEvents();
  if (!value || typeof value !== 'object') return base;
  const saved = value as Partial<RunEventState>, numbers = (list: unknown) => Array.isArray(list) ? list.filter((n): n is number => Number.isInteger(n) && n > 0 && n <= 70) : [];
  const strings = (list: unknown) => Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [], record = (o: unknown) => o && typeof o === 'object' ? { ...o } : {};
  return { ...base, seen: numbers(saved.seen), omens: numbers(saved.omens), round: record(saved.round), carry: record(saved.carry), shopNow: record(saved.shopNow), shopNext: record(saved.shopNext),
    shelved: { boons: strings(saved.shelved?.boons), blights: strings(saved.shelved?.blights) }, escrow: typeof saved.escrow === 'string' ? saved.escrow : undefined,
    guard: saved.guard === 'MAIN' || saved.guard === 'SUB' || saved.guard === 'COLOR' ? saved.guard : undefined, pending: numbers([saved.pending])[0], doneFor: Number.isInteger(saved.doneFor) ? saved.doneFor : undefined, later: saved.later === true,
    notes: Array.isArray(saved.notes) ? saved.notes.filter(note => note && typeof note.name === 'string' && typeof note.text === 'string') : [] };
}
