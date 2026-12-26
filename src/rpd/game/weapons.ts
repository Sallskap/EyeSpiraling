/** The 12 main and 16 side weapons. Tier 2+ has the Rare upgrade, tier 5 the Ancient hook. Tiers also speed up every cooldown. */
import { breakHexes, proc } from './parts';
import { up } from './items';
import { rate, tempo } from './mods';
import { expire } from './balls';
import { BALLS, CHARACTERS, FX, PIECE_ICONS, SIDE_DAMAGE, SIDE_WEAPONS, TRIGGER_LABEL, WEAPON_DAMAGE, type WeaponDef } from './data';
import { LEFT, RIGHT, TOP, FLOOR, as, ball, blast, clamp, dist, fx, grown, hurt, knock, later, live, nearestFoe, placedParts, radius, scaled, scaledCount, segmentDistance, setBall, shoot, zone, type Equipped, type Foe, type Game, type Point, type Minion, type Shot, type Turret } from './core';
import { inside } from './shape';

export const slotDef = (g: Game, slot: number): WeaponDef | undefined => {
  if (slot === 0) return CHARACTERS[g.character].mains[g.main.id];
  const side = g.sides[slot - 1];
  return side ? SIDE_WEAPONS[side.id] : undefined;
};
export const slotGear = (g: Game, slot: number): Equipped | null => slot === 0 ? g.main : g.sides[slot - 1];

const AUTO: Partial<Record<WeaponDef['trigger'], [GameEvent, number]>> = {
  flipper: ['flipper', 1], flipper3: ['flipper', 3], bounce4: ['bounce', 4], bounce10: ['bounce', 10], wall3: ['wall', 3], wall6: ['wall', 6], hex: ['hex', 1], charm: ['charm', 1], charm5: ['charm', 5], charm8: ['charm', 8],
};
export const PERSISTENT = 'Event Horizon Disc';
/** HUD text with the numbers this tier actually uses. */
export const weaponSummary = (def: WeaponDef, tier: number): string => { const line = summary(def, tier); return line[0].toUpperCase() + line.slice(1); };
function summary(def: WeaponDef, tier: number): string {
  if (def.name === PERSISTENT) return 'circles the whole room';
  const auto = AUTO[def.trigger], cd = `${scaled(def.cooldown, tier).toFixed(2)}s`;
  if (!auto || auto[1] === 1) return `${TRIGGER_LABEL[def.trigger]}, ${cd}`;
  return `every ${scaledCount(auto[1], tier)} ${auto[0] === 'charm' ? 'Charm hits' : auto[0] === 'flipper' ? 'flipper hits' : auto[0] === 'wall' ? 'wall hits' : 'bounces'}, ${cd}`;
}

const COLORS = ['#f5e8ca', '#f4d35e', '#2f6fd6', '#d64545', '#7b4fc4', '#e8862e', '#2f9e62', '#8c2f39', '#222222', '#f4d35e', '#2f6fd6', '#d64545'];

/** A laser or lane that damages everything along a line, ignoring walls. */
function beam(g: Game, from: Point, angle: number, damage: number, type: WeaponDef['type']): void {
  const to = { x: from.x + Math.cos(angle) * 2, y: from.y + Math.sin(angle) * 2 };
  zone(g, { x: from.x, y: from.y, x2: to.x, y2: to.y, r: .02, kind: 'lane', life: .25, icon: FX.zap, type });
  for (const foe of [...g.foes]) if (segmentDistance(foe, from, to) < radius(foe) + .02) hurt(g, foe, damage, type, false, from);
}

function arcTo(g: Game, a: Point, foe: Foe, damage: number): void {
  g.tethers.push({ a: { x: a.x, y: a.y }, b: { x: foe.x, y: foe.y }, life: .2, kind: 'shock', at: g.time + 99, owner: undefined });
  fx(g, foe.x, foe.y, FX.zap, .09);
  hurt(g, foe, damage, 'Arc');
}

