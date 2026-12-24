import { useEffect, useRef, useState } from 'preact/hooks';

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

/** The live chamber cut into tiles. A tile dropped near the middle of its own cell locks and opens that part of the field. */
export function PuzzlePrison({ rows, columns, onSolved }: PuzzlePrisonProps) {
  const [tiles, setTiles] = useState(() => shuffled(rows * columns));
  const [dragging, setDragging] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const tilesRef = useRef(tiles);
  tilesRef.current = tiles;
  useEffect(() => {
    let frame = 0;
    const paint = () => {
      const root = rootRef.current;
      const field = root?.parentElement?.querySelector<HTMLCanvasElement>('canvas.ritual-canvas');
      if (root && field?.width) root.querySelectorAll<HTMLCanvasElement>('canvas[data-tile]').forEach(canvas => {
        const tile = Number(canvas.dataset.tile), width = field.width / columns, height = field.height / rows;
        if (canvas.width !== Math.round(width)) canvas.width = Math.round(width);
        if (canvas.height !== Math.round(height)) canvas.height = Math.round(height);
        canvas.getContext('2d')?.drawImage(field, tile % columns * width, Math.floor(tile / columns) * height, width, height, 0, 0, canvas.width, canvas.height);
      });
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [rows, columns]);
  const moveTile = (from: number, to: number) => {
    const current = tilesRef.current;
    if (from === to || current[to] === to) return;
    const next = [...current]; [next[from], next[to]] = [next[to]!, next[from]!];
    setTiles(next);
    if (next.every((tile, index) => tile === index)) window.setTimeout(onSolved, 0);
  };
  return <div ref={rootRef} class="puzzle-prison-overlay" role="group" aria-label="Puzzle Prison viewport puzzle" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
    {tiles.map((tile, slot) => tile === slot ? <div key={tile} class="puzzle-prison-open" aria-hidden="true" /> : <button key={tile} type="button" class={`puzzle-prison-tile${dragging === slot ? ' dragging' : ''}`} data-puzzle-slot={slot}
      aria-label={`Puzzle tile ${tile + 1}`} onPointerDown={event => { setDragging(slot); (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); }}
      onPointerMove={event => { const button = event.currentTarget as HTMLElement; if (!button.hasPointerCapture(event.pointerId)) return; const box = button.parentElement!.getBoundingClientRect(); const cellWidth = box.width / columns, cellHeight = box.height / rows;
        button.style.transform = `translate(${event.clientX - box.left - (slot % columns + .5) * cellWidth}px, ${event.clientY - box.top - (Math.floor(slot / columns) + .5) * cellHeight}px) scale(.96)`; }}
      onPointerUp={event => {
        const button = event.currentTarget as HTMLElement;
        const rect = button.parentElement?.getBoundingClientRect();
        button.style.transform = '';
        if (rect) {
          const cellWidth = rect.width / columns, cellHeight = rect.height / rows;
          const col = Math.floor((event.clientX - rect.left) / cellWidth), row = Math.floor((event.clientY - rect.top) / cellHeight);
          const near = Math.abs(event.clientX - rect.left - (col + .5) * cellWidth) < cellWidth * .4 && Math.abs(event.clientY - rect.top - (row + .5) * cellHeight) < cellHeight * .4;
          if (near && col >= 0 && col < columns && row >= 0 && row < rows) moveTile(slot, row * columns + col);
        }
        setDragging(null);
      }} onPointerCancel={event => { (event.currentTarget as HTMLElement).style.transform = ''; setDragging(null); }}><canvas data-tile={tile} aria-hidden="true" /></button>)}
  </div>;
}
