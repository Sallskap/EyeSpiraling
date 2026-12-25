/** The pixel art look. Everything lands on one low-resolution grid: shapes have hard edges, emoji are baked into
 *  small sprites, lettering is a bitmap font, and the finished frame is held to one palette. See-through areas
 *  become dither patterns. The older looks stay available in Settings. */
export type Look = 'pixel' | 'mosaic' | 'smooth';
export const look: { mode: Look } = { mode: 'pixel' };
const on = () => look.mode === 'pixel';

/** How many real screen pixels make one art pixel. */
export function pixelSize(screenWidth: number): number {
  return look.mode === 'smooth' ? 1 : look.mode === 'mosaic' ? 2 : Math.max(1, Math.floor(screenWidth / 600));
}

/* ------------------------------------------------------------- Lettering */
/** One glyph per code from 32 to 126, as columns of bits with the top row first. */
const BODY = '000000 5f 030003 147f147f14 242a7f2a12 2313086462 3649562050 03 1c2241 41221c 2a1c7f1c2a 08083e0808 8060 08080808 6060 2010080402 3e4141413e 427f40 6251494946 2241494936 1814127f10 2745454539 3c4a494930 0171090503 3649494936 064949291e 36 8056 08142241 14141414 41221408 0201590906 3e415d551e 7e1111117e 7f49494936 3e41414122 7f4141221c 7f49494941 7f09090901 3e4149497a 7f0808087f 417f41 2040413f01 7f08142241 7f40404040 7f020c027f 7f0408107f 3e4141413e 7f09090906 3e4151215e 7f09192946 2649494932 01017f0101 3f4040403f 1f2040201f 3f4038403f 6314081463 0304780403 6151494543 7f4141 0204081020 41417f 0402010204 4040404040 0102 2054545478 7f48444438 3844444428 384444487f 3854545418 087e0902 18a4a4a47c 7f08040478 7d 80847d 7f102844 3f40 7c04780478 7c08040478 3844444438 fc24242418 18242428fc 7c080404 48545424 043f4424 3c4040207c 1c2040201c 3c4030403c 4428102844 1ca0a0a07c 4464544c44 083641 77 413608 0804080408'.split(' ');
/** Tiny5, copyright The Tiny5 Project Authors (github.com/Gissio/font_tiny5), SIL Open Font License 1.1, drawn at its native size. */
const TINY = '0000 2e 060006 143e143e14 286e14 24100824 142a1420 06 1c22 221c 140e14 081c08 60 080808 20 3806 1c221c 043e 322a24 222a14 18143e 2e2a12 1c2a12 023a06 142a14 242a1c 24 64 081422 141414 221408 022a04 1c222a0c 3c0a0a3c 3e2a2a14 1c222214 3e22221c 3e2a2a22 3e0a0a02 1c222a3a 3e08083e 3e 10201e 3e081422 3e202020 3e0408043e 3e04083e 1c22221c 3e0a0a04 1c22225c 3e0a0a34 242a2a12 023e02 1e20201e 020c300c02 0e300e300e 2214081422 0204380402 322a2622 3e22 0638 223e 040204 202020 0102 18243c 3e2418 182424 18243e 182c28 3c0a 58643c 3e0438 3d 403d 3e0834 3e 3c043c0438 3c0438 182418 7c2418 18247c 3c04 282c14 1e24 1c203c 0c300c 0c300c300c 340834 5c201c 342c24 083622 3e 223608 10081008'.split(' ');
const EXTRA: Record<string, string> = { '°': '060906', '●': '1c3e3e3e1c', '○': '1c2222221c', '×': '22140814', '…': '400040', '–': '08080808', '’': '03', '“': '0300', '”': '0003' };
/** Letters with too little room inside to simply thicken. */
const HEAVY: Record<string, string> = { M: '7f7f060c067f7f', W: '3f7f6038607f3f', m: '7c7c047c78047c78', w: '3c7c6038607c3c' };
const columns = (hex: string) => hex.match(/../g)!.map(h => parseInt(h, 16));
const glyph = (font: readonly string[], ch: string): number[] => {
  const special = EXTRA[ch];
  if (special) return columns(special);
  const code = ch.normalize('NFD').charCodeAt(0);
  return columns(font[code >= 32 && code < 127 ? code - 32 : 31]);
};
interface Face { font: readonly string[]; scale: number; bold: boolean }
const shape = (f: Face, ch: string): { cols: number[]; thick: boolean } => { const heavy = f.bold ? HEAVY[ch] : undefined; return { cols: heavy ? columns(heavy) : glyph(f.font, ch), thick: f.bold && !heavy }; };
const measure = (f: Face, value: string) => [...value].reduce((n, ch) => { const s = shape(f, ch); return n + s.cols.length + 1 + (s.thick ? 1 : 0); }, -1) * f.scale;
const words = new Map<string, HTMLCanvasElement>();
function lettering(f: Face, value: string, color: string): HTMLCanvasElement {
  const key = `${f.font === TINY ? 't' : 'b'}${f.scale}${f.bold ? 'x' : ''}${color}|${value}`, had = words.get(key);
  if (had) return had;
  if (words.size > 900) words.clear();
  const art = document.createElement('canvas'), k = f.scale;
  art.width = Math.max(1, measure(f, value) + (f.bold ? k : 0)); art.height = 8 * k;
  const ink = art.getContext('2d')!;
  ink.fillStyle = color;
  let x = 0;
  for (const ch of value) {
    const { cols, thick } = shape(f, ch);
    cols.forEach((bits, i) => { for (let y = 0; y < 8; y++) if (bits >> y & 1) ink.fillRect((x + i) * k, y * k, k * (thick ? 2 : 1), k); });
    x += cols.length + 1 + (thick ? 1 : 0);
  }
  words.set(key, art);
  return art;
}
/** Write one line, centred on y. It drops to the small letters when the space is tight. */
export function say(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, align: 'left' | 'center' | 'right' = 'center', room = Infinity): void {
  if (!value) return;
  if (!on()) { ctx.fillStyle = color; ctx.font = `bold ${size}px monospace`; ctx.textAlign = align; ctx.textBaseline = 'middle'; if (room < Infinity) ctx.fillText(value, x, y, room); else ctx.fillText(value, x, y); return; }
  const m = ctx.getTransform(), unit = Math.max(1, Math.round(m.a / 1.75)), wide = room * m.a;
  const faces: Face[] = size >= 9.5 ? [{ font: BODY, scale: 2 * unit, bold: false }, { font: BODY, scale: unit, bold: true }] : size >= 7.8 ? [{ font: BODY, scale: unit, bold: true }] : [];
  if (size >= 5.4) faces.push({ font: BODY, scale: unit, bold: false });
  faces.push({ font: TINY, scale: unit, bold: false });
  const face = faces.find(f => measure(f, value) <= wide) ?? faces.at(-1)!, art = lettering(face, value, color);
  const w = Math.min(art.width, Math.max(1, Math.floor(wide))), px = m.a * x + m.e, py = m.d * y + m.f;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, Math.round(align === 'left' ? px : align === 'right' ? px - w : px - w / 2), Math.round(py - 3.5 * face.scale), w, art.height);
  ctx.restore();
}

