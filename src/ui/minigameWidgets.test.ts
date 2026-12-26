import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chessPieceGlyph } from './ChessWidget';

const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
const dock = readFileSync(new URL('./useDraggableDock.ts', import.meta.url), 'utf8');
const chess = readFileSync(new URL('./ChessWidget.tsx', import.meta.url), 'utf8');
const pool = readFileSync(new URL('./PoolWidget.tsx', import.meta.url), 'utf8');

describe('Chess and Pool widget presentation', () => {
  it('renders distinct King and Queen glyphs for both sides', () => {
    expect(chessPieceGlyph('white', 'K')).toBe('♔');
    expect(chessPieceGlyph('white', 'Q')).toBe('♕');
    expect(chessPieceGlyph('black', 'K')).toBe('♚');
    expect(chessPieceGlyph('black', 'Q')).toBe('♛');
    expect(new Set(['K', 'Q'].map(kind => chessPieceGlyph('white', kind as 'K' | 'Q'))).size).toBe(2);
  });

  it('gives Mina’s bubbles their own movable panel', () => { expect(app).toContain("useDraggableDock('mines', minesRef.current !== null)"); expect(app).toContain('panelRef={minesDock.panelRef} handleRef={minesDock.handleRef}'); expect(app).toContain('mines.tick(minigameDelta)'); expect(styles).toMatch(/\.mines-board\{[^}]*grid-template-columns:repeat\(var\(--side,6\),minmax\(0,1fr\)\)/); });

  it('keeps chess cells square in a compact 8-by-8 board with centered pieces', () => {
    expect(styles).toMatch(/\.chess-board\{[^}]*width:min\(100%,336px\)[^}]*aspect-ratio:1[^}]*grid-template-columns:repeat\(8,minmax\(0,1fr\)\)[^}]*grid-template-rows:repeat\(8,minmax\(0,1fr\)\)/);
    const cell = styles.match(/\.chess-board button\{([^}]+)\}/)?.[1] ?? '';
    expect(cell).toMatch(/aspect-ratio:1/);
    expect(cell).toMatch(/display:grid/);
    expect(cell).toMatch(/place-items:center/);
    expect(cell).toMatch(/width:100%/);
    expect(cell).toMatch(/height:100%/);
    expect(chess).toContain('class={`chess-piece ${piece.side}');
  });

  it('registers both widgets as movable shared HUD panels with header drag handles', () => {
    expect(app).toContain("useDraggableDock('chess'");
    expect(app).toContain("useDraggableDock('pool'");
    expect(app).toContain('panelRef={chessDock.panelRef} handleRef={chessDock.handleRef}');
    expect(app).toContain('panelRef={poolDock.panelRef} handleRef={poolDock.handleRef}');
    for (const source of [chess, pool]) {
      expect(source).toContain('panel-card dockable-panel');
      expect(source).toContain('class="drag-grip"');
      expect(source).toContain('ref={panelRef}');
      expect(source).toContain('dock-secondary-grip');
    }
  });

  it('keeps Chess and Pool dock listeners attached in TEST shops so preview panels remain movable', () => {
    expect(app).toContain("useDraggableDock('chess', chessRef.current !== null)");
    expect(app).toContain("useDraggableDock('pool', poolRef.current !== null)");
    expect(app).not.toContain("chessRef.current !== null && !testShopActive");
    expect(app).not.toContain("poolRef.current !== null && !testShopActive");
    expect(dock).toContain("handle.addEventListener('pointerdown', begin)");
    expect(dock).toContain("window.addEventListener('pointermove', move)");
    expect(dock).toContain('record.save();');
  });

  it('shows the aiming cue on the pool table and keeps pool sizing proportional', () => {
    expect(pool).toContain('game.cueStickGeometry');
    expect(pool).toContain('class="pool-cue"');
    expect(styles).toContain('.solo-pool-widget svg{display:block;width:100%;aspect-ratio:25/14;height:auto');
  });

  it('prevents Pool text selection and captures aim drags without changing dock grips or scoring wiring', () => {
    expect(styles).toMatch(/\.solo-pool-widget,\.solo-pool-widget \*\{[^}]*user-select:none[^}]*-webkit-user-select:none/);
    expect(styles).toContain('touch-action:none;cursor:crosshair');
    expect(pool).toContain("addEventListener('selectstart', preventSelection)");
    expect(pool).toContain("addEventListener('dragstart', preventSelection)");
    expect(pool).toContain('setPointerCapture(event.pointerId)');
    expect(pool).toContain('releasePointerCapture(pointerId)');
    expect(pool).toContain('onPointerCancel=');
    expect(pool).toContain('game.cancelAim()');
    expect(pool).toContain('class="drag-grip dock-secondary-grip"');
    expect(pool).toContain('class="drag-grip"');
    expect(pool).toContain('game.scoreboard.playerScore');
    expect(pool).toContain('game.shotRemainingMs');
  });
});
