import type { FieldEntity } from '../core/RoundEngine';
import type { BossView } from '../mechanics/BossRules';

const TAU = Math.PI * 2;
const ring = (context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, width: number, glow = 10) => {
  context.save(); context.strokeStyle = color; context.shadowColor = color; context.shadowBlur = glow; context.lineWidth = width;
  context.beginPath(); context.arc(x, y, radius, 0, TAU); context.stroke(); context.restore();
};
const arrow = (context: CanvasRenderingContext2D, x: number, y: number, tx: number, ty: number, color: string, alpha: number, size: number) => {
  context.save(); context.globalAlpha = alpha; context.fillStyle = color; context.strokeStyle = '#111015'; context.lineWidth = 2;
  context.translate(x, y); context.rotate(Math.atan2(ty - y, tx - x));
  context.beginPath(); context.moveTo(size, 0); context.lineTo(0, -size * .7); context.lineTo(0, -size * .28); context.lineTo(-size, -size * .28); context.lineTo(-size, size * .28); context.lineTo(0, size * .28); context.lineTo(0, size * .7); context.closePath();
  context.fill(); context.stroke(); context.restore();
};

/** Marks a boss rule has put on one emoji. Colour never works alone: each mark also has its own shape. */
export function drawBossEntity(context: CanvasRenderingContext2D, entity: FieldEntity, size: number): void {
  const fx = entity.fx;
  if (!fx) return;
  const { x, y } = entity;
  if (fx.inverted) {
    context.save(); context.globalCompositeOperation = 'difference'; context.fillStyle = '#fff';
    context.beginPath(); context.arc(x, y, size * .62, 0, TAU); context.fill(); context.restore();
  }
  if (fx.burning) { context.save(); context.fillStyle = 'rgba(239, 68, 68, .55)'; context.beginPath(); context.arc(x, y, size * .7, 0, TAU); context.fill(); context.restore(); }
  if (fx.aura) {
    ring(context, x, y, size * .7, fx.aura === 'gold' ? '#fbbf24' : '#a3e635', 3, 18);
    if (fx.aura === 'sick') { context.save(); context.setLineDash([4, 5]); ring(context, x, y, size * .84, '#7e22ce', 3, 8); context.restore(); }
  }
  if (fx.ambush) {
    ring(context, x, y, size * .66, '#22c55e', 3);
    if (fx.ambush === 'trap') arrow(context, x, y - size * .95, x, y, '#fbbf24', 1, 10);
  }
  for (let layer = 1; layer < fx.layers; layer += 1) ring(context, x, y, size * (.72 + layer * .1), 'rgba(165, 243, 252, .84)', 2, 0);
}