/* ---------------------------------------------------------------- Shapes */
/** A thick line with round ends, or a disc when both ends meet. One solid run per row, so it never blurs. */
function capsule(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, r: number): void {
  const m = ctx.getTransform(), ax = m.a * x1 + m.e, ay = m.d * y1 + m.f, bx = m.a * x2 + m.e, by = m.d * y2 + m.f, R = Math.max(.5, r * m.a);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
  for (let row = Math.floor(Math.min(ay, by) - R); row <= Math.ceil(Math.max(ay, by) + R); row++) {
    const y = row + .5;
    let lo = Infinity, hi = -Infinity;
    for (const [cx, cy] of [[ax, ay], [bx, by]]) { const h = R * R - (y - cy) ** 2; if (h > 0) { const s = Math.sqrt(h); lo = Math.min(lo, cx - s); hi = Math.max(hi, cx + s); } }
    if (len > .01) {
      // The straight part: the four corners make a box, cut by this row.
      const nx = -dy / len * R, ny = dx / len * R, c = [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]];
      for (let i = 0; i < 4; i++) { const [px, py] = c[i], [qx, qy] = c[(i + 1) % 4]; if ((py - y) * (qy - y) <= 0 && py !== qy) { const x = px + (qx - px) * (y - py) / (qy - py); lo = Math.min(lo, x); hi = Math.max(hi, x); } }
    }
    const from = Math.round(lo), to = Math.round(hi);
    if (to > from) ctx.fillRect(from, row, to - from, 1);
  }
  ctx.restore();
}
export function pixelDisc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  if (on()) { if (r > 0) capsule(ctx, x, y, x, y, r); return; }
  ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2); ctx.fill();
}
export function pixelLine(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width: number): void {
  if (!on()) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); return; }
  ctx.fillStyle = color;
  const dash = ctx.getLineDash(), len = Math.hypot(x2 - x1, y2 - y1), cut = dash.reduce((n, d) => n + d, 0);
  if (!cut || !len) { capsule(ctx, x1, y1, x2, y2, width / 2); return; }
  for (let at = 0; at < len; at += cut) { const a = at / len, b = Math.min(1, (at + Math.max(.6, dash[0])) / len); capsule(ctx, x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b, width / 2); }
}
export function pixelRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, width = 1, from = 0, to = Math.PI * 2): void {
  if (!on()) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), from, to); ctx.stroke(); return; }
  if (r <= 0) return;
  ctx.fillStyle = color;
  const dash = ctx.getLineDash().reduce((n, d) => n + d, 0);
  if (to - from < Math.PI * 2 - .01 || dash) {
    const turn = to < from ? to + Math.PI * 2 : to, step = dash ? dash / r : Math.min(.35, 3 / r);
    for (let a = from; a < turn - 1e-6; a += step) { const b = Math.min(turn, a + step * (dash ? .45 : 1)); capsule(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(b) * r, y + Math.sin(b) * r, width / 2); }
    return;
  }
  const m = ctx.getTransform(), cx = m.a * x + m.e, cy = m.d * y + m.f, thick = Math.max(1, width * m.a), out = r * m.a + thick / 2, inner = Math.max(0, out - thick);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let row = Math.floor(cy - out); row <= Math.ceil(cy + out); row++) {
    const h = out * out - (row + .5 - cy) ** 2;
    if (h <= 0) continue;
    const s = Math.sqrt(h), q = inner * inner - (row + .5 - cy) ** 2, lo = Math.round(cx - s), hi = Math.round(cx + s);
    if (q <= 0) { ctx.fillRect(lo, row, hi - lo, 1); continue; }
    const g = Math.sqrt(q), a = Math.round(cx - g), b = Math.round(cx + g);
    ctx.fillRect(lo, row, Math.max(1, a - lo), 1); ctx.fillRect(b, row, Math.max(1, hi - b), 1);
  }
  ctx.restore();
}

