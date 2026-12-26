import type { JSX } from 'preact';
import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';
import type { PaulPoolGame } from '../mechanics/TestMinigames';

export function PoolWidget({ game, onChange, panelRef, handleRef, secondaryHandleRef }: { game: PaulPoolGame; onChange: () => void; panelRef: RefObject<HTMLElement>; handleRef: RefObject<HTMLElement>; secondaryHandleRef: RefObject<HTMLElement> }): JSX.Element {
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const preventSelection = (event: Event) => event.preventDefault();
    panel.addEventListener('selectstart', preventSelection);
    panel.addEventListener('dragstart', preventSelection);
    return () => {
      panel.removeEventListener('selectstart', preventSelection);
      panel.removeEventListener('dragstart', preventSelection);
    };
  }, [panelRef]);
  const releasePointer = (target: SVGSVGElement, pointerId: number) => {
    try { if (target.hasPointerCapture(pointerId)) target.releasePointerCapture(pointerId); } catch { /* Pointer capture may already have ended. */ }
  };
  const point = (event: PointerEvent) => {
    const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  };
  const cue = game.cueStickGeometry;
  return <section ref={panelRef} class="solo-pool-widget panel-card dockable-panel" aria-label={game.opponentBlight ? 'Pool table against Paul, with a scoreboard' : 'Solo pool table'}><button ref={secondaryHandleRef as RefObject<HTMLButtonElement>} class="drag-grip dock-secondary-grip" type="button" aria-label="Alternate drag handle for Pool widget" onPointerDown={event => event.stopPropagation()}>⠿</button>
    <header class="panel-label"><button ref={handleRef as RefObject<HTMLButtonElement>} class="drag-grip" type="button" aria-label="Drag Pool widget">⠿</button>PAUL'S FAVORITE GAME <span>{game.paulShooting ? "PAUL'S TURN" : `SHOT · ${(game.shotRemainingMs / 1000).toFixed(1)}s`}</span></header>
    <svg viewBox="0 0 1000 560" role="application" aria-label="Pool table. Move to aim, press and drag to set power, release to shoot."
      onPointerMove={event => { const p = point(event); game.pointerMove(p.x, p.y); onChange(); }}
      onPointerDown={event => { event.preventDefault(); const p = point(event); game.pointerDown(p.x, p.y); if (game.aiming) (event.currentTarget as SVGSVGElement).setPointerCapture(event.pointerId); onChange(); }}
      onPointerUp={event => { const target = event.currentTarget as SVGSVGElement; game.pointerUp(); releasePointer(target, event.pointerId); onChange(); }}
      onPointerCancel={event => { const target = event.currentTarget as SVGSVGElement; game.cancelAim(); releasePointer(target, event.pointerId); onChange(); }}
      onLostPointerCapture={() => { if (game.aiming) { game.cancelAim(); onChange(); } }}>
      <rect x="20" y="20" width="960" height="520" rx="42" fill="#174a37" stroke="#b58a4d" stroke-width="24" />
      {game.pockets.map(([x,y]) => <circle cx={x * 1000} cy={y * 560} r="32" fill="#090a09" />)}
      {!game.anyMoving && <g class="pool-cue" aria-hidden="true">
        <line x1={cue.buttX * 1000} y1={cue.buttY * 560} x2={cue.tipX * 1000} y2={cue.tipY * 560} stroke="#17110c" stroke-width="11" stroke-linecap="round" />
        <line x1={cue.buttX * 1000} y1={cue.buttY * 560} x2={cue.tipX * 1000} y2={cue.tipY * 560} stroke={game.opponentTurnPending ? '#d94936' : '#c49a62'} stroke-width="6" stroke-linecap="round" />
        <circle cx={cue.tipX * 1000} cy={cue.tipY * 560} r="3" fill="#e8dfc8" />
      </g>}
      {game.balls.filter(ball => !ball.pocketed).map(ball => <g><circle cx={ball.x * 1000} cy={ball.y * 560} r="21" fill={ball.id === 0 ? '#fff' : ball.id === 8 ? '#111' : ['#f6d44e','#d94936','#4676c6','#e8e1cf'][ball.id % 4]} /><text x={ball.x * 1000} y={ball.y * 560 + 6} text-anchor="middle" font-size="16" fill={ball.id === 8 ? '#fff' : '#151515'}>{ball.value}</text></g>)}
    </svg>
    {game.opponentBlight && <p class="pool-scoreboard" aria-live="polite">YOU {game.scoreboard.playerScore} · PAUL {game.scoreboard.opponentScore} · POCKETS {game.scoreboard.playerPocketCount}/{game.scoreboard.opponentPocketCount}</p>}
    <p>POWER {Math.round(game.power * 100)}% · {game.anyMoving ? 'BALLS MOVING' : game.opponentTurnPending ? 'PAUL IS LINING UP' : 'YOUR SHOT'}</p>
  </section>;
}
