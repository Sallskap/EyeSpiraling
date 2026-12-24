/** Armor hooks, on their own so enemy files can fill the table while the game is still loading. */
import type { RpdType } from '../data/registry';
import type { Foe, Game, Point } from './core';

/** Lets an enemy shrug off part of a hit depending on where it came from. */
export type Armor = (g: Game, foe: Foe, type: RpdType, from?: Point) => number;
export const ARMOR: Record<string, Armor> = {};
