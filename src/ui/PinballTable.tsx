import { useEffect, useRef } from 'preact/hooks';
import type { PinballWidget } from '../minigames/PinballWidget';
import { PINBALL_BUMPERS, PINBALL_GEOMETRY, pinballFlipperSegment } from '../minigames/PinballWidget';
export function PinballTable({ model, editMode = false, placingPartId, onPlacePart, onMovePart }: { model: PinballWidget; editMode?: boolean; placingPartId?: number | null; onPlacePart?: (id: number, x: number, y: number) => void; onMovePart?: (id: number, x: number, y: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingPart = useRef<number | null>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const canvas = canvasRef.current, ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w=canvas.width,h=canvas.height, sx=(n:number)=>w*n, sy=(n:number)=>h*n;
        ctx.clearRect(0,0,w,h);
        const bg=ctx.createLinearGradient(0,0,w,h); bg.addColorStop(0,'#07151b'); bg.addColorStop(.55,'#10232a'); bg.addColorStop(1,'#090e17');
        ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
        const g=PINBALL_GEOMETRY;
        // Wide playfield with a physically separate outer-right launcher lane.
        ctx.fillStyle='#0c1a22';ctx.fillRect(sx(g.leftWall),sy(g.topWall),sx(g.rightWall-g.leftWall),sy(.88));
        ctx.strokeStyle='#164e63';ctx.lineWidth=3;ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(sx(.2),sy(.08));ctx.lineTo(sx(g.leftWall),sy(.2));ctx.lineTo(sx(g.leftWall),sy(.83));ctx.lineTo(sx(g.leftHinge[0]),sy(g.leftHinge[1]));ctx.moveTo(sx(.8),sy(.08));ctx.lineTo(sx(g.rightWall),sy(.2));ctx.lineTo(sx(g.rightWall),sy(.83));ctx.lineTo(sx(g.rightHinge[0]),sy(g.rightHinge[1]));ctx.stroke();
        ctx.strokeStyle='#38bdf866';ctx.lineWidth=1;ctx.strokeRect(sx(.12),sy(.1),sx(.74),sy(.79));
        // Glowing lanes and slingshots.
        ctx.setLineDash([7,8]);ctx.strokeStyle='#22d3ee55';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx(.2),sy(.17));ctx.lineTo(sx(.2),sy(.56));ctx.moveTo(sx(.73),sy(.14));ctx.lineTo(sx(.73),sy(.7));ctx.stroke();ctx.setLineDash([]);
        // Sloping lower guides terminate exactly at the trailing tentacle pivots.
        ctx.shadowBlur=5;ctx.shadowColor='#fb923c';ctx.strokeStyle='#fb923c';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(sx(g.leftGuide[0][0]),sy(g.leftGuide[0][1]));ctx.lineTo(sx(g.leftGuide[1][0]),sy(g.leftGuide[1][1]));ctx.moveTo(sx(g.rightGuide[0][0]),sy(g.rightGuide[0][1]));ctx.lineTo(sx(g.rightGuide[1][0]),sy(g.rightGuide[1][1]));ctx.stroke();ctx.shadowBlur=0;
        // Bumper rings.
        PINBALL_BUMPERS.forEach(({x,y,radius},i)=>{ctx.beginPath();ctx.arc(sx(x),sy(y),h*radius,0,Math.PI*2);ctx.fillStyle='#341c50';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle=i%2?'#d946ef':'#a78bfa';ctx.stroke();ctx.beginPath();ctx.arc(sx(x),sy(y),h*radius*.63,0,Math.PI*2);ctx.strokeStyle='#f0abfc88';ctx.lineWidth=2;ctx.stroke();});
        model.board.floors[model.floor].forEach(part=>{ctx.save();ctx.translate(sx(part.x),sy(part.y));ctx.rotate(part.rotation*Math.PI/180);ctx.scale(part.flipX?-1:1,part.flipY?-1:1);ctx.fillStyle=part.kind==='BLIGHT'?'#7f1d1d':'#164e63';ctx.strokeStyle=part.kind==='BLIGHT'?'#fb7185':'#67e8f9';ctx.lineWidth=3;ctx.beginPath();if(part.type==='BUMPER')ctx.arc(0,0,h*.027,0,Math.PI*2);else ctx.roundRect(-h*.033,-h*.009,h*.066,h*.018,h*.006);ctx.fill();ctx.stroke();ctx.fillStyle='#fff';ctx.font='bold 12px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(part.points===null?'↗':`${part.points>=0?'+':''}${part.floor===2&&part.kind==='BOON'?part.points*2:part.points}`,0,0);ctx.restore();if(editMode){ctx.beginPath();ctx.arc(sx(part.x),sy(part.y),h*.038,0,Math.PI*2);ctx.strokeStyle='#fde68a88';ctx.lineWidth=1;ctx.stroke();}});
        // Marked attachment zones reserve room for future table upgrades.
        const sockets=[[.22,.36,'A'],[.78,.4,'B'],[.39,.58,'C'],[.61,.57,'D'],[.49,.18,'E'],[.28,.43,'F'],[.72,.49,'G'],[.5,.64,'H']] as const;
        sockets.forEach(([x,y,label])=>{ctx.beginPath();ctx.arc(sx(x),sy(y),h*.018,0,Math.PI*2);ctx.fillStyle='#07151b';ctx.fill();ctx.strokeStyle='#38bdf899';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.arc(sx(x),sy(y),h*.009,0,Math.PI*2);ctx.strokeStyle='#67e8f977';ctx.stroke();ctx.fillStyle='#67e8f9';ctx.font='bold 9px monospace';ctx.textAlign='center';ctx.fillText(label,sx(x),sy(y)-h*.024);});
        // The launcher is outside the main field and animates the ball up its lane.
        ctx.fillStyle='#07131a';ctx.fillRect(sx(g.launcherLeft),sy(g.topWall),sx(g.launcherRight-g.launcherLeft),sy(.84));ctx.strokeStyle='#64748b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx(g.launcherLeft),sy(g.topWall));ctx.lineTo(sx(g.launcherLeft),sy(.9));ctx.moveTo(sx(g.launcherRight),sy(g.topWall));ctx.lineTo(sx(g.launcherRight),sy(.9));ctx.stroke();
        ctx.strokeStyle='#94a3b8';ctx.lineWidth=3;ctx.beginPath();for(let i=0;i<9;i++){const y=.83-i*.025;ctx.lineTo(sx(i%2?.97:.93),sy(y));}ctx.stroke();
        drawSquidFlipper(ctx,w,h,'left',model.leftFlipperProgress);drawSquidFlipper(ctx,w,h,'right',model.rightFlipperProgress);
        const bx=sx(model.ball.x),by=sy(model.ball.y),r=h*model.ball.radius;
        ctx.save();ctx.globalAlpha=.2;for(let i=3;i>0;i--){ctx.beginPath();ctx.arc(bx-model.ball.vx*i*7,by-model.ball.vy*i*7,r*(1-i*.13),0,Math.PI*2);ctx.fillStyle='#67e8f9';ctx.fill();}ctx.restore();
        ctx.save();ctx.translate(bx,by);ctx.rotate(model.ball.angle);ctx.shadowColor='#fff7a8';ctx.shadowBlur=13;ctx.beginPath();ctx.arc(0,0,r*1.04,0,Math.PI*2);ctx.fillStyle='#fde68a';ctx.fill();ctx.shadowBlur=0;ctx.font=`${Math.round(r*1.8)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🤔',0,1);ctx.restore();
        ctx.fillStyle='#67e8f9';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText(`ABYSSAL CIRCUIT · FLOOR ${model.floor}${editMode?' · EDIT MODE':''}`,sx(.5),sy(.965));
      }
      frame=requestAnimationFrame(draw);
    };
    frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame);
  },[model,editMode]);
  const position=(event:PointerEvent)=>{const rect=canvasRef.current?.getBoundingClientRect();if(!rect)return null;return {x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};};
  const pointerDown=(event:PointerEvent)=>{event.stopPropagation();if(!editMode)return;(event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);const point=position(event);if(!point)return;const nearest=model.board.floors[model.floor].map(part=>({part,distance:Math.hypot(part.x-point.x,part.y-point.y)})).sort((a,b)=>a.distance-b.distance)[0];if(nearest&&nearest.distance<.06)draggingPart.current=nearest.part.id;};
  const pointerMove=(event:PointerEvent)=>{if(!editMode||draggingPart.current===null)return;const point=position(event);if(point)onMovePart?.(draggingPart.current,point.x,point.y);};
  const pointerUp=(event:PointerEvent)=>{event.stopPropagation();const point=position(event);if(!point)return;if(placingPartId!==undefined&&placingPartId!==null)onPlacePart?.(placingPartId,point.x,point.y);draggingPart.current=null;};
  return <canvas ref={canvasRef} class={`pinball-table${editMode?' editing':''}`} width={640} height={960} aria-label="Playable pinball table" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onClick={event=>event.stopPropagation()} />;
}

function drawSquidFlipper(ctx:CanvasRenderingContext2D,w:number,h:number,side:'left'|'right',progress:number){
  const left=side==='left';const [x,y,x2,y2]=pinballFlipperSegment(side,progress);const angle=Math.atan2(y2-y,x2-x);ctx.save();ctx.scale(w,h);ctx.translate(x,y);ctx.rotate(angle);
  ctx.shadowColor='#22d3ee';ctx.shadowBlur=progress>.75?13:5;
  // The rounded head is the inward striking tip; tentacles trail back to hinge.
  ctx.fillStyle=left?'#a855f7':'#06b6d4';ctx.strokeStyle='#cffafe';ctx.lineWidth=.003;ctx.beginPath();ctx.moveTo(.015,-.013);ctx.quadraticCurveTo(.075,-.031,.145,-.027);ctx.quadraticCurveTo(.205,-.023,.22,0);ctx.quadraticCurveTo(.205,.023,.145,.027);ctx.quadraticCurveTo(.075,.031,.015,.013);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle=left?'#e9d5ff':'#a5f3fc';ctx.lineWidth=.0035;ctx.lineCap='round';for(let i=0;i<4;i++){const spread=(i-1.5)*.006;ctx.beginPath();ctx.moveTo(.015,spread);ctx.quadraticCurveTo(-.035,spread*1.5,-.075,spread*2);ctx.stroke();}
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(.18,-.006,.005,0,Math.PI*2);ctx.fill();ctx.restore();
}
