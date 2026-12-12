import { assetRegistry, type AssetDefinition } from '../assets/AssetRegistry';
import { manifestSceneIds } from '../assets/EmojiSceneManifest';

export function AssetGallery({ onClose }: { onClose: () => void }) {
  const scenes = assetRegistry.list().filter((asset) => manifestSceneIds.has(asset.id)).sort((a, b) => a.id.localeCompare(b.id));
  return (
    <section class="gallery-backdrop" role="dialog" aria-modal="true" aria-label="Asset manifest debug gallery">
      <div class="gallery-panel">
        <header><div><p class="eyebrow">MILESTONE 8 · MANIFEST DEBUG</p><h2>Emoji Composition Gallery</h2><p>{scenes.length} scene, sprite, ending, and placeholder entries</p></div><button onClick={onClose}>CLOSE ×</button></header>
        <div class="gallery-grid">{scenes.map((asset) => <GalleryCard key={asset.id} asset={asset} />)}</div>
      </div>
    </section>
  );
}

function GalleryCard({ asset }: { asset: AssetDefinition }) {
  const layers = asset.composition ?? [];
  return (
    <article class="gallery-card">
      <div class="gallery-preview">{layers.map((layer, index) => {
        const primitive = assetRegistry.resolve(layer.assetId);
        return primitive?.src
          ? <img key={`${layer.assetId}-${index}`} src={primitive.src} alt="" style={{ left: `${layer.x}%`, top: `${layer.y}%`, transform: `translate(-50%, -50%) rotate(${layer.rotation}deg) scale(${layer.scale})` }} />
          : <span key={`${layer.assetId}-${index}`} class="gallery-missing" title={layer.assetId}>◇</span>;
      })}</div>
      <strong>{asset.label}</strong><code>{asset.id}</code><small>{layers.length} OpenMoji layers · {asset.kind === 'placeholder' ? 'placeholder composition' : 'scene composition'}</small>
      {asset.directive && <p>{asset.directive}</p>}
    </article>
  );
}
