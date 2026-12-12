/** Visual assets are resolved by key so game state never depends on filenames. */
export type AssetId = string;

export interface AssetDefinition {
  readonly id: AssetId;
  readonly kind: 'emoji' | 'scene' | 'placeholder';
  readonly label: string;
  readonly emoji?: string;
  readonly src?: string;
  readonly directive?: string;
  readonly composition?: readonly SceneLayer[];
}

export interface SceneLayer {
  readonly assetId: AssetId;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotation: number;
}

export function emojiAssetId(hexcode: string): AssetId {
  return `OPENMOJI_${hexcode.toUpperCase()}`;
}

export class AssetRegistry {
  private readonly assets = new Map<AssetId, AssetDefinition>();

  register(asset: AssetDefinition): void {
    this.assets.set(asset.id, asset);
  }

  resolve(id: AssetId): AssetDefinition | undefined {
    return this.assets.get(id);
  }

  list(): readonly AssetDefinition[] {
    return [...this.assets.values()];
  }

  registerManifest(assets: readonly AssetDefinition[]): void {
    for (const asset of assets) {
      const existing = this.resolve(asset.id);
      if (!existing) this.register(asset);
      else if (!existing.composition) this.register({ ...existing, ...asset, src: existing.src ?? asset.src, composition: asset.composition });
      for (const layer of asset.composition ?? []) {
        if (!this.resolve(layer.assetId)) this.register({ id: layer.assetId, kind: 'placeholder', label: `Unresolved OpenMoji ${layer.assetId.slice('OPENMOJI_'.length)}` });
      }
    }
  }

  validateManifest(assets: readonly AssetDefinition[]): { unresolved: string[]; placeholders: string[] } {
    const unresolved: string[] = [];
    const placeholders: string[] = [];
    for (const asset of assets) {
      if (!this.resolve(asset.id)) unresolved.push(asset.id);
      for (const layer of asset.composition ?? []) {
        const primitive = this.resolve(layer.assetId);
        if (!primitive) unresolved.push(layer.assetId);
        else if (primitive.kind === 'placeholder') placeholders.push(layer.assetId);
      }
    }
    return { unresolved, placeholders: [...new Set(placeholders)] };
  }
}

export const assetRegistry = new AssetRegistry();
assetRegistry.register({ id: 'UI_SCANNER_CHIP', kind: 'placeholder', label: 'Scanner chip' });
assetRegistry.register({ id: 'UI_HEART_FULL', kind: 'emoji', label: 'Heart', src: '/assets/openmoji/2764.svg' });
assetRegistry.register({ id: 'UI_HEART_EMPTY', kind: 'emoji', label: 'Empty heart', src: '/assets/openmoji/1F5A4.svg' });
assetRegistry.register({ id: 'UI_SOUL_ICON', kind: 'emoji', label: 'Soul', src: '/assets/openmoji/1F47B.svg' });
assetRegistry.register({ id: 'UI_TENTACLE', kind: 'emoji', label: 'Tentacle', src: '/assets/openmoji/1F419.svg' });

import { emojiSceneManifest } from './EmojiSceneManifest';
assetRegistry.registerManifest(emojiSceneManifest);

export function registerEmojiAssets(entries: readonly { hexcode: string; annotation: string; assetPath: string }[]): void {
  for (const entry of entries) {
    assetRegistry.register({
      id: emojiAssetId(entry.hexcode), kind: 'emoji', label: entry.annotation,
      src: entry.assetPath,
    });
  }
}
