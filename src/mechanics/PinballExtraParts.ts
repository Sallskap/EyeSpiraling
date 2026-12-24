/** The Charms and Hexes the Brotherhood table shares with Randall's Pinball Dungeons, plus the Decay bumper.
 *  Everything here works in table-height units (the board is drawn 640 by 960), so the ball touches exactly the
 *  line you see. The original parts keep their own physics in PinballWidget. */
import type { PinballAttachmentPoint, PinballBoard, PinballPart } from './PinballBoard';
import { pinballPartRotationDeg } from './PinballBoard';
import type { PinballExtraPartType, PinballPartType } from '../data/pinballParts';

export interface ExtraPoint { x: number; y: number; }
interface MovingBall { x: number; y: number; vx: number; vy: number; radius: number; angle: number; spin: number; ax?: number; ay?: number; }
/** What these parts need from the table they sit on. */
export interface ExtraPartsHost {
  ball: MovingBall;
  readonly board: PinballBoard;
  readonly floor: 1 | 2;
  scorePart(part: PinballPart, points?: number): void;
  addScore(points: number): void;
  rescueBall(): void;
  /** Stops an original part from acting for a moment. */
  coolPart(id: number, seconds: number): void;
  random(): number;
}
export const PINBALL_CATCH_MS = 10_000;
export const PINBALL_GHOST_SECONDS = 4;
const ASPECT = 960 / 640;
const HOLES: readonly PinballPartType[] = ['DRAIN_HOLE', 'GRAVITY_WELL', 'MISWARP'];
/** Half length of parts that lie across one socket. */
const HALF: Partial<Record<PinballPartType, number>> = { SLINGSHOT: .045, ONE_WAY_GATE: .055, REBOUND_WALL: .055, DROP_TARGETS: .055, SPINNING_SWEEPER: .07, TOLL_GATE: .05, FRAGILE_WALL: .045, COMBO_ARCH: .045 };
const OLD: ReadonlySet<PinballPartType> = new Set<PinballPartType>(['BUMPER', 'PASS_THROUGH', 'FLIPPER_LEFT_SMALL', 'FLIPPER_LEFT_LARGE', 'FLIPPER_RIGHT_SMALL', 'FLIPPER_RIGHT_LARGE', 'SPEED_KICK', 'BOOST_RAIL', 'DRAIN', 'POINT_REDUCER', 'TWO_WAY_PISTON', 'DRAIN_HOLE', 'NEGATIVE_BUMPER', 'SPEED_DAMPER', 'ATTACHMENT_POINT']);
export const isExtraPart = (type: PinballPartType): type is PinballExtraPartType => !OLD.has(type);
export const isHolePart = (type: PinballPartType): boolean => HOLES.includes(type);
/** A Pocket saver sits over a hole and a Circuit link clips onto a Charm. Everything else needs its own socket. */
export const canShareSocket = (type: PinballPartType, other: Pick<PinballPart, 'type' | 'kind'>): boolean => type === 'POCKET_SAVER' ? isHolePart(other.type) : type === 'CIRCUIT_LINK' ? other.kind === 'BOON' && other.type !== 'CIRCUIT_LINK' : isHolePart(type) ? other.type === 'POCKET_SAVER' : other.type === 'CIRCUIT_LINK';