/** Fire one slot. `dir` is -1 (Q), 1 (E) or 2 (both) for the Chess Clock. */
export function fire(g: Game, slot: number, dir = 0): boolean {
  let fired = false;
  as(g, slot, () => { fired = fireNow(g, slot, dir); });
  if (fired && slot === 0) g.usedMain = true;
  // Hair-Trigger Dial, levelled: every shot nudges the ball on.
  if (fired && up(g, 'trigger')) { const b = ball(g), v = Math.hypot(b.vx, b.vy); if (v > .05 && v < 1.3) setBall(g, { vx: b.vx * 1.05, vy: b.vy * 1.05 }); }
  return fired;
}
function fireNow(g: Game, slot: number, dir: number): boolean {
  const def = slotDef(g, slot), gear = slotGear(g, slot);
  if (!def || !gear || def.name === PERSISTENT || !live(g) || g.phase !== 'fight' || g.carry || g.caught || g.trial === 'bare' || g.cooldowns[slot] > 0) return false;
  const tier = gear.tier, rare = tier >= 2, ancient = tier >= 5;
  // Run-wide clock changes speed up the countdown itself, so only the item's own rate goes here.
  g.cooldowns[slot] = scaled(def.cooldown, tier) * tempo(g) / rate(g, slot);
  const b = ball(g), a = Math.hypot(b.vx, b.vy) > .05 ? Math.atan2(b.vy, b.vx) : -Math.PI / 2;
  const damage = (slot === 0 ? WEAPON_DAMAGE : SIDE_DAMAGE)[tier], type = def.type;
  const at = (angle: number, speed: number, extra: Partial<Shot> = {}) =>
    shoot(g.shots, { x: b.x, y: b.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, icon: def.icon, damage, type, ...extra });
  const fan = (n: number, spread: number, speed: number, extra: Partial<Shot> = {}) => { for (let i = 0; i < n; i++) at(a + (i - (n - 1) / 2) * spread, speed, extra); };
  const miniBall = (angle: number, extra: Partial<Shot> = {}) => at(angle, .8, { icon: BALLS[g.ball].icon, r: .018, damage: damage / 2, type: BALLS[g.ball].type, bounce: true, life: 3, color: '#fff6d9', onEnd: s => expire(g, s), ...extra });

  switch (def.name) {
    case 'Pinball Flipper': {
      const swing = () => { const now = ball(g); zone(g, { x: now.x + Math.cos(a) * .05, y: now.y + Math.sin(a) * .05, r: .14, angle: a, kind: 'swing', life: .16, icon: def.icon, damage, type, ancient }); };
      swing(); later(g, .13, swing);
      if (rare) for (const off of [-.35, 0, .35]) miniBall(a + off);
      if (ancient) miniBall(a, { r: .026, damage, bounces: 3, pierces: 2 });
      break;
    }
    case 'Cabinet Wrench': {
      const impact = (s: Shot) => {
        fx(g, s.x, s.y, FX.zap, .12);
        if (rare) { let from: Point = s; const seen = new Set<Foe>(); for (let i = 0; i < 3; i++) { const next = nearestFoe(g, from, seen); if (!next) break; seen.add(next); arcTo(g, from, next, damage * .5); from = next; } fx(g, s.x, s.y - .04, FX.zap, .09); }
        else blast(g, s, .11, damage * .4, type, FX.zap);
        if (ancient) for (const k of [-.9, -.3, .3, .9]) beam(g, s, Math.atan2(.35 - s.y, .75 - s.x) + k, damage, type);
      };
      at(a, .7, { r: .045, spin: true, bounce: true, bounces: rare ? 3 : 1, pierce: true, life: 3, onWall: impact, onHit: foe => { fx(g, foe.x, foe.y, FX.zap, .1); for (const near of g.foes) if (near !== foe && dist(near, foe) < .16) hurt(g, near, damage * .3, 'Arc'); } });
      break;
    }
    case 'Spring Plunger': {
      const bolt = (last: boolean) => {
        const now = ball(g);
        const s = shoot(g.shots, { x: now.x, y: now.y, vx: Math.cos(a) * 1.15, vy: Math.sin(a) * 1.15, icon: def.icon, damage, type, pierces: 1, r: .03, color: '#8a6bd1',
          onHit: rare ? foe => { fx(g, foe.x, foe.y, FX.suction, .14); for (const near of g.foes) if (near !== foe && dist(near, foe) < .25) knock(near, (foe.x - near.x) * 2, (foe.y - near.y) * 2); } : undefined });
        if (last && ancient) { const start = { x: now.x, y: now.y }; s.onEnd = end => zone(g, { x: start.x, y: start.y, x2: clamp(end.x, LEFT, RIGHT), y2: clamp(end.y, TOP, .9), r: .09, kind: 'lane', life: 2.2, icon: FX.hole, damage: damage * .25, type, ancient: true }); }
      };
      bolt(!rare);
      if (rare) { later(g, .12, () => bolt(false)); later(g, .24, () => bolt(true)); }
      break;
    }
    case 'Folding Chessboard': {
      fx(g, b.x, b.y - .05, def.icon, .12, .4);
      for (let i = -1; i <= 1; i++) zone(g, { x: clamp(b.x + i * .09, LEFT, RIGHT), y: clamp(b.y - .09, TOP, .9), r: .04, kind: 'ring', life: .3, icon: FX.tile });
      const rooks = g.turrets.filter(t => t.cardinal);
      if (rooks.length >= (rare ? 2 : 1)) g.turrets.splice(g.turrets.indexOf(rooks[0]), 1);
      g.turrets.push({ x: clamp(b.x + (rooks.length ? .2 : 0), LEFT + .05, RIGHT - .05), y: clamp(b.y, TOP + .05, FLOOR), icon: PIECE_ICONS.rook, life: 6, timer: .2, every: .9, damage: damage * .6, type, cardinal: true });
      // Rare: both rooks volley together.
      for (const t of g.turrets) if (t.cardinal) t.timer = .2;
      if (ancient && !g.minions.some(m => m.kind === 'creature')) g.minions.push({ x: b.x, y: clamp(b.y, TOP + .1, FLOOR), icon: PIECE_ICONS.knight, life: 20, timer: 0, kind: 'creature', dir: 1, target: g.lastFoe, swing: 0, age: 0 });
      break;
    }
    case 'Chess Clock': {
      const angles = dir === 2 ? [1, 3, 5, 7].map(k => k * Math.PI / 4) : [dir < 0 ? Math.PI : 0];
      const pulse = (x: number, y: number, icon: string) => {
        for (const angle of angles) zone(g, { x, y, r: .34, angle, kind: 'wave', life: .4, icon, damage, type, ancient, hit: new Set() });
        for (const angle of angles) for (const off of [-.3, .3]) shoot(g.shots, { x, y, vx: Math.cos(angle + off) * .7, vy: Math.sin(angle + off) * .7, icon: FX.clock, damage: damage * .3, type, life: .45, pierce: true });
      };
      pulse(b.x, b.y, def.icon);
      if (rare) { fx(g, b.x, b.y, FX.dial, .12, .8); later(g, .8, () => pulse(b.x, b.y, FX.clock)); }
      break;
    }
    case 'Weighted King':
      // Ancient: three Kings at most. A fourth takes the place of the one that has walked longest.
      if (ancient) { const kings = g.minions.filter(m => m.kind === 'king'); for (const old of kings.slice(0, Math.max(0, kings.length - KINGS + 1))) { fx(g, old.x, old.y, FX.frost, .1); g.minions.splice(g.minions.indexOf(old), 1); } }
      g.minions.push({ march: ancient, x: b.x, y: clamp(b.y, TOP + .05, FLOOR), icon: PIECE_ICONS.king, life: ancient ? FOREVER : 4, timer: .35, kind: 'king', dir: b.y < .42 ? 1 : -1, swing: 0, age: 0 });
      break;
    case 'Cue Stick Breaker': {
      // Point value is each ball's number, scaled by the weapon's damage.
      const numbered = (from: Point, angle: number, n: number, split: boolean): Shot => {
        const s = shoot(g.shots, { x: from.x, y: from.y, vx: Math.cos(angle) * .7, vy: Math.sin(angle) * .7, icon: def.icon, label: String(n), color: COLORS[n % COLORS.length], r: .022, damage: n * damage / WEAPON_DAMAGE[0], type, bounce: true, pierce: true, life: 2 });
        s.onHit = foe => {
          const nx = (s.x - foe.x) || .01, ny = (s.y - foe.y) || .01, len = Math.hypot(nx, ny);
          s.vx = nx / len * .65; s.vy = ny / len * .65;
          knock(foe, -nx / len * .35, -ny / len * .35);
          if (split && ancient) { split = false; for (const off of [-1, 0, 1]) { const child = numbered(s, Math.atan2(s.vy, s.vx) + off * .7, n, false); child.hit.add(foe); child.r = .017; child.life = .8; } }
        };
        return s;
      };
      let done = false;
      const scatter = (from: Point) => {
        if (done) return;
        done = true;
        fx(g, from.x, from.y, FX.ring, .14);
        const values = rare ? [3, 4, 5, 6, 7, 9, 10, 11] : [3, 4, 5, 6, 7];
        values.forEach((n, i) => numbered(from, a + (i - (values.length - 1) / 2) * (rare ? .38 : .28), n, true));
      };
      at(a, 1.2, { r: .03, label: '', color: '#f5e8ca', life: .28, onHit: scatter, onEnd: scatter });
      break;
    }
    case 'Billiard Triangle Rack': {
      const x = clamp(b.x + Math.cos(a) * .18, LEFT + .1, RIGHT - .1), y = clamp(b.y + Math.sin(a) * .18, TOP + .1, FLOOR);
      zone(g, { x, y, r: rare ? .19 : .15, kind: 'rack', life: 2.6, icon: def.icon, damage: damage * .35, type, rare, ancient, onEnd: () => {
        if (rare) blast(g, { x, y }, .1, damage, type, FX.down);
        if (ancient) for (let i = 0; i < 3; i++) shoot(g.shots, { x, y, vx: Math.cos(i * 2.1 - 1.5) * .6, vy: Math.sin(i * 2.1 - 1.5) * .6, icon: FX.glob, damage: damage * .5, type, bounce: true, pierce: true, life: 2.5, onTick: s => {
          const peg = placedParts(g).find(part => dist({ x: part.x * 1.5, y: part.y }, s) < .05);
          if (peg && !g.zones.some(z => z.kind === 'acid' && dist(z, { x: peg.x * 1.5, y: peg.y }) < .02)) zone(g, { x: peg.x * 1.5, y: peg.y, r: .07, life: 3, kind: 'acid', icon: FX.toxic, damage: damage * .25, type });
        } });
      } });
      break;
    }
    case 'Pool Pocket Pocket': {
      const spots = [{ x: b.x < .75 ? LEFT + .06 : RIGHT - .06, y: clamp(b.y, .15, .55) }];
      if (rare) spots.push({ x: 1.47 - spots[0].x, y: clamp(.65 - spots[0].y, .15, .55) });
      spots.forEach((p, i) => zone(g, { ...p, r: (rare ? .2 : .14) * (i ? .75 : 1), life: 2.6, kind: 'pocket', icon: def.icon, damage, type, ancient }));
      break;
    }
    case 'Bubble Wand': {
      const count = rare ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const lean = a + (i - (count - 1) / 2) * .3; let age = i;
        at(lean, .5, { icon: FX.bubble, r: .032, life: 1.7,
          // Bubbles wander off their line and back.
          onTick: (s, dt) => { age += dt; const sway = Math.cos(age * 7) * .35 * dt; s.x -= Math.sin(lean) * sway; s.y += Math.cos(lean) * sway; },
          onHit: foe => {
            if (rare) for (const k of [-.8, .8]) shoot(g.shots, { x: foe.x, y: foe.y, vx: Math.cos(lean + k) * .45, vy: Math.sin(lean + k) * .45, icon: FX.bubble, r: .018, damage: damage * .4, type, life: .8, hit: new Set([foe]) });
            // Ancient: the bubble closes around them.
            if (ancient) { foe.frozen = Math.max(foe.frozen, foe.boss ? .3 : .9); blast(g, foe, .1, damage * .4, type, FX.bubble); }
          } });
      }
      break;
    }
    case 'Lipstick Detonator': {
      for (const off of rare ? [-.07, .07] : [0]) {
        let gone = false;
        const boom = (s: Shot) => {
          if (gone) return; gone = true; s.life = 0;
          blast(g, s, .13 * grown(tier), damage, type, FX.heart, .4);
          if (ancient) for (let i = 0; i < 6; i++) shoot(g.shots, { x: s.x, y: s.y, vx: Math.cos(i * 1.047) * .55, vy: Math.sin(i * 1.047) * .55, icon: FX.bubble, r: .02, damage: damage * .4, type, life: .9, bounce: true });
        };
        const s: Shot = at(0, 0, { r: .04, life: 5, damage: damage * .5, onHit: () => boom(s), onEnd: boom });
        s.x = clamp(b.x + off, LEFT + .03, RIGHT - .03); s.y = clamp(b.y, TOP + .03, FLOOR);
      }
      break;
    }
    case 'Glitter Flag': {
      const marked = new Set<Foe>();
      for (let i = 0; i < (rare ? 2 : 1); i++) {
        const foe = nearestFoe(g, b, marked); if (foe) marked.add(foe); else if (i) break;
        // The flag stays with whoever it was planted on, then counts what is around it, like a number on a minefield.
        const flag = at(0, 0, { r: .04, life: .9, damage: damage * .3, pierce: true, onTick: s => { if (foe && g.foes.includes(foe)) { s.x = foe.x; s.y = foe.y - .02; } }, onEnd: s => {
          const close = g.foes.filter(o => o !== foe && dist(o, s) < .32), count = Math.min(8, close.length + g.hexes.filter(h => dist(h, s) < .32).length);
          blast(g, s, .15 * grown(tier), damage * (1 + .25 * count), type, FX.mend, .3);
          fx(g, s.x, s.y - .06, FX.ribbon, .07, .8, String(count));
          if (ancient) for (const o of close.slice(0, 8)) arcTo(g, s, o, damage * .5);
        } });
        if (foe) { flag.x = foe.x; flag.y = foe.y; }
      }
      break;
    }
    case 'Thumbtack Volley':
      fan(rare ? 5 : 3, .14, .9, { pierce: rare, onHit: ancient ? foe => { foe.tacks++; } : undefined });
      break;
    case 'Static Sparker': {
      let chain = rare ? 2 : 0;
      const seen = new Set<Foe>();
      const jump = (foe: Foe) => { seen.add(foe); const next = nearestFoe(g, foe, seen); if (chain-- > 0 && next && dist(next, foe) < .5) { arcTo(g, foe, next, damage); jump(next); } };
      at(a, 1, { life: .35, onHit: jump });
      if (ancient && ++g.ballState.sparks >= 5) { g.ballState.sparks = 0; fx(g, b.x, b.y, FX.ring, .4); g.bullets = g.bullets.filter(s => dist(s, b) > .25); }
      break;
    }
    case 'Ice Cube Tray': {
      const shards = (s: Shot) => { if (rare) for (const k of [-.6, .6]) shoot(g.shots, { x: s.x, y: s.y, vx: k * .5, vy: .3, icon: FX.frost, damage: damage / 2, type, life: .5 }); };
      for (const off of [-Math.PI / 2, Math.PI / 2]) at(a + off, .55, { bounce: true, bounces: 2, onWall: shards });
      if (ancient) for (let i = 0; i < 8; i++) at(i * Math.PI / 4, .5, { onHit: foe => { foe.frozen = 1.2; } });
      break;
    }
    case 'Spore Puff': {
      zone(g, { x: b.x, y: b.y, r: rare ? .18 : .13, life: 2.5, kind: 'mist', icon: def.icon, damage: damage * .5, type, ancient });
      if (rare) for (let i = 0; i < 3; i++) at(a + i * 2.1, .35, { icon: FX.glob, home: nearestFoe(g, b), life: 2 });
      break;
    }
    case 'Ping Pong Paddles':
      for (const off of rare ? [-.25, .25] : [0]) at(a + off, 1.1, { icon: FX.ball, bounce: true, bounces: rare ? 4 : 2, life: 2.2, boost: ancient });
      break;
    case 'Glitch Dagger': {
      const blade = (delay: number, off: number) => later(g, delay, () => {
        const x = clamp(b.x + Math.cos(a + off) * .18, LEFT, RIGHT), y = clamp(b.y + Math.sin(a + off) * .18, TOP, .9);
        blast(g, { x, y }, .09 * grown(tier), damage, type, def.icon);
        if (ancient) later(g, .6, () => blast(g, { x, y }, .09, damage * .7, type, '1F7EA'));
      });
      (rare ? [-.3, 0, .3] : [0]).forEach((off, i) => blade(i * .12, off));
      break;
    }
    case 'Neon Yo-Yo': {
      let age = 0;
      at(a, .9, { pierce: true, life: rare ? 1.6 : .9, onTick: (s, dt) => {
        age += dt;
        const now = ball(g);
        if (rare && age > .5 && age < 1.1) { const turn = (age - .5) / .6 * Math.PI * 2; s.x = now.x + Math.cos(a + turn) * .14; s.y = now.y + Math.sin(a + turn) * .14; s.vx = s.vy = 0; }
        else if (age > (rare ? 1.1 : .35)) { const d = dist(s, now) || 1; s.vx = (now.x - s.x) / d * 1.2; s.vy = (now.y - s.y) / d * 1.2; if (d < .03) s.life = 0; }
        if (ancient) for (const foe of g.foes) if (segmentDistance(foe, now, s) < .03 && g.time >= foe.hitAt) { hurt(g, foe, damage, type); foe.hitAt = g.time + .4; }
      } });
      break;
    }
    case 'Black Ink Dropper': {
      const puddle = (s: { x: number; y: number }) => { if (rare) zone(g, { x: s.x, y: s.y, r: .07, life: 3, kind: 'ink', icon: FX.ink, damage: damage * .4, type, ancient }); };
      for (const off of [-.5, 0, .5]) at(a + off, .5, { icon: FX.ink, life: .6, onEnd: puddle, onHit: puddle });
      break;
    }
    case 'Spiral Prism': {
      const arms = rare ? 5 : 3, x = b.x, y = clamp(b.y, TOP + .1, FLOOR);
      fx(g, x, y, def.icon, .1, 1.2);
      // Ancient: every ring of beads bursts into diamonds in mid-air.
      for (let wave = 0; wave < 5; wave++) later(g, wave * .15, () => {
        for (let i = 0; i < arms; i++) for (const spin of rare ? [1, -1] : [1]) {
          const angle = i * Math.PI * 2 / arms + spin * wave * .35;
          const bead = shoot(g.shots, { x, y, vx: Math.cos(angle) * .45, vy: Math.sin(angle) * .45, icon: FX.bead, damage: damage / 2, type, r: .015, life: ancient ? .55 + wave * .08 : 1.2 });
          if (ancient) bead.onEnd = s => blast(g, s, .06, damage / 2, type, FX.flash);
        }
      });
      break;
    }
    case 'Sleet Fan':
      fan(rare ? 7 : 5, rare ? .09 : .16, rare ? 1.2 : .9, { r: .016, onHit: foe => {
        if (ancient && foe.frozen > 0) { fx(g, foe.x, foe.y, FX.ice, .14); for (let i = 0; i < 4; i++) shoot(g.shots, { x: foe.x, y: foe.y, vx: Math.cos(a + (i - 1.5) * .5) * 1.3, vy: Math.sin(a + (i - 1.5) * .5) * 1.3, icon: FX.ice, damage: damage * .6, type, life: .6, r: .022, pierce: true, hit: new Set([foe]) }); }
        foe.frozen = .25;
      } });
      break;
    case 'Acid Flask': {
      const pool = (s: Shot) => zone(g, { x: s.x, y: s.y, r: .1, life: 3, kind: 'acid', icon: FX.glob, damage: damage * .5, type, ancient });
      // Rolling vials leave a trail of small puddles.
      const trail = () => { let gap = .16; return (s: Shot, dt: number) => { if ((gap -= dt) <= 0) { gap = .16; zone(g, { x: s.x, y: s.y, r: .045, life: 1.6, kind: 'acid', icon: FX.glob, damage: damage * .25, type, ancient }); } }; };
      const split = (s: Shot) => { pool(s); if (rare) for (const k of [-.45, 0, .45]) shoot(g.shots, { x: s.x, y: s.y, vx: k, vy: .2, icon: '1F9EB', damage: damage / 2, type, life: .7, bounce: true, onEnd: pool, onTick: trail() }); };
      let done = false;
      at(a, .75, { life: .7, onEnd: s => { if (!done) { done = true; split(s); } } });
      break;
    }
    case 'Gravity Slingshot': {
      const knot = (x: number, y: number) => zone(g, { x: clamp(x, LEFT, RIGHT), y: clamp(y, TOP, FLOOR), r: rare ? .24 : .18, life: 1.4, kind: 'knot', icon: def.icon, damage: damage * .5, type,
        onEnd: () => { if (rare) for (let i = 0; i < 8; i++) shoot(g.shots, { x: clamp(x, LEFT, RIGHT), y: clamp(y, TOP, FLOOR), vx: Math.cos(i * .785) * .7, vy: Math.sin(i * .785) * .7, icon: FX.tile, damage: damage / 2, type, life: .5 }); } });
      const x = b.x + Math.cos(a) * .2, y = b.y + Math.sin(a) * .2;
      knot(x, y);
      if (ancient) { knot(x + .22, y); later(g, 1, () => blast(g, { x: x + .11, y }, .25, damage * 3, type, def.icon)); }
      break;
    }
    case 'Tesla Coil Turret':
      { const peg = g.lastCharm ?? b; g.turrets.push({ x: peg.x, y: clamp(peg.y - .05, TOP, FLOOR), icon: def.icon, life: rare ? 8 : 4, timer: .2, every: scaled(.8, tier), damage, type, twin: rare, grid: ancient }); }
      break;
    case 'Mirror Shard Halo': {
      const count = rare ? 6 : 4;
      for (let i = 0; i < count; i++) {
        let age = 0;
        at(0, 0, { eats: true, pierce: true, life: 2.5, damage: damage / 2, onTick: (s, dt) => {
          age += dt;
          const now = ball(g), turn = age * 5 + i * Math.PI * 2 / count;
          s.x = now.x + Math.cos(turn) * .075; s.y = now.y + Math.sin(turn) * .075;
        }, onEnd: s => {
          // An Ancient shard that ate a bullet sends a phantom after whoever fired it.
          const target = ancient && s.ate && g.foes.includes(s.ate) ? s.ate : nearestFoe(g, s);
          if (target) shoot(g.shots, { x: s.x, y: s.y, vx: (target.x - s.x) * 1.5, vy: (target.y - s.y) * 1.5, icon: ancient ? FX.ghost : FX.flash, home: ancient ? target : undefined, damage, type, life: 1.5 });
        } });
      }
      break;
    }
    case 'Bandage Dispenser':
      at(a + Math.PI / 2, .25, { icon: def.icon, damage: 0, home: 'ball', pierce: true, life: 6, onEnd: s => {
        if (dist(s, ball(g)) > .08) return;
        // Higher tiers sometimes stick two on.
        if (g.cracks > 0) g.cracks = Math.max(0, g.cracks - (g.rng.next() < .15 * tier ? 2 : 1)); else if (ancient) g.shield = 1;
        fx(g, s.x, s.y, FX.heal, .09);
        if (rare) g.bullets.forEach(bullet => { if (dist(bullet, s) < .25 * grown(tier)) { bullet.vx *= .4; bullet.vy *= .4; } });
      } });
      break;
  }
  return true;
}

