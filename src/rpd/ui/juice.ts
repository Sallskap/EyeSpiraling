/** Hit flashes, draining health and sparks. All of it only watches the game, and none of it changes a fight. */
import { TYPE_COLORS } from '../game/data';
import type { Foe, Game } from '../game/engine';

interface Watch { hp: number; shown: number; hitAt: number }
interface Spark { x: number; y: number; vx: number; vy: number; at: number; life: number; color: string }
let watched = new Map<Foe, Watch>(), sparks: Spark[] = [], last = 0;
const burst = (foe: Foe, n: number, speed: number, now: number) => { for (let i = 0; i < n && sparks.length < 160; i++) { const a = i / n * 6.283 + Math.random(), v = speed * (.5 + Math.random() * .7); sparks.push({ x: foe.x, y: foe.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, at: now, life: .25 + Math.random() * .25, color: Math.random() < .35 ? '#fff3bd' : TYPE_COLORS[foe.def.type] }); } };
/** Look at the room once a frame, before drawing it. */
export function watch(g: Game): void {
  const now = performance.now() / 1000, dt = Math.min(.05, now - last), next = new Map<Foe, Watch>();
  last = now;
  for (const foe of g.foes) {
    const w = watched.get(foe) ?? { hp: foe.hp, shown: foe.hp, hitAt: -9 };
    if (foe.hp < w.hp - .5) { burst(foe, Math.min(7, 2 + Math.ceil((w.hp - foe.hp) / Math.max(8, foe.maxHp * .05))), .35, now); w.hitAt = now; }
    w.hp = foe.hp; w.shown = Math.max(foe.hp, w.shown - Math.max(foe.maxHp * .5, w.shown - foe.hp) * dt * 1.6);
    next.set(foe, w);
  }
  for (const foe of watched.keys()) if (!next.has(foe) && foe.hp <= 0 && !foe.decoy) burst(foe, foe.boss ? 40 : foe.mite ? 5 : 14, foe.boss ? .8 : .5, now);
  watched = next;
  sparks = sparks.filter(s => now - s.at < s.life);
  for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += .6 * dt; }
}
/** 1 the moment it is hit, gone a tenth of a second later. */
export const flash = (foe: Foe): number => Math.max(0, 1 - (performance.now() / 1000 - (watched.get(foe)?.hitAt ?? -9)) / .1);
/** The health it had a moment ago, for the pale part of the bar. */
export const lagging = (foe: Foe): number => watched.get(foe)?.shown ?? foe.hp;
export const eachSpark = (draw: (x: number, y: number, size: number, color: string) => void): void => { const now = performance.now() / 1000; for (const s of sparks) draw(s.x, s.y, .009 * (1 - (now - s.at) / s.life) + .003, s.color); };