/* --------------------------------------------------------------- Palette */
/** Sixty-odd colours, picked from the ones the game already speaks in. */
const PALETTE = ('0a0e15 1a212c 2c3848 435264 5c6b7e 7d8a9b a3aebb cbd4de f4f1e6 f5e8ca d9c49a c49a62 927346 6b5236 46341f 2a1d12 '
  + '3a1216 6e1c22 a32d32 d64545 ff6b5e ff9d8a ffd0c2 7a3414 b85a1e e8862e ffb04a ffd84a ffe08a fff3bd '
  + '17331f 2a5c35 3f8f4a 7ee07e bdf0a8 4d5a1f 8aa83a c5dc52 0f3b40 1f6d6b 36a593 7ee0c8 c8f5e8 '
  + '12284a 244f8f 3a7bd5 4fa3ff 7ee0ff cfeeff 221846 40307c 6b4bb0 8f6be0 b07bff b9a8ff e0d2ff 4a1a45 8a2f72 c04a8a f472b6 ffc0dc 000000 ffffff eed29b 8fb4cc c98f8f dba9a9 bcd2e2 8a5a66 56677a '
  // Felt for each kind of table, and the darker edge under its rails.
  + '14222d 1f1833 11282c 2c151b 1f2618 0d161e 140f22 0a1a1d 1c0c11 13180e')
  .split(' ').map(h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16)] as const);
/** The eye forgives blue and punishes green. */
const far = (r: number, g: number, b: number, p: readonly number[]) => 2 * (r - p[0]) ** 2 + 4 * (g - p[1]) ** 2 + 3 * (b - p[2]) ** 2;
const nearest = (r: number, g: number, b: number) => { let best = 0, least = Infinity; PALETTE.forEach((p, i) => { const d = far(r, g, b, p); if (d < least) { least = d; best = i; } }); return best; };
const packed = PALETTE.map(([r, g, b]) => (255 << 24 | b << 16 | g << 8 | r) >>> 0);
/** Six bits a channel. Each entry holds a main colour, a second one, and how much of it to mix in. Filled as colours turn up. */
const recipe = new Int32Array(1 << 18).fill(-1);
function mix(at: number): number {
  const r = (at & 63) * 4 + 2, g = (at >> 6 & 63) * 4 + 2, b = (at >> 12 & 63) * 4 + 2, i = nearest(r, g, b), a = PALETTE[i];
  let second = i, share = 0;
  // Close enough stays flat. Colours that fall between two inks become a pattern of both.
  if (far(r, g, b, a) > 2200) {
    const j = nearest(clamp(2 * r - a[0]), clamp(2 * g - a[1]), clamp(2 * b - a[2])), z = PALETTE[j];
    const d = [z[0] - a[0], z[1] - a[1], z[2] - a[2]], n = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    if (j !== i && n) { second = j; share = Math.round(8 * Math.max(0, Math.min(.5, ((r - a[0]) * d[0] + (g - a[1]) * d[1] + (b - a[2]) * d[2]) / n))) * 2; }
  }
  return recipe[at] = i | second << 8 | share << 16;
}
const clamp = (v: number) => Math.max(0, Math.min(255, v));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Hold the finished frame to the palette. */
export function crush(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  if (!on()) return;
  const frame = ctx.getImageData(0, 0, w, h), data = new Uint32Array(frame.data.buffer);
  let last = -1, main = 0, other = 0, share = 0;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const c = data[i], at = c >> 2 & 63 | (c >> 10 & 63) << 6 | (c >> 18 & 63) << 12;
    if (at !== last) { last = at; const m = recipe[at] < 0 ? mix(at) : recipe[at]; main = packed[m & 255]; other = packed[m >> 8 & 255]; share = m >> 16; }
    data[i] = BAYER[(y & 3) << 2 | x & 3] < share ? other : main;
  }
  ctx.putImageData(frame, 0, 0);
}

