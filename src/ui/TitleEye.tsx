import { useEffect, useRef } from 'preact/hooks';

const ARMS = 5;

/** The title art: a watching eye whose iris winds inward forever. */
export function TitleEye({ strength }: { strength: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strengthRef = useRef(strength);
  strengthRef.current = strength;
  useEffect(() => {
    const canvas = canvasRef.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const look = { x: 0, y: 0, toX: 0, toY: 0 };
    let frame = 0, w = 0, h = 0;
    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const follow = (event: PointerEvent) => { look.toX = event.clientX / w * 2 - 1; look.toY = event.clientY / h * 2 - 1; };
    /** A lid is one curve; `open` 1 is wide, 0 is shut. */
    const eyePath = (cx: number, cy: number, rx: number, ry: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - rx, cy);
      ctx.bezierCurveTo(cx - rx * .55, cy - ry * 1.15, cx + rx * .5, cy - ry * 1.3, cx + rx, cy);
      ctx.bezierCurveTo(cx + rx * .5, cy + ry * 1.05, cx - rx * .5, cy + ry * 1.2, cx - rx, cy);
      ctx.closePath();
    };
    const draw = (now: number) => {
      const t = still ? 4 : now / 1000;
      look.x += (look.toX - look.x) * .05; look.y += (look.toY - look.y) * .05;
      ctx.fillStyle = '#050308'; ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h * .29, rx = Math.min(w * .44, h * .5), full = rx * .52;
      const blink = still ? 1 : Math.min(1, Math.abs(((t + 1.2) % 7.4) - .16) / .16);
      const ry = full * (.06 + .94 * blink) * (.55 + .45 * strengthRef.current);
      ctx.globalAlpha = strengthRef.current;

      const glow = ctx.createRadialGradient(cx, cy, rx * .1, cx, cy, rx * 1.75);
      glow.addColorStop(0, '#6d28a955'); glow.addColorStop(.5, '#3b105a33'); glow.addColorStop(1, '#05030800');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
      // Creases around the eye, like ripples of the same shape.
      for (let ring = 5; ring >= 1; ring -= 1) {
        eyePath(cx, cy, rx * (1 + ring * .11 + Math.sin(t * .6 + ring) * .006), full * (1 + ring * .27));
        ctx.strokeStyle = `rgba(192,132,252,${.2 - ring * .032})`; ctx.lineWidth = 1.5; ctx.stroke();
      }

      ctx.save();
      eyePath(cx, cy, rx, ry); ctx.clip();
      const white = ctx.createRadialGradient(cx, cy, rx * .2, cx, cy, rx);
      white.addColorStop(0, '#f5ecff'); white.addColorStop(.55, '#cdb6e0'); white.addColorStop(1, '#4a2a5e');
      ctx.fillStyle = white; ctx.fillRect(cx - rx, cy - full * 1.4, rx * 2, full * 2.8);
      ctx.strokeStyle = '#a21c5a55'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      for (const side of [-1, 1]) for (let vein = 0; vein < 6; vein += 1) {
        const y = cy + (vein - 2.5) * full * .17;
        ctx.beginPath(); ctx.moveTo(cx + side * rx * .98, cy + (vein - 2.5) * full * .05);
        ctx.quadraticCurveTo(cx + side * rx * .8, y - full * .05, cx + side * rx * (.62 + (vein * 7 % 5) * .03), y + Math.sin(vein * 9) * full * .07); ctx.stroke();
      }

      const ix = cx + look.x * rx * .16, iy = cy + look.y * full * .14, r = full * .84;
      const iris = ctx.createRadialGradient(ix, iy, r * .1, ix, iy, r);
      iris.addColorStop(0, '#12041c'); iris.addColorStop(.5, '#6b21a8'); iris.addColorStop(.85, '#a21caf'); iris.addColorStop(1, '#1b0628');
      ctx.fillStyle = iris; ctx.beginPath(); ctx.arc(ix, iy, r, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.clip();
      // Arms get thinner as they wind into the pupil.
      for (let arm = 0; arm < ARMS; arm += 1) {
        const from = arm / ARMS * Math.PI * 2 - t * .5;
        ctx.beginPath();
        for (let step = 0; step <= 70; step += 1) {
          const k = step / 70, a = from + k * 4.6, d = r * (.97 * (1 - k) ** 1.15 + .1), half = .3 * (1 - k * .55);
          const x = ix + Math.cos(a - half) * d, y = iy + Math.sin(a - half) * d;
          if (step) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        for (let step = 70; step >= 0; step -= 1) {
          const k = step / 70, a = from + k * 4.6, d = r * (.97 * (1 - k) ** 1.15 + .1), half = .3 * (1 - k * .55);
          ctx.lineTo(ix + Math.cos(a + half) * d, iy + Math.sin(a + half) * d);
        }
        ctx.closePath(); ctx.fillStyle = arm % 2 ? '#f0abfccc' : '#e879f9b3'; ctx.fill();
      }
      ctx.restore();
      const pupil = r * (.26 + Math.sin(t * 1.1) * .025);
      ctx.fillStyle = '#050008'; ctx.shadowColor = '#050008'; ctx.shadowBlur = 24;
      ctx.beginPath(); ctx.arc(ix, iy, pupil, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.lineWidth = r * .06; ctx.strokeStyle = '#1b0628'; ctx.beginPath(); ctx.arc(ix, iy, r, 0, Math.PI * 2); ctx.stroke();
      // The upper lid throws a shadow on the ball.
      const lid = ctx.createLinearGradient(0, cy - ry * 1.05, 0, cy + ry * .3);
      lid.addColorStop(0, '#080210e6'); lid.addColorStop(1, '#08021000');
      ctx.fillStyle = lid; ctx.fillRect(cx - rx, cy - full * 1.4, rx * 2, full * 2.8);
      ctx.fillStyle = '#ffffffe6'; ctx.beginPath(); ctx.ellipse(ix - r * .34, iy - r * .32, r * .15, r * .1, -.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      eyePath(cx, cy, rx, ry); ctx.lineWidth = 5; ctx.strokeStyle = '#1a0726'; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#d8b4fe'; ctx.shadowColor = '#c084fc'; ctx.shadowBlur = 18; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      const edge = ctx.createRadialGradient(cx, h * .45, Math.min(w, h) * .35, cx, h * .5, Math.max(w, h) * .72);
      edge.addColorStop(0, '#05030800'); edge.addColorStop(1, '#050308f2');
      ctx.fillStyle = edge; ctx.fillRect(0, 0, w, h);
      frame = requestAnimationFrame(draw);
    };
    resize(); frame = requestAnimationFrame(draw);
    window.addEventListener('resize', resize); window.addEventListener('pointermove', follow);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', resize); window.removeEventListener('pointermove', follow); };
  }, []);
  return <canvas ref={canvasRef} class="title-eye" aria-hidden="true" />;
}
