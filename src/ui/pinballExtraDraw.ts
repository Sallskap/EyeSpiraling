/** Drawings for the parts in PinballExtraParts. Lines are drawn exactly where the ball meets them. */
import type { PinballWidget } from '../minigames/PinballWidget';
import type { PinballPart } from '../mechanics/PinballBoard';
import { PINBALL_CATCH_MS, dropTargetPegs, extraPartLine, partAim, partHeading, type ExtraPoint } from '../mechanics/PinballExtraParts';

export function drawExtraPart(ctx: CanvasRenderingContext2D, part: PinballPart, model: PinballWidget, floor: 1 | 2, h: number): void {
  const extras = model.extras, memory = extras.of(part.id), broken = part.placed && extras.broken(part), color = part.color;
  const px = (p: ExtraPoint): [number, number] => [p.x * h, p.y * h];
  const line = extraPartLine(part, model.board.getAttachmentPoints(floor), part.type === 'SPINNING_SWEEPER' ? extras.sweeperTurn(part) : 0);
  const [x, y] = [part.x * h / 1.5, part.y * h], f = partHeading(part), angle = Math.atan2(f.y, f.x), t = extras.time;
  const stroke = (a: ExtraPoint, z: ExtraPoint, width: number, style = color) => { ctx.strokeStyle = style; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(...px(a)); ctx.lineTo(...px(z)); ctx.stroke(); };
  const ring = (r: number, width = 3, fill?: string) => { ctx.beginPath(); ctx.arc(x, y, r * h, 0, Math.PI * 2); if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); };
  const arrow = (from: number, to: number, style = color) => {
    const way = partAim(part);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(way.y, way.x)); ctx.strokeStyle = style; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(from * h, 0); ctx.lineTo(to * h, 0); ctx.moveTo((to - .013) * h, -.011 * h); ctx.lineTo(to * h, 0); ctx.lineTo((to - .013) * h, .011 * h); ctx.stroke(); ctx.restore();
  };
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (broken || extras.isMuted(part)) { ctx.globalAlpha = .28; ctx.setLineDash([4, 7]); }
  const wall = .014 * h;
  switch (part.type) {
    case 'SLINGSHOT': stroke(...line!, wall + 5, '#7c2d12'); stroke(...line!, wall - 3); break;
    case 'REBOUND_WALL': stroke(...line!, wall + 5, '#365314'); stroke(...line!, wall - 5); break;
    case 'FRAGILE_WALL': stroke(...line!, wall + 6, '#431407'); stroke(...line!, wall); if (memory.hits && !broken) { ctx.setLineDash([5, 9]); stroke(...line!, 3, '#1c0a04'); } break;
    case 'TOLL_GATE': ctx.setLineDash([9, 6]); stroke(...line!, 5); ctx.setLineDash([]); for (const e of line!) { ctx.beginPath(); ctx.arc(...px(e), 6, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); } break;
    case 'ONE_WAY_GATE': {
      stroke(...line!, memory.armed ? wall : 4, memory.armed ? color : '#38bdf888');
      let up = { x: f.y, y: -f.x }; if (up.y > 0) up = { x: -up.x, y: -up.y };
      stroke({ x: x / h + up.x * .012, y: y / h + up.y * .012 }, { x: x / h + up.x * .034, y: y / h + up.y * .034 }, 3);
      break;
    }
    case 'DROP_TARGETS': dropTargetPegs(part).forEach((peg, i) => { ctx.beginPath(); ctx.arc(...px(peg), .013 * h, 0, Math.PI * 2); ctx.fillStyle = memory.down[i] ? '#1f1a08' : color; ctx.fill(); ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 2; ctx.stroke(); }); break;
    case 'SPINNING_SWEEPER': stroke(...line!, wall + 3, '#422006'); stroke(...line!, wall - 3); ring(.012, 3, '#422006'); break;
    case 'TILTLESS_RAIL': stroke(...line!, .05 * h, '#67e8f91c'); stroke(...line!, 11, '#155e75'); stroke(...line!, 4); break;
    case 'SLINGSHOT_BAND': stroke(...line!, wall, '#7c2d12'); stroke(...line!, 5); break;
    case 'BRIDGE_RAMP': stroke(...line!, wall + 3, '#57534e'); stroke(...line!, 5); break;
    case 'LASER_TRIPWIRE': stroke(...line!, 9, '#f43f5e33'); stroke(...line!, 2.5); break;
    case 'DEBT_WIRE': stroke(...line!, 9, '#991b1b44'); ctx.setLineDash([4, 6]); stroke(...line!, 3, '#ef4444'); break;
    case 'TRAMPOLINE_NET': stroke(...line!, 4); ctx.globalAlpha *= .55; ctx.setLineDash([3, 6]); stroke({ x: line![0].x, y: line![0].y + .009 }, { x: line![1].x, y: line![1].y + .009 }, 8); break;
    case 'CIRCUIT_LINK': { const lit = t - memory.t < .3 && memory.t > 0; stroke(...line!, lit ? 9 : 5, '#fde04744'); ctx.setLineDash([12, 5]); stroke(...line!, lit ? 5 : 2.5); break; }
    case 'BARRIER_TAPE': stroke(...line!, wall + 2); ctx.lineCap = 'butt'; ctx.setLineDash([10, 10]); stroke(...line!, wall + 2, '#1c1917'); break;
    case 'CRUSHER_GATE': {
      const [a, z] = line!, half = (1 - extras.crusherOpen(part)) / 2, on = (k: number): ExtraPoint => ({ x: a.x + (z.x - a.x) * k, y: a.y + (z.y - a.y) * k });
      ctx.setLineDash([3, 8]); stroke(a, z, 2, '#fb718577'); ctx.setLineDash([]);
      stroke(a, on(Math.max(.06, half)), wall + 4); stroke(on(Math.min(.94, 1 - half)), z, wall + 4);
      break;
    }
    case 'VORTEX_TUNNEL': stroke(...line!, .04 * h, '#0ea5e926'); ctx.setLineDash([10, 12]); ctx.lineDashOffset = -t * 60; stroke(...line!, 4); ctx.setLineDash([]); ring(.026, 3, '#082f49'); break;
    case 'MISWARP': ctx.setLineDash([2, 10]); stroke(...line!, 2, '#6366f177'); ctx.setLineDash([]); for (const e of line!) { ctx.beginPath(); ctx.arc(...px(e), .024 * h, 0, Math.PI * 2); ctx.fillStyle = '#0b0a24'; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke(); } break;
    case 'MAGNETIC_CATCH': {
      ring(.026, 4, '#3b0a0a'); arrow(.028, .058);
      if (extras.caughtBy === part.id) { ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, .037 * h, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * extras.catchMs / PINBALL_CATCH_MS); ctx.stroke(); }
      break;
    }
    case 'COMBO_ARCH': stroke(...line!, 3, `${color}99`); ctx.strokeStyle = color; for (const [r, w] of [[.03, 4], [.022, 3]] as const) { ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y + .008 * h, r * h, Math.PI, 0); ctx.stroke(); } break;
    case 'SPIRIT_GATE': arrow(.03, .055); ring(.028, 4); ring(.02, 1.5, '#b9a8ff22'); break;
    case 'SPRING_FLOOR': ring(.027, 3, '#451a03'); arrow(-.016, .02); break;
    case 'POCKET_SAVER': arrow(.034, .06); ring(.03, 7, '#4c0519'); if (memory.hits === 1) { ctx.setLineDash([6, 6]); ring(.022, 2); } break;
    case 'GRAVITY_WELL': ctx.globalAlpha *= .5; for (const r of [.13, .09, .055]) { ctx.setLineDash([8, 10]); ctx.lineDashOffset = t * 40; ring(r, 2); } ctx.setLineDash([]); ctx.globalAlpha *= 2; ring(.02, 3, '#1e0b3b'); break;
    case 'NULL_ZONE': ring(.11, 1.5, '#64748b22'); ring(.022, 4, '#0f172a'); break;
    case 'GRAVITY_FIELD': ring(.13, 1.5, '#a78bfa1c'); arrow(.028, .07); ring(.022, 3, '#1e1b4b'); break;
    case 'WIND_FAN': ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = '#7dd3fc1f'; ctx.fillRect(0, -.045 * h, .3 * h, .09 * h); ctx.strokeStyle = '#7dd3fc99'; ctx.lineWidth = 2; ctx.setLineDash([16, 22]); ctx.lineDashOffset = -t * 90; for (const row of [-.028, 0, .028]) { ctx.beginPath(); ctx.moveTo(.03 * h, row * h); ctx.lineTo(.29 * h, row * h); ctx.stroke(); } ctx.restore(); ring(.024, 3, '#0c4a6e'); break;
    case 'FLIPPER_JAM': case 'LEAD_PAD': case 'GLUE_PATCH': if (part.type === 'GLUE_PATCH') arrow(.03, .055); ring(.028, 4, part.type === 'GLUE_PATCH' ? '#3f4a1c' : part.type === 'LEAD_PAD' ? '#1e2433' : '#450a0a'); ring(.017, 2); break;
    case 'MIRROR_KICKER': ring(.026, 3, '#172554'); arrow(.028, .055); break;
    case 'DECAY_BUMPER': { const good = clampShare((extras.decayValue(part) + 500) / 1000); ring(.029, 4, '#1a2e05'); ctx.beginPath(); ctx.arc(x, y, .02 * h, 0, Math.PI * 2); ctx.fillStyle = `hsl(${Math.round(80 * good)} 80% 42%)`; ctx.fill(); break; }
  }
  ctx.restore();
}
/** Where the name plate goes: beside thin or small parts, on top of the rest. */
export function labelSpot(part: PinballPart, h: number): { x: number; y: number } {
  const below = ['DROP_TARGETS', 'MISWARP', 'COMBO_ARCH', 'ONE_WAY_GATE', 'SPINNING_SWEEPER', 'CIRCUIT_LINK', 'MAGNETIC_CATCH', 'GLUE_PATCH'].includes(part.type) || part.sockets === 2;
  return { x: part.x * h / 1.5, y: part.y * h + (below ? .036 * h : 0) };
}
const clampShare = (v: number): number => Math.max(0, Math.min(1, v));