/* --------------------------------------------------------------- Sprites */
const sprites = new Map<string, HTMLCanvasElement>();
/** Bake an emoji down to n by n pixels: average each cell, keep it or drop it, and match it to the palette. */
function bake(code: string, image: HTMLImageElement, n: number): HTMLCanvasElement {
  const key = `${code}@${n}`, had = sprites.get(key);
  if (had) return had;
  const k = 6, big = document.createElement('canvas');
  big.width = big.height = n * k;
  const wide = big.getContext('2d', { willReadFrequently: true })!;
  // OpenMoji keeps a margin around its art; trim it so small sprites use every pixel.
  const trim = .09; wide.drawImage(image, -n * k * trim, -n * k * trim, n * k * (1 + 2 * trim), n * k * (1 + 2 * trim));
  const from = wide.getImageData(0, 0, n * k, n * k).data, art = document.createElement('canvas');
  art.width = art.height = n;
  const ink = art.getContext('2d')!, out = ink.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) { const i = ((y * k + v) * n * k + x * k + u) * 4, w = from[i + 3]; r += from[i] * w; g += from[i + 1] * w; b += from[i + 2] * w; a += w; }
    if (a < 255 * k * k * .42) continue;
    const p = PALETTE[nearest(r / a, g / a, b / a)], i = (y * n + x) * 4;
    out.data[i] = p[0]; out.data[i + 1] = p[1]; out.data[i + 2] = p[2]; out.data[i + 3] = 255;
  }
  ink.putImageData(out, 0, 0);
  sprites.set(key, art);
  return art;
}
/** Draw an emoji centred on a spot. */
export function sprite(ctx: CanvasRenderingContext2D, code: string, image: HTMLImageElement, x: number, y: number, size: number, turn = 0): void {
  if (!on()) { ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate(turn); ctx.drawImage(image, -size / 2, -size / 2, size, size); ctx.restore(); return; }
  const m = ctx.getTransform(), n = Math.max(5, Math.round(size * m.a)), art = bake(code, image, n);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  const px = m.a * x + m.e, py = m.d * y + m.f;
  // Spin in 16 steps, like a sheet of drawn frames.
  if (turn) { ctx.translate(Math.round(px), Math.round(py)); ctx.rotate(Math.round(turn / (Math.PI / 8)) * Math.PI / 8); ctx.drawImage(art, -n / 2, -n / 2); }
  else ctx.drawImage(art, Math.round(px - n / 2), Math.round(py - n / 2));
  ctx.restore();
}
/** A box on whole pixels. */
export function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, edge: string): void {
  if (!on()) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1); return; }
  const m = ctx.getTransform(), l = Math.round(m.a * x + m.e), t = Math.round(m.d * y + m.f), r = Math.round(m.a * (x + w) + m.e), b = Math.round(m.d * (y + h) + m.f), k = Math.max(1, Math.round(m.a / 1.75));
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Nipped corners and a lit top edge.
  ctx.fillStyle = edge; ctx.fillRect(l + k, t, r - l - 2 * k, b - t); ctx.fillRect(l, t + k, r - l, b - t - 2 * k);
  ctx.fillStyle = '#0a0e15'; ctx.fillRect(l + k, t + k, r - l - 2 * k, b - t - 2 * k);
  ctx.fillStyle = fill; ctx.fillRect(l + k, t + k, r - l - 2 * k, b - t - 2 * k);
  ctx.restore();
}

/* ---------------------------------------------------------- Title screen */
/** One line of big letters with a hard drop shadow, for the page to scale up. */
export function banner(value: string, color: string, shadow: string): HTMLCanvasElement {
  const face: Face = { font: BODY, scale: 1, bold: true }, top = lettering(face, value, color), under = lettering(face, value, shadow), art = document.createElement('canvas');
  art.width = top.width + 1; art.height = 9;
  const ink = art.getContext('2d')!;
  ink.drawImage(under, 1, 1); ink.drawImage(top, 0, 0);
  return art;
}
/** Swap a loaded emoji image for its sprite. */
export function spriteImage(image: HTMLImageElement, code: string, n: number): void {
  if (!on() || image.dataset.baked) return;
  image.dataset.baked = '1'; image.src = bake(code, image, n).toDataURL();
}
