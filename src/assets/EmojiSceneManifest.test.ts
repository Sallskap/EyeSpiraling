import { describe, expect, it } from 'vitest';
import catalog from '../data/generated/emoji_catalog.json';
import { AssetRegistry, assetRegistry, registerEmojiAssets } from './AssetRegistry';
import { emojiSceneManifest, manifestSceneIds } from './EmojiSceneManifest';

describe('Emoji scene asset manifest', () => {
  it('resolves every scene ID and every catalog primitive, reporting only the absent upstream primitive as a placeholder', () => {
    registerEmojiAssets(catalog);
    const report = assetRegistry.validateManifest(emojiSceneManifest);
    expect(report.unresolved).toEqual([]);
    expect(manifestSceneIds.size).toBe(emojiSceneManifest.length);
    expect(report.placeholders).toEqual(['OPENMOJI_1F9D1-200D-1F91D']);
  });

  it('supports replacing a registry visual by key without changing the manifest composition graph', () => {
    const registry = new AssetRegistry();
    const original = emojiSceneManifest.find((asset) => asset.id === 'SPRITE_CULT_LILITH')!;
    registry.register(original);
    const graph = registry.resolve(original.id)?.composition;
    registry.register({ ...original, src: '/custom/lilith.svg' });
    expect(registry.resolve(original.id)?.src).toBe('/custom/lilith.svg');
    expect(registry.resolve(original.id)?.composition).toEqual(graph);
  });

  it('marks effect and emblem rows as explicit placeholders', () => {
    for (const id of ['FX_BUBBLE_SPHERE','FX_TENTACLE_OVERLAY','UI_PINBALL_BALL','ICON_CULT_LILITH']) {
      expect(assetRegistry.resolve(id)?.kind).toBe('placeholder');
    }
  });
});
