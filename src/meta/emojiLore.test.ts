import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { COLOR_CATEGORIES, PRIMARY_CATEGORIES, SUB_CATEGORIES, type EmojiEntity } from '../data/emoji_taxonomy';
import { COLOR_WORDS, MAIN_WORDS, SUB_WORDS, emojiLore, searchEmojis } from './emojiLore';

import { GROUP_WORDS, signatures, spoken } from './emojiSignature';
const catalog = JSON.parse(readFileSync(new URL('../../public/data/emoji_catalog.json', import.meta.url), 'utf8')) as EmojiEntity[];
describe('the emoji index', () => {
  it('has words for every category', () => {
    expect(Object.keys(MAIN_WORDS).sort()).toEqual(PRIMARY_CATEGORIES.filter(one => one !== 'Recent').sort()); expect(Object.keys(SUB_WORDS).sort()).toEqual([...SUB_CATEGORIES].sort()); expect(Object.keys(COLOR_WORDS).sort()).toEqual([...COLOR_CATEGORIES].sort());
    for (const words of [MAIN_WORDS, SUB_WORDS, COLOR_WORDS].flatMap(one => Object.values(one))) expect(Math.min(words.n.length, words.v.length, words.a.length)).toBeGreaterThan(4);
  });
  it('gives every emoji a different finished line per category', () => {
    for (const emoji of catalog) {
      const lore = emojiLore(emoji, 'a');
      expect(lore.map(one => one.name)).toEqual([...emoji.primaryCategories, ...emoji.subCategories, ...emoji.colorCategories]);
      expect(new Set(lore.map(one => one.line)).size).toBe(lore.length); for (const { line } of lore) expect(line).toMatch(/^[A-Z][^{}]+[."]$/);
    }
  });
  it('says something new on another visit', () => {
    const changed = catalog.slice(0, 300).filter(emoji => JSON.stringify(emojiLore(emoji, '1')) !== JSON.stringify(emojiLore(emoji, '2')));
    expect(changed.length).toBe(300);
  });
  it('finds by name, by the emoji itself and by category', () => {
    expect(searchEmojis(catalog, 'red apple')[0]?.annotation).toContain('red apple'); expect(searchEmojis(catalog, '🍎')).toHaveLength(1);
    expect(searchEmojis(catalog, '', 'Food', '', 'Green').every(one => one.primaryCategories.includes('Food') && one.colorCategories.includes('Green'))).toBe(true); expect(searchEmojis(catalog, 'zzzz')).toEqual([]);
  });
  it('gives every emoji a line of its own that names it, the same on every visit', () => {
    const lines = signatures(catalog); expect(new Set(lines.values()).size).toBe(catalog.length);
    for (const emoji of catalog) { const line = lines.get(emoji.hexcode)!; expect(line.toLowerCase()).toContain(spoken(emoji).toLowerCase()); expect(line).toMatch(/^[A-Z0-9“][^{}]+[.?]$/); }
    expect([...signatures([...catalog])]).toEqual([...lines]);
    expect([...new Set(catalog.map(emoji => emoji.openmojiSubgroup))].filter(group => !GROUP_WORDS[group])).toEqual([]);
  });
});
