import { useState } from 'preact/hooks';

export interface PuzzlePrisonProps { readonly rows: number; readonly columns: number; readonly onSolved: () => void; }

function shuffled(length: number): number[] {
  const values = Array.from({ length }, (_, index) => index);
  for (let index = values.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [values[index], values[swap]] = [values[swap]!, values[index]!];
  }
  if (values.every((value, index) => value === index)) values.reverse();
  return values;
}

/** Non-blocking viewport puzzle. A tile snaps only when released near a grid cell center. */
export function PuzzlePrison({ rows, columns, onSolved }: PuzzlePrisonProps) {
  const [tiles, setTiles] = useState(() => shuffled(rows * columns));
  const [dragging, setDragging] = useState<number | null>(null);
  const moveTile = (from: number, to: number) => {
    setTiles(current => {
      const next = [...current]; [next[from], next[to]] = [next[to]!, next[from]!];
      if (next.every((tile, index) => tile === index)) window.setTimeout(onSolved, 0);
      return next;
    });
  };
  return <div class="puzzle-prison-overlay" role="group" aria-label="Puzzle Prison viewport puzzle" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
    {tiles.map((tile, slot) => <button key={tile} type="button" class={`puzzle-prison-tile${dragging === slot ? ' dragging' : ''}`} data-puzzle-slot={slot}
      aria-label={`Puzzle tile ${tile + 1}`} onPointerDown={event => { setDragging(slot); (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); }}
      onPointerUp={event => {
        const rect = (event.currentTarget as HTMLElement).parentElement?.getBoundingClientRect();
        const pointer = event as PointerEvent;
        if (rect) {
          const col = Math.floor((pointer.clientX - rect.left) / (rect.width / columns));
          const row = Math.floor((pointer.clientY - rect.top) / (rect.height / rows));
          const dest = row * columns + col;
          const centerX = rect.left + (col + .5) * rect.width / columns;
          const centerY = rect.top + (row + .5) * rect.height / rows;
          if (Math.abs(pointer.clientX - centerX) < 28 && Math.abs(pointer.clientY - centerY) < 28 && dest >= 0 && dest < tiles.length) moveTile(slot, dest);
        }
        setDragging(null);
      }} onPointerCancel={() => setDragging(null)}>{tile + 1}</button>)}
  </div>;
}
