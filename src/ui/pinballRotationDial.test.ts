import { describe, expect, it } from 'vitest';
import { beginRotationDial, finishRotationDial, rotationDialAngle, snapRotationDialAngle, updateRotationDial } from './pinballRotationDial';

describe('Pinball held rotation dial', () => {
  it('maps pointer positions to normalized degrees and supports modifier snapping', () => {
    expect(rotationDialAngle(10, 0, 0, 0)).toBe(0);
    expect(rotationDialAngle(0, 10, 0, 0)).toBe(90);
    expect(rotationDialAngle(-10, 0, 0, 0)).toBe(180);
    expect(snapRotationDialAngle(359)).toBe(0);
    const state = updateRotationDial({ partId: 8, startDeg: 11, currentDeg: 11 }, 41, true);
    expect(state).toEqual({ partId: 8, startDeg: 11, currentDeg: 45 });
    expect(updateRotationDial(state, 46, false).currentDeg).toBe(46);
  });

  it('commits on release and restores the starting angle on cancellation', () => {
    const held = updateRotationDial(beginRotationDial(9, 725), 48, false);
    expect(held).toEqual({ partId: 9, startDeg: 5, currentDeg: 48 });
    expect(finishRotationDial(held, false)).toEqual({ state: null, committedDeg: 48 });
    expect(finishRotationDial(held, true)).toEqual({ state: null, restoreDeg: 5 });
  });

  it('wires held pointer updates and the oriented part preview into Scanner 1', async () => {
    const { readFileSync } = await import('node:fs');
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    const scanner = readFileSync(new URL('./BottomScanner.tsx', import.meta.url), 'utf8');
    expect(app).toContain('onPointerDown={event => beginPartRotation(part, event)}');
    expect(app).toContain('onPointerMove={event => movePartRotation(part, event)}');
    expect(app).toContain('previewPinballPart({ ...part, rotationDeg: next.currentDeg');
    expect(scanner).toContain('scanner-pinball-part-preview');
    expect(scanner).toContain('partPreview.rotationDeg}deg');
  });
});
