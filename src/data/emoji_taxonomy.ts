export const PRIMARY_CATEGORIES = [
  'Recent', 'Humanity', 'Nature', 'Food', 'Society', 'Activity', 'Object', 'Symbol', 'Flag',
] as const;
export const SUB_CATEGORIES = [
  'Face / Emotion', 'Parts', 'Human', 'Full-Figure', 'Position', 'Occupation', 'Age / Era',
  'Animal', 'Plant', 'Sea', 'Land', 'Sky', 'Natural', 'Artificial', 'Myth', 'Fable',
  'Space / Sci-fi', 'Seasonal', 'Sign', 'Double', 'Sport', 'Hazard', 'Wearable', 'Container',
  'Vehicle / Transport', 'Sound / Music',
] as const;
export const COLOR_CATEGORIES = [
  'Yellow', 'Red', 'Green', 'Orange', 'Pink', 'Blue', 'Purple', 'Black', 'White', 'Brown', 'Grey', 'Multi-color',
] as const;

export type PrimaryCategory = (typeof PRIMARY_CATEGORIES)[number];
export type StaticPrimaryCategory = Exclude<PrimaryCategory, 'Recent'>;
export type SubCategory = (typeof SUB_CATEGORIES)[number];
export type ColorCategory = (typeof COLOR_CATEGORIES)[number];

export interface EmojiEntity {
  hexcode: string;
  character: string;
  annotation: string;
  assetPath: string;
  primaryCategories: StaticPrimaryCategory[];
  subCategories: SubCategory[];
  colorCategories: ColorCategory[];
  openmojiGroup: string;
  openmojiSubgroup: string;
  tags: string[];
}

/** Reviewable game-specific source-group mappings; Recent is runtime-only. */
export const PRIMARY_GROUPS: Readonly<Record<string, StaticPrimaryCategory>> = {
  'smileys-emotion': 'Humanity',
  'people-body': 'Humanity',
  'animals-nature': 'Nature',
  'food-drink': 'Food',
  'travel-places': 'Society',
  activities: 'Activity',
  objects: 'Object',
  symbols: 'Symbol',
  flags: 'Flag',
};

/** Explicit mappings for OpenMoji's supplementary metadata groups. */
export const PRIMARY_GROUP_SUBGROUPS: Readonly<Record<string, StaticPrimaryCategory>> = {
  'component/skin-tone': 'Humanity',
  'component/hair-style': 'Humanity',
  'extras-unicode/food-drink': 'Food',
  'extras-unicode/regional-indicator': 'Flag',
  'extras-unicode/subdivision-flag': 'Flag',
  'extras-unicode/symbol-other': 'Symbol',
};

export const APPROVED_EXTRA_GROUPS = new Set([
  'climate-environment', 'gardening', 'healthcare', 'technology', 'ui-element',
]);

/** Aliases are explicit so unknown or ambiguous subgroups go to review. */
export const SUBGROUPS: Readonly<Record<string, SubCategory>> = {
  'face-smiling': 'Face / Emotion', 'face-affection': 'Face / Emotion', 'face-tongue': 'Face / Emotion',
  'face-hand': 'Face / Emotion', 'face-neutral-skeptical': 'Face / Emotion', 'face-sleepy': 'Face / Emotion',
  'face-unwell': 'Face / Emotion', 'face-hat': 'Face / Emotion', 'face-glasses': 'Face / Emotion',
  'face-concerned': 'Face / Emotion', 'face-negative': 'Face / Emotion', 'face-costume': 'Face / Emotion',
  'cat-face': 'Face / Emotion', 'monkey-face': 'Face / Emotion', 'emotion': 'Face / Emotion',
  'hand-fingers-open': 'Position', 'hand-fingers-partial': 'Position', 'hand-single-finger': 'Position',
  'hand-fingers-closed': 'Position', 'hands': 'Position', 'hand-prop': 'Position', 'body-parts': 'Parts',
  'person': 'Human', 'person-gesture': 'Position', 'person-resting': 'Position', 'person-sport': 'Sport',
  'person-role': 'Occupation', 'person-fantasy': 'Myth', 'person-activity': 'Full-Figure',
  'person-symbol': 'Human', 'family': 'Double',
  'animal-mammal': 'Animal', 'animal-bird': 'Animal', 'animal-amphibian': 'Animal',
  'animal-reptile': 'Animal', 'animal-marine': 'Sea', 'animal-bug': 'Animal', 'animal-other': 'Animal',
  'plant-flower': 'Plant', 'plant-other': 'Plant', 'plant-fruit': 'Plant', 'plant-vegetable': 'Plant',
  'plant-food': 'Plant', 'dishware': 'Container', 'food-fruit': 'Plant', 'food-vegetable': 'Plant',
  'food-prepared': 'Artificial', 'food-asian': 'Artificial', 'food-marine': 'Sea', 'food-sweet': 'Artificial',
  'drink': 'Container', 'food-other': 'Artificial',
  'sky-weather': 'Sky', 'sky & weather': 'Sky', 'star': 'Sky', 'moon': 'Sky',
  'place-map': 'Land', 'place-geographic': 'Land', 'place-building': 'Land', 'place-religious': 'Land',
  'place-other': 'Land', 'transport-ground': 'Vehicle / Transport', 'transport-water': 'Vehicle / Transport',
  'transport-air': 'Vehicle / Transport', 'hotel': 'Land', 'time': 'Seasonal', 'event': 'Seasonal',
  'award-medal': 'Sport', 'sport': 'Sport', 'game': 'Sport', 'arts & crafts': 'Sound / Music',
  'arts-crafts': 'Sound / Music', 'music': 'Sound / Music', 'musical-instrument': 'Sound / Music',
  'clothing': 'Wearable', 'sound': 'Sound / Music', 'phone': 'Artificial', 'computer': 'Artificial',
  'light & video': 'Artificial', 'light-video': 'Artificial', 'book-paper': 'Artificial',
  'money': 'Container', 'mail': 'Container', 'writing': 'Artificial', 'office': 'Artificial',
  'lock': 'Artificial', 'tool': 'Artificial', 'science': 'Artificial', 'medical': 'Artificial',
  'household': 'Artificial', 'other-object': 'Artificial', 'symbol': 'Sign', 'transport-sign': 'Sign',
  'warning': 'Hazard', 'arrow': 'Sign', 'zodiac': 'Sign', 'av-symbol': 'Sign', 'keycap': 'Sign',
  'alphanum': 'Sign', 'geometric': 'Sign', 'flag': 'Sign', 'country-flag': 'Sign',
  'subdivision-flag': 'Sign', 'rainbow-flag': 'Sign', 'special-flag': 'Sign',
  'skin-tone': 'Parts', 'hair-style': 'Parts', 'regional-indicator': 'Sign',
  'symbol-other': 'Sign',
  'climate-environment': 'Natural', 'gardening': 'Plant', 'healthcare': 'Artificial',
  'technology': 'Artificial', 'ui-element': 'Sign',
};

