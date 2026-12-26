/** Daily Runs: the date picks a patron and hands every player the same Boons and Blights, round by round. No shops, no events. */
import { SeededRng } from '../core/Rng';
import { BLIGHT_CATALOG, BOON_CATALOG, isModifierEligible, unlockedModifierTiers } from '../modifiers/ModifierCatalog';
import type { IModifierDefinition } from '../modifiers/ModifierHooks';
import { PATRONS, homeOf, type PatronKey } from './progress';

export interface DailyRound { readonly boons: readonly string[]; readonly blights: readonly string[] }
export interface DailyRun { readonly dateKey: string; readonly cult: PatronKey; readonly rounds: readonly DailyRound[] }
/** New Boons and Blights before each of the five rounds, and before the boss. */
export const DAILY_BOONS = [2, 1, 2, 1, 2, 2] as const, DAILY_BLIGHTS = [1, 1, 2, 2, 2, 3] as const;
/** These only do something in a shop, or need a board nobody gets to lay out. */
const SHOP_ONLY = new Set(['BLIGHT_BARGAIN', 'UN_RE_CUNDITY', 'DEMAND_OF_KAREN_S', 'VAULT_LOCK', 'BAZAAR_EXPANSION', 'OMEN_VARIETY', 'NYA_RCOLEPTIC_SHOP', 'PINBALL_PARTS_BOON', 'PINBALL_SECOND_FLOOR_BOON',
  'SCARCITY_CLAUSE', 'NARROWED_FATE', 'SOUL_BANKRUPTCY', 'PINBALL_BLIGHT', 'VOLATILE_DECK', 'CLANKER_THINK']);
export const MECHANIC_OF: Readonly<Record<PatronKey, string>> = { LILITH: 'Fecundity', CTHULHU: 'Girly-Pop', TECH: 'Spot the Difference', HASTUR: 'OddOut', BROTHERHOOD: 'Pinball', NYARLATHOTEP: 'EyeSpy' };

export const dateKeyOf = (date = new Date()): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function dailyLabel(dateKey: string): string { const [year, month, day] = dateKey.split('-').map(Number); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][(month ?? 1) - 1]} ${day}, ${year}`; }
export function dailyOf(dateKey: string): DailyRun {
  const day = Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86_400_000), rng = new SeededRng(`daily-${dateKey}`);
  // Six days show all six patrons once, in a new order each time.
  const cult = new SeededRng(`daily-block-${Math.floor(day / 6)}`).shuffle(PATRONS)[(day % 6 + 6) % 6]!;
  const boons: string[] = [], blights: string[] = [], rounds: DailyRound[] = [];
  const count = (list: readonly string[], id: string) => list.filter(other => other === id).length;
  const draw = <T extends IModifierDefinition>(catalog: readonly T[], held: string[], round: number, own: boolean): string | undefined => {
    const owned = [...BOON_CATALOG.filter(item => boons.includes(item.id)), ...BLIGHT_CATALOG.filter(item => blights.includes(item.id))];
    const games = [...(cult === 'BROTHERHOOD' ? ['Pinball'] : []), ...(blights.includes('CHESTER_S_FAVORITE_GAME') ? ['Chess'] : []), ...(blights.includes('PAUL_S_FAVORITE_GAME') ? ['Pool'] : []), ...(blights.includes('MINA_S_FAVORITE_GAME') ? ['Mines'] : [])];
    const context = { cult, mechanics: [MECHANIC_OF[cult], ...owned.flatMap(item => item.activatesMechanic ?? [])], hazards: blights, minigames: games };
    const tiers = unlockedModifierTiers(round), pool = catalog.filter(item => tiers.includes(item.tier) && !SHOP_ONLY.has(item.id) && count(held, item.id) < item.stackLimit && isModifierEligible(item, context)
      // A rival side game's extras mean nothing until the game itself is there.
      && (!/^(CHESTER|POOL|MINA)_|EIGHT_BALL|OPPONENT_WHITE/.test(item.id) || item.id === 'CHESTER_S_FAVORITE_GAME' || item.id === 'MINA_S_FAVORITE_GAME' || games.includes(/CHESTER|OPPONENT_WHITE/.test(item.id) ? 'Chess' : item.id.startsWith('MINA_') ? 'Mines' : 'Pool')));
    const mine = pool.filter(item => homeOf(item.id) === cult), from = own && mine.length ? mine : pool;
    return from.length ? rng.pick(from).id : undefined;
  };
  for (let round = 1; round <= DAILY_BOONS.length; round += 1) {
    const take = <T extends IModifierDefinition>(catalog: readonly T[], held: string[], many: number) => { const got: string[] = []; for (let index = 0; index < many; index += 1) { const id = draw(catalog, held, round, index === 0); if (id) { held.push(id); got.push(id); } } return got; };
    const newBlights = take(BLIGHT_CATALOG, blights, DAILY_BLIGHTS[round - 1]!);
    rounds.push({ boons: take(BOON_CATALOG, boons, DAILY_BOONS[round - 1]!), blights: newBlights });
  }
  return { dateKey, cult, rounds };
}
/** Everything the day has handed over by this round. */
export const dailyKit = (daily: DailyRun, round: number): { boons: string[]; hazards: string[] } => ({ boons: daily.rounds.slice(0, round).flatMap(item => item.boons), hazards: daily.rounds.slice(0, round).flatMap(item => item.blights) });
