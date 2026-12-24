import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { RefObject } from 'preact';
import type { ChesterChessGame, ChessPieceKind } from '../mechanics/TestMinigames';

export function chessPieceGlyph(side: 'white' | 'black', kind: ChessPieceKind): string {
  const glyphs = side === 'white'
    ? { K: '♔', Q: '♕', B: '♗', N: '♘', R: '♖', P: '♙' }
    : { K: '♚', Q: '♛', B: '♝', N: '♞', R: '♜', P: '♟' };
  return glyphs[kind];
}

export function ChessWidget({ game, onChange, panelRef, handleRef, secondaryHandleRef }: { game: ChesterChessGame; onChange: () => void; panelRef: RefObject<HTMLElement>; handleRef: RefObject<HTMLElement>; secondaryHandleRef: RefObject<HTMLElement> }): JSX.Element {
  const [selected, setSelected] = useState<number | null>(null);
  return <section ref={panelRef} class="chester-chess-widget panel-card dockable-panel" aria-label="Chess board"><button ref={secondaryHandleRef as RefObject<HTMLButtonElement>} class="drag-grip dock-secondary-grip" type="button" aria-label="Alternate drag handle for Chess widget" onPointerDown={event => event.stopPropagation()}>⠿</button>
    <header class="panel-label"><button ref={handleRef as RefObject<HTMLButtonElement>} class="drag-grip" type="button" aria-label="Drag Chess widget">⠿</button>CHESTER'S FAVORITE GAME <span>{game.playerTurn ? 'YOUR MOVE' : `ENEMY · ${game.validClearProgress.toFixed(1)}/${game.movesPerEnemyTurn}`}</span></header>
    <div class="chess-board" role="grid" aria-label="Chess board">
      {game.board.map((piece, square) => <button type="button" role="gridcell" aria-label={`${String.fromCharCode(97 + square % 8)}${Math.floor(square / 8) + 1} ${piece?.side ?? 'empty'} ${piece?.kind ?? ''}`} class={`${(square % 8 + Math.floor(square / 8)) % 2 ? 'dark' : 'light'}${selected === square ? ' selected' : ''}`}
        onClick={() => { if (selected !== null) { game.move(selected, square); setSelected(null); } else if (piece?.side === game.playerSide) setSelected(square); onChange(); }}>
        {piece ? <span class={`chess-piece ${piece.side} ${piece.kind}`} aria-hidden="true">{chessPieceGlyph(piece.side, piece.kind)}</span> : ''}
      </button>)}
    </div>
    {game.shift && <p class="chess-shift" role="status">RULESHIFT · your {(['Q', 'R', 'B', 'N'] as const).map(kind => `${chessPieceGlyph(game.playerSide, kind)} moves like ${chessPieceGlyph(game.playerSide, game.shift![game.playerSide][kind])}`).join(' · ')}</p>}
    <p>You play {game.playerSide === 'white' ? 'White' : 'Black'}; White opens. Clear {game.movesPerEnemyTurn} valid ritual targets after your move to trigger the enemy response.</p>
  </section>;
}