// OPEN-QUESTION O-22: provisional reproducible reference colors; art direction may replace these.
export const COLOR_REFERENCES: Readonly<Record<Exclude<ColorCategory, 'Multi-color'>, string>> = {
  Yellow: '#FFDE00', Red: '#D22F27', Green: '#3E9B50', Orange: '#F28C28', Pink: '#E66B9A',
  Blue: '#3186C8', Purple: '#8054A6', Black: '#202124', White: '#F5F5F0', Brown: '#8B5E3C', Grey: '#8A8D91',
};

export class RecentEmojiTracker {
  private previous = new Set<string>();
  private current = new Set<string>();

  recordRound(spawnedHexcodes: Iterable<string>): void {
    this.previous = this.current;
    this.current = new Set(spawnedHexcodes);
  }

  getRecent(): ReadonlySet<string> {
    return new Set([...this.previous, ...this.current]);
  }
}

const normalized = (value: string) => value.toLowerCase().replace(/[_\s]+/g, '-');
const hasAny = (text: string, words: readonly string[]) => words.some((word) => text.includes(word));

export function classifyPrimary(group: string, subgroup: string, annotation: string, hexcode: string, tags = ''): StaticPrimaryCategory | undefined {
  const groupKey = normalized(group);
  const subgroupKey = normalized(subgroup);
  const text = `${annotation} ${groupKey} ${subgroupKey} ${tags}`.toLowerCase();

  // Explicit human-derived beings from the Bible's special allocation rules.
  if (['1F9DF', '1F9DB', '1F9DC'].includes(hexcode.toUpperCase()) || (hexcode.toUpperCase().includes('1F43A') && hexcode.toUpperCase().includes('1F9CD'))) return 'Humanity';
  if (groupKey === 'animals-nature') {
    const predators = ['lion', 'tiger', 'wolf', 'fox', 'bear', 'eagle', 'shark', 'crocodile', 'spider', 'snake', 'predator'];
    return hasAny(text, predators) ? 'Nature' : 'Food';
  }
  if (groupKey === 'food-drink') {
    if (['1F95A', '1F335', '1F344', '1F33E'].includes(hexcode.toUpperCase())) return 'Food';
    return hasAny(text, ['tree', 'leaf', 'raw', 'plant', 'fruit', 'vegetable', 'mushroom', 'cactus']) ? 'Nature' : 'Food';
  }
  if (groupKey === 'people-body' && normalized(subgroup) === 'person-role') return 'Society';
  const mappedSubgroup = PRIMARY_GROUP_SUBGROUPS[`${groupKey}/${subgroupKey}`];
  if (mappedSubgroup) return mappedSubgroup;
  if (Object.hasOwn(PRIMARY_GROUPS, groupKey)) return PRIMARY_GROUPS[groupKey];
  if (APPROVED_EXTRA_GROUPS.has(groupKey)) {
    if (groupKey === 'healthcare' && hasAny(text, ['hospital', 'doctor', 'nurse', 'dentist', 'paramedic', 'medical worker'])) return 'Society';
    if (groupKey === 'healthcare' || groupKey === 'technology') return 'Object';
    if (groupKey === 'climate-environment' || groupKey === 'gardening') return 'Nature';
    return 'Symbol';
  }
  return undefined;
}