const at = (p: { x: number; y: number }): ExtraPoint => ({ x: p.x / ASPECT, y: p.y });
const gap = (a: ExtraPoint, b: ExtraPoint): number => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** The way a part points on screen. */
export function partHeading(part: Pick<PinballPart, 'rotation' | 'rotationDeg' | 'flipX' | 'flipY'>): ExtraPoint {
  const a = pinballPartRotationDeg(part) * Math.PI / 180;
  return { x: Math.cos(a) * (part.flipX ? -1 : 1), y: Math.sin(a) * (part.flipY ? -1 : 1) };
}
/** Quarter turns from a part's own angle to the way it sends the ball: a fresh saver kicks up, fresh glue lets go downward. */
const LEAN: Partial<Record<PinballPartType, number>> = { SPIRIT_GATE: -1, POCKET_SAVER: -1, GLUE_PATCH: 1 };
export function partAim(part: PinballPart): ExtraPoint { const f = partHeading(part), k = (LEAN[part.type] ?? 0) * (part.flipX !== part.flipY ? -1 : 1); return k ? { x: -f.y * k, y: f.x * k } : f; }
/** The nearest other socket the part points at. With nothing in front of it, the one closest to its heading. */
export function secondSocket(part: PinballPart, sockets: readonly PinballAttachmentPoint[]): PinballAttachmentPoint | undefined {
  const o = at(part), f = partHeading(part);
  const all = sockets.filter(s => s.id !== part.attachmentPointId && gap(at(s), o) > .02).map(s => {
    const d = gap(at(s), o), facing = ((at(s).x - o.x) * f.x + (at(s).y - o.y) * f.y) / d;
    return { s, d, facing };
  });
  const ahead = all.filter(q => q.facing > .72).sort((a, b) => a.d - b.d);
  return (ahead[0] ?? all.sort((a, b) => b.facing - a.facing)[0])?.s;
}
/** The line a part covers, in table-height units, or null for round parts. */
export function extraPartLine(part: PinballPart, sockets: readonly PinballAttachmentPoint[], turn = 0): [ExtraPoint, ExtraPoint] | null {
  const o = at(part);
  if (part.sockets === 2) {
    const other = secondSocket(part, sockets), f = partHeading(part);
    return [o, other ? at(other) : { x: o.x + f.x * .12, y: o.y + f.y * .12 }];
  }
  const half = HALF[part.type];
  if (!half) return null;
  const f = partHeading(part), d = turn ? { x: f.x * Math.cos(turn) - f.y * Math.sin(turn), y: f.x * Math.sin(turn) + f.y * Math.cos(turn) } : f;
  return [{ x: o.x - d.x * half, y: o.y - d.y * half }, { x: o.x + d.x * half, y: o.y + d.y * half }];
}
export const dropTargetPegs = (part: PinballPart): ExtraPoint[] => { const o = at(part), f = partHeading(part); return [-1, 0, 1].map(i => ({ x: o.x + f.x * .045 * i, y: o.y + f.y * .045 * i })); };

interface PartMemory { inside: boolean; armed: boolean; below: boolean; down: boolean[]; t: number; ready: number; hits: number; value: number; }
const fresh = (): PartMemory => ({ inside: false, armed: false, below: false, down: [false, false, false], t: 0, ready: 0, hits: 0, value: 500 });

export class PinballExtraParts {
  time = 0;
  /** Id of the Magnetic catch holding the ball, or null. */
  caughtBy: number | null = null;
  catchMs = 0;
  /** Charm hits left at double score. */
  combo = 0;
  /** Seconds the ball stays heavy. */
  heavy = 0;
  readonly ghosts: { ball: MovingBall; left: number }[] = [];
  private readonly memory = new Map<number, PartMemory>();
  private muted = new Set<number>();
  constructor(private readonly host: ExtraPartsHost) {}

  /** What one part remembers this round. */
  of(id: number): PartMemory { let m = this.memory.get(id); if (!m) this.memory.set(id, m = fresh()); return m; }
  /** Broken walls and savers stay gone until the next round. */
  broken(part: PinballPart): boolean { const limit = { POCKET_SAVER: 2, FRAGILE_WALL: 2, BARRIER_TAPE: 3 }[part.type as string]; return limit !== undefined && (this.memory.get(part.id)?.hits ?? 0) >= limit; }
  /** Circle Hex-again switches every Charm off at once. */
  charmsOff = false;
  isMuted(part: PinballPart): boolean { return this.muted.has(part.id) || this.charmsOff && part.kind === 'BOON'; }
  /** A working Pocket saver on the same socket plugs a hole. */
  covered(part: PinballPart): boolean { return isHolePart(part.type) && this.host.board.floors[this.host.floor].some(q => q.type === 'POCKET_SAVER' && q.placed && q.attachmentPointId === part.attachmentPointId && !this.broken(q) && !this.muted.has(q.id)); }
  decayValue(part: PinballPart): number { return this.memory.get(part.id)?.value ?? 500; }
  crusherOpen(part: PinballPart): number { const k = (this.time + part.id) % 5; return k < 2.2 ? 1 : k < 3.2 ? 1 - (k - 2.2) : k < 4.4 ? 0 : (k - 4.4) / .6; }
  sweeperTurn(part: PinballPart): number { return (this.time * 1.5 + part.id) * (part.flipX !== part.flipY ? -1 : 1); }

