import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeSvgColor, COLOR_ANALYSIS_VERSION, colorCategoriesFromText, validateCatalog, type ColorAnalysis } from '../src/data/openmoji_loader';
import { COLOR_CATEGORIES, type EmojiEntity } from '../src/data/emoji_taxonomy';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(root, 'src/data/generated/emoji_catalog.json');
const assetRoot = path.join(root, 'public/assets/openmoji');
const catalog = JSON.parse(await readFile(catalogPath, 'utf8')) as EmojiEntity[];
const colorCache: Record<string, ColorAnalysis> = {};
const cachePath = path.join(root, 'src/data/generated/color_cache.json');
const previousCache = JSON.parse(await readFile(cachePath, 'utf8')) as Record<string, ColorAnalysis>;

for (const emoji of catalog) {
  const svg = await readFile(path.join(assetRoot, `${emoji.hexcode}.svg`), 'utf8');
  const sourceSha256 = createHash('sha256').update(svg).digest('hex');
  const cached = previousCache[emoji.hexcode];
  const analysis = cached?.sourceSha256 === sourceSha256 && cached.analysisVersion === COLOR_ANALYSIS_VERSION ? cached : analyzeSvgColor(svg);
  const found = new Set([...analysis.colorCategories, ...colorCategoriesFromText(`${emoji.annotation} ${emoji.tags.join(' ')}`)]);
  if (found.size > 1) found.add('Multi-color');
  emoji.colorCategories = COLOR_CATEGORIES.filter((category) => found.has(category));
  if (!emoji.colorCategories.length) emoji.colorCategories = ['White'];
  colorCache[emoji.hexcode] = analysis;
}
validateCatalog(catalog);

const summaryPath = path.join(root, 'src/data/generated/emoji_category_summary.json');
const summary = JSON.parse(await readFile(summaryPath, 'utf8')) as { countsByColorCategory: Record<string, number> };
summary.countsByColorCategory = Object.fromEntries(COLOR_CATEGORIES.map((category) => [category, catalog.filter((emoji) => emoji.colorCategories.includes(category)).length]));
await writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
await writeFile(path.join(root, 'public/data/emoji_catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);
await writeFile(cachePath, `${JSON.stringify(colorCache, null, 2)}\n`);
await writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
console.info(`Reclassified fill colors for ${catalog.length} emojis, excluding OpenMoji line-art groups.`);