export function classifyPrimaryCategories(group: string, subgroup: string, annotation: string, hexcode: string, tags = ''): StaticPrimaryCategory[] {
  const categories = new Set<StaticPrimaryCategory>();
  const primary = classifyPrimary(group, subgroup, annotation, hexcode, tags);
  if (primary) categories.add(primary);
  const groupKey = normalized(group);
  const text = `${annotation} ${subgroup} ${tags}`.toLowerCase();
  // Raw edible plants span the Bible's Nature and Food picker categories.
  if (groupKey === 'food-drink' && primary === 'Nature'
    && hasAny(text, ['fruit', 'vegetable', 'plant', 'raw', 'mushroom', 'cactus', 'rice'])) categories.add('Food');
  return PRIMARY_CATEGORIES.filter((category): category is StaticPrimaryCategory => category !== 'Recent' && categories.has(category));
}

export function classifySubcategory(subgroup: string, annotation: string, group: string, hexcode = '', tags = ''): SubCategory | undefined {
  const subgroupKey = normalized(subgroup);
  const groupKey = normalized(group);
  const text = `${annotation} ${subgroupKey} ${tags}`.toLowerCase();
  if (['1F9DF', '1F9DB', '1F9DC'].includes(hexcode.toUpperCase())
    || (hexcode.toUpperCase().includes('1F43A') && hexcode.toUpperCase().includes('1F9CD'))
    || hasAny(text, ['zombie', 'vampire', 'werewolf', 'mermaid', 'centaur'])) return 'Human';
  if (hasAny(text, ['baby', 'child', 'children', 'elderly', 'old person', 'dinosaur', 'prehistoric', 'fossil'])) return 'Age / Era';
  if (hasAny(text, ['fairy', 'fairytale', 'fairy-tale', 'wizard', 'witch', 'magic wand', 'storybook'])) return 'Fable';
  if (hasAny(text, ['space', 'planet', 'rocket', 'astronaut', 'alien', 'robot', 'ufo', 'sci-fi', 'sci fi'])) return 'Space / Sci-fi';
  if (Object.hasOwn(SUBGROUPS, subgroupKey)) return SUBGROUPS[subgroupKey];
  if (groupKey === 'extras-unicode' && subgroupKey === 'food-drink') return 'Container';
  if (groupKey === 'smileys-emotion') return 'Face / Emotion';
  if (groupKey === 'animals-nature') return 'Animal';
  if (groupKey === 'food-drink') return hasAny(text, ['cactus', 'mushroom', 'rice', 'plant', 'fruit', 'vegetable']) ? 'Plant' : undefined;
  if (groupKey === 'flags') return 'Sign';
  if (groupKey === 'activities') return hasAny(text, ['sport', 'ball', 'athlete', 'medal', 'racing', 'game']) ? 'Sport' : 'Sound / Music';
  if (groupKey === 'objects') return hasAny(text, ['clothing', 'shirt', 'shoe', 'hat', 'glasses', 'ring', 'jewelry']) ? 'Wearable' : undefined;
  if (groupKey === 'travel-places') return hasAny(text, ['boat', 'ship', 'airplane', 'car', 'train', 'bus', 'truck']) ? 'Vehicle / Transport' : 'Land';
  if (groupKey === 'symbols') return hasAny(text, ['warning', 'danger', 'biohazard', 'radioactive', 'skull']) ? 'Hazard' : 'Sign';
  return undefined;
}

export function classifySubcategories(subgroup: string, annotation: string, group: string, hexcode = '', tags = ''): SubCategory[] {
  const categories = new Set<SubCategory>();
  const primary = classifySubcategory(subgroup, annotation, group, hexcode, tags);
  if (primary) categories.add(primary);
  const subgroupKey = normalized(subgroup);
  const groupKey = normalized(group);
  if (groupKey === 'animals-nature') {
    categories.add('Animal');
    categories.add('Natural');
    if (subgroupKey === 'animal-marine') categories.add('Sea');
    if (subgroupKey === 'animal-bird') categories.add('Sky');
    if (['animal-mammal', 'animal-reptile', 'animal-amphibian'].includes(subgroupKey)) categories.add('Land');
  }
  if (['plant-flower', 'plant-other', 'plant-fruit', 'plant-vegetable', 'plant-food', 'gardening'].includes(subgroupKey)) {
    categories.add('Plant');
    categories.add('Natural');
  }
  if (['place-building', 'place-religious', 'place-other'].includes(subgroupKey)) {
    categories.add('Land');
    categories.add('Artificial');
  }
  if (subgroupKey === 'transport-water') { categories.add('Sea'); categories.add('Vehicle / Transport'); }
  if (subgroupKey === 'transport-air') { categories.add('Sky'); categories.add('Vehicle / Transport'); }
  if (subgroupKey === 'transport-ground') { categories.add('Land'); categories.add('Vehicle / Transport'); }
  return SUB_CATEGORIES.filter((category) => categories.has(category));
}
