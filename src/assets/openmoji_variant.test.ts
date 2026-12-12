import { describe, expect, it } from 'vitest';
import { openMojiLineArtSvg } from './openmoji_variant';

describe('OpenMoji monochrome variant', () => {
  it('keeps transparent black line art and removes colored fills', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><g id="color"><circle fill="#FCEA2B"/></g><g id="line"><g><path fill="none" stroke="#000000"/></g></g></svg>';
    const result = openMojiLineArtSvg(svg);
    expect(result).toContain('id="line"');
    expect(result).toContain('stroke="#000000"');
    expect(result).not.toContain('id="color"');
    expect(result).not.toContain('#FCEA2B');
  });

  it('returns null when the source has no line group', () => {
    expect(openMojiLineArtSvg('<svg viewBox="0 0 1 1"><g id="color"/></svg>')).toBeNull();
  });
});
