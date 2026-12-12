import { useEffect, useRef } from 'preact/hooks';
import type { PinballWidget } from '../minigames/PinballWidget';

export function PinballTable({ model }: { model: PinballWidget }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext('2d');
      if (canvas && context) {
        const w = canvas.width; const h = canvas.height;
        context.clearRect(0, 0, w, h);
        context.fillStyle = '#07151b'; context.fillRect(0, 0, w, h);
        context.strokeStyle = '#38bdf8'; context.lineWidth = 3; context.lineJoin = 'round';
        context.beginPath(); context.moveTo(w*.2,h*.08); context.lineTo(w*.1,h*.2); context.lineTo(w*.1,h*.83); context.lineTo(w*.34,h*.91);
        context.moveTo(w*.8,h*.08); context.lineTo(w*.9,h*.2); context.lineTo(w*.9,h*.83); context.lineTo(w*.66,h*.91); context.stroke();
        context.strokeStyle = '#f97316'; context.lineWidth = 5;
        context.beginPath(); context.moveTo(w*.1,h*.59); context.lineTo(w*.3,h*.7); context.moveTo(w*.9,h*.59); context.lineTo(w*.7,h*.7); context.stroke();
        for (const [x,y,r] of [[.34,.25,.065],[.66,.27,.065],[.5,.43,.07],[.27,.52,.05]]) {
          context.beginPath(); context.arc(w*x,h*y,h*r,0,Math.PI*2); context.fillStyle='#a855f7'; context.fill(); context.strokeStyle='#e9d5ff'; context.lineWidth=2; context.stroke();
        }
        // Plunger lane
        context.strokeStyle='#64748b'; context.lineWidth=2; context.beginPath(); context.moveTo(w*.77,h*.15); context.lineTo(w*.77,h*.82); context.stroke();
        // Flippers rotate upward around their inner pivots while held.
        context.strokeStyle='#facc15'; context.lineWidth=8; context.lineCap='round';
        context.beginPath(); context.moveTo(w*.48,h*.8); context.lineTo(w*(model.leftFlipper ? .36 : .31),h*(model.leftFlipper ? .73 : .79)); context.moveTo(w*.52,h*.8); context.lineTo(w*(model.rightFlipper ? .64 : .69),h*(model.rightFlipper ? .73 : .79)); context.stroke();
        context.beginPath(); context.arc(w*model.ball.x,h*model.ball.y,h*model.ball.radius,0,Math.PI*2); context.fillStyle='#f8fafc'; context.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [model]);
  return <canvas ref={canvasRef} class="pinball-table" width={320} height={480} aria-label="Playable pinball table" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()} />;
}
