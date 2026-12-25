import type { CultId } from '../core/RoundEngine';

export type FieldTheme = CultId | 'HOMECOMING';
interface Backdrop { readonly color: string; readonly light: boolean; readonly theme: FieldTheme; readonly pattern: number }

let cache: { key: string; canvas: HTMLCanvasElement } | null = null;

/** The field floor: flat cult colour, grid, one large faint cult mark and darker edges. Painted once, then reused every frame. */
export function drawFieldBackdrop(context: CanvasRenderingContext2D, width: number, height: number, ratio: number, look: Backdrop): void {
  if (width < 1 || height < 1) return;
  const key = [Math.round(width * ratio), Math.round(height * ratio), look.color, look.theme, look.pattern].join('|');
  if (cache?.key !== key) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) { context.fillStyle = look.color; context.fillRect(0, 0, width, height); return; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint(ctx, width, height, look);
    cache = { key, canvas };
  }
  context.drawImage(cache.canvas, 0, 0, width, height);
}

function paint(ctx: CanvasRenderingContext2D, w: number, h: number, { color, light, theme, pattern }: Backdrop): void {
  const ink = light ? '0,0,0' : '255,255,255';
  ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
  // Boss phases tint the grid.
  const grids = [`rgba(${ink},.06)`, 'rgba(129,140,248,.16)', 'rgba(244,114,182,.16)'];
  ctx.strokeStyle = pattern > 0 ? grids[pattern % grids.length]! : grids[0]!;
  ctx.lineWidth = 1; ctx.beginPath();
  for (let x = 24.5; x < w; x += 48) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 24.5; y < h; y += 48) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();

  const r = h * .4;
  ctx.save(); ctx.translate(w / 2, h / 2);
  ctx.strokeStyle = `rgba(${ink},${light ? .055 : .065})`; ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = Math.max(3, r * .035); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  mark(ctx, theme, r);
  ctx.restore();

  const edge = ctx.createRadialGradient(w / 2, h / 2, h * .45, w / 2, h / 2, Math.hypot(w, h) * .56);
  edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, `rgba(0,0,0,${light ? .16 : .34})`);
  ctx.fillStyle = edge; ctx.fillRect(0, 0, w, h);
}

function ring(ctx: CanvasRenderingContext2D, r: number): void { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); }
function spiral(ctx: CanvasRenderingContext2D, from: number, r: number, turns: number, inner = .12): void {
  ctx.beginPath();
  for (let i = 0; i <= 90; i += 1) {
    const k = i / 90, a = from + k * turns * Math.PI * 2, d = r * (inner + (1 - inner) * k);
    if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); else ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.stroke();
}

/** Each cult's mark is made of plain large shapes, so it never reads as something to click. */
function mark(ctx: CanvasRenderingContext2D, theme: FieldTheme, r: number): void {
  switch (theme) {
    case 'LILITH': // A crescent moon with a brood of circles.
      ring(ctx, r);
      ctx.beginPath(); ctx.arc(0, 0, r * .72, .7, Math.PI * 2 - .7); ctx.arc(r * .3, 0, r * .52, Math.PI * 2 - 1.02, 1.02, true); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 6; i += 1) { ctx.beginPath(); ctx.arc(r * .86 * Math.cos(i * Math.PI / 3), r * .86 * Math.sin(i * Math.PI / 3), r * .05, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'CTHULHU': // Eight curling arms.
      ring(ctx, r * .2);
      for (let arm = 0; arm < 8; arm += 1) spiral(ctx, arm * Math.PI / 4, r, .42, .22);
      break;
    case 'TECH': { // A cog around a square chip with its traces.
      ring(ctx, r * .78);
      for (let i = 0; i < 12; i += 1) { ctx.save(); ctx.rotate(i * Math.PI / 6); ctx.fillRect(r * .8, -r * .09, r * .17, r * .18); ctx.restore(); }
      ctx.strokeRect(-r * .3, -r * .3, r * .6, r * .6);
      ctx.beginPath(); for (let i = 0; i < 4; i += 1) for (const o of [-.15, .15]) { const c = Math.cos(i * Math.PI / 2), s = Math.sin(i * Math.PI / 2); ctx.moveTo(c * r * .3 - s * r * o, s * r * .3 + c * r * o); ctx.lineTo(c * r * .6 - s * r * o, s * r * .6 + c * r * o); } ctx.stroke();
      break;
    }
    case 'HASTUR': // A tattered crown over a ring.
      ring(ctx, r);
      ctx.beginPath(); ctx.moveTo(-r * .6, r * .35); ctx.lineTo(-r * .7, -r * .3); ctx.lineTo(-r * .32, 0); ctx.lineTo(0, -r * .55); ctx.lineTo(r * .32, 0); ctx.lineTo(r * .7, -r * .3); ctx.lineTo(r * .6, r * .35);
      for (let i = 5; i >= -5; i -= 1) ctx.lineTo(i * r * .11, r * (i % 2 ? .58 : .4)); ctx.closePath(); ctx.stroke();
      break;
    case 'BROTHERHOOD': // An eye in a triangle.
      ring(ctx, r);
      ctx.beginPath(); for (let i = 0; i < 3; i += 1) ctx.lineTo(Math.sin(i * Math.PI * 2 / 3) * r * .97, -Math.cos(i * Math.PI * 2 / 3) * r * .97); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * .42, r * .06); ctx.quadraticCurveTo(0, -r * .34, r * .42, r * .06); ctx.quadraticCurveTo(0, r * .46, -r * .42, r * .06); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, r * .06, r * .12, 0, Math.PI * 2); ctx.fill();
      break;
    case 'NYARLATHOTEP': // Three masks' worth of claws raking one way.
      ring(ctx, r);
      for (let i = 0; i < 3; i += 1) { ctx.save(); ctx.rotate(i * Math.PI * 2 / 3); ctx.beginPath(); ctx.moveTo(0, -r * .12); ctx.quadraticCurveTo(r * .52, -r * .3, r * .34, -r * .92); ctx.quadraticCurveTo(r * .82, -r * .3, r * .3, r * .1); ctx.closePath(); ctx.fill(); ctx.restore(); }
      break;
    case 'TEST': ring(ctx, r); ring(ctx, r * .5); ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke(); break;
    default: ring(ctx, r); for (let arm = 0; arm < 3; arm += 1) spiral(ctx, arm * Math.PI * 2 / 3, r, 1.15);
  }
}
