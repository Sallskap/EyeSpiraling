/** Gauges for everything that recharges or runs out: bars under items, curtains over icons, rings on the board. */
import { pixelRing, say } from './pixel';
import { ACTIVES, CONSUMABLES, PASSIVES, passiveCounts, waiting } from '../game/items';
import { hitsNeeded } from '../game/weapons';
import { slotDef, type Game } from '../game/engine';
import { MAX_CHARGES } from '../game/abilities';
import { RUN_MODS, chargeCap } from '../game/mods';
import { skill } from '../game/skills';
import { scaled } from '../game/core';
import { ballGauge } from '../game/balls';

export const READY = '#7ee07e', FILLING = '#ffb04a', DRAINING = '#7ee0ff', BAD = '#ff9d8a', EMPTY = '#0d121b';

/** What is left of a countdown, 0 to 1, measured from the highest value it had since it last started. */
const tops = new WeakMap<object, Map<string, { last: number; top: number }>>();
export function share(owner: object, key: string, now: number): number {
  const seen = tops.get(owner) ?? new Map<string, { last: number; top: number }>(), was = seen.get(key);
  tops.set(owner, seen);
  if (!(now > 0)) { seen.delete(key); return 0; }
  const top = !was || now > was.last + 1e-4 ? now : was.top;
  seen.set(key, { last: now, top });
  return Math.min(1, now / top);
}

/** A bar, cut into steps when it counts hits. It blinks white for a moment as it fills up. */
const filled = new Map<string, { full: boolean; at: number }>();
export function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: number, o: { steps?: number; color?: string; name?: string } = {}): void {
  const now = performance.now(), was = o.name ? filled.get(o.name) : undefined, full = fill >= .999;
  if (o.name && was?.full !== full) filled.set(o.name, { full, at: was ? now : 0 });
  const blink = full && o.name && now - (filled.get(o.name)?.at ?? 0) < 220;
  ctx.fillStyle = EMPTY; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = blink ? '#ffffff' : o.color ?? (full ? READY : FILLING);
  const n = o.steps && o.steps > 1 && w / o.steps >= 2.4 ? o.steps : 1, cell = w / n;
  if (n === 1) { ctx.fillRect(x + .6, y + .6, (w - 1.2) * Math.max(0, Math.min(1, fill)), h - 1.2); return; }
  for (let i = 0; i < n; i++) { const on = i < Math.round(fill * n); if (!on) { ctx.save(); ctx.fillStyle = '#3a4250'; } ctx.fillRect(x + i * cell + .6, y + .6, cell - 1.2, h - 1.2); if (!on) ctx.restore(); }
}
/** A dark curtain over an icon that lifts as it recharges. */
export function curtain(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ready: number): void {
  if (ready >= 1) return;
  ctx.fillStyle = '#0d121b99'; ctx.fillRect(x, y, w, h * (1 - Math.max(0, ready)));
}
/** A ring that empties clockwise. */
export function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, left: number, color: string, width = 1.4): void {
  if (left <= 0) return;
  if (left < .999) pixelRing(ctx, x, y, r, '#3a4250', width);
  pixelRing(ctx, x, y, r, color, width, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, left));
}

/** One weapon: how cool it is, and how many of its hits are in. */
export function weaponGauge(g: Game, slot: number): { cool: number; fill: number; steps?: number; text: string } {
  const wait = g.cooldowns[slot], cool = 1 - share(g, `weapon${slot}`, wait), need = hitsNeeded(g, slot), done = Math.min(need, g.counts[slot]);
  // Out of Sync makes the clock lie.
  const lie = g.ballStatus.outOfSync > 0 ? Math.sin(g.time * 7) * .6 : 0;
  if (need > 1) return { cool, fill: done / need, steps: need, text: `${done}/${need}` };
  return { cool, fill: cool, text: wait > 0 ? `${Math.max(0, wait + lie).toFixed(1)}s` : 'ready' };
}
export function drawWeapon(ctx: CanvasRenderingContext2D, g: Game, slot: number, x: number, y: number, w: number, h: number): void {
  if (!slotDef(g, slot)) return;
  const o = weaponGauge(g, slot);
  curtain(ctx, x + 1, y + 1, 11, 10, o.cool);
  bar(ctx, x + 2, y + h - 5, w - 4, 3.4, o.fill, { steps: o.steps, name: `w${slot}` });
  say(ctx, o.text, x + w - 3, y + 6, 5, o.fill >= 1 && o.cool >= 1 ? READY : FILLING, 'right');
}

