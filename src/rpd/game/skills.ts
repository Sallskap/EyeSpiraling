/** The Skill Tree: what Spirits buy between runs. One shared branch and one per character.
 *  The design doc names the tree and its two halves but lists no skills, so these are a starter set. */
import type { CharacterId } from './data';
import type { Game } from './core';
import { giveActive, randomLoot, stash } from './items';

export type Skills = Record<string, number>;
export interface SkillDef { key: string; name: string; icon: string; who?: CharacterId; max: number; cost: number; text: string }
const K = (key: string, name: string, icon: string, max: number, cost: number, text: string, who?: CharacterId): SkillDef => ({ key, name, icon, max, cost, text, who });
export const SKILLS: readonly SkillDef[] = [
  K('rack', 'Wider Rack', '1F536', 3, 4, '+1 personal socket per room'), K('hand', 'Bigger Hand', '1F9E9', 2, 5, '+1 random Charm to build with in every room'),
  K('purse', 'Deep Pockets', '1F4B0', 3, 3, 'Start each run with 15 more Souls'), K('pouch', 'Packed Lunch', '1F392', 2, 4, 'Start each run with 1 more Invocation'),
  K('regular', 'Regular Customer', '1F39F', 2, 6, '-5% prices'), K('scavenger', 'Scavenger', '1F9F2', 3, 5, 'Enemies drop loot 20% more often'),
  K('charge', 'Second Opinion', '1F579', 1, 8, '+1 socket move for DM', 'randall'), K('hands', 'Steady Hands', '1F91A', 2, 5, '+1 Hex move for DM', 'randall'), K('tools', 'Own Tools', '1F527', 1, 6, 'Start with a Pocket Wrench', 'randall'),
  K('charge', 'Extra Clock Time', '23F1', 1, 8, '+1 piece for Check it Mate', 'chester'), K('royal', 'Royal Blood', '1F451', 2, 6, '+50% Queens and Kings', 'chester'), K('gambit', 'Opening Gambit', '265F', 2, 5, 'Pieces hit 15% harder', 'chester'),
  K('charge', 'House Rules', '1F3B1', 1, 8, '+1 shot for Pool Que', 'paul'), K('chalked', 'Fresh Chalk', '1F9C2', 2, 5, 'Shots recharge 20% faster', 'paul'), K('spirit', 'Loud Spirit', '1F47B', 2, 5, 'The spirit ball hits 25% harder', 'paul'),
  K('charge', 'Extra Suds', '1F9FC', 1, 8, '+1 pop for Bubble Sweep', 'mina'), K('ribbons', 'Tied with a Bow', '1F380', 2, 5, 'Marks 1 mine per field', 'mina'), K('fizz', 'Extra Fizzy', '1F9CB', 2, 5, 'Bubble mines hit 20% harder', 'mina'),
];
/** Saved per branch, so each character levels their own. */
export const skillId = (s: SkillDef) => `${s.who ?? 'all'}.${s.key}`;
export const skillCost = (s: SkillDef, owned: number) => s.cost * (owned + 1);
export const skill = (g: Game, key: string): number => (g.skills[`all.${key}`] ?? 0) + (g.skills[`${g.character}.${key}`] ?? 0);
export function startKit(g: Game): void {
  g.souls += 15 * skill(g, 'purse');
  for (let i = skill(g, 'pouch'); i > 0; i--) stash(g, randomLoot(g, 0, 'consumable').key);
  if (skill(g, 'tools')) giveActive(g, 'wrench');
}

/* ---- What carries over between runs */
export interface Profile { spirits: number; skills: Skills; /** Souls each character must earn in one run for the next payout. */ need: Partial<Record<CharacterId, number>>; upright?: boolean; /** Pixel art unless you pick another. */ look?: 'pixel' | 'mosaic' | 'smooth'; /** Names shown straight away instead of scrambled. */ plain?: boolean }
export const newProfile = (): Profile => ({ spirits: 0, skills: {}, need: {} });
export const soulGoal = (p: Profile, who: CharacterId) => p.need[who] ?? 500;
/** Pay out every Soul threshold this run has passed: a hundredth of it, in Spirits. */
export function payThreshold(p: Profile, who: CharacterId, earned: number, already: number): { goal: number; spirits: number } | undefined {
  const goal = soulGoal(p, who);
  if (already || earned < goal) return undefined;
  p.need[who] = goal + 500; p.spirits += goal / 100;
  return { goal, spirits: goal / 100 };
}
export function buySkill(p: Profile, s: SkillDef): boolean {
  const id = skillId(s), owned = p.skills[id] ?? 0, cost = skillCost(s, owned);
  if (owned >= s.max || p.spirits < cost) return false;
  p.spirits -= cost; p.skills[id] = owned + 1;
  return true;
}
const SAVE = 'rpd-profile';
export function loadProfile(): Profile { try { return { ...newProfile(), ...JSON.parse(localStorage.getItem(SAVE) ?? '{}') as Partial<Profile> }; } catch { return newProfile(); } }
export function saveProfile(p: Profile): void { try { localStorage.setItem(SAVE, JSON.stringify(p)); } catch { /* Private windows may refuse; the run still plays. */ } }
