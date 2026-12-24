/** Loot enemies leave on the board: items, weapons, pinballs, Enchantments, Curses and bundles. Roll the ball over it. */
import { BALLS, CHARACTERS, FX, SIDE_WEAPONS } from './data';
import { type Foe, type Game } from './core';
import { TAGS, luck, makeBundle, randomBundle, tag, tagDef, type Bundle, type Slot } from './mods';
import { PRICE, give, lootInfo, randomLoot, type Loot } from './items';
import { GEAR_SLOTS, tagList, type Gear } from './npcs';
import { equipSide } from './rooms';
import { skill } from './skills';

export type Drop = Exclude<Loot, { kind: 'bundle' }> | Gear;
export function dropInfo(d: Drop, g?: Game): { icon: string; name: string; tier: number; text: string } {
  switch (d.kind) {
    case 'side': { const s = SIDE_WEAPONS[d.id]; return { icon: s.icon, name: s.name, tier: d.tier ?? s.start, text: 'Side weapon' }; }
    case 'main': { const m = CHARACTERS[d.who].mains[d.id]; return { icon: m.icon, name: m.name, tier: d.tier ?? g?.main.tier ?? 1, text: 'Main weapon' }; }
    case 'ball': return { icon: BALLS[d.id].icon, name: `${BALLS[d.id].name} ball`, tier: 1, text: BALLS[d.id].hint };
    case 'bundle': { const bad = Object.keys(d.bundle.tags).every(k => tagDef(k).curse); return { icon: bad ? '1F4DC' : '2728', name: d.bundle.name, tier: d.bundle.tier, text: tagList(d.bundle) }; }
    default: return lootInfo(d);
  }
}
/** One Enchantment or one Curse on its own. */
export function loneTag(g: Game, curse: boolean, tier: number): Bundle {
  const list = TAGS.filter(t => t.curse === curse && t.tier <= tier);
  return makeBundle(g.rng, { [list[Math.floor(g.rng.next() * list.length)].key]: 1 });
}
export function rollDrop(g: Game, tier: number): Drop {
  const r = g.rng.next();
  if (r < .42) return randomLoot(g, tier, 'consumable');
  if (r < .56) return randomLoot(g, tier, 'passive');
  if (r < .62) return randomLoot(g, tier, 'active');
  if (r < .72) { const list = SIDE_WEAPONS.map((s, id) => ({ s, id })).filter(o => o.s.start <= tier + 1); return { kind: 'side', id: list[Math.floor(g.rng.next() * list.length)].id }; }
  if (r < .76) return { kind: 'main', who: g.character, id: Math.floor(g.rng.next() * CHARACTERS[g.character].mains.length) };
  if (r < .84) return { kind: 'ball', id: Math.floor(g.rng.next() * BALLS.length) };
  if (r < .92) return { kind: 'bundle', bundle: randomBundle(g, tier, (g.rng.next() < .5 ? 0 : 3) as Slot) };
  return { kind: 'bundle', bundle: loneTag(g, r > .975, tier + 1) };
}
export function spill(g: Game, at: { x: number; y: number }, loot: Drop): void { g.pickups.push({ x: at.x, y: at.y, vx: (g.rng.next() - .5) * .5, vy: -.25 - g.rng.next() * .25, value: 1, loot }); }
/** Ordinary enemies drop something about one time in ten. Bosses always do, twice. */
export function dropLoot(g: Game, foe: Foe): void {
  const tier = Math.min(5, Math.floor(g.level / 3)), lots = g.here.kind === 'greedy' ? 2 : 1;
  const odds = .1 * lots * (1 + .2 * skill(g, 'scavenger')) * luck(g, 3) * (1 + .3 * tag(g, 3, 'bounty'));
  const real = foe.boss && !g.rush;
  for (let i = 0; i < (real ? 2 : g.rng.next() < odds ? 1 : 0); i++) spill(g, foe, rollDrop(g, real ? tier + 1 : tier));
}

const cash = (g: Game, tier: number, name: string) => { const n = Math.ceil(PRICE[tier] / 2); g.souls += n; return `No room for ${name}: ${n} Souls instead`; };
/** Pick something up. Copies of what you hold merge; new gear waits in the Equipment Tab. Returns what to say. */
export function collect(g: Game, d: Drop): string {
  const { name, tier } = dropInfo(d, g);
  if (d.kind === 'consumable' || d.kind === 'passive' || d.kind === 'active') return give(g, d) ? cash(g, tier, name) : `Picked up ${name}`;
  if (d.kind === 'side') {
    const held = g.sides.findIndex(s => s?.id === d.id), empty = g.sides.indexOf(null);
    if (held >= 0 && g.sides[held]!.tier < 5) { equipSide(g, held, d.id); return `${name} merged and ranked up`; }
    if (held < 0 && empty >= 0) { equipSide(g, empty, d.id, d.tier); return `${name} equipped`; }
  }
  if (d.kind === 'main' && d.who === g.character && d.id === g.main.id && g.main.tier < 5) { g.main.tier++; return `${name} merged and ranked up`; }
  if (g.gear.length >= GEAR_SLOTS) return cash(g, tier, name);
  g.gear.push(d as Gear);
  return `${name} is in your Equipment Tab`;
}
/** A room is won: anything still lying around comes with you. */
export function sweep(g: Game): string[] { return g.pickups.filter(p => p.loot).map(p => collect(g, p.loot!)); }
export const DROP_ICONS = [FX.flash, '1F4DC'];
