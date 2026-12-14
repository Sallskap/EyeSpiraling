import { useEffect, useRef } from 'preact/hooks';
import type { PinballWidget } from '../minigames/PinballWidget';
import { pinballFlipperSegment } from '../minigames/PinballWidget';

const bumpers = [[.34,.25,.065],[.66,.27,.065],[.5,.43,.07],[.27,.52,.05]] as const;
export function PinballTable({ model }: { model: PinballWidget }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const canvas = canvasRef.current, ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w=canvas.width,h=canvas.height, sx=(n:number)=>w*n, sy=(n:number)=>h*n;
        ctx.clearRect(0,0,w,h);
        const bg=ctx.createLinearGradient(0,0,w,h); bg.addColorStop(0,'#07151b'); bg.addColorStop(.55,'#10232a'); bg.addColorStop(1,'#090e17');
        ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
        // Recessed playfield and etched upgrade sockets.
        ctx.fillStyle='#0c1a22';ctx.fillRect(sx(.075),sy(.055),sx(.85),sy(.88));
        ctx.strokeStyle='#164e63';ctx.lineWidth=3;ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(sx(.2),sy(.08));ctx.lineTo(sx(.1),sy(.2));ctx.lineTo(sx(.1),sy(.83));ctx.lineTo(sx(.34),sy(.93));ctx.moveTo(sx(.8),sy(.08));ctx.lineTo(sx(.9),sy(.2));ctx.lineTo(sx(.9),sy(.83));ctx.lineTo(sx(.66),sy(.93));ctx.stroke();
        ctx.strokeStyle='#38bdf866';ctx.lineWidth=1;ctx.strokeRect(sx(.12),sy(.1),sx(.76),sy(.79));
        // Glowing lanes and slingshots.
        ctx.setLineDash([7,8]);ctx.strokeStyle='#22d3ee55';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx(.2),sy(.17));ctx.lineTo(sx(.2),sy(.56));ctx.moveTo(sx(.73),sy(.14));ctx.lineTo(sx(.73),sy(.8));ctx.stroke();ctx.setLineDash([]);
        ctx.shadowBlur=12;ctx.shadowColor='#fb923c';ctx.strokeStyle='#fb923c';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(sx(.1),sy(.59));ctx.lineTo(sx(.3),sy(.7));ctx.moveTo(sx(.9),sy(.59));ctx.lineTo(sx(.7),sy(.7));ctx.stroke();ctx.shadowBlur=0;
        // Bumper rings.
        bumpers.forEach(([x,y,r],i)=>{ctx.beginPath();ctx.arc(sx(x),sy(y),h*r,0,Math.PI*2);ctx.fillStyle='#341c50';ctx.fill();ctx.lineWidth=5;ctx.strokeStyle=i%2?'#d946ef':'#a78bfa';ctx.stroke();ctx.beginPath();ctx.arc(sx(x),sy(y),h*r*.63,0,Math.PI*2);ctx.strokeStyle='#f0abfc88';ctx.lineWidth=2;ctx.stroke();});
        // Marked attachment zones reserve room for future table upgrades.
        const sockets=[[.22,.36,'A'],[.78,.4,'B'],[.39,.58,'C'],[.61,.57,'D'],[.49,.18,'E'],[.28,.43,'F'],[.72,.49,'G'],[.5,.64,'H']] as const;
        sockets.forEach(([x,y,label])=>{ctx.beginPath();ctx.arc(sx(x),sy(y),h*.018,0,Math.PI*2);ctx.fillStyle='#07151b';ctx.fill();ctx.strokeStyle='#38bdf899';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.arc(sx(x),sy(y),h*.009,0,Math.PI*2);ctx.strokeStyle='#67e8f977';ctx.stroke();ctx.fillStyle='#67e8f9';ctx.font='bold 9px monospace';ctx.textAlign='center';ctx.fillText(label,sx(x),sy(y)-h*.024);});
        // Dedicated plunger channel and spring.
        ctx.fillStyle='#07131a';ctx.fillRect(sx(.77),sy(.12),sx(.11),sy(.77));ctx.strokeStyle='#64748b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx(.77),sy(.12));ctx.lineTo(sx(.77),sy(.89));ctx.moveTo(sx(.88),sy(.12));ctx.lineTo(sx(.88),sy(.89));ctx.stroke();
        ctx.strokeStyle='#94a3b8';ctx.lineWidth=3;ctx.beginPath();for(let i=0;i<9;i++){const y=.83-i*.025;ctx.lineTo(sx(i%2?.83:.81),sy(y));}ctx.stroke();
        drawSquidFlipper(ctx,w,h,'left',model.leftFlipper);drawSquidFlipper(ctx,w,h,'right',model.rightFlipper);
        const bx=sx(model.ball.x),by=sy(model.ball.y),r=h*model.ball.radius;
        ctx.save();ctx.globalAlpha=.2;for(let i=3;i>0;i--){ctx.beginPath();ctx.arc(bx-model.ball.vx*i*7,by-model.ball.vy*i*7,r*(1-i*.13),0,Math.PI*2);ctx.fillStyle='#67e8f9';ctx.fill();}ctx.restore();
        ctx.save();ctx.translate(bx,by);ctx.rotate(model.ball.angle);ctx.shadowColor='#fff7a8';ctx.shadowBlur=13;ctx.beginPath();ctx.arc(0,0,r*1.22,0,Math.PI*2);ctx.fillStyle='#fde68a';ctx.fill();ctx.shadowBlur=0;ctx.font=`${Math.round(r*1.8)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🤔',0,1);ctx.restore();
        ctx.fillStyle='#67e8f9';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText('ABYSSAL CIRCUIT · UPGRADE SOCKETS A–H',sx(.5),sy(.965));
      }
      frame=requestAnimationFrame(draw);
    };
    frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame);
  },[model]);
  return <canvas ref={canvasRef} class="pinball-table" width={640} height={960} aria-label="Playable pinball table" onPointerDown={event=>event.stopPropagation()} onClick={event=>event.stopPropagation()} />;
}

function drawSquidFlipper(ctx:CanvasRenderingContext2D,w:number,h:number,side:'left'|'right',raised:boolean){
  const left=side==='left';const [x,y,x2,y2]=pinballFlipperSegment(side,raised);const angle=Math.atan2(y2-y,x2-x);ctx.save();ctx.scale(w,h);ctx.translate(x,y);ctx.rotate(angle);
  ctx.shadowColor='#22d3ee';ctx.shadowBlur=raised?13:5;
  // Render in normalized table space so the painted striking edge ends at
  // the same point used by the collision segment in PinballWidget.
  ctx.fillStyle=left?'#a855f7':'#06b6d4';ctx.strokeStyle='#cffafe';ctx.lineWidth=.003;ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(.035,-.025,.13,-.018);ctx.quadraticCurveTo(.205,0,.13,.018);ctx.quadraticCurveTo(.035,.025,0,0);ctx.fill();ctx.stroke();
  ctx.strokeStyle=left?'#e9d5ff':'#a5f3fc';ctx.lineWidth=.0035;ctx.lineCap='round';for(let i=0;i<4;i++){const spread=(i-1.5)*.006;ctx.beginPath();ctx.moveTo(.105,spread);ctx.quadraticCurveTo(.15,spread*1.4,.185,spread*1.7);ctx.stroke();}
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(.055,-.006,.006,0,Math.PI*2);ctx.fill();ctx.restore();
}