/** Event Horizon Disc: launched once per room and it stays there, through ball resets. */
export function updateDisc(g: Game, dt: number): void {
  const slot = [1, 2].find(s => slotDef(g, s)?.name === PERSISTENT);
  if (!slot || g.phase !== 'fight') return;
  const tier = slotGear(g, slot)!.tier, damage = SIDE_DAMAGE[tier], rare = tier >= 2, ancient = tier >= 5;
  if (!g.disc) {
    if (!live(g)) return;
    g.disc = { x: .45, y: .3, vx: .28, vy: .19, r: .065, damage, type: 'Void', icon: slotDef(g, slot)!.icon, life: 999, hit: new Set() };
    g.ballState.ember = 0;
  }
  const d = g.disc, rate = 1 + .1 * tier;
  d.x += d.vx * rate * dt; d.y += d.vy * rate * dt;
  d.r = (rare ? .085 : .065) * grown(tier);
  if (d.x < LEFT || d.x > RIGHT) { if (ancient) d.x = d.x < LEFT ? RIGHT : LEFT; else { d.vx *= -1; d.x = clamp(d.x, LEFT, RIGHT); } }
  if (d.y < TOP || d.y > FLOOR) { d.vy *= -1; d.y = clamp(d.y, TOP, FLOOR); }
  for (const foe of g.foes) if (dist(d, foe) < d.r + radius(foe) && (foe.mem.disc ?? 0) <= g.time) { foe.mem.disc = g.time + scaled(.8, tier); as(g, slot, () => hurt(g, foe, damage, 'Void', false, d)); }
  g.bullets = g.bullets.filter(s => dist(s, d) > d.r + s.r);
  if (rare && g.time - (g.ballState.ember ?? 0) > scaled(.5, tier)) {
    g.ballState.ember = g.time;
    for (let i = 0; i < 6; i++) shoot(g.shots, { x: d.x, y: d.y, vx: Math.cos(i * 1.047 + g.time) * .35, vy: Math.sin(i * 1.047 + g.time) * .35, icon: FX.ink, damage: damage / 3, type: 'Void', life: .4, r: .012, src: slot });
  }
}

