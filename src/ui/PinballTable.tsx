import { useEffect, useRef } from 'preact/hooks';
import type { PinballWidget } from '../minigames/PinballWidget';
import type { PinballPart } from '../mechanics/PinballBoard';
import { PINBALL_SOCKET_RED_LINE_Y, pinballPartCenterLabel, pinballPartFlipperSegment, pinballPartRotationDeg, pinballSquidFlipperAppearance } from '../mechanics/PinballBoard';
import { isExtraPart } from '../mechanics/PinballExtraParts';
import { drawExtraBalls, drawExtraPart, labelSpot } from './pinballExtraDraw';
import { PINBALL_GEOMETRY, pinballFlipperSegment } from '../minigames/PinballWidget';
export function pinballCanvasPoint(clientX: number, clientY: number, rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>): { x: number; y: number } | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = (clientX - rect.left) / rect.width, y = (clientY - rect.top) / rect.height;
  return x < 0 || x > 1 || y < 0 || y > 1 ? null : { x, y };
}
export function PinballTable({ model, floor = model.floor, editMode = false, interactionAllowed = true, placingPartId, placingSocketId, onPlacePart, onPickupPart, onMoveAttachmentPoint, onRestoreSocket, onReleaseCatch }: { model: PinballWidget; floor?: 1 | 2; editMode?: boolean; interactionAllowed?: boolean; placingPartId?: number | null; placingSocketId?: number | null; onPlacePart?: (id: number, x: number, y: number) => void; onPickupPart?: (id: number) => void; onMoveAttachmentPoint?: (id: number, x: number, y: number) => void; onRestoreSocket?: (id: number, x: number, y: number) => void; onReleaseCatch?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingPart = useRef<number | null>(null);
  const draggingPoint = useRef<number | null>(null);
  const dragPreview = useRef<{ id: number; x: number; y: number; socket?: boolean } | null>(null);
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
        drawPinballSocketRestrictedZone(ctx,w,h,g.leftWall,g.rightWall);
        ctx.strokeStyle='#164e63';ctx.lineWidth=3;ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(sx(.2),sy(.08));ctx.lineTo(sx(g.leftWall),sy(.2));ctx.lineTo(sx(g.leftWall),sy(.83));ctx.lineTo(sx(g.leftHinge[0]),sy(g.leftHinge[1]));ctx.moveTo(sx(.8),sy(.08));ctx.lineTo(sx(g.rightWall),sy(.2));ctx.lineTo(sx(g.rightWall),sy(.83));ctx.lineTo(sx(g.rightHinge[0]),sy(g.rightHinge[1]));ctx.stroke();
        ctx.strokeStyle='#38bdf866';ctx.lineWidth=1;ctx.strokeRect(sx(.12),sy(.1),sx(.74),sy(.79));
        // Glowing lanes and slingshots.
        ctx.setLineDash([7,8]);ctx.strokeStyle='#22d3ee55';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx(.2),sy(.17));ctx.lineTo(sx(.2),sy(.56));ctx.moveTo(sx(.73),sy(.14));ctx.lineTo(sx(.73),sy(.7));ctx.stroke();ctx.setLineDash([]);
        // Sloping lower guides terminate exactly at the trailing tentacle pivots.
        ctx.shadowBlur=5;ctx.shadowColor='#fb923c';ctx.strokeStyle='#fb923c';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(sx(g.leftGuide[0][0]),sy(g.leftGuide[0][1]));ctx.lineTo(sx(g.leftGuide[1][0]),sy(g.leftGuide[1][1]));ctx.moveTo(sx(g.rightGuide[0][0]),sy(g.rightGuide[0][1]));ctx.lineTo(sx(g.rightGuide[1][0]),sy(g.rightGuide[1][1]));ctx.stroke();ctx.shadowBlur=0;
        // Paint the launcher background before board objects so it can never cover them.
        ctx.fillStyle='#07131a';ctx.fillRect(sx(g.launcherLeft),sy(g.topWall),sx(g.launcherRight-g.launcherLeft),sy(.84));ctx.strokeStyle='#64748b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx(g.launcherLeft),sy(g.topWall));ctx.lineTo(sx(g.launcherLeft),sy(.9));ctx.moveTo(sx(g.launcherRight),sy(g.topWall));ctx.lineTo(sx(g.launcherRight),sy(.9));ctx.stroke();
        ctx.strokeStyle='#94a3b8';ctx.lineWidth=3;ctx.beginPath();for(let i=0;i<9;i++){const y=.83-i*.025;ctx.lineTo(sx(i%2?.97:.93),sy(y));}ctx.stroke();
        model.board.floors[floor].filter(part=>part.placed).forEach(part=>drawPinballPart(ctx,part,w,h,editMode,part.flipperSide === 'left' ? model.leftFlipperProgress : part.flipperSide === 'right' ? model.rightFlipperProgress : 0,model,floor));
        // Each socket has its own badge color and glyph; added sockets use a diamond badge.
        // A filled socket keeps only its label, so the part on it stays readable.
        const filled=new Set(model.board.floors[floor].filter(part=>part.placed).map(part=>part.attachmentPointId));
        model.board.getAttachmentPoints(floor).forEach(({id,x,y,label,icon,color})=>{ctx.save();if(filled.has(id)){ctx.fillStyle=color;ctx.font='bold 9px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,sx(x),sy(y)-h*.042);ctx.restore();return;}ctx.translate(sx(x),sy(y));ctx.fillStyle='#07151b';ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();if(icon==='◆'){ctx.moveTo(0,-h*.018);ctx.lineTo(h*.018,0);ctx.lineTo(0,h*.018);ctx.lineTo(-h*.018,0);ctx.closePath();}else ctx.arc(0,0,h*.017,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle=color;ctx.font='bold 9px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(icon,0,0);ctx.fillStyle='#e2e8f0';ctx.fillText(label,0,-h*.03);ctx.restore();});
        if (editMode && dragPreview.current) {
          const preview = dragPreview.current;
          if (preview.socket) {
            const socket = model.board.getRemovedAttachmentPoints(floor).find(point => point.id === preview.id);
            if (socket) { ctx.save(); ctx.globalAlpha=.8; ctx.translate(sx(preview.x),sy(preview.y)); ctx.strokeStyle=socket.color; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(0,0,h*.018,0,Math.PI*2); ctx.stroke(); ctx.fillStyle=socket.color; ctx.font='bold 9px monospace'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(socket.icon,0,0); ctx.restore(); }
          } else {
            const part = floor === 1 ? model.board.inventory.find(item => item.id === preview.id) : model.board.floors[2].find(item => !item.placed && (item.id === preview.id || item.sourcePartId === preview.id));
            if (part && part.type !== 'ATTACHMENT_POINT') drawPinballPart(ctx,{...part,x:preview.x,y:preview.y,placed:false,attachmentPointId:undefined},w,h,true,0,model,floor);
          }
        }
        drawSquidFlipper(ctx,w,h,'left',model.leftFlipperProgress);drawSquidFlipper(ctx,w,h,'right',model.rightFlipperProgress);
        drawExtraBalls(ctx,model,w,h);
        const bx=sx(model.ball.x),by=sy(model.ball.y),r=h*model.ball.radius;
        ctx.save();ctx.globalAlpha=.2;for(let i=3;i>0;i--){ctx.beginPath();ctx.arc(bx-model.ball.vx*i*7,by-model.ball.vy*i*7,r*(1-i*.13),0,Math.PI*2);ctx.fillStyle='#67e8f9';ctx.fill();}ctx.restore();
        ctx.save();ctx.translate(bx,by);ctx.rotate(model.ball.angle);ctx.shadowColor='#fff7a8';ctx.shadowBlur=13;ctx.beginPath();ctx.arc(0,0,r*1.04,0,Math.PI*2);ctx.fillStyle='#fde68a';ctx.fill();ctx.shadowBlur=0;ctx.font=`${Math.round(r*1.8)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🤔',0,1);ctx.restore();
        ctx.fillStyle='#67e8f9';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText(`ABYSSAL CIRCUIT · FLOOR ${model.floor}${editMode?' · EDIT MODE':''}`,sx(.5),sy(.965));
      }
      frame=requestAnimationFrame(draw);
    };
    frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame);
  },[model,floor,editMode,placingPartId,placingSocketId]);
  const position=(event:PointerEvent)=>{const rect=canvasRef.current?.getBoundingClientRect();return rect?pinballCanvasPoint(event.clientX,event.clientY,rect):null;};
  useEffect(()=>{
    if(!editMode||!interactionAllowed)return;
    const follow=(event:PointerEvent)=>{const point=position(event);if(point){const id=placingSocketId??placingPartId;if(id!==undefined&&id!==null)dragPreview.current={id,x:point.x,y:point.y,socket:placingSocketId!==undefined&&placingSocketId!==null};}};
    const placeOnRelease=(event:PointerEvent)=>{const point=position(event);if(!point)return;if(placingSocketId!==undefined&&placingSocketId!==null){onRestoreSocket?.(placingSocketId,point.x,point.y);dragPreview.current=null;}else if(placingPartId!==undefined&&placingPartId!==null)onPlacePart?.(placingPartId,point.x,point.y);};
    window.addEventListener('pointermove',follow);window.addEventListener('pointerup',placeOnRelease);
    return()=>{window.removeEventListener('pointermove',follow);window.removeEventListener('pointerup',placeOnRelease);};
  },[editMode,interactionAllowed,placingPartId,placingSocketId,onPlacePart,onRestoreSocket]);
  const pointerDown=(event:PointerEvent)=>{event.stopPropagation();if(model.ballCaught){const spot=position(event);if(spot&&Math.hypot((spot.x-model.ball.x)/1.5,spot.y-model.ball.y)<.04){onReleaseCatch?.();return;}}if(!editMode||!interactionAllowed)return;(event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);const point=position(event);if(!point)return;if(placingSocketId!==undefined&&placingSocketId!==null){dragPreview.current={id:placingSocketId,x:point.x,y:point.y,socket:true};return;}if(placingPartId!==undefined&&placingPartId!==null){dragPreview.current={id:placingPartId,x:point.x,y:point.y};return;}const socket=model.board.getAttachmentPoints(floor).map(item=>({item,distance:Math.hypot(item.x-point.x,item.y-point.y)})).sort((a,b)=>a.distance-b.distance)[0];if(socket&&socket.distance<.022){draggingPoint.current=socket.item.id;return;}const nearest=model.board.floors[floor].filter(part=>part.placed).map(part=>({part,distance:Math.hypot(part.x-point.x,part.y-point.y)})).sort((a,b)=>a.distance-b.distance)[0];if(nearest&&nearest.distance<.06){draggingPart.current=nearest.part.id;dragPreview.current={id:nearest.part.id,x:point.x,y:point.y};onPickupPart?.(nearest.part.id);return;}if(socket&&socket.distance<.035)draggingPoint.current=socket.item.id;};
  const pointerMove=(event:PointerEvent)=>{if(!editMode||!interactionAllowed)return;const point=position(event);if(!point)return;if(draggingPoint.current!==null)onMoveAttachmentPoint?.(draggingPoint.current,point.x,point.y);else if(draggingPart.current!==null)dragPreview.current={id:draggingPart.current,x:point.x,y:point.y};else if(placingSocketId!==undefined&&placingSocketId!==null)dragPreview.current={id:placingSocketId,x:point.x,y:point.y,socket:true};else if(placingPartId!==undefined&&placingPartId!==null)dragPreview.current={id:placingPartId,x:point.x,y:point.y};};
  const resetPointerSelection=()=>{draggingPart.current=null;draggingPoint.current=null;dragPreview.current=null;};
  const pointerUp=(event:PointerEvent)=>{event.stopPropagation();const picked=draggingPart.current, point=position(event);try{if(!editMode||!interactionAllowed||!point)return;if(draggingPoint.current!==null)return;if(picked!==null)onPlacePart?.(picked,point.x,point.y);else if(placingSocketId!==undefined&&placingSocketId!==null)onRestoreSocket?.(placingSocketId,point.x,point.y);else if(placingPartId!==undefined&&placingPartId!==null)onPlacePart?.(placingPartId,point.x,point.y);}finally{resetPointerSelection();}};
  const pointerCancel=(event:PointerEvent)=>{event.stopPropagation();resetPointerSelection();};
  return <canvas ref={canvasRef} class={`pinball-table${editMode?' editing':''}`} width={640} height={960} aria-label="Playable pinball table" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerCancel} onClick={event=>event.stopPropagation()} />;
}

export function drawPinballSocketRestrictedZone(ctx: CanvasRenderingContext2D, width: number, height: number, left = PINBALL_GEOMETRY.leftWall, right = PINBALL_GEOMETRY.rightWall): void {
  const top = height * PINBALL_SOCKET_RED_LINE_Y;
  ctx.save();
  ctx.fillStyle = '#7f1d1d55';
  ctx.fillRect(width * left, top, width * (right - left), height * (1 - PINBALL_SOCKET_RED_LINE_Y));
  ctx.strokeStyle = '#fb3b55aa'; ctx.lineWidth = 1;
  for (let x = width * left - height * .2; x < width * right; x += 18) {
    ctx.beginPath(); ctx.moveTo(x, height); ctx.lineTo(x + height * .2, top); ctx.stroke();
  }
  ctx.strokeStyle = '#fb334f'; ctx.lineWidth = 3; ctx.shadowColor = '#fb334f'; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.moveTo(width * left, top); ctx.lineTo(width * right, top); ctx.stroke();
  ctx.shadowBlur = 0; ctx.fillStyle = '#fecdd3'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
  ctx.fillText('NO SOCKETS BELOW RED LINE', width * (left + right) / 2, top + 16);
  ctx.restore();
}

export function pinballFlipperCanvasMetrics(width:number,height:number,segment:readonly [number,number,number,number]){
  const [x,y,x2,y2]=segment, dx=(x2-x)*width, dy=(y2-y)*height, length=Math.hypot(dx,dy), scale=length/.22;
  return { x:width*x, y:height*y, angle:Math.atan2(dy,dx), length, scale, bodyStrokeWidth:.003, tentacleStrokeWidth:.0035, shadowBlur:.005 };
}

function drawSquidSilhouette(ctx:CanvasRenderingContext2D,w:number,h:number,side:'left'|'right',segment:readonly [number,number,number,number],color:string,progress:number){
  const metrics=pinballFlipperCanvasMetrics(w,h,segment), left=side==='left';
  ctx.save();ctx.translate(metrics.x,metrics.y);ctx.rotate(metrics.angle);ctx.scale(metrics.scale,metrics.scale);
  ctx.shadowColor='#22d3ee';ctx.shadowBlur=metrics.shadowBlur*(progress>.75?2.6:1);
  // Local coordinates are scaled to the measured pixel length; line widths and shadow blur stay in this local unit.
  ctx.fillStyle=color;ctx.strokeStyle='#cffafe';ctx.lineWidth=metrics.bodyStrokeWidth;ctx.beginPath();ctx.moveTo(.018,-.012);ctx.quadraticCurveTo(.045,-.029,.09,-.024);ctx.quadraticCurveTo(.155,-.029,.202,-.016);ctx.quadraticCurveTo(.226,0,.202,.016);ctx.quadraticCurveTo(.155,.029,.09,.024);ctx.quadraticCurveTo(.045,.029,.018,.012);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle=left?'#c4b5fd':'#67e8f9';ctx.beginPath();ctx.moveTo(.065,-.022);ctx.quadraticCurveTo(.025,-.048,-.012,-.034);ctx.quadraticCurveTo(.006,-.012,.065,-.008);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(.065,.022);ctx.quadraticCurveTo(.025,.048,-.012,.034);ctx.quadraticCurveTo(.006,.012,.065,.008);ctx.closePath();ctx.fill();
  ctx.strokeStyle=left?'#e9d5ff':'#a5f3fc';ctx.lineWidth=metrics.tentacleStrokeWidth;ctx.lineCap='round';for(let i=0;i<5;i++){const spread=(i-2)*.006;ctx.beginPath();ctx.moveTo(.025,spread);ctx.bezierCurveTo(-.012,spread*1.2,-.04,spread*1.8,-.072,spread*2.4);ctx.stroke();}
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(.177,-.007,.006,0,Math.PI*2);ctx.arc(.177,.007,.006,0,Math.PI*2);ctx.fill();ctx.fillStyle='#111827';ctx.beginPath();ctx.arc(.179,-.007,.0025,0,Math.PI*2);ctx.arc(.179,.007,.0025,0,Math.PI*2);ctx.fill();ctx.restore();
}

function drawSquidFlipper(ctx:CanvasRenderingContext2D,w:number,h:number,side:'left'|'right',progress:number){
  drawSquidSilhouette(ctx,w,h,side,pinballFlipperSegment(side,progress),side==='left'?'#a855f7':'#06b6d4',progress);
}

function drawPinballPart(ctx: CanvasRenderingContext2D, part: PinballPart, w: number, h: number, editMode: boolean, flipperProgress: number, model: PinballWidget, floor: 1 | 2) {
  const x = w * part.x, y = h * part.y, color = part.color;
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (part.flipperSide) {
    const segment = pinballPartFlipperSegment(part, flipperProgress)!;
    const squid = pinballSquidFlipperAppearance(part)!;
    drawSquidSilhouette(ctx,w,h,squid.side,segment,part.color,flipperProgress);
  } else if (isExtraPart(part.type)) {
    drawExtraPart(ctx, part, model, floor, h);
  } else {
    ctx.save(); ctx.translate(x, y); ctx.rotate(pinballPartRotationDeg(part) * Math.PI / 180); ctx.scale(part.flipX ? -1 : 1, part.flipY ? -1 : 1);
    const r = h * .028;
    switch (part.type) {
      case 'BUMPER': case 'NEGATIVE_BUMPER': ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = part.type === 'NEGATIVE_BUMPER' ? '#4b101d' : '#30164b'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r * .52, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); break;
      case 'PASS_THROUGH': ctx.beginPath(); ctx.moveTo(-r, r); ctx.lineTo(-r, -r * .6); ctx.quadraticCurveTo(0, -r * 1.45, r, -r * .6); ctx.lineTo(r, r); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -r * .35); ctx.lineTo(0, r); ctx.stroke(); break;
      case 'SPEED_KICK': ctx.beginPath(); ctx.moveTo(-r, r * .55); ctx.lineTo(r * .2, -r * .65); ctx.lineTo(r * .2, 0); ctx.lineTo(r, 0); ctx.lineTo(-r * .35, r); ctx.lineTo(-r * .2, r * .25); ctx.closePath(); ctx.fill(); break;
      case 'BOOST_RAIL': ctx.beginPath(); ctx.moveTo(-r, -r * .45); ctx.lineTo(r * .75, -r * .45); ctx.moveTo(-r, r * .45); ctx.lineTo(r * .75, r * .45); ctx.moveTo(r * .15, -r * .8); ctx.lineTo(r, 0); ctx.lineTo(r * .15, r * .8); ctx.stroke(); break;
      case 'DRAIN': ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = '#160b12'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * .45, -r * .25); ctx.lineTo(0, r * .55); ctx.lineTo(r * .45, -r * .25); ctx.stroke(); break;
      case 'DRAIN_HOLE': ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = '#050308'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r * .56, 0, Math.PI * 2); ctx.stroke(); break;
      case 'SPEED_DAMPER': ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = '#321014'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * .5, -r * .35); ctx.lineTo(r * .5, -r * .35); ctx.moveTo(-r * .35, 0); ctx.lineTo(r * .35, 0); ctx.moveTo(-r * .2, r * .35); ctx.lineTo(r * .2, r * .35); ctx.stroke(); break;
      case 'POINT_REDUCER': ctx.beginPath(); for (let i = 0; i < 6; i++) { const angle = i * Math.PI / 3; const px = Math.cos(angle) * r, py = Math.sin(angle) * r; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.closePath(); ctx.fillStyle = '#481627'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * .45, 0); ctx.lineTo(r * .45, 0); ctx.stroke(); break;
      case 'TWO_WAY_PISTON': ctx.strokeRect(-r, -r * .55, r * 2, r * 1.1); ctx.beginPath(); ctx.moveTo(-r * .55, 0); ctx.lineTo(r * .55, 0); ctx.moveTo(-r * .55, 0); ctx.lineTo(-r * .22, -r * .25); ctx.moveTo(-r * .55, 0); ctx.lineTo(-r * .22, r * .25); ctx.moveTo(r * .55, 0); ctx.lineTo(r * .22, -r * .25); ctx.moveTo(r * .55, 0); ctx.lineTo(r * .22, r * .25); ctx.stroke(); break;
      default: ctx.beginPath(); ctx.arc(0, 0, r * .6, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
  // A Decay bumper shows what the next hit pays.
  if (part.type === 'DECAY_BUMPER') part = { ...part, points: model.extras.decayValue(part) };
  const plate = labelSpot(part, h);
  if (isExtraPart(part.type)) drawPinballPartCenterLabel(ctx, part, plate.x, plate.y, h);
  else drawPinballPartCenterLabel(ctx, part, x, y, h);
  if (editMode) { ctx.beginPath(); ctx.arc(x, y, h * .038, 0, Math.PI * 2); ctx.strokeStyle = '#fde68a99'; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.restore();
}

function drawPinballPartCenterLabel(ctx: CanvasRenderingContext2D, part: PinballPart, x: number, y: number, h: number) {
  const { value, tag } = pinballPartCenterLabel(part);
  ctx.save();
  ctx.translate(x, y);
  ctx.font = 'bold 11px monospace';
  const valueWidth = value ? ctx.measureText(value).width : 0;
  ctx.font = 'bold 9px monospace';
  const tagWidth = ctx.measureText(tag).width;
  const width = Math.max(valueWidth, tagWidth) + 7;
  const lines = value ? 2 : 1;
  const height = lines === 2 ? h * .027 : h * .016;
  ctx.fillStyle = '#05080ee8';
  ctx.fillRect(-width / 2, -height / 2, width, height);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
  if (value) { ctx.font = 'bold 11px monospace'; ctx.fillText(value, 0, -height * .2); }
  ctx.font = 'bold 9px monospace'; ctx.fillStyle = part.kind === 'BLIGHT' ? '#fecdd3' : '#cffafe';
  ctx.fillText(tag, 0, value ? height * .27 : 0);
  ctx.restore();
}
