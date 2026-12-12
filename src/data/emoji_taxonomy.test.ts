import { describe, expect, it } from 'vitest';
import { RecentEmojiTracker, classifyPrimary, classifyPrimaryCategories, classifySubcategory, classifySubcategories } from './emoji_taxonomy';

describe('game taxonomy rules', () => {
  it('applies the Food overrides and human-derived undead rules', () => {
    expect(classifyPrimary('animals-nature', 'plant-other', 'cactus', '1F335')).toBe('Food');
    expect(classifyPrimary('people-body', 'person-fantasy', 'zombie', '1F9DF')).toBe('Humanity');
    expect(classifySubcategory('person-fantasy', 'zombie', 'people-body', '1F9DF')).toBe('Human');
  });

  it('maps supplementary OpenMoji groups to their closest game categories', () => {
    expect(classifyPrimary('component', 'skin-tone', 'medium skin tone', '1F3FD')).toBe('Humanity');
    expect(classifySubcategory('hair-style', 'red hair', 'component', '1F9B0')).toBe('Parts');
    expect(classifyPrimary('extras-unicode', 'regional-indicator', 'regional indicator A', '1F1E6')).toBe('Flag');
    expect(classifySubcategory('regional-indicator', 'regional indicator A', 'extras-unicode', '1F1E6')).toBe('Sign');
    expect(classifyPrimary('extras-unicode', 'food-drink', 'jar with red content', '1FAD9-200D-1F7E5')).toBe('Food');
    expect(classifySubcategory('food-drink', 'jar with red content', 'extras-unicode')).toBe('Container');
  });

  it('supports overlapping primary and subcategories while keeping the fixed taxonomy', () => {
    expect(classifyPrimaryCategories('food-drink', 'food-fruit', 'raw fruit', '1F347')).toEqual(['Nature', 'Food']);
    expect(classifySubcategories('animal-mammal', 'bear', 'animals-nature')).toEqual(['Animal', 'Land', 'Natural']);
  });

  it('keeps Recent derived from only the current and previous rounds', () => {
    const recent = new RecentEmojiTracker();
    recent.recordRound(['A', 'B']);
    expect([...recent.getRecent()].sort()).toEqual(['A', 'B']);
    recent.recordRound(['B', 'C']);
    expect([...recent.getRecent()].sort()).toEqual(['A', 'B', 'C']);
    recent.recordRound(['D']);
    expect([...recent.getRecent()].sort()).toEqual(['B', 'C', 'D']);
  });
});
