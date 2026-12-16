import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { ChesterChessGame } from '../mechanics/TestMinigames';

export function ChessWidget({ game, onChange }: { game: ChesterChessGame; onChange: () => void }): JSX.Element {
  const [selected, setSelected] = useState<number | null>(null);
  return <section class="chester-chess-widget" aria-label="Chess board">
    <header>CHESTER'S FAVORITE GAME <span>{game.playerTurn ? 'YOUR MOVE' : `ENEMY · ${game.validClearCount}/${game.movesPerEnemyTurn}`}</span></header>
    <div class="chess-board" role="grid" aria-label="Chess board">
      {game.board.map((piece, square) => <button type="button" role="gridcell" aria-label={`${String.fromCharCode(97 + square % 8)}${Math.floor(square / 8) + 1} ${piece?.side ?? 'empty'} ${piece?.kind ?? ''}`} class={`${(square % 8 + Math.floor(square / 8)) % 2 ? 'dark' : 'light'}${selected === square ? ' selected' : ''}`}
        onClick={() => { if (selected !== null) { game.move(selected, square); setSelected(null); } else if (piece?.side === 'white') setSelected(square); onChange(); }}>
        {piece ? `${piece.side === 'white' ? '♔' : '♚'}${piece.kind === 'Q' ? 'Q' : ''}` : ''}
      </button>)}
    </div>
    <p>Clear {game.movesPerEnemyTurn} valid ritual targets after your move to trigger the enemy response.</p>
  </section>;
}
