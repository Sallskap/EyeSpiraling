import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import {
  APPROVED_EXTRA_GROUPS, COLOR_CATEGORIES, COLOR_REFERENCES, PRIMARY_CATEGORIES, SUB_CATEGORIES,
  classifyPrimaryCategories, classifySubcategories, type ColorCategory, type EmojiEntity,
} from './emoji_taxonomy';

export interface OpenMojiSourceRecord {
  hexcode?: string;
  emoji?: string;
  group?: string;
  subgroups?: string;
  annotation?: string;
  tags?: string;
  openmoji_tags?: string;
}

export interface ReviewItem {
  hexcode?: string;
  annotation?: string;
  group?: string;
  subgroup?: string;
  reason: string;
  status: 'excluded' | 'unsupported' | 'unclassified' | 'missing';
}

export interface CatalogReview {
  sourceVersion: string;
  missingAssets: ReviewItem[];
  duplicateIds: string[];
  unmappedSourceGroups: string[];
  ambiguousTaxonomyAssignments: ReviewItem[];
  missingClassifications: ReviewItem[];
  failedColorAnalysis: ReviewItem[];
  excludedEntries: ReviewItem[];
  unsupportedEntries: ReviewItem[];
}

export interface ColorAnalysis {
  colorCategories: ColorCategory[];
  bucketShares: Partial<Record<Exclude<ColorCategory, 'Multi-color'>, number>>;
  analyzedPixels: number;
  sourceSha256: string;
  analysisVersion: typeof COLOR_ANALYSIS_VERSION;
}

export interface CatalogSummary {
  sourceVersion: string;
  sourceRecords: number;
  eligible: number;
  imported: number;
  rejected: number;
  countsByPrimaryCategory: Record<string, number>;
  countsBySubCategory: Record<string, number>;
  countsByColorCategory: Record<string, number>;
}

export interface CatalogBuildResult {
  catalog: EmojiEntity[];
  review: CatalogReview;
  colorCache: Record<string, ColorAnalysis>;
  summary: CatalogSummary;
}

export const COLOR_ANALYSIS_VERSION = 6;

const NAMED_COLOR_WORDS: Readonly<Record<string, readonly ColorCategory[]>> = {
  yellow: ['Yellow'], gold: ['Yellow'], golden: ['Yellow'],
  red: ['Red'], crimson: ['Red'], scarlet: ['Red'], maroon: ['Red'], burgundy: ['Red'],
  green: ['Green'], lime: ['Green'], olive: ['Green'],
  orange: ['Orange'], amber: ['Orange'], copper: ['Orange'],
  pink: ['Pink'], fuchsia: ['Pink', 'Purple'], magenta: ['Pink', 'Purple'],
  blue: ['Blue'], navy: ['Blue'], azure: ['Blue'], cyan: ['Blue', 'Green'], teal: ['Blue', 'Green'], turquoise: ['Blue', 'Green'],
  purple: ['Purple'], violet: ['Purple'], lavender: ['Purple'],
  black: ['Black'], white: ['White'], ivory: ['White'], cream: ['White'],
  brown: ['Brown'], tan: ['Brown'], beige: ['Brown'],
  grey: ['Grey'], gray: ['Grey'], silver: ['Grey'],
  rainbow: ['Multi-color'], multicolor: ['Multi-color'],
};

export function colorCategoriesFromText(text: string): ColorCategory[] {
  const colorWords = Object.keys(NAMED_COLOR_WORDS).join('|');
  const lineTerms = 'outline(?:d|s)?|line(?:s)?|stroke(?:s)?|border(?:s)?|contour(?:s)?|line-art';
  const lineArtColor = new RegExp(`\\b(?:${colorWords})\\s+(?:${lineTerms})\\b|\\b(?:${lineTerms})\\s+(?:${colorWords})\\b`, 'gi');
  const words = text.toLowerCase().replace(lineArtColor, ' ').match(/[a-z]+/g) ?? [];
  const found = new Set<ColorCategory>();
  for (const word of words) for (const category of NAMED_COLOR_WORDS[word] ?? []) found.add(category);
  if (found.size > 1) found.add('Multi-color');
  return COLOR_CATEGORIES.filter((category) => found.has(category));
}

function mergeColorCategories(...groups: readonly ColorCategory[][]): ColorCategory[] {
  const found = new Set(groups.flat());
  if (found.size > 1) found.add('Multi-color');
  return COLOR_CATEGORIES.filter((category) => found.has(category));
}

