/** Board rendering. Every shape, sprite and letter goes through pixel.ts, which gives the game its look. */
import { look, pixelDisc, pixelLine, pixelRing, say, sprite } from './pixel';
import { PINBALL_GEOMETRY as G } from '../../minigames/PinballWidget';
import { pinballPartFlipperSegment } from '../../mechanics/PinballBoard';
import { BALLS, FX, PIECE_ICONS, TYPE_COLORS } from '../game/data';
import { partRest, at as spotOf, building, crusherOpen, canTurn, dropPegs, facing, fits, handleAt, heading, isPermanent, partSpec, span, type Part } from '../game/parts';
import { pinballFlipperSegment, type Game, type Minion, type TetherKind, type ZoneKind } from '../game/engine';
import { COLS, rows, CELL_W, cellH, cellCenter, pieceIcon } from '../game/abilities';
import { FEEL, ball, live } from '../game/core';
import { DIRS, KIND, nodeOf } from '../game/dungeon';
import { doorAt, doorState, exitAt } from '../game/rooms';
import { dropInfo } from '../game/drops';
import { LANE_Y } from '../game/pachinko';
import { LEFT, RIGHT } from '../game/data';
import { fieldCell, near } from '../game/mina';
import { BUBBLE_R, bubbleAt, bubbleUnder } from '../game/minefield';
import { CORNERS, confine, entry, inside, isTall, rebound } from '../game/shape';
import { flowMarks } from '../game/gravity';
import { POCKETS } from '../game/gamerooms';
import { priceTag } from '../game/npcs';
import { alias } from '../game/clues';
import { plainly } from './overlays';
import { pas, up } from '../game/items';
import { mod, tag } from '../game/mods';
import { STATUSES } from '../game/status';
import { ballGauge, phasing } from '../game/balls';
import { eachSpark, flash, lagging, watch } from './juice';
import { DRAINING, FILLING, READY, ring, share } from './timers';
import { riftLeft } from '../game/rooms';
import { camera, scrolls } from './camera';
import { ISLES, courseAt, courseLength, racing, topOf } from '../game/shape';
import { LIFT_R, gateR, liftsOf, stationsOf } from '../game/course';

const TIER = ['#9aa4b1', '#7ee07e', '#4fa3ff', '#b07bff', '#ffb04a', '#ff6b5e'];
export const W = 255, H = 179, S = 170;
const ZONE_FILL: Record<ZoneKind, string> = { slow: '#8fa0b855', chill: '#6fc8ff44', burn: '#c2571f66', static: '#d6454555', gravity: '#6b4bb055', void: '#3a2b6b77', swing: '#f5e8ca33', pocket: '#3a5bd066', ink: '#14141c99', mist: '#7d9a4d55', acid: '#8bd13f66', knot: '#8b3fd166', rack: '#7d9a4d33', lane: '#8a6bd155', wave: '#7ee0ff44', ring: '#ff6b5e22', suck: '#00000000', bloom: '#7a3bb066', haste: '#ffd84a44', flip: '#e0b0ff44', tilt: '#5fd0c433', slash: '#ffd27a66' };
/** The rim says what a circle on the floor does: red and orange hurt, green helps, blues and violets only slow or pull. */
const ZONE_RIM: Partial<Record<ZoneKind, string>> = { burn: '#ff6b5e', static: '#ff9d8a', slow: '#8fb4cc', chill: '#7ee0ff', void: '#8f6be0', gravity: '#8f6be0', ink: '#6b4bb0', haste: '#7ee07e', flip: '#e0d2ff', tilt: '#7ee0c8', acid: '#c5dc52', mist: '#8aa83a', pocket: '#4fa3ff', knot: '#b07bff', bloom: '#b07bff' };
/** Felt, the shade under the rails, floor marks, rail and rail highlight. One set per world, plus boss rooms and safe rooms. */
interface Felt { felt: string; shade: string; mark: string; rail: string; lit: string }
const FELT: Record<'1' | '2' | '3' | '4' | '5' | '6' | 'boss' | 'safe', Felt> = {
  1: { felt: '#14222d', shade: '#0d161e', mark: '#1a212c', rail: '#927346', lit: '#eed29b' }, 2: { felt: '#1f1833', shade: '#140f22', mark: '#221846', rail: '#6b4bb0', lit: '#b9a8ff' }, 3: { felt: '#11282c', shade: '#0a1a1d', mark: '#0f3b40', rail: '#1f6d6b', lit: '#7ee0c8' },
  4: { felt: '#1d1a33', shade: '#12101f', mark: '#272247', rail: '#3f6fa8', lit: '#a9d8f5' },
  5: { felt: '#112a24', shade: '#0a1b17', mark: '#183a31', rail: '#a8683f', lit: '#ffc58a' },
  6: { felt: '#1b2230', shade: '#11161f', mark: '#26303f', rail: '#8a7f9c', lit: '#efe6ff' },
  boss: { felt: '#2c151b', shade: '#1c0c11', mark: '#3a1216', rail: '#a32d32', lit: '#ff9d8a' }, safe: { felt: '#1f2618', shade: '#13180e', mark: '#17331f', rail: '#927346', lit: '#ffe08a' },
};
/** Upstairs is the same house in a warmer light. */
const UPSTAIRS: Felt = { felt: '#2c2517', shade: '#1b160d', mark: '#3b3220', rail: '#a8885a', lit: '#ffe9b8' };
const GAP_TONES = ['#5eead4', '#f0abfc'];
const feltOf = (g: Game): Felt => g.floor ? UPSTAIRS : FELT[g.here?.kind === 'boss' ? 'boss' : g.here && KIND[g.here.kind].safe ? 'safe' : String(g.world) as '1' | '2' | '3' | '4' | '5' | '6'];
const TETHER: Record<TetherKind, string> = { shock: '#7ee0ff', ink: '#5b3fa0', repair: '#7ee07e', frost: '#cfeeff', mirror: '#e0b0ff', leech: '#c04a8a', web: '#5c6b7e', aim: '#ffb04a', leash: '#ff9d4a' };

