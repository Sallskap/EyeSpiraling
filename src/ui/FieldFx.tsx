import type { MutableRef } from 'preact/hooks';
import { useEffect, useRef } from 'preact/hooks';

export interface FieldFxHandle { play(x: number, y: number, effect: ClickEffect): void }
export interface ClickEffect { readonly kind: 'good' | 'bad' | 'plain' | /** Did not count: the click before it still had its grace. */ 'grace'; readonly text: string }
interface Score { readonly souls: number; readonly hearts: number; readonly corruption: number }

/** What a click did, read only from what changed. A click that changed nothing says nothing, so shields and decoys stay secret. */
export function clickEffect(before: Score, after: Score, grace = false): ClickEffect {
  if (grace) return { kind: 'grace', text: '' };
  if (after.hearts < before.hearts) return { kind: 'bad', text: `−${before.hearts - after.hearts} ♥` };
  if (after.corruption > before.corruption + .01) return { kind: 'bad', text: 'CORRUPTED' };
  if (after.souls > before.souls) return { kind: 'good', text: `+${after.souls - before.souls}` };
  if (after.hearts > before.hearts) return { kind: 'good', text: `+${after.hearts - before.hearts} ♥` };
  return { kind: 'plain', text: '' };
}

const COLORS = { good: '#a7f3d0', bad: '#fb7185', plain: '#ffffff', grace: '#ffb020' } as const;
const LIFE = { good: 620, bad: 720, plain: 240, grace: 380 } as const;

/** Rings, sparks and floating numbers over the field. Runs its own clock only while something is showing. */
export function FieldFx({ handle, hearts, live, flipped }: { handle: MutableRef<FieldFxHandle | null>; hearts: number; live: boolean; flipped: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flippedRef = useRef(flipped);
  flippedRef.current = flipped;
  useEffect(() => {
    const canvas = canvasRef.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let frame = 0;
    let bursts: { x: number; y: number; start: number; turn: number; effect: ClickEffect }[] = [];
    const draw = (now: number) => {
      const ratio = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, w, h);
      bursts = bursts.filter(burst => now - burst.start < LIFE[burst.effect.kind]);
      for (const { x, y, start, turn, effect } of bursts) {
        const k = Math.max(0, (now - start) / LIFE[effect.kind]), out = 1 - (1 - k) ** 3, grace = effect.kind === 'grace', plain = effect.kind === 'plain' || grace;
        ctx.save(); ctx.translate(x, y); ctx.lineCap = grace ? 'butt' : 'round'; if (grace) ctx.setLineDash([7, 5]);
        ctx.globalAlpha = (1 - k) * (grace ? .95 : plain ? .5 : 1);
        for (const [color, width] of [['#000000aa', 5], [COLORS[effect.kind], 2.5]] as const) {
          ctx.strokeStyle = color; ctx.lineWidth = width;
          ctx.beginPath(); ctx.arc(0, 0, grace ? 9 + out * 13 : plain ? 6 + out * 10 : 12 + out * 34, 0, Math.PI * 2); ctx.stroke();
          if (plain) continue;
          ctx.beginPath();
          if (effect.kind === 'bad') { const s = 13; ctx.moveTo(-s, -s); ctx.lineTo(s, s); ctx.moveTo(s, -s); ctx.lineTo(-s, s); }
          else for (let i = 0; i < 9; i += 1) { const a = turn + i * Math.PI * 2 / 9, near = 14 + out * 34, far = near + 12 * (1 - k); ctx.moveTo(Math.cos(a) * near, Math.sin(a) * near); ctx.lineTo(Math.cos(a) * far, Math.sin(a) * far); }
          ctx.stroke();
        }
        if (effect.text) {
          const lift = y < 70 ? 40 + out * 22 : -30 - out * 26;
          ctx.globalAlpha = Math.min(1, (1 - k) * 2); ctx.font = "700 20px 'Space Grotesk',sans-serif"; ctx.textAlign = 'center';
          ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = '#09090b'; ctx.strokeText(effect.text, 0, lift); ctx.fillStyle = COLORS[effect.kind]; ctx.fillText(effect.text, 0, lift);
        }
        ctx.restore();
      }
      frame = bursts.length ? requestAnimationFrame(draw) : 0;
    };
    handle.current = { play: (x, y, effect) => {
      const at = flippedRef.current ? { x: canvas.clientWidth - x, y: canvas.clientHeight - y } : { x, y };
      bursts.push({ ...at, start: performance.now(), turn: (x * 7 + y * 13) % 6, effect });
      if (!frame) frame = requestAnimationFrame(draw);
    } };
    return () => { cancelAnimationFrame(frame); handle.current = null; };
  }, []);
  // Any lost Heart, clicked or not, flashes the edge of the field.
  const hurtRef = useRef<HTMLDivElement>(null);
  const heartsRef = useRef(hearts);
  useEffect(() => {
    if (live && hearts < heartsRef.current) hurtRef.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 650, easing: 'ease-out' });
    heartsRef.current = hearts;
  }, [hearts, live]);
  return <><canvas ref={canvasRef} class="field-fx" aria-hidden="true" /><div ref={hurtRef} class="field-hurt" aria-hidden="true" /></>;
}
