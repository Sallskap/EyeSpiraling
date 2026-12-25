/** Every button, label and popup, described as data and painted on the same pixel canvas as the board. */
import { box, say, sprite } from './pixel';

export const VW = 400, VH = 256;
export const BOARD = { x: 73, y: 16 };

export interface Item {
  x: number; y: number; w: number; h: number;
  /** Visible lines; the first doubles as the accessible name unless `label` is set. */
  lines: string[]; label?: string; icon?: string; on?: boolean; dim?: boolean;
  onPress?: () => void; onDown?: () => void; onUp?: () => void;
  hint?: string; /** Free drawing, inside the item's box. */ draw?: (ctx: CanvasRenderingContext2D, item: Item) => void; tint?: string; color?: string; /** Pale plate behind dark icon art. */ chip?: boolean;
  /** A text box the page lays over this item. */ field?: { value: string; set: (v: string) => void }; /** Crossed out. */ strike?: boolean; /** Colour every line, not just the first. */ wash?: boolean;
  kind?: 'button' | 'box' | 'text' | 'panel'; size?: number; /** Distance between lines. */ leading?: number; align?: 'left' | 'center';
}

export function paint(ctx: CanvasRenderingContext2D, items: readonly Item[], images: Map<string, HTMLImageElement>, hover: number): void {
  items.forEach((item, index) => {
    const kind = item.kind ?? (item.onPress || item.onDown ? 'button' : 'text');
    if (kind !== 'text') {
      const fill = kind === 'panel' ? '#0b0f16f2' : item.on ? item.tint ? '#ffffff' : '#31404f' : index === hover && kind === 'button' ? item.tint ? '#f2f6fa' : '#3a4a5c' : item.tint ?? '#121820';
      box(ctx, item.x, item.y, item.w, item.h, fill, item.on || index === hover && kind === 'button' ? '#eed29b' : '#927346');
    }
    const size = item.size ?? 7, left = item.align === 'left';
    const image = item.icon ? images.get(item.icon) : undefined;
    const iconSize = Math.min(item.h - 4, 11);
    if (item.chip) { ctx.fillStyle = '#d8dfe8'; ctx.fillRect(item.x + 1, item.y + 1, iconSize + 2, item.h - 2); }
    // Dimmed art goes dark, which is how a lost Heart reads.
    ctx.globalAlpha = item.dim && !item.lines[0] ? .16 : 1;
    if (image?.complete) sprite(ctx, item.icon!, image, item.x + (!item.lines[0] && !item.chip && !item.draw ? (item.w - iconSize) / 2 : 2) + iconSize / 2, item.y + item.h / 2, iconSize);
    ctx.globalAlpha = 1;
    const pad = image ? iconSize + 3 : 0;
    const ink = item.dim ? '#7d776a' : '#f5e8ca';
    const x = left ? item.x + 3 + pad : item.x + pad + (item.w - pad) / 2;
    const step = item.leading ?? size + 1;
    item.draw?.(ctx, item);
    item.lines.forEach((line, i) => { say(ctx, line, x, item.y + item.h / 2 + (i - (item.lines.length - 1) / 2) * step + .5, size, (i === 0 || item.strike || item.wash) && item.color ? item.color : ink, left ? 'left' : 'center', item.w - pad - 4); });
    if (item.strike) { ctx.strokeStyle = item.color ?? ink; ctx.lineWidth = .7; ctx.font = `bold ${size}px monospace`; ctx.beginPath(); ctx.moveTo(item.x + 3, item.y + item.h / 2); ctx.lineTo(item.x + 3 + Math.min(item.w - 6, ctx.measureText(item.lines[0]).width), item.y + item.h / 2); ctx.stroke(); }
  });
}

/** Break a sentence into lines of at most `n` characters. */
export function wrap(value: string, n: number): string[] {
  const lines = [''];
  for (const word of value.split(' ')) {
    if (lines.at(-1) && lines.at(-1)!.length + word.length + 1 > n) lines.push(word);
    else lines[lines.length - 1] += (lines.at(-1) ? ' ' : '') + word;
  }
  return lines;
}