  beginRound(): void { this.memory.clear(); this.muted.clear(); this.ghosts.length = 0; this.combo = 0; this.heavy = 0; this.time = 0; this.endCatch(); }
  /** The ball left the table: nothing may keep holding or weighing down the next one. */
  ballLost(): void { this.heavy = 0; this.combo = 0; this.muted.clear(); this.endCatch(); for (const m of this.memory.values()) { m.inside = false; m.below = false; if (m.armed) { m.armed = false; m.t = 0; } } }
  private endCatch(): void { this.caughtBy = null; this.catchMs = 0; this.host.board.catchesLocked = false; }

  /** Runs the held ball. Returns true while a Magnetic catch has it. */
  holdBall(ms: number): boolean {
    if (this.caughtBy === null) return false;
    const part = this.host.board.floors[this.host.floor].find(p => p.id === this.caughtBy && p.placed);
    this.catchMs -= ms;
    if (!part || this.catchMs <= 0) { this.releaseCatch(); return false; }
    Object.assign(this.host.ball, { x: part.x, y: part.y, vx: 0, vy: 0, spin: 0 });
    return true;
  }
  releaseCatch(): boolean {
    if (this.caughtBy === null) return false;
    const part = this.host.board.floors[this.host.floor].find(p => p.id === this.caughtBy);
    this.endCatch();
    if (part) { this.of(part.id).ready = this.time + 1.2; const f = partHeading(part); this.put({ x: at(part).x + f.x * .05, y: part.y + f.y * .05 }); this.aim(f, 1.15 * this.kick(part)); }
    return true;
  }
  /** Score for a Charm hit after the arch, plus the ping down any Circuit link. */
  adjust(part: PinballPart, points: number): number {
    if (part.kind !== 'BOON' || points <= 0) return points;
    const parts = this.host.board.floors[this.host.floor], sockets = this.host.board.getAttachmentPoints(this.host.floor);
    let total = points;
    if (part.type !== 'CIRCUIT_LINK') for (const wire of parts) {
      if (!wire.placed || wire.type !== 'CIRCUIT_LINK' || this.isMuted(wire)) continue;
      const ends = [wire.attachmentPointId, secondSocket(wire, sockets)?.id], mine = ends.indexOf(part.attachmentPointId);
      if (mine < 0 || !parts.some(p => p.placed && p.kind === 'BOON' && p.type !== 'CIRCUIT_LINK' && p.attachmentPointId === ends[1 - mine])) continue;
      total += (wire.points ?? 0) * (wire.floor === 2 ? 2 : 1); this.of(wire.id).t = this.time;
    }
    if (this.combo > 0 && part.type !== 'COMBO_ARCH') { this.combo -= 1; total *= 2; }
    return total;
  }

  private get b(): MovingBall { return this.host.ball; }
  private pos(): ExtraPoint { return at(this.b); }
  private vel(): ExtraPoint { return { x: this.b.vx / ASPECT, y: this.b.vy }; }
  private put(p: ExtraPoint): void { this.b.x = p.x * ASPECT; this.b.y = p.y; }
  private go(v: ExtraPoint): void { this.b.vx = clamp(v.x * ASPECT, -1.2, 1.2); this.b.vy = clamp(v.y, -1.5, 1.5); }
  private push(x: number, y: number): void { const v = this.vel(); this.go({ x: v.x + x, y: v.y + y }); }
  private speed(): number { const v = this.vel(); return Math.hypot(v.x, v.y); }
  private aim(d: ExtraPoint, speed: number): void { const n = Math.hypot(d.x, d.y) || 1; this.go({ x: d.x / n * speed, y: d.y / n * speed }); }
  private kick(part: PinballPart): number { return part.floor === 2 ? 1.25 : 1; }
  private ready(m: PartMemory, wait: number): boolean { if (this.time < m.ready) return false; m.ready = this.time + wait; return true; }

