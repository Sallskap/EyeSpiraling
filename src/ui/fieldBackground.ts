import type { CultId } from '../core/RoundEngine';
import { COLOR_REFERENCES, type ColorCategory, type EmojiEntity } from '../data/emoji_taxonomy';
import { assetRegistry, emojiAssetId } from '../assets/AssetRegistry';

const CULT_BACKGROUNDS: Record<CultId | 'HOMECOMING', string> = {
  LILITH: '#09090b',
  CTHULHU: '#237040',
  TECH: '#f5f5f0',
  HASTUR: '#e9c632',
  BROTHERHOOD: '#234d9a',
  NYARLATHOTEP: '#a92935',
  TEST: '#282828',
  HOMECOMING: '#693493',
};

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const emojiLuminance = new Map<ColorCategory, number>(
  Object.entries(COLOR_REFERENCES).map(([color, hex]) => [color as ColorCategory, relativeLuminance(hex)]),
);

export function fieldBackground(
  theme: CultId | 'HOMECOMING',
  emojis: readonly Pick<EmojiEntity, 'colorCategories'>[],
  monochrome: boolean,
): { color: string; light: boolean } {
  const base = CULT_BACKGROUNDS[theme];
  const inverse = `#${(0xffffff ^ parseInt(base.slice(1), 16)).toString(16).padStart(6, '0')}`;
  const baseLight = relativeLuminance(base);
  const inverseLight = relativeLuminance(inverse);
  let baseLowContrast = 0;
  let inverseLowContrast = 0;
  for (const emoji of emojis) {
    // The monochrome field draws only the black OpenMoji line-art layer.
    const colors = monochrome ? [0] : emoji.colorCategories.flatMap((color) => emojiLuminance.get(color) ?? []);
    if (!colors.length) continue;
    if (colors.every((color) => contrast(color, baseLight) < 2.5)) baseLowContrast += 1;
    if (colors.every((color) => contrast(color, inverseLight) < 2.5)) inverseLowContrast += 1;
  }
  if (inverseLowContrast < baseLowContrast) return { color: inverse, light: inverseLight > 0.179 };
  return { color: base, light: baseLight > 0.179 };
}

const pixelColors = new Map<string, readonly number[]>();
async function visiblePixels(hexcode: string): Promise<readonly number[]> {
  const cached = pixelColors.get(hexcode);
  if (cached) return cached;
  const src = assetRegistry.resolve(emojiAssetId(hexcode))?.src;
  if (!src || typeof Image === 'undefined') return [];
  const image = new Image(); image.src = src;
  await new Promise<void>((resolve) => { if (image.complete) resolve(); else { image.onload = () => resolve(); image.onerror = () => resolve(); } });
  if (!image.naturalWidth) return [];
  const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 32;
  const context = canvas.getContext('2d', { willReadFrequently: true }); if (!context) return [];
  context.drawImage(image, 0, 0, 32, 32);
  const data = context.getImageData(0, 0, 32, 32).data; const colors: number[] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) colors.push((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  pixelColors.set(hexcode, colors); return colors;
}

/** Selects the theme or its inverse using the majority of visible asset pixels. */
export async function fieldBackgroundFromAssets(theme: CultId | 'HOMECOMING', emojis: readonly EmojiEntity[], monochrome: boolean) {
  const base = CULT_BACKGROUNDS[theme];
  const inverse = `#${(0xffffff ^ parseInt(base.slice(1), 16)).toString(16).padStart(6, '0')}`;
  const lowContrastCount = async (background: string) => {
    const bg = parseInt(background.slice(1), 16);
    let count = 0;
    for (const emoji of emojis) {
      const pixels = monochrome ? [0x000000] : await visiblePixels(emoji.hexcode);
      if (pixels.length && pixels.filter((color) => {
        const distance = Math.hypot(((color >> 16) & 255) - ((bg >> 16) & 255), ((color >> 8 & 255) - (bg >> 8 & 255)), ((color & 255) - (bg & 255)));
        return distance < 92;
      }).length / pixels.length > 0.5) count += 1;
    }
    return count;
  };
  const [baseCount, inverseCount] = await Promise.all([lowContrastCount(base), lowContrastCount(inverse)]);
  const color = inverseCount < baseCount ? inverse : base;
  return { color, light: relativeLuminance(color) > 0.179 };
}