/** Q or E for the Chess Clock. A short window lets both keys combine into the diagonal shot. */
export function pressClock(g: Game, slot: number, dir: -1 | 1): void {
  if (g.clock) { if (g.clock !== dir) g.clock = 2; return; }
  g.clock = dir;
  later(g, .08, () => { fire(g, slot, g.clock); g.clock = 0; });
}

/** Hits an automatic weapon needs before it fires, or 0 when hits do not charge it. */
export function hitsNeeded(g: Game, slot: number): number {
  const need = AUTO[slotDef(g, slot)?.trigger ?? 'click'];
  return need ? Math.max(1, Math.round(scaledCount(need[1], slotGear(g, slot)!.tier) / rate(g, slot))) : 0;
}

/** Gameplay events that trigger automatic weapons. */
export type GameEvent = 'flipper' | 'bounce' | 'wall' | 'hex' | 'charm';
export function emit(g: Game, event: GameEvent): void {
  if (g.ready) return; // Nothing charges while the ball waits in the launcher.
  for (let slot = 0; slot < 3; slot++) {
    const need = AUTO[slotDef(g, slot)?.trigger ?? 'click'];
    if (!need || need[0] !== event) continue;
    g.counts[slot]++;
    if (g.counts[slot] >= hitsNeeded(g, slot) && fire(g, slot)) g.counts[slot] = 0;
  }
}