export function drawBossField(context: CanvasRenderingContext2D, view: BossView, width: number, height: number, drawCoral: (line: { x1: number; y1: number; x2: number; y2: number }) => void): void {
  if (view.kelp > 0) {
    const lane = Math.min(width, height) * .2;
    context.save(); context.globalAlpha = view.kelp; context.fillStyle = 'rgba(4, 30, 24, .9)';
    context.fillRect(0, 0, width, lane); context.fillRect(0, height - lane, width, lane); context.fillRect(0, lane, lane, height - lane * 2); context.fillRect(width - lane, lane, lane, height - lane * 2);
    context.restore();
  }
  for (const line of view.coral) {
    context.save(); context.globalAlpha = line.telegraphing ? .3 : 1; context.strokeStyle = 'rgba(244, 114, 182, .8)'; context.lineWidth = 4;
    const end = line.squid && line.telegraphing ? line.y1 + (line.y2 - line.y1) * line.fall : line.y2;
    context.beginPath(); context.moveTo(line.x1, line.y1); context.lineTo(line.x2, end); context.stroke();
    if (!line.telegraphing) drawCoral(line);
    if (line.squid && line.telegraphing) { context.globalAlpha = 1; context.font = '28px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText('🦑', line.x1, end); }
    context.restore();
  }
  if (view.sector) {
    const left = view.sector.index % 2 ? width / 2 : 0, top = view.sector.index >= 2 ? height / 2 : 0;
    const x1 = left + width * .1, x2 = left + width * .4, y = top + height * .25;
    context.save(); context.fillStyle = 'rgba(8, 7, 12, .72)'; context.fillRect(left, top, width / 2, height / 2);
    context.strokeStyle = 'rgba(192, 132, 252, .65)'; context.lineWidth = 10; context.lineCap = 'round';
    context.beginPath(); context.moveTo(x1, y); context.lineTo(x2, y); context.stroke();
    const handle = x1 + (x2 - x1) * view.sector.progress;
    context.fillStyle = '#7e22ce'; context.strokeStyle = '#86efac'; context.lineWidth = 3;
    context.beginPath(); context.arc(handle, y, 20, 0, TAU); context.fill(); context.stroke();
    context.fillStyle = '#fff'; context.font = 'bold 22px ui-monospace, monospace'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText('→', handle, y);
    context.font = 'bold 11px ui-monospace, monospace'; context.fillStyle = '#f5d0fe'; context.fillText('LOCKED · SWIPE TO OPEN', left + width / 4, y + 40);
    context.restore();
  }
  if (view.sun) {
    const reach = Math.hypot(width, height) / 2, dx = Math.cos(view.sun.angle) * reach, dy = Math.sin(view.sun.angle) * reach, x = width / 2, y = height / 2;
    context.save(); context.globalAlpha = view.sun.telegraphing ? .3 : 1; context.strokeStyle = 'rgba(248, 40, 58, .95)'; context.shadowColor = '#ff263b'; context.shadowBlur = 14; context.lineWidth = 5;
    context.beginPath(); context.moveTo(x - dx, y - dy); context.lineTo(x + dx, y + dy); context.stroke();
    context.fillStyle = '#ff263b'; context.beginPath(); context.arc(x, y, 12, 0, TAU); context.fill(); context.restore();
  }
  if (view.trace) {
    context.save(); context.globalAlpha = view.trace.telegraphing ? .35 : 1; context.strokeStyle = '#4ade80'; context.shadowColor = '#4ade80'; context.shadowBlur = 12; context.lineWidth = view.trace.telegraphing ? 3 : 8;
    context.beginPath();
    if (view.trace.axis === 'H') { context.moveTo(0, height / 2); context.lineTo(width, height / 2); } else { context.moveTo(width / 2, 0); context.lineTo(width / 2, height); }
    context.stroke(); context.restore();
  }
  if (view.blast !== null) ring(context, width / 2, height / 2, 20 + Math.sin(Math.min(1, view.blast * 2) * Math.PI / 2) * Math.min(width, height) * .5, `rgba(125, 211, 252, ${.8 * (1 - view.blast)})`, 6);
  if (view.harpoon !== null) {
    // A chequered finish-line flag flies across, twice as wide as the Pride one.
    const cell = 12, x = -96 + (width + 192) * view.harpoon, y = height / 2;
    context.save();
    for (let column = 0; column < 8; column += 1) for (let row = 0; row < 5; row += 1) { context.fillStyle = (column + row) % 2 ? '#111015' : '#fafafa'; context.fillRect(x + column * cell - 48, y + row * cell - 30, cell, cell); }
    context.strokeStyle = '#a1a1aa'; context.lineWidth = 4; context.beginPath(); context.moveTo(x + 48, y - 40); context.lineTo(x + 48, y + 60); context.stroke();
    context.restore();
  }
  for (const item of view.arrows) {
    if (item.kind === 'tether') {
      context.save(); context.globalAlpha = .4; context.strokeStyle = '#fbbf24'; context.setLineDash([5, 6]); context.lineWidth = 2; context.beginPath(); context.moveTo(item.x, item.y); context.lineTo(item.tx, item.ty); context.stroke(); context.restore();
      arrow(context, item.x, item.y, item.tx, item.ty, '#fbbf24', .85, 18);
    } else arrow(context, item.x, item.y, item.tx, item.ty, item.kind === 'pick' ? '#fb7185' : '#fbbf24', item.kind === 'pick' ? 1 : .25, 15);
  }
}