export function drawBoard(ctx: CanvasRenderingContext2D, g: Game, images: Map<string, HTMLImageElement>): void {
  const icon = (code: string, x: number, y: number, size: number, alpha = 1, turn = 0) => {
    const image = images.get(code);
    if (!image?.complete) return;
    // Snowflake art is dark line work: give it a pale backing so it reads on the dark board.
    if (code === FX.frost || code === FX.arrow) pixelDisc(ctx, x * S, y * S, size * .42 * S, `rgba(190,232,255,${.8 * alpha})`);
    const was = ctx.globalAlpha; ctx.globalAlpha = alpha; sprite(ctx, code, image, x * S, y * S, size * S, turn); ctx.globalAlpha = was;
  };
  const line = (x1: number, y1: number, x2: number, y2: number, color: string, width: number) => {
    pixelLine(ctx, x1 * S, y1 * S, x2 * S, y2 * S, color, width);
  };
  const table = (s: readonly number[], color: string, width: number) => line(s[0] * 1.5, s[1], s[2] * 1.5, s[3], color, width);
  const disc = (x: number, y: number, r: number, fill: string) => pixelDisc(ctx, x * S, y * S, Math.max(0, r) * S, fill);
  const circle = (x: number, y: number, r: number, color: string, width = 1, from = 0, to = Math.PI * 2) => pixelRing(ctx, x * S, y * S, Math.max(0, r) * S, color, width, from, to);
  const text = (value: string, x: number, y: number, color = '#f5e8ca', size = 8) => say(ctx, value, x * S, y * S, size, color);
  const square = (at: { x: number; y: number }, color: string) => { ctx.fillStyle = color; ctx.fillRect((at.x - CELL_W / 2) * S + 1, (at.y - cellH() / 2) * S + 1, CELL_W * S - 2, cellH() * S - 2); };

  /** Lifts, the bends' own flippers, and gates. */
  const course = (g: Game) => {
    const t = g.time + g.charge, beat = Math.sin(t * 4) * .003;
    for (const l of liftsOf(g.shape)) {
      disc(l.x, l.y, LIFT_R, '#0a0e15'); circle(l.x, l.y, LIFT_R + beat, '#7ee0c8', 2);
      for (const k of [0, .5]) { const slide = (t * .8 + k) % 1, y = l.y + .022 - slide * .044, tone = '#7ee0c8'; line(l.x - .016, y + .01, l.x, y - .006, tone, 1.5); line(l.x + .016, y + .01, l.x, y - .006, tone, 1.5); }
    }
    for (const p of stationsOf(g)) {
      const held = !p.placed, s = pinballPartFlipperSegment(p, p.flipperSide === 'left' ? g.table.leftFlipperProgress : g.table.rightFlipperProgress)!;
      ctx.globalAlpha = held ? .35 : 1; table(s, '#0a0e15', 8); table(s, held ? '#6b7685' : '#ff9d4a', 5); table(s, held ? '#8f97a3' : '#ffe0b8', 1.5); ctx.globalAlpha = 1;
      disc(s[0] * 1.5, s[1], .022, '#0a0e15'); disc(s[0] * 1.5, s[1], .016, felt.rail); disc(s[0] * 1.5, s[1], .008, felt.lit);
    }
    const hoop = gateR(g);
    g.gates?.forEach((o, i) => {
      const next = g.relay ? g.gates!.findIndex(x => !x.lit) === i : !o.lit, tone = o.shut ? '#6b3a3a' : o.lit ? '#7ee07e' : next ? '#ffd84a' : '#7a6a3a';
      circle(o.x, o.y, hoop, '#0a0e15', 5); circle(o.x, o.y, hoop + (next && !o.shut ? beat * 1.5 : 0), tone, 2.5);
      if (o.shut) { line(o.x - .035, o.y - .035, o.x + .035, o.y + .035, tone, 2.5); line(o.x + .035, o.y - .035, o.x - .035, o.y + .035, tone, 2.5); }
      else if (o.lit) { line(o.x - .024, o.y, o.x - .006, o.y + .02, tone, 2.5); line(o.x - .006, o.y + .02, o.x + .028, o.y - .022, tone, 2.5); }
      else text(String(i + 1), o.x, o.y + .002, tone, 9);
    });
  };
  watch(g);
  const felt = feltOf(g);
  ctx.fillStyle = '#0a0e15'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (g.shake > 0) ctx.translate(Math.sin(g.time * 90) * g.shake * 14, Math.cos(g.time * 77) * g.shake * 14);
  // A long course slides past behind the frame. Everything on the board moves with it; bars and captions stay put.
  const cam = camera(g);
  ctx.save(); ctx.translate(0, -cam * S);
  // The table: lit felt inside the rails, dark cabinet outside.
  const wall = G.leftWall * 1.5, east = G.rightWall * 1.5, roof = CORNERS[g.shape].length ? CORNERS[g.shape] : [{ x: wall, y: G.lowerWallY }, { x: wall, y: G.topWall }, { x: east, y: G.topWall }, { x: east, y: G.lowerWallY }];
  const rails = [{ x: G.leftGuide[1][0] * 1.5, y: G.leftGuide[1][1] }, ...roof, { x: G.rightGuide[1][0] * 1.5, y: G.rightGuide[1][1] }];
  const isles = g.pachinko ? [] : ISLES[g.shape] ?? [], runs = [rails, ...isles.map(o => [...o, o[0]])];
  const tablePath = () => { ctx.beginPath(); rails.forEach((p, k) => { if (k) ctx.lineTo(p.x * S, p.y * S); else ctx.moveTo(p.x * S, p.y * S); }); ctx.lineTo(rails.at(-1)!.x * S - 5, .9 * S); ctx.lineTo(rails[0].x * S + 5, .9 * S); ctx.closePath(); for (const isle of isles) { isle.forEach((p, k) => { if (k) ctx.lineTo(p.x * S, p.y * S); else ctx.moveTo(p.x * S, p.y * S); }); ctx.closePath(); } };
  tablePath(); ctx.fillStyle = felt.felt; ctx.fill('evenodd');
  ctx.save(); tablePath(); ctx.clip('evenodd');
  if (look.mode === 'pixel') floor(ctx, g, felt.mark, cam);
  for (const run of runs) for (let k = 1; k < run.length; k++) line(run[k - 1].x, run[k - 1].y, run[k].x, run[k].y, felt.shade, 13);
  // The pit between the flippers.
  for (const [y, color] of [[.845, felt.shade], [.872, '#0a0e15']] as const) { ctx.fillStyle = color; ctx.fillRect(0, y * S, W, H); }
  ctx.restore();
  for (const run of runs) for (let k = 1; k < run.length; k++) { const a = run[k - 1], z = run[k]; line(a.x, a.y, z.x, z.y, '#0a0e15', 6); }
  for (const run of runs) for (let k = 1; k < run.length; k++) { const a = run[k - 1], z = run[k]; line(a.x, a.y, z.x, z.y, felt.rail, 3.6); }
  for (const run of runs) for (let k = 1; k < run.length; k++) { const a = run[k - 1], z = run[k]; line(a.x, a.y - .004, z.x, z.y - .004, felt.lit, 1); }
  for (const p of runs.flat()) { disc(p.x, p.y, .017, '#0a0e15'); disc(p.x, p.y, .013, felt.rail); disc(p.x - .003, p.y - .003, .006, felt.lit); }
  // Missing walls. Each set has its own colour; a ring of three is numbered in the order it runs.
  for (const loop of g.links ?? []) loop.gaps.forEach((e, i) => {
    const shut = (loop.shut ?? 0) > g.time, tone = GAP_TONES[loop.tone % 2], len = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y), ux = (e.b.x - e.a.x) / len, uy = (e.b.y - e.a.y) / len, t = g.time + g.charge;
    line(e.a.x, e.a.y, e.b.x, e.b.y, shut ? '#4a3a2a' : '#05060a', 9);
    if (shut) { for (let s = .05; s < len; s += .09) { const x = e.a.x + ux * s, y = e.a.y + uy * s; line(x - e.nx * .02 - ux * .02, y - e.ny * .02 - uy * .02, x + e.nx * .02 + ux * .02, y + e.ny * .02 + uy * .02, '#a98352', 3); } }
    else {
      ctx.setLineDash([5, 4]); line(e.a.x - e.nx * .018, e.a.y - e.ny * .018, e.b.x - e.nx * .018, e.b.y - e.ny * .018, tone, 1.5); ctx.setLineDash([]);
      for (let s = .05 + (t * .05) % .1; s < len - .02; s += .1) { const slide = (t * .7 + s * 3) % 1, x = e.a.x + ux * s + e.nx * (.05 - slide * .06), y = e.a.y + uy * s + e.ny * (.05 - slide * .06); disc(x, y, .007 * (1 - Math.abs(slide - .5)), tone); }
    }
    for (const p of [e.a, e.b]) { disc(p.x, p.y, .02, '#0a0e15'); disc(p.x, p.y, .014, tone); }
    if (loop.gaps.length > 2) { const x = e.a.x + ux * len * .2 + e.nx * .055, y = e.a.y + uy * len * .2 + e.ny * .055; disc(x, y, .024, '#0a0e15'); text(String(i + 1), x, y + .002, tone, 7); }
  });
  // Exit holes in the middle of three walls: open, locked, or a wall that sounds hollow.
  for (const dir of DIRS) {
    const state = doorState(g, dir), p = doorAt(g, dir);
    if (state === 'none') continue;
    const flat = dir === 'up', half = .06, a = { x: p.x - p.tx * half, y: p.y - p.ty * half }, z = { x: p.x + p.tx * half, y: p.y + p.ty * half };
    if (state === 'open') {
      line(a.x, a.y, z.x, z.y, '#05060a', 7); line(a.x, a.y, z.x, z.y, '#7ee0c8', 1 + Math.sin(g.charge * 3 + g.time * 3) * .5);
      const to = nodeOf(g.dungeon, exitAt(g, dir)!), yellow = to.kind === 'greedy';
      disc(p.x, p.y, .04, yellow ? '#ffd84a' : '#d8dfe8'); circle(p.x, p.y, .04, yellow ? '#ffffff' : '#7ee0c8', 1.5); icon(to.known ? KIND[to.kind].icon : '2753', p.x, p.y, .06);
      if (yellow) icon('27A1', p.x + (dir === 'left' ? .1 : dir === 'right' ? -.1 : 0), p.y + (flat ? .1 : 0), .07, 1, dir === 'left' ? Math.PI : flat ? -Math.PI / 2 : 0);
    } else if (state === 'locked') { line(a.x, a.y, z.x, z.y, '#6b5236', 6); disc(p.x, p.y, .026, '#d8dfe8'); icon('1F512', p.x, p.y, .04); }
    else { line(a.x, a.y, z.x, z.y, state === 'cracked' ? '#8a6a44' : '#a98352', 5); if (state === 'cracked') for (const k of [-.03, 0, .03]) line(p.x + (flat ? k : -.012), p.y + (flat ? -.012 : k), p.x + (flat ? k + .012 : .012), p.y + (flat ? .012 : k + .014), '#0d121b', 1); else circle(p.x, p.y, .03, '#ffe08a88', 1); }
  }
  // The plunger lane, outside the right wall.
  if (!g.pachinko) for (const x of [G.launcherLeft, G.launcherRight]) line(x * 1.5, topOf(g.shape) - .03, x * 1.5, .9, '#46341f', 2);
  const build = building(g), hand = g.build.key && !['socket', 'mount'].includes(g.build.key) ? partSpec(g.build.key) : undefined;
  for (const s of g.table.board.attachmentPoints) {
    const o = spotOf(s), open = build && hand && (hand.span === 1 || g.build.first !== s) && fits(g, hand, s);
    if (open) circle(o.x, o.y, .034 + Math.sin(g.charge * 5) * .004, '#7ee07e', 1.5);
    if (g.build.first === s || g.build.sock === s) circle(o.x, o.y, .036, '#ffffff', 1.5);
    // Circles are the dungeon's own sockets; squares and diamonds are yours.
    if (isPermanent(s)) disc(o.x, o.y, build || g.character === 'randall' ? .019 : .014, felt.shade);
    if (isPermanent(s)) disc(o.x, o.y, build || g.character === 'randall' ? .014 : .009, build || g.character === 'randall' ? '#6b7f9a' : '#3a4654');
    else { const mount = g.mounts.has(s.id); ctx.save(); ctx.translate(o.x * S, o.y * S); if (mount) ctx.rotate(Math.PI / 4); ctx.fillStyle = mount ? '#f472b6' : '#5fc9b0'; ctx.fillRect(-2.6, -2.6, 5.2, 5.2); ctx.restore(); }
  }

  // The other floor, faintly: its outline, and whoever is waiting on it.
  if (g.loft && !scrolls(g)) {
    const o = g.loft, shape = isTall(o.shape) ? [] : CORNERS[o.shape].length ? CORNERS[o.shape] : [{ x: wall, y: G.lowerWallY }, { x: wall, y: G.topWall }, { x: east, y: G.topWall }, { x: east, y: G.lowerWallY }];
    ctx.globalAlpha = .22; ctx.setLineDash([3, 4]); for (let k = 1; k < shape.length; k++) line(shape[k - 1].x, shape[k - 1].y, shape[k].x, shape[k].y, g.floor ? '#8a7f9c' : '#ffe9b8', 1.5); ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (!isTall(o.shape)) for (const f of o.foes) icon(f.icon ?? f.def.icon, f.x, f.y, f.boss ? .13 : .07, .2);
  }

  // Nothing on the floor spills past the rails.
  ctx.save(); tablePath(); ctx.clip('evenodd');
  if (g.wave && g.phase === 'fight') wash(g, disc);
  // Drifting arrows show which way things fall wherever that is not straight down.
  if (g.world >= 4 || g.sections || g.tilt) for (const m of flowMarks(g)) {
    const slide = ((g.time + g.charge) * .5 + m.x * 3 + m.y * 2) % 1, x = m.x + Math.cos(m.angle) * (slide - .5) * .07, y = m.y + Math.sin(m.angle) * (slide - .5) * .07, wing = (k: number) => ({ x: x - Math.cos(m.angle + k) * .022, y: y - Math.sin(m.angle + k) * .022 }), tone = `#7ee0c8${Math.round(110 * Math.sin(slide * Math.PI) + 15).toString(16).padStart(2, '0')}`;
    for (const k of [-.7, .7]) { const w = wing(k); line(x, y, w.x, w.y, tone, 1); }
  }
  for (const z of g.zones) {
    if (z.kind === 'tilt') { disc(z.x, z.y, z.r, ZONE_FILL.tilt); ctx.setLineDash([3, 3]); circle(z.x, z.y, z.r, ZONE_RIM.tilt!, 1); ctx.setLineDash([]); continue; }
    if (z.kind === 'ring') { circle(z.x, z.y, z.r, '#ff6b5e88'); disc(z.x, z.y, z.r, ZONE_FILL.ring); circle(z.x, z.y, z.r * Math.min(1, z.age / Math.max(.1, z.age + z.life)), '#ff6b5e', 1); continue; }
    // Suction reach: a dashed violet pull, never mistaken for a damaging telegraph.
    if (z.kind === 'suck') { ctx.setLineDash([2, 5]); circle(z.x, z.y, z.r, '#b9a8ff99'); circle(z.x, z.y, z.r * (.35 + z.life), '#b9a8ff66'); ctx.setLineDash([]); continue; }
    if (z.kind === 'slash') { circle(z.x, z.y, z.r * (1.2 - z.life), '#ffd27a', 3); for (let i = 0; i < 4; i++) icon(z.icon, z.x + Math.cos(i * 1.57 + .8) * z.r * .75, z.y + Math.sin(i * 1.57 + .8) * z.r * .75, .05); continue; }
    if (z.kind === 'haste' && z.angle !== undefined) {
      disc(z.x, z.y, z.r * .8, '#7ee07e22'); const a = z.angle;
      for (const k of [0, .5]) { const slide = ((g.time + g.charge) * 1.4 + k) % 1, x = z.x + Math.cos(a) * (slide - .4) * z.r * 1.5, y = z.y + Math.sin(a) * (slide - .4) * z.r * 1.5; for (const w of [-.75, .75]) line(x, y, x - Math.cos(a + w) * .034, y - Math.sin(a + w) * .034, '#7ee07e', 1.6); }
      continue;
    }
    if (z.kind === 'swing') {
      // Twin flipper crescents.
      for (const side of [-1, 1]) { circle(z.x, z.y, z.r * .8, '#f5e8ca', 3, z.angle! + side * .15, z.angle! + side * 1.3 > z.angle! + side * .15 ? z.angle! + side * 1.3 : z.angle! + side * .15 + .01); icon(z.icon, z.x + Math.cos(z.angle! + side * .8) * z.r * .75, z.y + Math.sin(z.angle! + side * .8) * z.r * .75, .06, 1, z.angle! + side); }
      continue;
    }
    if (z.kind === 'wave') {
      const r = z.r * Math.min(1, z.age / .25);
      ctx.fillStyle = ZONE_FILL.wave; ctx.beginPath(); ctx.moveTo(z.x * S, z.y * S); ctx.arc(z.x * S, z.y * S, r * S, z.angle! - .75, z.angle! + .75); ctx.fill();
      circle(z.x, z.y, r, '#7ee0ff', 2, z.angle! - .75, z.angle! + .75); icon(z.icon, z.x + Math.cos(z.angle!) * r * .8, z.y + Math.sin(z.angle!) * r * .8, .06);
      continue;
    }
    if (z.kind === 'lane') {
      const red = z.icon === FX.zap;
      line(z.x, z.y, z.x2!, z.y2!, red ? '#ff4d4d' : '#8a6bd1aa', red ? 3 : z.r * S);
      if (red) line(z.x, z.y, z.x2!, z.y2!, '#ffe0e0', 1); else for (const k of [.25, .55, .85]) icon(z.icon, z.x + (z.x2! - z.x) * k, z.y + (z.y2! - z.y) * k, .07);
      continue;
    }
    if (z.kind === 'rack') {
      const spin = z.age * 2.5, corner = (i: number) => ({ x: z.x + Math.cos(spin + i * 2.094) * z.r, y: z.y + Math.sin(spin + i * 2.094) * z.r });
      for (let i = 0; i < 3; i++) { const a = corner(i), b = corner(i + 1); line(a.x, a.y, b.x, b.y, '#c8793a', 3); icon(z.rare ? FX.down : z.icon, a.x, a.y, .045); }
      disc(z.x, z.y, z.r * .5, ZONE_FILL.rack); icon(FX.toxic, z.x, z.y, .07, .85);
      continue;
    }
    const pulse = z.pulse ? .85 + Math.sin(z.age * z.pulse) * .15 : 1;
    disc(z.x, z.y, z.r * pulse, ZONE_FILL[z.kind]);
    circle(z.x, z.y, z.r * pulse, ZONE_RIM[z.kind] ?? ZONE_FILL[z.kind].slice(0, 7), z.kind === 'burn' || z.kind === 'static' ? 1.5 : 1);
    icon(z.icon, z.x, z.y, Math.min(.085, z.r * 1.1), .8);
  }
  ctx.restore();

  for (const p of g.parts) if (p.spec.family === 'hex') drawPart(p);
  for (const p of g.parts) if (p.spec.family === 'charm') drawPart(p);
  if (g.goal?.kind === 'pool') for (const p of POCKETS) { disc(p.x, p.y, .04, '#05060a'); circle(p.x, p.y, .04, '#c49a62', 2); }
  const PAINT = ['#f5e8ca', '#f4d35e', '#2f6fd6', '#d64545', '#7b4fc4', '#e8862e', '#2f9e62'];
  for (const o of g.billiards) { disc(o.x, o.y, .024, PAINT[o.n % 7]); disc(o.x, o.y, .013, '#ffffff'); text(String(o.n), o.x, o.y + .002, '#111111', 5.5); }
  if (g.minefield) {
    const field = g.minefield, over = bubbleUnder(g, g.pointer);
    field.cells.forEach((c, i) => {
      if (c.gone) return;
      const { x, y } = bubbleAt(i), n = c.open ? near(field, i) : 0;
      if (!c.open) { disc(x, y, BUBBLE_R, c.ribbon ? '#8fd3f0' : '#f07ab5'); disc(x - .013, y - .014, .011, '#ffe3f1'); circle(x, y, BUBBLE_R, i === over ? '#ffffff' : '#ffc2de', i === over ? 2 : 1); if (c.ribbon) icon(FX.ribbon, x, y, .055); }
      else if (n) text(String(n), x, y + .015, ['', '#9fd0ff', '#8fe8b4', '#ff9ecb', '#d9b3ff'][n] ?? '#ffd37a', 11);
    });
  }
  if (scrolls(g)) course(g);
  if (g.relic) {
    const r = g.relic, glow = .05 + Math.sin(g.time * 3) * .005;
    disc(r.pocket.x, r.pocket.y, glow, '#05060a'); circle(r.pocket.x, r.pocket.y, glow, '#ffd84a', 2); circle(r.pocket.x, r.pocket.y, glow + .015, '#ffd84a55', 1);
    disc(r.x, r.y, .031, '#0a0e15'); disc(r.x, r.y, .027, ['#d64545', '#e8862e', '#a9d8f5', '#d9f0ff'][r.hits]); icon('1F52E', r.x, r.y, .05);
  }
  for (const c of g.caches ?? []) { const shut = c.shut ? Math.max(0, (c.shut - g.time) / 6) : 1; disc(c.x, c.y, .042, '#0a0e15'); circle(c.x, c.y, .042, '#ffd84a', 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * shut); icon(c.kind === 'souls' ? '1F4B0' : '1F381', c.x, c.y, .06); }
  if (g.goal?.kind === 'link') g.targets.forEach((t, i) => { const lit = g.goal!.lit?.includes(i); disc(t.x, t.y, .034, '#0a0e15'); circle(t.x, t.y, .034, lit ? '#7ee0ff' : '#4b5a6b', 2); icon('1F4A1', t.x, t.y, .05, lit ? 1 : .35); if (lit) circle(t.x, t.y, .042 + Math.sin(g.time * 6) * .004, '#7ee0ff88', 1); });
  else if (g.goal?.kind === 'switches') for (const t of g.targets) { const s = g.sections?.find(o => t.x >= o.x && t.x <= o.x + o.w); disc(t.x, t.y, .036, '#0a0e15'); circle(t.x, t.y, .036, '#7ee0c8', 2); icon(FX.arrow, t.x, t.y, .05, 1, s?.angle ?? 0); }
  else for (const t of g.targets) { const k = .036 + Math.sin(g.time * 4 + t.x * 9) * .003; disc(t.x, t.y, k, '#f5e8ca'); disc(t.x, t.y, k * .68, '#d64545'); disc(t.x, t.y, k * .34, '#f5e8ca'); }
  if (g.portal && g.phase !== 'fight') { for (let i = 0; i < 3; i++) circle(g.portal.x, g.portal.y, .055 - i * .014, ['#b07bff', '#7ee0ff', '#ffffff'][i], 1.5, g.charge * 2 + g.time * 2 + i * 2, g.charge * 2 + g.time * 2 + i * 2 + 4.4); if (g.here.rift) { ring(ctx, g.portal.x * S, g.portal.y * S, .07 * S, g.here.rift / g.here.riftMax!, '#b07bff', 2); text(riftLeft(g.here), g.portal.x, g.portal.y + .098, '#d8c4ff', 6); } }
  if (g.orb) { disc(g.orb.x, g.orb.y, .03, '#ffd84a'); icon(FX.gleam, g.orb.x, g.orb.y, .045); }
  if (g.buff.barrier) line(.6, .87, .87, .87, '#ffe08a', 4);
  if (g.phase !== 'fight') for (const item of g.wares) { disc(item.x, item.y, .036, '#d8dfe8'); circle(item.x, item.y, .036, ['#9aa4b1', '#7ee07e', '#4fa3ff', '#b07bff', '#ffb04a', '#ff6b5e'][item.tier], 1.5); icon(item.icon, item.x, item.y, .056); text(priceTag(g, item), item.x, item.y + .052, '#7ee0c8', 5.5); }
  if (g.phase !== 'fight') for (const n of g.npcs) { disc(n.x, n.y, .046, n.quiet ? '#6b7685' : '#eed29b'); circle(n.x, n.y, .046, '#ffffff', 1); icon(n.icon, n.x, n.y, .07); text(n.who.startsWith('The ') || n.who === 'Greedy Path' ? n.who : n.who.split(' ')[0], n.x, n.y + .062, '#eed29b', 5.5); }
  for (const h of g.hexes) { disc(h.x, h.y, .03, '#7f1d1d'); icon(h.icon, h.x, h.y, .052); }
  for (const w of g.walls) {
    const faint = w.flicker && Math.sin(g.time * 3 + w.angle * 2) > .5;
    ctx.globalAlpha = faint ? .15 : 1; line(w.x1, w.y1, w.x2, w.y2, w.hits >= 99 ? '#e8e0c8' : '#d9a066', 4); ctx.globalAlpha = 1;
    icon(w.icon, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, .045, faint ? .2 : 1);
  }
  for (const t of g.tethers) {
    // Orange dashes: about to hurt. Bright with a white core: hurts now. Thin grey: only a cord.
    if (t.kind === 'aim') { ctx.setLineDash([4, 3]); line(t.a.x, t.a.y, t.b.x, t.b.y, Math.floor(g.time * 10) % 2 ? '#ffe08a' : TETHER.aim, 1.5); ctx.setLineDash([]); continue; }
    if (t.kind === 'shock') { line(t.a.x, t.a.y, t.b.x, t.b.y, '#3a7bd5', 4); line(t.a.x, t.a.y, t.b.x, t.b.y, '#cfeeff', 1.5); }
    else line(t.a.x, t.a.y, t.b.x, t.b.y, TETHER[t.kind], t.kind === 'ink' ? 3 : t.kind === 'web' ? 1 : 2);
    if (t.life > .4 && t.kind !== 'leash') { const end = t.kind === 'ink' ? FX.squid : t.kind === 'repair' ? FX.vine : FX.link; if (t.kind !== 'web') icon(end, t.a.x, t.a.y, .045); icon(end, t.b.x, t.b.y, .045); }
    if (t.kind === 'shock' && t.life > .3) icon(FX.zap, (t.a.x + t.b.x) / 2, (t.a.y + t.b.y) / 2, .045);
  }
  for (const t of g.turrets) { disc(t.x, t.y, .034, t.cardinal ? '#d8d2c4' : '#3b4658'); icon(t.icon, t.x, t.y, .065); ring(ctx, t.x * S, t.y * S, .042 * S, share(t, 'life', t.life), DRAINING); }
  for (const m of g.minions) { if (m.kind === 'creature') creature(m); else { disc(m.x, m.y, .042, '#d8d2c4'); icon(m.icon, m.x, m.y, .085); } if (!m.march) ring(ctx, m.x * S, m.y * S, (m.kind === 'creature' ? .1 : .052) * S, share(m, 'life', m.life), DRAINING); }

  const bossFoes = g.foes.filter(f => f.boss && !f.decoy);
  for (const foe of g.foes) {
    const size = foe.size ?? (foe.boss && !foe.mite && !foe.decoy ? .17 : foe.mite ? .06 : .095);
    const dash = foe.dashes[0];
    if (dash) { ctx.setLineDash([3, 3]); line(foe.x, foe.y, dash.x, dash.y, '#ff6b5e', 1); ctx.setLineDash([]); circle(dash.x, dash.y, .035 + .02 * Math.max(0, Math.min(1, dash.t)), '#ff6b5e', 1.5); disc(dash.x, dash.y, .008, '#ff6b5e'); }
    const flickering = foe.mem.flicker && Math.sin(g.time * 12) > 0;
    const alpha = foe.hidden > 0 ? .1 : foe.decoy ? (flickering ? .2 : .45) : 1;
    const hot = flash(foe) > 0; if (alpha === 1) { disc(foe.x + .006, foe.y + .012, size / 2 + .01, felt.shade); disc(foe.x, foe.y, size / 2 + .014, '#0a0e15'); }
    ctx.globalAlpha = alpha; disc(foe.x, foe.y, size / 2 + .005, hot ? '#ffffff' : foe.frozen > 0 ? '#9fd4f0' : foe.boss ? '#8a5a66' : '#56677a'); if (!foe.decoy && !foe.mem.shy) circle(foe.x, foe.y, size / 2 + .006, TYPE_COLORS[foe.def.type], 1.5); ctx.globalAlpha = 1;
    icon(foe.icon ?? foe.def.icon, foe.x, foe.y, size * (hot ? .9 : 1), alpha);
    if (foe.hidden > 0) icon(FX.shimmer, foe.x, foe.y, size * .7, .35);
    if (foe.stunned > 0) icon(FX.dial, foe.x, foe.y - size / 2 - .045, .045);
    if (foe.charmed > 0) icon(FX.heart, foe.x + size / 2, foe.y - size / 2, .045);
    if (foe.locked > 0) icon(FX.dial, foe.x, foe.y - size / 2 - .045, .045);
    if (foe.ward) circle(foe.x, foe.y, size / 2 + .02, '#7ee0ff', 1.5);
    if (foe.chill > 0) circle(foe.x, foe.y, size / 2 + .016, '#a9d8f5aa', 1);
    foe.dots.slice(0, 5).forEach((d, i) => disc(foe.x - size / 2 + i * .014, foe.y + size / 2 + .012, .005, TYPE_COLORS[d.type]));
    STATUSES.filter(s => foe.status[s.key] > 0).slice(0, 5).forEach((s, i, all) => { const x = foe.x + (i - (all.length - 1) / 2) * .042, y = foe.y + size / 2 + .034; disc(x, y, .02, '#d8dfe8'); icon(s.icon, x, y, .034); });
    if (foe.hidden <= 0 && !foe.decoy && !foe.mem.shy && !(foe.boss && bossFoes.length === 1) && foe.hp < foe.maxHp && (foe.boss || !tag(g, 3, 'blinded'))) {
      // Unhurt enemies need no bar. The pale part is what the last hit took.
      const x = (foe.x - size / 2) * S, y = (foe.y - size / 2 - .03) * S, w = size * S, part = (hp: number) => w * Math.max(0, Math.min(1, hp / foe.maxHp));
      ctx.fillStyle = '#0a0e15'; ctx.fillRect(x - 1, y - 1, w + 2, 4.4); ctx.fillStyle = '#3a1216'; ctx.fillRect(x, y, w, 2.4);
      ctx.fillStyle = '#ffd0c2'; ctx.fillRect(x, y, part(lagging(foe)), 2.4); ctx.fillStyle = '#d64545'; ctx.fillRect(x, y, part(foe.hp), 2.4); ctx.fillStyle = '#ff9d8a'; ctx.fillRect(x, y, part(foe.hp), .7);
    }
  }
  if (bossFoes.length && g.ballStatus.forgotten <= 0) {
    ctx.save(); ctx.translate(0, cam * S);
    // The boss's health, right across the top, in its own colour.
    const sum = (read: (f: typeof bossFoes[number]) => number) => bossFoes.reduce((n, f) => n + Math.max(0, read(f)), 0), most = sum(f => f.maxHp), x = 24, w = 202, now = w * sum(f => f.hp) / most, tone = TYPE_COLORS[bossFoes[0].def.type];
    ctx.fillStyle = '#0a0e15'; ctx.fillRect(x - 1.5, -1, w + 3, 9.6); ctx.fillStyle = '#eed29b'; ctx.fillRect(x - 1, -.5, w + 2, 8.6); ctx.fillStyle = '#1c0c11'; ctx.fillRect(x, .5, w, 6.6);
    ctx.fillStyle = '#ffd0c2'; ctx.fillRect(x, .5, w * sum(lagging) / most, 6.6); ctx.fillStyle = '#a32d32'; ctx.fillRect(x, .5, now, 6.6); ctx.fillStyle = tone; ctx.fillRect(x, .5, now, 1.2);
    ctx.fillStyle = '#0a0e15'; for (const k of [.25, .5, .75]) ctx.fillRect(x + w * k, 5.6, .8, 1.5);
    say(ctx, bossFoes[0].def.name, x + 3, 4, 6, '#ffffff', 'left'); say(ctx, `${sum(f => f.hp)}/${most}`, x + w - 3, 4, 6, '#ffffff', 'right');
    ctx.restore();
  }

  // Where Rooks and Bishops run, and the loop a Knight keeps hopping.
  ctx.setLineDash([1, 4]);
  for (const p of g.pieces) {
    if (p.patrol) line(p.patrol.a.x, p.patrol.a.y, p.patrol.b.x, p.patrol.b.y, '#eed29b77', 1);
    if (p.loop) p.loop.forEach((q, i) => { const from = i ? p.loop![i - 1] : p.loop!.at(-1)!; line(from.x, from.y, q.x, q.y, '#7ee0ff77', 1); });
  }
  ctx.setLineDash([]);
  for (const p of g.pieces) { if (p.invulnerable > 0) { disc(p.x, p.y, .048, '#eed29b33'); ring(ctx, p.x * S, p.y * S, .046 * S, share(p, 'guard', p.invulnerable), DRAINING); } disc(p.x, p.y, .036, '#d8d2c4'); icon(pieceIcon(p), p.x, p.y, .08); }
  for (const s of [...g.shots, ...g.bullets]) {
    const hostile = g.bullets.includes(s);
    if (s.label !== undefined) { disc(s.x, s.y, s.r, s.color!); if (s.label) { disc(s.x, s.y, s.r * .62, '#fff'); text(s.label, s.x, s.y + .002, '#111', 5); } continue; }
    if (hostile) { disc(s.x, s.y, .028, '#0a0e15'); disc(s.x, s.y, .023 + Math.sin(g.time * 14 + s.x * 9) * .002, s.color ?? (s.soft ? '#7ee0ff' : '#ff6b5e')); disc(s.x, s.y, .016, '#fff3bd'); }
    else if (s.color) disc(s.x, s.y, s.r + .004, s.color);
    icon(s.icon, s.x, s.y, Math.max(.042, s.r * 2), 1, s.spin ? g.time * 14 : 0);
  }
  for (const e of g.echoes) { disc(e.x, e.y, .02, '#b9a8ff'); icon(BALLS[g.ball].icon, e.x, e.y, .035, .7); }
  for (const p of g.pickups) if (!p.loot) { disc(p.x, p.y, .011, '#7ee0c8'); disc(p.x, p.y, .006, '#eafff8'); }
  // Real loot sits on a lit plate in its tier's colour.
  for (const p of g.pickups) if (p.loot) { const d = dropInfo(p.loot, g), y = p.y + Math.sin(g.time * 4 + p.x * 9) * .006, c = TIER[d.tier]; disc(p.x, y, .042 + Math.sin(g.time * 5) * .004, c + '44'); disc(p.x, y, .03, '#d8dfe8'); circle(p.x, y, .03, c, 2); icon(d.icon, p.x, y, .046); text(plainly(g) ? d.name : alias(`${g.level}${d.name}`, d.text), p.x, y + .052, c, 4.5); }
  if (g.disc) { const d = g.disc; disc(d.x, d.y, d.r + .008, '#1a1030'); circle(d.x, d.y, d.r + .008, '#b07bff', 2); icon(d.icon, d.x, d.y, d.r * 2, 1, g.time * 6); }

  if (g.pachinko) {
    const n = g.paths.length, p = g.pachinko;
    for (let i = 1; i < n; i++) { const x = LEFT + (RIGHT - LEFT) * i / n; line(x, LANE_Y - .03, x, LANE_Y + .04, '#c49a62', 3); }
    if (p.state === 'aim') { ctx.setLineDash([2, 4]); line(p.x, .13, p.x, .6, '#ffffff55', 1); ctx.setLineDash([]); }
  } else {
    for (const side of ['left', 'right'] as const) flipper(pinballFlipperSegment(side, side === 'left' ? g.table.leftFlipperProgress : g.table.rightFlipperProgress), side === 'left' ? g.table.leftFlipperProgress : g.table.rightFlipperProgress);
  }
  for (const o of g.ghosts) icon(FX.ghost, o.x, o.y, .05, o.life * .5);
  // In the plunger lane the ball is shown beside whatever you are looking at.
  const b = g.table.ball, at = ball(g), r = b.radius + .006; if (b && g.table.ballMode === 'LAUNCHER') at.y += cam;
  const glow = TYPE_COLORS[BALLS[g.ball].type], feel = FEEL[g.ballTier];
  if (g.ballTier > 0) for (const t of g.trail) disc(t.x, t.y, Math.min(.03, .008 + .008 * feel) * Math.min(1, t.life * 6), glow + (g.ballTier >= 2 ? '88' : '44'));
  if (g.ballTier >= 5) circle(at.x, at.y, r + .014 + Math.sin(g.time * 8) * .004, glow, 1.5);
  if (g.frenzy > 0) circle(at.x, at.y, r + .02 + Math.sin(g.time * 20) * .006, '#ffd84a', 3);
  if (g.shield > 0) disc(at.x, at.y, r + .018, '#7ee0ff66');
  disc(at.x + .005, at.y + .01, r + .006, felt.shade); disc(at.x, at.y, r + .011, '#0a0e15');
  disc(at.x, at.y, r + .004, g.invulnerable > 0 && Math.floor(g.time * 12) % 2 ? '#ff9d8a' : '#fff6d9');
  // Cracks also dim the ball.
  icon(BALLS[g.ball].icon, at.x, at.y, r * 2.3, phasing(g) ? .3 : 1 - g.cracks * .22, b.angle);
  for (let i = 0; i < g.cracks; i++) line(at.x - .015 + i * .013, at.y - .018, at.x + i * .011 - .006, at.y + .016, '#1d1206', 1);

  // The ring around the ball is its next trick.
  const trick = live(g) ? ballGauge(g) : undefined;
  if (trick && trick.fill > 0) ring(ctx, at.x * S, at.y * S, (r + .013) * S, trick.fill, trick.drain ? DRAINING : trick.fill >= 1 ? READY : FILLING, 1.2);
  STATUSES.filter(s => g.ballStatus[s.key] > 0).slice(0, 5).forEach((s, i, all) => { const x = at.x + (i - (all.length - 1) / 2) * .05, y = at.y - r - .042; disc(x, y, .02, '#d8dfe8'); icon(s.icon, x, y, .034); ring(ctx, x * S, y * S, .023 * S, share(g, `status${s.key}`, g.ballStatus[s.key]), '#ff9d8a', 1); });
  if (g.character === 'mina' && !g.pachinko && !g.minefield && live(g)) {
    const hover = fieldCell(g.pointer), field = g.bubbles, spot = (i: number) => cellCenter(i % COLS, Math.floor(i / COLS));
    field?.cells.forEach((c, i) => {
      if (c.gone) return;
      const { x, y } = spot(i), n = c.open ? near(field, i) : 0;
      if (!c.open) { circle(x, y, .024, c.ribbon ? '#ffe08a' : '#f58ac266', 1); if (c.ribbon) icon(FX.ribbon, x, y, .05); }
      else if (n) { disc(x, y, .022, '#1f1230aa'); text(String(n), x, y + .012, ['', '#9fd0ff', '#8fe8b4', '#ff9ecb', '#d9b3ff'][n] ?? '#ffd37a', 8); }
    });
    if (g.charges > 0 && !field?.cells[hover]?.open && !field?.cells[hover]?.gone) { const { x, y } = spot(hover); if (inside(g.shape, { x, y })) { disc(x, y, .034, '#ffb8dc44'); circle(x, y, .036, '#ffd3ea', 1.5); } }
  }
  if (g.character === 'paul' && !g.pachinko && live(g) && g.charges > 0) {
    const angle = (g.ballStatus.distracted > 0 ? Math.sin(g.time * 3) * .3 : 0) + (g.cue?.angle ?? Math.atan2(g.pointer.y - at.y, g.pointer.x - at.x)), back = .04 + (g.cue?.power ?? 0) * .1;
    line(at.x - Math.cos(angle) * back, at.y - Math.sin(angle) * back, at.x - Math.cos(angle) * (back + .24), at.y - Math.sin(angle) * (back + .24), '#b9854a', 3);
    if (g.cue) { ctx.setLineDash([2, 3]); line(at.x, at.y, at.x + Math.cos(angle) * .45, at.y + Math.sin(angle) * .45, '#ffffff', 1); ctx.setLineDash([]); }
  }
  eachSpark((x, y, size, color) => disc(x, y, size, color));
  for (const e of g.effects) { if (e.icon) icon(e.icon, e.x, e.y, e.size, Math.min(1, e.life * 3)); if (e.text) text(e.text, e.x, e.y - e.size / 2, e.color ?? (e.icon ? '#ffffff' : e.text.startsWith('-') ? '#ff8d7a' : '#ffe08a'), e.icon ? 8 : e.color ? 7 : 6); }

  // Drag the round handle to turn a part, a degree at a time.
  const dm = g.carry?.kind === 'turn' && g.carry.moved ? g.carry.part : undefined, turning = build ? g.build.pick : dm;
  if (turning && canTurn(turning) && !g.build.drag?.part) {
    const o = spotOf(turning), h = handleAt(turning), held = g.build.drag?.turn === turning || dm === turning;
    const wide = turning.spec.span === 2;
    ctx.setLineDash([2, 3]); if (!wide) circle(o.x, o.y, .115, '#ffffff66', 1); else if (held) for (const s of g.table.board.attachmentPoints) if (!turning.socks.includes(s) && s !== g.build.drag?.own && fits(g, turning.spec, s, turning)) { const q = spotOf(s); circle(q.x, q.y, .034, '#7ee07e', 1); } ctx.setLineDash([]);
    if (!wide) line(o.x, o.y, h.x, h.y, '#ffffff88', 1);
    // One handle to turn a small part, one on each end of a long one.
    (wide ? turning.socks.map((_, i) => handleAt(turning, i)) : [h]).forEach((q, i) => { const grip = held && (!wide || g.build.drag!.end === i); disc(q.x, q.y, grip ? .022 : .018, grip ? '#ffe08a' : '#ffffff'); disc(q.x, q.y, .008, '#0d121b'); });
    if (!wide) text(`${heading(turning)}°`, h.x + (h.x - o.x) * .42, h.y + (h.y - o.y) * .42, '#ffe08a', 7);
  }
  // Protractor: the path a launch at this power would take.
  if (g.ready && pas(g, 'protractor')) {
    const from = entry(g.shape); let { x, y } = from, vx = -(.2 + .9 * Math.min(1, g.power + .05 * pas(g, 'chalk'))), vy = .02, marked = false;
    for (let i = 0; i < 45 + 45 * pas(g, 'protractor'); i++) {
      vy += 1.05 / 60; x += vx / 60; y += vy / 60;
      if (x < .18) { x = .18; vx = -vx; }
      const at = { x, y }, v = { vx, vy }, edge = confine(g.shape, at, .026); if (edge) { rebound(edge, v, .55); ({ x, y } = at); ({ vx, vy } = v); }
      if (y > .75) break;
      if (i % 3 === 0) disc(x, y, .004, '#ffffff99');
      if (!marked && up(g, 'protractor') && g.parts.some(p => p.spec.family === 'charm' && Math.hypot(spotOf(p).x - x, spotOf(p).y - y) < .05)) { marked = true; circle(x, y, .045, '#ffe08a', 1.5); }
    }
  }
  if (g.landing) { const b = ball(g), beat = .05 + Math.sin(performance.now() / 160) * .008; circle(b.x, b.y, beat, '#0a0e15', 4); circle(b.x, b.y, beat, '#5eead4', 2); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(b.x + dx * .065, b.y + dy * .065, b.x + dx * .095, b.y + dy * .095, '#5eead4', 2); }
  ctx.translate(0, cam * S);
  if (g.loft) { text(g.floor ? 'Second floor' : 'Ground floor', 1.235, .955, felt.lit, 6); const n = g.loft.foes.length + g.loft.targets.length; if (n) text(`${n} ${g.floor ? 'below' : 'upstairs'}`, 1.235, .995, '#ffe08a', 6); }
  if (scrolls(g)) { if (!bossFoes.length) { ctx.fillStyle = '#080b10'; ctx.fillRect(0, 0, W, 4); } strip(ctx, g, cam); }
  if (g.phase === 'fight' && mod(g, 'mirror') && !g.ready) { const up = Math.floor(g.time / 10) % 2; disc(.2, .13, .032, '#d8dfe8'); icon('2B06', .2, .13, .06, .8, up ? 0 : Math.PI); text(String(Math.ceil(10 - g.time % 10)), .245, .13, '#eed29b', 7); }

  if (g.chess) {
    const { piece, moves, path } = g.chess;
    ctx.save(); ctx.translate(0, -cam * S);
    for (let c = 0; c <= COLS; c++) { const x = cellCenter(c, 0).x - CELL_W / 2; line(x, cellCenter(0, 0).y - cellH() / 2, x, cellCenter(0, rows() - 1).y + cellH() / 2, '#927346', 1); }
    for (let row = 0; row <= rows(); row++) { const y = cellCenter(0, row).y - cellH() / 2; line(cellCenter(0, 0).x - CELL_W / 2, y, cellCenter(COLS - 1, 0).x + CELL_W / 2, y, '#927346', 1); }
    for (const p of path) square(p, '#7ee0ff99');
    for (const m of moves) square(m, '#eed29b55');
    icon(pieceIcon(piece), piece.x, piece.y, .09);
    if (piece.kind === 'knight') [piece, ...path].forEach((p, i) => { disc(p.x + CELL_W * .26, p.y - cellH() * .24, .025, '#0b0f16'); text(String(i + 1), p.x + CELL_W * .26, p.y - cellH() * .24, '#7ee0ff', 7); });
    ctx.restore();
    ctx.fillStyle = '#0b0f16e0'; ctx.fillRect(10, .765 * S - 6, W - 20, 12);
    text(piece.kind === 'knight' ? 'Knight: hop, finish on 1. Click a number to redo' : `Click a square to move your ${piece.kind}`, .75, .765, '#eed29b', 7);
  } else if (g.ready && ['fight', 'calm', 'doors'].includes(g.phase)) {
    ctx.fillStyle = '#1b222d'; ctx.fillRect(4, H - 62, 5, 52);
    ctx.fillStyle = '#eed29b'; ctx.fillRect(4, H - 10 - 52 * g.power, 5, 52 * g.power);
  }
  ctx.restore();
  ctx.restore();

  /** A flipper: thick at the hinge, thin at the tip, and it lights up as it swings. */
  function flipper(s: readonly number[], up: number): void {
    const a = { x: s[0] * 1.5, y: s[1] }, z = { x: s[2] * 1.5, y: s[3] }, lit = up > .1, at2 = (k: number) => ({ x: a.x + (z.x - a.x) * k, y: a.y + (z.y - a.y) * k });
    const body = (grow: number, color: string) => { for (let i = 0; i <= 14; i++) { const p = at2(i / 14); disc(p.x, p.y, .025 - .011 * i / 14 + grow, color); } };
    body(.006, '#0a0e15'); body(0, lit ? '#ffb04a' : '#d64545');
    const p = at2(.12), q = at2(.86); line(p.x, p.y - .008, q.x, q.y - .005, lit ? '#fff3bd' : '#ff9d8a', 1);
    disc(a.x, a.y, .013, '#0a0e15'); disc(a.x, a.y, .009, '#f5e8ca');
  }

  /** A creature built from chess pieces: rook torso, knight head, jointed limbs that walk and swipe. */
  function creature(m: Minion): void {
    const face = m.dir || 1, walk = Math.sin(m.age * 11), swipe = m.swing > 0 ? Math.sin((1 - m.swing / .3) * Math.PI) : 0;
    const P = (dx: number, dy: number) => ({ x: m.x + dx * face, y: m.y + dy });
    const limb = (from: { x: number; y: number }, joint: { x: number; y: number }, end: { x: number; y: number }, tip: string) => {
      line(from.x, from.y, joint.x, joint.y, '#d8d2c4', 2); line(joint.x, joint.y, end.x, end.y, '#d8d2c4', 2);
      disc(joint.x, joint.y, .012, '#d8d2c4'); icon(PIECE_ICONS.pawn, joint.x, joint.y, .032); icon(tip, end.x, end.y, .042);
    };
    for (const [side, phase] of [[-1, walk], [1, -walk]]) limb(P(side * .02, .03), P(side * .045 + phase * .015, .055 - Math.max(0, phase) * .015), P(side * .035 + phase * .03, .095 - Math.max(0, phase) * .02), PIECE_ICONS.pawn);
    limb(P(-.025, -.01), P(-.065, .005 + walk * .01), P(-.08, .045), PIECE_ICONS.bishop);
    limb(P(.025, -.01), P(.065 + swipe * .02, -.015 - swipe * .03), P(.085 + swipe * .04, .02 - swipe * .02 + swipe * swipe * .06), PIECE_ICONS.queen);
    disc(m.x, m.y + .005, .038, '#d8d2c4'); icon(PIECE_ICONS.rook, m.x, m.y + .005, .08);
    icon(PIECE_ICONS.knight, P(.012, -.065 + walk * .006).x, m.y - .065 + walk * .006, .07);
    if (swipe > .3) circle(m.x + face * .075, m.y, .05, '#ffffff', 2, face > 0 ? -1.2 : Math.PI - 1.2, face > 0 ? 1.2 : Math.PI + 1.2);
  }

  /** Charms are light and rounded; Hexes sit on dark red plates. */
  function drawPart(p: Part): void {
    const { key, color, family, icon: code } = p.spec, o = spotOf(p), l = span(p), f = facing(p), lit = p.flash > 0;
    ctx.globalAlpha = p.muted ? .3 : 1;
    const stroke = lit ? '#ffffff' : color, badge = (x: number, y: number, size = .05) => { disc(x, y, size * .56, family === 'hex' ? '#dba9a9' : '#bcd2e2'); circle(x, y, size * .56, stroke, 1); icon(code, x, y, size * .92); };
    const arrow = (d: { x: number; y: number }, len: number) => { const t = { x: o.x + d.x * len, y: o.y + d.y * len }; line(o.x, o.y, t.x, t.y, stroke, 2); for (const k of [-2.5, 2.5]) { const a = Math.atan2(d.y, d.x) + k; line(t.x, t.y, t.x + Math.cos(a) * .022, t.y + Math.sin(a) * .022, stroke, 2); } };
    if (p.coat && p.coat.until > g.time) ring(ctx, o.x * S, o.y * S, .046 * S, p.coat.until > 1e8 ? 1 : share(p, 'coat', p.coat.until - g.time), TYPE_COLORS[p.coat.type], 2);
    if (p === g.build.pick) circle(o.x, o.y, .05, '#ffffff', 1);
    if (p.shared?.flipperSide) { table(pinballPartFlipperSegment(p.shared, p.shared.flipperSide === 'left' ? g.table.leftFlipperProgress : g.table.rightFlipperProgress)!, stroke, 4); badge(o.x, o.y, .04); }
    else if (key === 'stopper') { disc(o.x, o.y, .03, lit ? '#ffffff' : '#94a3b8'); disc(o.x, o.y, .02, '#56677a'); disc(o.x - .008, o.y - .008, .006, '#d8dfe8'); }
    else if (key === 'bumper' || key === 'cursed') { disc(o.x, o.y, .029, stroke); disc(o.x, o.y, .02, '#0d121b'); icon(code, o.x, o.y, .038); }
    else if (key === 'pad') { line(l![0].x, l![0].y, l![1].x, l![1].y, color + '66', 6); arrow({ x: (l![1].x - l![0].x) / dist2(l!), y: (l![1].y - l![0].y) / dist2(l!) }, .07); badge(o.x, o.y, .036); }
    else if (key === 'targets') dropPegs(p).forEach((q, i) => { disc(q.x, q.y, .018, p.down[i] ? '#3a3320' : stroke); if (!p.down[i]) disc(q.x, q.y, .009, '#0d121b'); });
    else if (key === 'well') { for (let i = 0; i < 3; i++) circle(o.x, o.y, .2 - ((g.time * .08 + i * .066) % .2), color + '88', 1); badge(o.x, o.y); }
    else if (key === 'null') { disc(o.x, o.y, .17, lit ? '#64748b55' : '#64748b22'); badge(o.x, o.y); }
    else if (key === 'field') { disc(o.x, o.y, .19, '#a78bfa1f'); circle(o.x, o.y, .19, color + '77', 1); badge(o.x, o.y); arrow(f, .09); }
    else if (key === 'fan') { const n = { x: -f.y * .05, y: f.x * .05 }; for (let i = 0; i < 5; i++) { const k = ((g.time * .5 + i * .2) % 1) * .45, w = i % 2 ? 1 : -1; line(o.x + f.x * k + n.x * w, o.y + f.y * k + n.y * w, o.x + f.x * (k + .06) + n.x * w, o.y + f.y * (k + .06) + n.y * w, color + '88', 1); } badge(o.x, o.y); }
    else if (key === 'spirit' || key === 'saver' || key === 'glue') { arrow(f, .06); badge(o.x, o.y); if (key === 'saver' && p.hits < 2) line(o.x - .012, o.y - .02, o.x + .01, o.y + .02, '#0d121b', 1.5); }
    else if (key === 'piston') { arrow(f, .062); arrow({ x: -f.x, y: -f.y }, .062); badge(o.x, o.y); }
    else if (key === 'arch') { line(l![0].x, l![0].y, l![1].x, l![1].y, stroke + (lit ? '' : '88'), 1.5); for (const q of l!) disc(q.x, q.y, .011, stroke); badge(o.x, o.y, .042); }
    else if (key === 'mirror' || key === 'catch') { arrow(f, .06); badge(o.x, o.y); if (g.caught === p) circle(o.x, o.y, .045, '#ffffff', 2); }
    else if (key === 'spring') { const a = p.rot + (p.flip ? -1 : 1) * Math.PI / 2; badge(o.x, o.y); circle(o.x, o.y, .04, stroke, 1.5, Math.min(0, a), Math.max(0, a)); }
    else if (key === 'miswarp') { const [m, n] = p.socks.map(spotOf); ctx.setLineDash([1, 5]); line(m.x, m.y, n.x, n.y, color + '99', 1); ctx.setLineDash([]); for (const q of [m, n]) { disc(q.x, q.y, .034, '#05060a'); circle(q.x, q.y, .034, stroke, 2); icon(code, q.x, q.y, .036, .9, g.time * 2); } }
    else if (key === 'circuit') { const ends = p.socks.map(spotOf); for (let i = 1; i < ends.length; i++) { line(ends[i - 1].x, ends[i - 1].y, ends[i].x, ends[i].y, lit ? '#ffffff' : color + 'aa', lit ? 2.5 : 1); } for (const q of ends) circle(q.x, q.y, .04, color, 1); badge((ends[0].x + ends[1].x) / 2, (ends[0].y + ends[1].y) / 2, .036); }
    else if (key === 'crusher') { const open = crusherOpen(g, p), [m, n] = l!, h = (1 - open) / 2; line(m.x, m.y, n.x, n.y, '#9f123944', 1); if (h > .02) { line(m.x, m.y, m.x + (n.x - m.x) * h, m.y + (n.y - m.y) * h, stroke, 5); line(n.x, n.y, n.x + (m.x - n.x) * h, n.y + (m.y - n.y) * h, stroke, 5); } badge(m.x, m.y, .042); badge(n.x, n.y, .042); }
    else if (l) {
      const [m, n] = l, len = dist2(l), u = { x: (n.x - m.x) / len, y: (n.y - m.y) / len };
      if (key === 'rail') for (const w of [-.018, .018]) line(m.x - u.y * w, m.y + u.x * w, n.x - u.y * w, n.y + u.x * w, stroke, 1.5);
      else if (key === 'net') { const dip = lit ? .035 : .018; for (let i = 0; i < 8; i++) { const q = (k: number) => ({ x: m.x + (n.x - m.x) * k, y: m.y + (n.y - m.y) * k + 4 * k * (1 - k) * dip }), a = q(i / 8), c = q((i + 1) / 8); line(a.x, a.y, c.x, c.y, stroke, 2); } }
      else if (key === 'fence') { for (let i = 0, a = m; i < 8; i++) { const k = (i + 1) / 8, j = i < 7 ? Math.sin(g.time * 40 + i * 9) * .014 : 0, b2 = { x: m.x + (n.x - m.x) * k - u.y * j, y: m.y + (n.y - m.y) * k + u.x * j }; line(a.x, a.y, b2.x, b2.y, stroke, 1.5); a = b2; } }
      else if (key === 'tape' || key === 'toll' || key === 'fragile') { line(m.x, m.y, n.x, n.y, key === 'tape' ? '#1a1a1a' : color, key === 'tape' ? 5 : 4); if (key !== 'fragile') { ctx.setLineDash([4, 5]); line(m.x, m.y, n.x, n.y, key === 'tape' ? stroke : '#ffe08a', 3); ctx.setLineDash([]); } if (p.hits < (key === 'tape' ? 3 : 2) && key !== 'toll') line(o.x - .012, o.y - .02, o.x + .01, o.y + .02, '#0d121b', 1.5); }
      else if (key === 'vortex') for (let i = 0; i < 6; i++) { const k = (g.time * .6 + i / 6) % 1; circle(m.x + (n.x - m.x) * k, m.y + (n.y - m.y) * k, .03, color + (lit ? 'ff' : '88'), 1); }
      else if (key === 'laser' || key === 'debt') { line(m.x, m.y, n.x, n.y, color + '55', 4); line(m.x, m.y, n.x, n.y, lit ? '#ffffff' : '#ffd7dd', 1); }
      else line(m.x, m.y, n.x, n.y, stroke, key === 'ramp' ? 5 : key === 'gate' ? 2 : 4);
      if (key === 'band') line(m.x, m.y, n.x, n.y, '#5b2c0c', 1);
      if (key === 'oneway') { const up = { x: f.y, y: -f.x }; if (up.y > 0) { up.x = -up.x; up.y = -up.y; } if (p.armed) line(m.x, m.y, n.x, n.y, '#ffffff', 2); arrow(up, .045); }
      if (p.spec.span === 2) for (const q of l) disc(q.x, q.y, .014, stroke);
      badge(o.x, o.y, key === 'sweeper' ? .04 : .036);
    } else badge(o.x, o.y);
    ctx.globalAlpha = 1;
    // A resting Charm shows how far it has come back.
    const rest = partRest(g, p);
    if (rest < 1) { disc(o.x, o.y, .03, '#0d121b99'); ring(ctx, o.x * S, o.y * S, .038 * S, Math.max(.02, rest), FILLING); }
  }
}
/** Flagstones: a few chips and joints per room, always the same ones, too faint to mistake for anything. */
/** What the wave has already covered, and its bright front. */
function wash(g: Game, disc: (x: number, y: number, r: number, fill: string) => void): void {
  const w = g.wave!, { pts, at } = racing(g.shape);
  if (w.s <= 0) return;
  const from = Math.max(0, w.s - 1.4);
  // The body fades out behind; only the front does the damage.
  for (let s = from; s <= w.s; s += .07) {
    let i = 1; while (i < at.length - 1 && at[i] < s) i++;
    const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1), x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t, k = (s - from) / Math.max(.1, w.s - from), front = w.s - s < .08;
    disc(x + Math.sin(s * 40 + g.time * 5) * .012, y - .05 + Math.cos(s * 31 + g.time * 4) * .03, front ? .11 + Math.sin(g.time * 12) * .008 : .15, front ? '#e0d2ffaa' : `#8f6be0${Math.round(20 + 60 * k).toString(16).padStart(2, '0')}`);
  }
}
/** The whole course at a glance, down the left edge: you, what is left to beat, gates and the wave. */
function strip(ctx: CanvasRenderingContext2D, g: Game, cam: number): void {
  const top = topOf(g.shape) - .03, tall = 1 - top, x = 13, y0 = 12, h = 100, at = (y: number) => y0 + (y - top) / tall * h, dot = (y: number, dx: number, size: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x + dx - size / 2), Math.round(at(y) - size / 2), size, size); };
  ctx.fillStyle = '#0a0e15'; ctx.fillRect(x - 5, y0 - 2, 10, h + 4); ctx.fillStyle = '#1b222d'; ctx.fillRect(x - 4, y0 - 1, 8, h + 2);
  ctx.fillStyle = '#3b4658'; ctx.fillRect(x - 4, at(cam), 8, 1.053 / tall * h);
  for (const f of g.foes) if (!f.decoy && !f.mite && f.hidden <= 0) dot(f.y, (f.x - .735) * 5, f.boss ? 4 : 2, '#ff6b5e');
  for (const o of g.gates ?? []) if (!o.lit) dot(o.y, 0, 2, o.shut ? '#6b3a3a' : '#ffd84a');
  if (g.goal?.kind === 'targets' || g.goal?.kind === 'purge') for (const t of g.goal.kind === 'purge' ? g.hexes.filter(o => o.soft) : g.targets) dot(t.y, (t.x - .735) * 5, 2, '#f5e8ca');
  if (g.relic) { dot(g.relic.y, (g.relic.x - .735) * 5, 2, '#7ee0ff'); dot(g.relic.pocket.y, (g.relic.pocket.x - .735) * 5, 2, '#ffd84a'); }
  if (!g.ready) { const b = ball(g); dot(Math.min(1, b.y), (Math.min(1.33, b.x) - .735) * 5, 3, '#ffffff'); if (g.wave && live(g)) { const lead = courseAt(g.shape, b) - g.wave.s, k = Math.max(0, Math.min(1, lead / courseLength(g.shape) * 2)); ctx.fillStyle = '#0a0e15'; ctx.fillRect(x + 5, y0 - 1, 2, h + 2); ctx.fillStyle = k < .2 ? '#ff6b5e' : '#b07bff'; ctx.fillRect(x + 5, y0 - 1, 2, h * (1 - k)); } }
}
function floor(ctx: CanvasRenderingContext2D, g: Game, mark: string, cam = 0): void {
  const tile = 17, seed = g.level * 131 + (g.here?.id ?? 0) * 17;
  for (let row = Math.floor(cam * S / tile) & ~1; row * tile < H + cam * S; row++) for (let col = -1; col * tile * 2 < W; col++) {
    const x = (col * 2 + (row & 1)) * tile, y = row * tile, n = Math.abs(Math.sin(seed + row * 12.9898 + col * 78.233) * 43758.5453) % 1;
    ctx.fillStyle = mark;
    if (n > .3) ctx.fillRect(x + 2, y, tile * 2 * (.35 + n * .5), .62);
    if (n < .75) ctx.fillRect(x, y + 2, .62, tile * (.3 + n * .7));
    if (n > .82) { ctx.fillRect(x + tile * n, y + 7, 1.3, .62); ctx.fillRect(x + tile * n + 1.3, y + 7.6, .62, 1.3); }
  }
}
const dist2 = ([a, b]: [{ x: number; y: number }, { x: number; y: number }]) => Math.hypot(a.x - b.x, a.y - b.y) || 1;
