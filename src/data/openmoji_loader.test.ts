import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  analyzeSvgColor,
  buildCatalog,
  colorCategoriesFromText,
  isBannedSource,
  validateCatalog,
  type OpenMojiSourceRecord,
} from './openmoji_loader';
import type { EmojiEntity } from './emoji_taxonomy';
import generatedCatalog from './generated/emoji_catalog.json';

const simpleSvg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">${body}</svg>`;

describe('OpenMoji catalog validation', () => {
  it('ships every emoji with at least one main category, subcategory, and color', () => {
    const catalog = generatedCatalog as EmojiEntity[];
    expect(catalog.length).toBeGreaterThan(0);
    for (const emoji of catalog) {
      expect(emoji.primaryCategories.length, `${emoji.hexcode} main category`).toBeGreaterThan(0);
      expect(emoji.subCategories.length, `${emoji.hexcode} subcategory`).toBeGreaterThan(0);
      expect(emoji.colorCategories.length, `${emoji.hexcode} color`).toBeGreaterThan(0);
    }
  });
  it('reports missing required source fields rather than silently discarding records', async () => {
    const result = await buildCatalog(
      [{ hexcode: '1F600', emoji: '😀', group: 'smileys-emotion', subgroups: 'face-smiling' }],
      new Map(), async () => simpleSvg(''), 'test',
    );
    expect(result.review.missingClassifications).toHaveLength(1);
    expect(result.review.missingClassifications[0].status).toBe('unclassified');
  });

  it('excludes brand entries even when a matching asset exists', async () => {
    const record: OpenMojiSourceRecord = {
      hexcode: '1F600', emoji: '😀', annotation: 'grinning face', group: 'brand', subgroups: 'face-smiling',
    };
    expect(isBannedSource(record, '/source/color/svg/1F600.svg')).toBe(true);
    const result = await buildCatalog([record], new Map([['1F600', '/brand/1F600.svg']]), async () => simpleSvg(''), 'test');
    expect(result.catalog).toHaveLength(0);
    expect(result.review.excludedEntries).toHaveLength(1);
  });

  it('rejects invalid taxonomy values and banned assets in a generated catalog', () => {
    const entity: EmojiEntity = {
      hexcode: '1F600', character: '😀', annotation: 'grinning face', assetPath: '/assets/openmoji/1F600.svg',
      primaryCategories: ['Humanity'], subCategories: ['Face / Emotion'], colorCategories: ['Yellow'],
      openmojiGroup: 'smileys-emotion', openmojiSubgroup: 'face-smiling', tags: [],
    };
    expect(() => validateCatalog([{ ...entity, annotation: '' }])).toThrow(/missing a required field/);
    expect(() => validateCatalog([{ ...entity, subCategories: ['Not a category'] } as unknown as EmojiEntity])).toThrow(/Invalid subcategories/);
    expect(() => validateCatalog([{ ...entity, assetPath: '/assets/openmoji/brand/1F600.svg' }])).toThrow(/Banned brand asset/);
    expect(() => validateCatalog([{ ...entity, colorCategories: ['Yellow', 'Red'] }])).toThrow(/must include Multi-color/);
  });

  it('enforces the special Food allocation rules', () => {
    const entity: EmojiEntity = {
      hexcode: '1F335', character: '🌵', annotation: 'cactus', assetPath: '/assets/openmoji/1F335.svg',
      primaryCategories: ['Nature'], subCategories: ['Plant'], colorCategories: ['Green'],
      openmojiGroup: 'animals-nature', openmojiSubgroup: 'plant-other', tags: [],
    };
    expect(() => validateCatalog([entity])).toThrow(/Food override violated/);
  });

  it('analyzes SVG fill colors and applies the multi-color threshold', () => {
    const svg = simpleSvg([
      '<rect width="32" height="96" fill="#FFDE00"/>',
      '<rect x="32" width="32" height="96" fill="#D22F27"/>',
      '<rect x="64" width="32" height="96" fill="#3E9B50"/>',
      '<g id="line"><path d="M0 0h96v2H0z" fill="#000000"/></g>',
    ].join(''));
    const analysis = analyzeSvgColor(svg);
    expect(analysis.colorCategories).toEqual(['Yellow', 'Red', 'Green', 'Multi-color']);
    expect(analysis.analyzedPixels).toBe(96 * 96);
    expect(analysis.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('keeps exactly two dominant colors as separate color categories', () => {
    const svg = simpleSvg([
      '<rect width="48" height="96" fill="#D22F27"/>',
      '<rect x="48" width="48" height="96" fill="#3186C8"/>',
    ].join(''));
    expect(analyzeSvgColor(svg).colorCategories).toEqual(['Red', 'Blue', 'Multi-color']);
  });

  it('adds named colors from the emoji annotation and tags', () => {
    expect(colorCategoriesFromText('jar with red content; tags: blue-green')).toEqual(['Red', 'Green', 'Blue', 'Multi-color']);
    expect(colorCategoriesFromText('black outlined symbol with red fill')).toEqual(['Red']);
  });

  it('classifies filled black shapes after removing line art', () => {
    const svg = simpleSvg('<path d="M10 10h76v76H10z" fill="#000000"/>');
    expect(analyzeSvgColor(svg).colorCategories).toEqual(['Black']);
  });

  it('ignores the dedicated OpenMoji line-art group when classifying fill colors', () => {
    const svg = simpleSvg('<g id="color"><rect width="96" height="96" fill="#D22F27"/></g><g id="line"><rect width="96" height="96" fill="none" stroke="#000000" stroke-width="16"/></g>');
    const analysis = analyzeSvgColor(svg);
    expect(analysis.colorCategories).toEqual(['Red']);
    expect(analysis.analyzedPixels).toBeGreaterThan(0);
  });

  it('excludes supplemental line art and keeps colored foreground strokes', () => {
    const svg = simpleSvg([
      '<g id="line-supplement" stroke="#000" stroke-width="12"><g><line x2="96" y1="12" y2="12"/></g></g>',
      '<g id="color"><rect x="8" y="20" width="80" height="56" fill="#D22F27"/></g>',
      '<g id="line"><rect x="8" y="20" width="80" height="56" fill="none" stroke="#000" stroke-width="12"/></g>',
      '<g id="color-foreground"><line x1="20" x2="76" y1="48" y2="48" stroke="#fff" stroke-width="12"/></g>',
    ].join(''));
    const analysis = analyzeSvgColor(svg);
    expect(analysis.colorCategories).toEqual(['Red', 'White', 'Multi-color']);
    expect(analysis.bucketShares.Black).toBeUndefined();
  });

  it('keeps antialiased fill edges out of Black and preserves real black flag artwork', () => {
    const flag = (hexcode: string) => readFileSync(new URL(`../../public/assets/openmoji/${hexcode}.svg`, import.meta.url), 'utf8');
    expect(analyzeSvgColor(flag('1F1EF-1F1F5')).colorCategories).toEqual(['Red', 'White', 'Multi-color']);
    expect(analyzeSvgColor(flag('1F1E9-1F1EA')).colorCategories).toContain('Black');
    expect(generatedCatalog.find((emoji) => emoji.hexcode === '1F1EF-1F1F5')?.colorCategories).toEqual(['Red', 'White', 'Multi-color']);
  });

  it('excludes black strokes embedded in color layers', () => {
    const svg = simpleSvg('<g id="color"><rect x="8" y="8" width="80" height="80" fill="#D22F27" stroke="#000" stroke-width="16"/></g>');
    const analysis = analyzeSvgColor(svg);
    expect(analysis.colorCategories).toEqual(['Red']);
    expect(analysis.bucketShares.Black).toBeUndefined();
    const guyanaFlag = generatedCatalog.find((emoji) => emoji.hexcode === '1F1EC-1F1FE');
    expect(guyanaFlag?.colorCategories).toEqual(['Yellow', 'Red', 'Green', 'White', 'Multi-color']);
  });

  it('does not classify line-art-only artwork as black', () => {
    const svg = simpleSvg('<g id="line"><rect width="96" height="96" fill="none" stroke="#000000" stroke-width="16"/></g>');
    const analysis = analyzeSvgColor(svg);
    expect(analysis.colorCategories).toEqual(['White']);
    expect(analysis.analyzedPixels).toBe(0);
  });
});