/** The character ability: one square per charge, and the next one filling up when time brings it back. */
export function drawAbility(ctx: CanvasRenderingContext2D, g: Game, x: number, y: number, w: number, h: number): void {
  const cap = chargeCap(g, MAX_CHARGES[g.character] + skill(g, 'charge')), next = g.character === 'paul' && g.charges < cap ? Math.min(1, g.recharge / scaled(10, g.ballTier)) : 0;
  const row = (name: string, have: number, most: number, at: number, part = 0) => {
    const step = Math.min(8, 34 / Math.max(most, have));
    say(ctx, name, x + 4, at + 2.5, 5, '#f5e8ca', 'left');
    for (let i = 0; i < Math.max(most, have); i++) {
      const px = x + w - 3 - (Math.max(most, have) - i) * step;
      ctx.fillStyle = EMPTY; ctx.fillRect(px, at, step - 1, 5.6);
      ctx.fillStyle = i < have ? READY : '#3a4250'; ctx.fillRect(px + .7, at + .7, step - 2.4, 4.2);
      if (i === have && part > 0) { ctx.fillStyle = FILLING; ctx.fillRect(px + .7, at + .7 + 4.2 * (1 - part), step - 2.4, 4.2 * part); }
    }
  };
  const rest = g.abilityCooldown > 0 ? 1 - share(g, 'ability', g.abilityCooldown) : (share(g, 'ability', 0), 1);
  if (g.character === 'randall') { row('Sockets', g.charges, cap, y + 12); row('Hexes', g.hexCharges, 3 + skill(g, 'hands'), y + 19); }
  else {
    row(g.character === 'paul' ? 'Shots' : 'Pieces', g.charges, cap, y + 12, next);
    if (next) say(ctx, `next in ${Math.max(1, Math.ceil(scaled(10, g.ballTier) * (1 - next)))}s`, x + w / 2, y + 23, 5, FILLING);
  }
  if (g.character === 'randall' || !next) say(ctx, g.charges + (g.character === 'randall' ? g.hexCharges : 0) < cap + (g.character === 'randall' ? 3 + skill(g, 'hands') : 0) ? 'refills with a new ball' : 'full', x + w / 2, y + (g.character === 'randall' ? 29.5 : 23), 5, '#9a927f', 'center', w - 4);
  if (g.character !== 'randall') bar(ctx, x + 2, y + h - 5, w - 4, 3.4, rest, { name: 'ability' });
}
export function drawBallGauge(ctx: CanvasRenderingContext2D, g: Game, x: number, y: number, w: number, h: number): void {
  const o = ballGauge(g);
  if (o) bar(ctx, x + 2, y + h - 5, w - 4, 3.4, o.fill, { steps: o.steps, color: o.drain ? DRAINING : undefined, name: o.drain ? undefined : 'ball' });
}
/** An active item: its curtain, its bar, and what it still needs. */
export function drawActive(ctx: CanvasRenderingContext2D, g: Game, i: number, x: number, y: number, w: number, h: number): void {
  const o = waiting(g, i);
  if (!o) return;
  const ready = 1 - o.left / o.of, exact = 1 - Math.max(0, g.actives[i]!.wait) / o.of;
  curtain(ctx, x + 1, y + 1, 13, h - 5, exact);
  bar(ctx, x + 1, y + h - 4.4, w - 2, 3.4, o.by === 'time' ? exact : ready, { steps: o.by === 'time' ? undefined : Math.round(o.of), name: `a${i}` });
  if (o.left) say(ctx, `${o.left}${o.by === 'time' ? 's' : ''}`, x + w - 2, y + h - 8, 5, EMPTY, 'right');
}

/** Everything that is running out (statuses have their own rings above the ball), and every passive that is counting up. */
export interface Chip { icon: string; name: string; left: number; text: string; color: string; steps?: number }
const BUFFS: Record<string, [string, string]> = {
  surge: ['1F504', 'Flipper Surge'], barrier: ['1F9F1', 'Drain guard'], slowmo: ['1F3AF', 'Shot Clock'], vacuum: ['1F9F2', 'Pulling Souls'], brake: ['1F6D1', 'Panic Brake'],
  grease: ['1F4A7', 'Greased'], weighty: ['1F529', 'Heavy Washer'], bell: ['1F514', 'Tiny Bell'], chrono: ['231B', 'Time stopped'],
};
export function chips(g: Game): Chip[] {
  const list: Chip[] = [], run = (key: string, icon: string, name: string, secs: number, color = DRAINING) => { const left = share(g, key, secs); if (left > 0) list.push({ icon, name, left, text: `${Math.ceil(secs)}`, color }); };
  for (const [k, v] of Object.entries(g.buff)) {
    if (v > 600) continue; // Lasts the whole room; Info lists it.
    const known = BUFFS[k] ?? [ACTIVES.find(a => a.key === k)?.icon ?? CONSUMABLES.find(c => c.key === k)?.icon ?? '231B', k.startsWith('mod:') ? RUN_MODS.find(m => m.key === k.slice(4))?.name ?? k : k];
    run(`buff${k}`, known[0], known[1], v);
  }
  run('phasing', '1F47B', 'Phasing', g.ballState.phasing ?? 0);
  run('frenzy', '1F4A8', 'Second Wind', g.frenzy);
  run('heavy', '1F3CB', 'Lead ball', g.heavy, BAD);
  for (const p of passiveCounts(g)) { const d = PASSIVES.find(x => x.key === p.key)!; list.push({ icon: d.icon, name: `${d.name}: ${p.of > 1 ? `${p.done} of ${p.of} ${p.text}` : p.text}`, left: p.done / p.of, text: p.of > 1 ? `${p.of - p.done}` : '', color: p.of > 1 ? FILLING : READY, steps: p.of }); }
  return list;
}
export function drawChip(ctx: CanvasRenderingContext2D, c: Chip, x: number, y: number, w: number, h: number): void {
  bar(ctx, x + 1, y + h - 4.4, w - 2, 3.4, c.left, { color: c.color, steps: c.steps });
  if (c.text) say(ctx, c.text, x + w - 1.5, y + 4.5, 5, EMPTY, 'right');
}
