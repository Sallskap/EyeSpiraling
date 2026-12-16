import type { JSX } from 'preact';
import type { PaulPoolGame } from '../mechanics/TestMinigames';

export function PoolWidget({ game, onChange }: { game: PaulPoolGame; onChange: () => void }): JSX.Element {
  const point = (event: PointerEvent) => {
    const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  };
  return <section class="solo-pool-widget" aria-label="Solo pool table">
    <header>PAUL'S FAVORITE GAME <span>SHOT · {(game.shotRemainingMs / 1000).toFixed(1)}s</span></header>
    <svg viewBox="0 0 1000 560" role="application" aria-label="Pool table. Move to aim, press and drag to set power, release to shoot."
      onPointerMove={event => { const p = point(event); game.pointerMove(p.x, p.y); onChange(); }}
      onPointerDown={event => { const p = point(event); game.pointerDown(p.x, p.y); (event.currentTarget as SVGSVGElement).setPointerCapture(event.pointerId); onChange(); }}
      onPointerUp={() => { game.pointerUp(); onChange(); }}>
      <rect x="20" y="20" width="960" height="520" rx="42" fill="#174a37" stroke="#b58a4d" stroke-width="24" />
      {[[50,45],[500,35],[950,45],[50,515],[500,525],[950,515]].map(([x,y]) => <circle cx={x} cy={y} r="32" fill="#090a09" />)}
      {game.balls.filter(ball => !ball.pocketed).map(ball => <g><circle cx={ball.x * 1000} cy={ball.y * 560} r="21" fill={ball.id === 0 ? '#fff' : ball.id === 8 ? '#111' : ['#f6d44e','#d94936','#4676c6','#e8e1cf'][ball.id % 4]} /><text x={ball.x * 1000} y={ball.y * 560 + 6} text-anchor="middle" font-size="16" fill={ball.id === 8 ? '#fff' : '#151515'}>{ball.value}</text></g>)}
    </svg>
    <p>POWER {Math.round(game.power * 100)}% · {game.anyMoving ? 'BALLS MOVING' : 'YOUR SHOT'}</p>
  </section>;
}