  /** Solid line contact. Returns the inward speed, or -1 without contact. */
  private wall(a: ExtraPoint, z: ExtraPoint, bounce: number, kick = 0, side?: ExtraPoint): number {
    const b = this.pos(), reach = this.b.radius + .007, near = closest(b, a, z);
    let nx = b.x - near.x, ny = b.y - near.y;
    const d = Math.hypot(nx, ny);
    if (d >= reach) return -1;
    const v = this.vel();
    if (d < 1e-7) { const len = gap(a, z) || 1; nx = -(z.y - a.y) / len; ny = (z.x - a.x) / len; if (nx * v.x + ny * v.y > 0) { nx = -nx; ny = -ny; } } else { nx /= d; ny /= d; }
    if (side && nx * side.x + ny * side.y <= 0) return -1;
    const into = -(v.x * nx + v.y * ny);
    this.put({ x: near.x + nx * reach, y: near.y + ny * reach });
    if (into > 0) { const out = into + Math.max(kick, into * bounce); this.go({ x: v.x + out * nx, y: v.y + out * ny }); }
    return Math.max(0, into);
  }
  private round(o: ExtraPoint, r: number, bounce: number, kick = 0): boolean {
    const b = this.pos(), reach = r + this.b.radius, d = gap(b, o);
    if (d >= reach) return false;
    const nx = d > 1e-7 ? (b.x - o.x) / d : 0, ny = d > 1e-7 ? (b.y - o.y) / d : -1, v = this.vel(), into = -(v.x * nx + v.y * ny);
    this.put({ x: o.x + nx * reach, y: o.y + ny * reach });
    if (into > 0) { const out = into + Math.max(kick, into * bounce); this.go({ x: v.x + out * nx, y: v.y + out * ny }); }
    return true;
  }

  /** Works out which Charms a Null zone silences. Runs before any part touches the ball. */
  updateNulls(): void {
    const parts = this.host.board.floors[this.host.floor], zones = parts.filter(p => p.placed && p.type === 'NULL_ZONE' && gap(at(p), this.pos()) < .11);
    this.muted = new Set(zones.length ? parts.filter(p => p.placed && p.kind === 'BOON' && zones.some(z => gap(at(z), at(p)) < .22)).map(p => p.id) : []);
  }

  step(dt: number): void {
    this.time += dt;
    if (this.heavy > 0) { this.heavy = Math.max(0, this.heavy - dt); this.b.vy += .9 * dt; }
    const floor = this.host.floor, sockets = this.host.board.getAttachmentPoints(floor);
    for (const part of this.host.board.floors[floor]) {
      if (!part.placed || !isExtraPart(part.type)) continue;
      const m = this.of(part.id);
      // A Decay bumper heals on its own clock, wherever the ball is.
      if (part.type === 'DECAY_BUMPER' && m.value < 500 && this.time - m.t > 10) m.value = 500;
      if (this.isMuted(part) || this.broken(part) || this.covered(part)) { m.inside = false; continue; }
      this.touch(part, m, dt, extraPartLine(part, sockets, part.type === 'SPINNING_SWEEPER' ? this.sweeperTurn(part) : 0));
      if (this.caughtBy !== null) return;
    }
  }