/** The Weighted King's step: fire, then capture like the King in Check it Mate. */
function kingStep(g: Game, x: number, y: number, dir: number): void {
  const tier = g.main.tier, damage = WEAPON_DAMAGE[tier], at = { x, y }, rare = tier >= 2;
  blast(g, at, (rare ? .16 : .12) * grown(tier), damage * .5, 'Frost', FX.frost);
  if (rare) for (const [dx, dy] of [[-.14, 0], [.14, 0], [0, dir * .1]]) blast(g, { x: x + dx, y: y + dy }, .06, damage * .35, 'Frost', FX.frost);
  const reach = (rare ? .16 : .08) * grown(tier);
  breakHexes(g, at, reach);
  for (const part of placedParts(g)) if (dist({ x: part.x * 1.5, y: part.y }, at) < reach) proc(g, part, 2);
  for (const foe of [...g.foes]) {
    if (dist(foe, at) > reach + radius(foe) * .5) continue;
    hurt(g, foe, damage, 'Frost');
    if (tier >= 5 && foe.hp <= 0) {
      for (const other of g.foes) if (dist(other, foe) < .4) { other.frozen = other.boss ? .7 : 1.4; fx(g, other.x, other.y, FX.ice, .1); }
      if (!g.healedRoom && g.cracks > 0) { g.healedRoom = true; g.cracks--; fx(g, ball(g).x, ball(g).y, FX.heal, .12, .8); }
    }
  }
  if (dist(at, ball(g)) < .1) { const b = ball(g); setBall(g, { vy: b.vy + dir * .3 }); }
}

