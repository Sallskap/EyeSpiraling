import { useState } from 'preact/hooks';
import type { JSX, RefObject } from 'preact';
import type { MinaMinesGame } from '../mechanics/MinaMines';

/** What one tile shows, in a glyph and in words. */
export function minesTileFace(game: MinaMinesGame, at: number): { readonly glyph: string; readonly label: string; readonly kind: string } {
  const tile = game.tiles[at]!;
  if (game.outcome === 'BLOWN' && at === game.blast) return { glyph: '💥', label: 'the mine that went off', kind: 'blast' };
  if (tile.defused) return { glyph: '💅', label: 'defused mine', kind: 'defused' };
  if (tile.open) { const near = game.near(at); return tile.smudged ? { glyph: '?', label: 'smudged number', kind: 'open smudged' } : { glyph: near ? String(near) : '', label: near ? `${near} near` : 'empty', kind: `open near-${near}` }; }
  if (game.outcome !== 'PLAYING' && tile.mine) return { glyph: '💣', label: 'mine', kind: 'mine' };
  if (tile.flag) return { glyph: '🎀', label: tile.marked ? 'ribbon from Mina' : 'ribbon', kind: tile.marked ? 'marked' : 'flagged' };
  return { glyph: '', label: 'bubble', kind: 'covered' };
}
export function MinesWidget({ game, live = true, onChange, onDig, panelRef, handleRef, secondaryHandleRef }: { game: MinaMinesGame; /** Popping waits for the round. */ live?: boolean; onChange: () => void; /** A bubble was really popped. */ onDig?: () => void; panelRef: RefObject<HTMLElement>; handleRef: RefObject<HTMLElement>; secondaryHandleRef: RefObject<HTMLElement> }): JSX.Element {
  const [flagging, setFlagging] = useState(false);
  const act = (at: number, flag: boolean) => {
    if (!live) return;
    // A number always pops the bubbles around it, even with ribbons on: there is nothing to tie one to.
    if (flag && !game.tiles[at]!.open) game.toggleFlag(at); else if (game.dig(at)) onDig?.();
    onChange();
  };
  const { config } = game;
  return <section ref={panelRef} class="mina-mines-widget panel-card dockable-panel" aria-label="Bubble minefield"><button ref={secondaryHandleRef as RefObject<HTMLButtonElement>} class="drag-grip dock-secondary-grip" type="button" aria-label="Alternate drag handle for Minefield widget" onPointerDown={event => event.stopPropagation()}>⠿</button>
    <header class="panel-label"><button ref={handleRef as RefObject<HTMLButtonElement>} class="drag-grip" type="button" aria-label="Drag Minefield widget">⠿</button>MINA'S FAVORITE GAME <span>{game.outcome === 'BLOWN' ? 'BOOM' : game.outcome === 'CLEAR' ? 'CLEARED' : `POP · ${(game.digRemainingMs / 1_000).toFixed(1)}s`}</span></header>
    <div class="mines-board" role="grid" aria-label={`Minefield, ${game.side} by ${game.side}`} style={{ '--side': game.side }} onContextMenu={event => event.preventDefault()}>
      {game.tiles.map((_, at) => { const face = minesTileFace(game, at); return <button key={at} type="button" role="gridcell" class={`${face.kind}${game.minaDug === at ? ' mina-dug' : ''}`} aria-label={`${String.fromCharCode(97 + at % game.side)}${Math.floor(at / game.side) + 1} ${face.label}`}
        onClick={() => act(at, flagging)} onContextMenu={event => { event.preventDefault(); if (!game.tiles[at]!.open) act(at, true); }}>{face.glyph}</button>; })}
    </div>
    <div class="mines-tools"><button type="button" class={flagging ? 'on' : ''} aria-pressed={flagging} onClick={() => setFlagging(on => !on)}>{flagging ? '🎀 RIBBONS' : '🫧 POPPING'}</button><b aria-label={`${game.minesLeft} mines without a ribbon`}>💣 {game.minesLeft}</b>{config.steady > 0 && <b aria-label={`${game.shields} mines you can still defuse`}>💅 {game.shields}</b>}</div>
    <p>{!live ? 'The bubbles come out with the round.' : game.minaDug !== null ? 'You took too long, so Mina popped one for you.' : 'Tap to pop. Right-click, or switch to ribbons, to mark a mine.'}</p>
  </section>;
}