  private touch(part: PinballPart, m: PartMemory, dt: number, line: [ExtraPoint, ExtraPoint] | null): void {
    const b = this.pos(), o = at(part), v = this.vel(), d = gap(b, o), r = this.b.radius, k = this.kick(part);
    const over = line ? gap(b, closest(b, line[0], line[1])) : d, crossed = line ? over < r + .004 : d < r + .024;
    const entered = crossed && !m.inside, was = m.inside;
    m.inside = crossed;
    const pay = () => this.host.scorePart(part);
    switch (part.type) {
      case 'SLINGSHOT': if (this.wall(line![0], line![1], .9, .7 * k) > 0 && this.ready(m, .18)) pay(); break;
      case 'REBOUND_WALL': if (this.wall(line![0], line![1], 1.35, .35 * k) > 0 && this.ready(m, .18)) pay(); break;
      case 'MAGNETIC_CATCH':
        if (crossed && this.ready(m, 1.2)) { pay(); this.caughtBy = part.id; this.catchMs = PINBALL_CATCH_MS; this.host.board.catchesLocked = true; this.put(o); this.go({ x: 0, y: 0 }); }
        break;
      case 'COMBO_ARCH': if (entered && this.ready(m, .4)) { pay(); this.combo = 3; } break;
      case 'ONE_WAY_GATE': {
        const f = partHeading(part); let up = { x: f.y, y: -f.x };
        if (up.y > 0) up = { x: -up.x, y: -up.y };
        const above = (b.x - o.x) * up.x + (b.y - o.y) * up.y;
        if (m.armed && above > 0 && !m.below && this.wall(line![0], line![1], .5, 0, up) > .1 && this.ready(m, .3)) pay();
        if (crossed && !was && above < 0) m.below = true;
        if (!crossed && was) { if (m.below && above > 0) { m.armed = true; if (this.ready(m, .3)) pay(); } m.below = false; }
        break;
      }
      case 'DROP_TARGETS':
        if (m.down.every(Boolean)) { if (this.time > m.t) m.down = [false, false, false]; break; }
        dropTargetPegs(part).forEach((peg, i) => {
          if (m.down[i] || !this.round(peg, .013, .7)) return;
          m.down[i] = true; pay();
          if (m.down.every(Boolean)) { m.t = this.time + 2.5; this.host.scorePart(part, 1000); }
        });
        break;
      case 'SPIRIT_GATE':
        if (entered && this.ready(m, 2)) { pay(); if (this.ghosts.length < 3) this.ghosts.push({ left: PINBALL_GHOST_SECONDS, ball: { ...this.b, vx: partAim(part).x * .8 * ASPECT, vy: partAim(part).y * .8, spin: 0 } }); }
        break;
      case 'SPRING_FLOOR':
        if (entered && this.ready(m, .35)) { const a = Math.atan2(v.y, v.x) + (part.flipX !== part.flipY ? -1 : 1) * Math.PI / 2 + pinballPartRotationDeg(part) * Math.PI / 180; this.aim({ x: Math.cos(a), y: Math.sin(a) }, Math.max(.75, this.speed() * 1.1) * k); pay(); }
        break;
      case 'POCKET_SAVER': if (this.round(o, .03, 1, .8 * k) && this.ready(m, .18)) {
        this.aim(partAim(part), Math.max(.9, this.speed()) * k); pay(); m.hits += 1;
        // Give the ball time to clear the hole it was just saved from.
        if (m.hits >= 2) for (const hole of this.host.board.floors[this.host.floor]) if (isHolePart(hole.type) && hole.attachmentPointId === part.attachmentPointId) { this.host.coolPart(hole.id, .6); this.of(hole.id).ready = this.time + .6; }
      } break;
      case 'TILTLESS_RAIL': {
        if (over > .04) break;
        if (!was && this.ready(m, .6)) pay();
        const len = gap(line![0], line![1]) || 1, u = { x: (line![1].x - line![0].x) / len, y: (line![1].y - line![0].y) / len };
        const way = Math.sign(v.x * u.x + v.y * u.y) || 1, go = Math.max(.5 * k, this.speed()), blend = Math.min(1, 14 * dt);
        this.push((u.x * way * go - v.x) * blend, (u.y * way * go - v.y) * blend - (this.b.ay ?? 1.05) * dt);
        break;
      }
      case 'SLINGSHOT_BAND': {
        const [a, z] = line!;
        if (this.wall(a, z, 0) < 0 || !this.ready(m, .15)) break;
        const len = gap(a, z) || 1, n = { x: -(z.y - a.y) / len, y: (z.x - a.x) / len }, s = (b.x - a.x) * n.x + (b.y - a.y) * n.y >= 0 ? 1 : -1;
        this.aim({ x: n.x * s, y: n.y * s }, Math.max(.95, Math.hypot(v.x, v.y)) * k); pay();
        break;
      }
      case 'BRIDGE_RAMP': if (this.wall(line![0], line![1], .05) > .12 && this.ready(m, .6)) pay(); break;
      case 'LASER_TRIPWIRE': case 'DEBT_WIRE': case 'TOLL_GATE': if (entered && this.ready(m, .3)) pay(); break;
      case 'TRAMPOLINE_NET':
        if (v.y > 0 && over < r + .045) { this.go({ x: v.x * (1 - 2 * dt), y: v.y * (1 - 14 * dt) }); if (this.vel().y < .16) { this.go({ x: this.vel().x, y: -1 * k }); if (this.ready(m, .2)) pay(); } }
        break;
      case 'GRAVITY_WELL': {
        if (d > .13) { m.t = 0; break; }
        const pull = 5 * (1 - d / .16);
        this.go({ x: v.x * (1 - 1.3 * dt) - (b.x - o.x) / (d || 1) * pull * dt, y: v.y * (1 - 1.3 * dt) - (b.y - o.y) / (d || 1) * pull * dt });
        if (d < .05) { m.t += dt; if (m.t > 4) { m.t = 0; this.host.rescueBall(); } } else m.t = 0;
        break;
      }
      case 'FLIPPER_JAM': if (entered && this.ready(m, 1)) { this.go({ x: v.x * .15, y: v.y * .15 }); pay(); } break;
      case 'MISWARP': {
        const i = line!.findIndex(e => gap(e, b) < .036);
        if (i < 0 || !this.ready(m, 1)) break;
        const to = line![1 - i]!, a = Math.atan2(v.y, v.x) + (this.host.random() - .5) * 1.2, go = Math.max(.45, this.speed() * (.8 + this.host.random() * .5));
        this.put({ x: to.x + Math.cos(a) * .045, y: to.y + Math.sin(a) * .045 }); this.aim({ x: Math.cos(a), y: Math.sin(a) }, go);
        break;
      }
      case 'SPINNING_SWEEPER': this.wall(line![0], line![1], .8, .4 * k); break;
      case 'FRAGILE_WALL': if (this.wall(line![0], line![1], .6) > .05 && this.ready(m, 1)) m.hits += 1; break;
      case 'BARRIER_TAPE': { const hit = this.wall(line![0], line![1], .5); if (hit > .08 && this.ready(m, .3)) m.hits += hit > 1.1 ? 3 : 1; break; }
      case 'WIND_FAN': {
        const f = partHeading(part), along = (b.x - o.x) * f.x + (b.y - o.y) * f.y, off = Math.abs((b.x - o.x) * f.y - (b.y - o.y) * f.x);
        if (along > -.03 && along < .3 && off < .045) this.push(f.x * 2.4 * k * dt, f.y * 2.4 * k * dt);
        break;
      }
      case 'GRAVITY_FIELD': if (d < .13) { const f = partHeading(part); this.push(f.x * 1.15 * dt, (f.y * 1.15 - (this.b.ay ?? 1.05)) * dt); } break;
      case 'LEAD_PAD': if (entered && this.ready(m, .5)) this.heavy = 2; break;
      case 'MIRROR_KICKER': if (entered && this.ready(m, .4)) { const f = partHeading(part); this.aim({ x: -f.x, y: -f.y }, Math.max(.8, this.speed()) * k); } break;
      case 'GLUE_PATCH':
        if (m.armed) { this.put(o); this.go({ x: 0, y: 0 }); if ((m.t -= dt) <= 0) { m.armed = false; m.ready = this.time + 1.5; const f = partAim(part); this.put({ x: o.x + f.x * .05, y: o.y + f.y * .05 }); this.aim(f, .3); } }
        else if (crossed && this.time >= m.ready) { m.armed = true; m.t = .75; }
        break;
      case 'CRUSHER_GATE': {
        const open = this.crusherOpen(part);
        if (open > .95) break;
        const [a, z] = line!, half = (1 - open) / 2, on = (t: number): ExtraPoint => ({ x: a.x + (z.x - a.x) * t, y: a.y + (z.y - a.y) * t });
        this.wall(a, on(half), .5, .2); this.wall(on(1 - half), z, .5, .2);
        break;
      }
      case 'VORTEX_TUNNEL': {
        const [a, z] = line!, len = gap(a, z) || 1, u = { x: (z.x - a.x) / len, y: (z.y - a.y) / len };
        if (!m.armed) {
          const away = gap(b, a);
          if (this.time < m.ready) break;
          if (away < .1) this.push((a.x - b.x) / (away || 1) * 2.2 * dt, (a.y - b.y) / (away || 1) * 2.2 * dt);
          if (away < .04) { m.armed = true; m.t = 0; }
          break;
        }
        m.t += .7 * dt / len;
        const t = Math.min(1, m.t);
        this.put({ x: a.x + (z.x - a.x) * t, y: a.y + (z.y - a.y) * t }); this.aim(u, .7 * k);
        if (t >= 1) { m.armed = false; m.ready = this.time + 1; }
        break;
      }
      case 'DECAY_BUMPER':
        if (this.round(o, .029, .92, .3) && this.ready(m, .18)) { this.host.scorePart(part, m.value); m.value = Math.max(-500, m.value - 200); m.t = this.time; }
        break;
    }
  }
}
function closest(p: ExtraPoint, a: ExtraPoint, z: ExtraPoint): ExtraPoint {
  const dx = z.x - a.x, dy = z.y - a.y, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return { x: a.x + dx * t, y: a.y + dy * t };
}