function hexToLab(hex: string): [number, number, number] {
  const raw = hex.replace('#', '');
  const rgb = [0, 2, 4].map((offset) => Number.parseInt(raw.slice(offset, offset + 2), 16) / 255);
  const linear = rgb.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = linear as [number, number, number];
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = (r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (value: number) => value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116;
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const paletteLabs = Object.entries(COLOR_REFERENCES).map(([category, hex]) => [category, hexToLab(hex)] as const);
function nearestColor(r: number, g: number, b: number): Exclude<ColorCategory, 'Multi-color'> {
  const hex = `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
  const [l, a, bb] = hexToLab(hex);
  let best: Exclude<ColorCategory, 'Multi-color'> = 'Grey';
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [category, lab] of paletteLabs) {
    const distance = Math.hypot(l - lab[0], a - lab[1], bb - lab[2]);
    if (distance < bestDistance) { bestDistance = distance; best = category as Exclude<ColorCategory, 'Multi-color'>; }
  }
  return best;
}

export function analyzeSvgColor(svg: string): ColorAnalysis {
  const renderPixels = (source: string) => new Resvg(source, { fitTo: { mode: 'width', value: 96 } }).render().pixels;
  const hasVisiblePixels = (pixels: Uint8Array) => pixels.some((alpha, i) => i % 4 === 3 && alpha !== 0);
  const colorLayers = removeLineArtGroups(svg);
  // Some OpenMoji assets put black contours directly on their colored shapes.
  const withoutBlackStrokes = colorLayers.replace(/(\sstroke\s*=\s*)(["'])(?:#000(?:000)?|black)\2/gi, '$1$2none$2');
  let pixels = renderPixels(withoutBlackStrokes);
  if (withoutBlackStrokes !== colorLayers && !hasVisiblePixels(pixels)) {
    pixels = renderPixels(colorLayers);
  }
  const counts = new Map<Exclude<ColorCategory, 'Multi-color'>, number>();
  let analyzedPixels = 0;
  let totalCoverage = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, alpha] = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
    if (alpha === 0) continue;
    // Resvg stores RGB premultiplied by alpha. Undo this before classifying edge pixels.
    const scale = 255 / alpha;
    const category = nearestColor(Math.round(r * scale), Math.round(g * scale), Math.round(b * scale));
    counts.set(category, (counts.get(category) ?? 0) + alpha);
    totalCoverage += alpha;
    analyzedPixels += 1;
  }
  if (!analyzedPixels) {
    if (!hasVisiblePixels(renderPixels(svg))) throw new Error('SVG has no visible pixels to analyze');
    const sourceSha256 = createHash('sha256').update(svg).digest('hex');
    return { colorCategories: ['White'], bucketShares: {}, analyzedPixels: 0, sourceSha256, analysisVersion: COLOR_ANALYSIS_VERSION };
  }
  const bucketShares: ColorAnalysis['bucketShares'] = {};
  for (const [category, count] of counts) bucketShares[category] = count / totalCoverage;
  const dominant = [...counts.entries()]
    .filter(([, count]) => count / totalCoverage >= 0.15)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const visible = [...counts.entries()].filter(([, count]) => count / totalCoverage >= 0.05).map(([category]) => category);
  const selected = mergeColorCategories(visible, dominant.length >= 3 ? ['Multi-color'] : []);
  const colorCategories = selected.length ? selected : [[...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]];
  return {
    colorCategories, bucketShares, analyzedPixels,
    sourceSha256: createHash('sha256').update(svg).digest('hex'), analysisVersion: COLOR_ANALYSIS_VERSION,
  };
}

/** Omit OpenMoji's line-art layers from color analysis. */
function removeLineArtGroups(svg: string): string {
  let result = '';
  let keepFrom = 0;
  let depth = 0;
  for (const { 0: tag, index } of svg.matchAll(/<\/?g(?=[\s/>])[^>]*>/gi)) {
    const end = index + tag.length;
    const selfClosing = tag.endsWith('/>');
    if (depth > 0) {
      if (tag.startsWith('</')) depth -= 1;
      else if (!selfClosing) depth += 1;
      if (depth === 0) keepFrom = end;
    } else if (/\sid\s*=\s*["'](?:line|line-supplement)["']/i.test(tag)) {
      result += svg.slice(keepFrom, index);
      if (selfClosing) keepFrom = end;
      else depth = 1;
    }
  }
  return result + svg.slice(keepFrom);
}

export async function parseOpenMojiJson(path: string): Promise<OpenMojiSourceRecord[]> {
  const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error(`Expected OpenMoji JSON array at ${path}`);
  return parsed as OpenMojiSourceRecord[];
}

export function isBannedSource(record: OpenMojiSourceRecord, assetPath: string): boolean {
  const group = (record.group ?? '').toLowerCase();
  const subgroup = (record.subgroups ?? '').toLowerCase();
  return assetPath.split(/[\\/]/).some((part) => part.toLowerCase() === 'brand')
    || group.includes('brand') || subgroup.includes('brand');
}

export function buildCatalog(
  records: readonly OpenMojiSourceRecord[],
  assetPaths: ReadonlyMap<string, string>,
  readSvg: (path: string) => Promise<string>,
  sourceVersion: string,
  previousColorCache: Record<string, ColorAnalysis> = {},
): Promise<CatalogBuildResult> {
  return buildCatalogInternal(records, assetPaths, readSvg, sourceVersion, previousColorCache);
}

async function buildCatalogInternal(
  records: readonly OpenMojiSourceRecord[],
  assetPaths: ReadonlyMap<string, string>,
  readSvg: (path: string) => Promise<string>,
  sourceVersion: string,
  previousColorCache: Record<string, ColorAnalysis>,
): Promise<CatalogBuildResult> {
  const review: CatalogReview = {
    sourceVersion, missingAssets: [], duplicateIds: [], unmappedSourceGroups: [],
    ambiguousTaxonomyAssignments: [], missingClassifications: [], failedColorAnalysis: [],
    excludedEntries: [], unsupportedEntries: [],
  };
  const catalog: EmojiEntity[] = [];
  const colorCache: Record<string, ColorAnalysis> = {};
  const seen = new Set<string>();
  const unmappedGroups = new Set<string>();

  for (const record of records) {
    const hexcode = record.hexcode?.toUpperCase();
    const group = record.group ?? '';
    const subgroup = record.subgroups ?? '';
    const annotation = record.annotation ?? '';
    if (!hexcode || !record.emoji || !annotation || !group || !subgroup) {
      review.missingClassifications.push({ hexcode, annotation, group, subgroup, reason: 'Required OpenMoji metadata field is missing', status: 'unclassified' });
      continue;
    }
    if (seen.has(hexcode)) { review.duplicateIds.push(hexcode); continue; }
    seen.add(hexcode);
    const assetPath = assetPaths.get(hexcode);
    if (!assetPath) {
      review.missingAssets.push({ hexcode, annotation, group, subgroup, reason: 'No matching official color SVG asset', status: 'missing' });
      continue;
    }
    if (isBannedSource(record, assetPath)) {
      review.excludedEntries.push({ hexcode, annotation, group, subgroup, reason: 'Brand group/path is excluded by project policy', status: 'excluded' });
      continue;
    }
    const effectiveGroup = group === 'extras-openmoji' ? subgroup : group;
    if (group === 'extras-openmoji' && !APPROVED_EXTRA_GROUPS.has(effectiveGroup)) {
      review.excludedEntries.push({ hexcode, annotation, group, subgroup, reason: 'Extras subgroup is outside the approved allowlist', status: 'excluded' });
      continue;
    }
    const tags = [record.tags, record.openmoji_tags].filter(Boolean).join(',');
    const primaryCategories = classifyPrimaryCategories(effectiveGroup, subgroup, annotation, hexcode, tags);
    const subCategories = classifySubcategories(subgroup, annotation, effectiveGroup, hexcode, tags);
    if (!primaryCategories.length || !subCategories.length) {
      if (!primaryCategories.length && !APPROVED_EXTRA_GROUPS.has(effectiveGroup)) unmappedGroups.add(group);
      const item = { hexcode, annotation, group, subgroup, reason: !primaryCategories.length && !subCategories.length ? 'Primary and subcategories could not be assigned' : !primaryCategories.length ? 'Primary category has no source-group mapping' : 'Subcategories have no explicit mapping', status: 'unclassified' as const };
      review.ambiguousTaxonomyAssignments.push(item);
      continue;
    }
    try {
      const svg = await readSvg(assetPath);
      const sourceSha256 = createHash('sha256').update(svg).digest('hex');
      const cached = previousColorCache[hexcode];
      const colors = cached?.sourceSha256 === sourceSha256 && cached.analysisVersion === COLOR_ANALYSIS_VERSION ? cached : analyzeSvgColor(svg);
      const namedColors = colorCategoriesFromText(`${annotation} ${tags}`);
      const colorCategories = mergeColorCategories(colors.colorCategories, namedColors);
      colorCache[hexcode] = colors;
      catalog.push({
        hexcode, character: record.emoji, annotation, assetPath: `/assets/openmoji/${hexcode}.svg`,
        openmojiGroup: group, openmojiSubgroup: subgroup,
        primaryCategories, subCategories,
        colorCategories,
        tags: [...new Set(tags.split(',').map((tag) => tag.trim()).filter(Boolean))].sort(),
      });
    } catch (error) {
      review.failedColorAnalysis.push({ hexcode, annotation, group, subgroup, reason: error instanceof Error ? error.message : String(error), status: 'unsupported' });
      review.unsupportedEntries.push({ hexcode, annotation, group, subgroup, reason: 'SVG color analysis failed; asset retained for review', status: 'unsupported' });
    }
  }
  review.unmappedSourceGroups = [...unmappedGroups].sort();
  catalog.sort((a, b) => a.hexcode.localeCompare(b.hexcode));
  const count = (items: readonly string[], categories: readonly string[]) => Object.fromEntries(categories.map((key) => [key, items.filter((item) => item === key).length]));
  const summary: CatalogSummary = {
    sourceVersion, sourceRecords: records.length, eligible: catalog.length + review.ambiguousTaxonomyAssignments.length + review.missingAssets.length,
    imported: catalog.length,
    rejected: review.excludedEntries.length + review.unsupportedEntries.length + review.missingClassifications.length,
    countsByPrimaryCategory: count(catalog.flatMap((item) => item.primaryCategories), PRIMARY_CATEGORIES.filter((item) => item !== 'Recent')),
    countsBySubCategory: count(catalog.flatMap((item) => item.subCategories), SUB_CATEGORIES),
    countsByColorCategory: count(catalog.flatMap((item) => item.colorCategories), COLOR_CATEGORIES),
  };
  return { catalog, review, colorCache, summary };
}

export function validateCatalog(catalog: readonly EmojiEntity[]): void {
  const ids = new Set<string>();
  for (const item of catalog) {
    if (!item.hexcode || !item.character || !item.annotation || !item.assetPath || !item.openmojiGroup || !item.openmojiSubgroup) {
      throw new Error(`Catalog entry ${item.hexcode || '(missing hexcode)'} is missing a required field`);
    }
    if (ids.has(item.hexcode)) throw new Error(`Duplicate catalog ID ${item.hexcode}`);
    ids.add(item.hexcode);
    if (!item.primaryCategories.length || item.primaryCategories.some((category) => !(PRIMARY_CATEGORIES as readonly string[]).includes(category) || (category as string) === 'Recent')) throw new Error(`Invalid static primary categories for ${item.hexcode}`);
    if (!item.subCategories.length || item.subCategories.some((category) => !(SUB_CATEGORIES as readonly string[]).includes(category))) throw new Error(`Invalid subcategories for ${item.hexcode}`);
    if (!item.colorCategories.length || item.colorCategories.some((color) => !(COLOR_CATEGORIES as readonly string[]).includes(color))) throw new Error(`Invalid color category for ${item.hexcode}`);
    if (item.colorCategories.length > 1 && !item.colorCategories.includes('Multi-color')) throw new Error(`Multiple colors must include Multi-color for ${item.hexcode}`);
    if (item.assetPath.split('/').includes('brand') || /brand/i.test(`${item.openmojiGroup}/${item.openmojiSubgroup}`)) throw new Error(`Banned brand asset included: ${item.hexcode}`);
    if (['1F95A', '1F335', '1F344', '1F33E'].includes(item.hexcode) && !item.primaryCategories.includes('Food')) throw new Error(`Food override violated: ${item.hexcode}`);
    if (['1F9DF', '1F9DB', '1F9DC'].includes(item.hexcode) && (!item.primaryCategories.includes('Humanity') || !item.subCategories.includes('Human'))) throw new Error(`Human-derived mapping violated: ${item.hexcode}`);
    if (item.hexcode.includes('1F43A') && item.hexcode.includes('1F9CD') && (!item.primaryCategories.includes('Humanity') || !item.subCategories.includes('Human'))) throw new Error(`Werewolf mapping violated: ${item.hexcode}`);
  }
}