/** Ghost balls, plus the ring that tells you a caught ball can be clicked. */
export function drawExtraBalls(ctx: CanvasRenderingContext2D, model: PinballWidget, w: number, h: number): void {
  for (const ghost of model.extras.ghosts) {
    ctx.save(); ctx.globalAlpha = Math.min(.6, ghost.left); ctx.translate(ghost.ball.x * w, ghost.ball.y * h); ctx.beginPath(); ctx.arc(0, 0, ghost.ball.radius * h, 0, Math.PI * 2); ctx.fillStyle = '#b9a8ff'; ctx.fill(); ctx.strokeStyle = '#ede9fe'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
  const notes = [model.extras.caughtBy !== null && `CAUGHT · BUILD FOR ${Math.ceil(model.extras.catchMs / 1000)}s · CLICK THE BALL TO FIRE`, model.extras.combo > 0 && `x2 FOR ${model.extras.combo} MORE`, model.extras.heavy > 0 && 'HEAVY'].filter(Boolean).join(' · ');
  if (notes) { ctx.save(); ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; const wide = ctx.measureText(notes).width + 18; ctx.fillStyle = '#05080ee8'; ctx.fillRect(w * .49 - wide / 2, h * .012, wide, h * .026); ctx.fillStyle = '#fef08a'; ctx.fillText(notes, w * .49, h * .03); ctx.restore(); }
}