function updateTurret(g: Game, t: Turret, dt: number): void {
    t.life -= dt; t.timer -= dt;
    if (t.timer > 0) return;
    t.timer = t.every;
    if (t.cardinal) {
      for (let i = 0; i < 4; i++) shoot(g.shots, { x: t.x, y: t.y, vx: Math.cos(i * Math.PI / 2) * .75, vy: Math.sin(i * Math.PI / 2) * .75, icon: FX.tile, damage: t.damage, type: t.type, life: .8, r: .016 });
      return;
    }
    const seen = new Set<Foe>();
    for (let i = 0; i < (t.twin ? 2 : 1); i++) {
      const target = nearestFoe(g, t, seen);
      if (!target) break;
      seen.add(target);
      shoot(g.shots, { x: t.x, y: t.y, vx: 0, vy: 0, icon: FX.zap, home: target, damage: t.damage, type: t.type, life: 2 });
    }
}
const KINGS = 3, FOREVER = 1e9;
function updateMinion(g: Game, m: Minion, dt: number): void {
    if (m.march && slotDef(g, 0)?.name !== 'Weighted King') { m.life = 0; return; }
    if (!m.march) m.life -= dt;
     m.timer -= dt; m.age += dt; m.swing = Math.max(0, m.swing - dt);
    if (m.kind === 'creature') {
      // Ancient Folding Chessboard: hunts the last enemy attacked until it is dead.
      m.target ??= g.lastFoe && g.foes.includes(g.lastFoe) ? g.lastFoe : nearestFoe(g, m);
      if (!m.target || !g.foes.includes(m.target)) { m.life = 0; return; }
      const d = dist(m, m.target) || 1;
      m.dir = m.target.x >= m.x ? 1 : -1;
      if (d > .11) { m.x += (m.target.x - m.x) / d * .55 * dt; m.y += (m.target.y - m.y) / d * .55 * dt; }
      else if (m.timer <= 0) { m.timer = scaled(.7, g.main.tier); m.swing = .3; blast(g, m.target, .07, WEAPON_DAMAGE[g.main.tier] * .7, 'Kinetic', FX.slash); }
    } else if (m.timer <= 0) {
      m.timer = scaled(.6, g.main.tier);
      // At the end of the board an Ancient King turns round. Slanted walls count as an end too.
      const open = (y: number) => y >= TOP && y <= FLOOR && inside(g.shape, { x: m.x, y }, .03);
      if (m.march && !open(m.y + m.dir * .09) && open(m.y - m.dir * .09)) m.dir = -m.dir;
      m.y += m.dir * .09;
      if (m.y < TOP || m.y > FLOOR) { if (m.march) m.y = clamp(m.y, TOP, FLOOR); else m.life = 0; } else kingStep(g, m.x, m.y, m.dir);
    }
}
export function updateTurretsAndMinions(g: Game, dt: number): void {
  for (const t of g.turrets) as(g, t.src, () => updateTurret(g, t, dt));
  const grid = g.turrets.filter(t => t.grid);
  for (let i = 1; i < grid.length; i++) for (const foe of g.foes)
    if (segmentDistance(foe, grid[i - 1], grid[i]) < .03 && g.time >= foe.hitAt) { hurt(g, foe, grid[i].damage, 'Arc'); foe.hitAt = g.time + .4; }
  g.turrets = g.turrets.filter(t => t.life > 0);

  for (const m of [...g.minions]) as(g, m.src ?? 0, () => updateMinion(g, m, dt));
  g.minions = g.minions.filter(m => m.life > 0);
}
