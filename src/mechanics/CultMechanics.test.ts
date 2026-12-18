import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/GameConfig';
import { SeededRng } from '../core/Rng';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import generatedCatalog from '../data/generated/emoji_catalog.json';
import { CultMechanicRuntime, buildOddOutCluster, directionalIndicationRules, oddOutCategoryOverlapCount, pickOddOutDecoy, shouldShowSpotDifferenceDirection } from './CultMechanics';
import { EffectStack } from './EffectStack';

const entry = (id: number, primary: string, sub: string): EmojiEntity => ({
  hexcode: id.toString(16), character: String.fromCodePoint(id), annotation: `fixture ${id}`,
  assetPath: `/assets/openmoji/${id}.svg`, primaryCategories: [primary as 'Humanity'],
  subCategories: [sub as 'Animal'], colorCategories: ['Red'], openmojiGroup: 'fixture', openmojiSubgroup: 'fixture', tags: [],
});

describe('Cult mechanics', () => {
  it('shows the Spot the Difference direction only when active in Phase 2', () => {
    expect(shouldShowSpotDifferenceDirection(true, 1)).toBe(false);
    expect(shouldShowSpotDifferenceDirection(true, 2)).toBe(true);
    expect(shouldShowSpotDifferenceDirection(false, 2)).toBe(false);
  });
  it('enables directional-only scanner clues and Spot the Difference only at Directional Indication x2', () => {
    expect(directionalIndicationRules(1)).toEqual({ activatesSpotDifference: false, directionalCluesOnly: false });
    expect(directionalIndicationRules(2)).toEqual({ activatesSpotDifference: true, directionalCluesOnly: true });
    expect(directionalIndicationRules(Number.NaN)).toEqual({ activatesSpotDifference: false, directionalCluesOnly: false });
  });
  it('applies Girly-Pop two-hit scoring and bubble state independently per target', () => {
    const mechanic = new CultMechanicRuntime('CTHULHU');
    expect(mechanic.targetHit('one')).toEqual({ cleared: false, souls: 1, bubble: true, bubbleOpacity: 1 });
    expect(mechanic.targetHit('one')).toEqual({ cleared: true, souls: 1, bubble: false, bubbleOpacity: 0 });
    expect(mechanic.targetHit('two').cleared).toBe(false);
  });

  it('revokes Lilith pair ledger and escalates Nyarlathotep clues every third failure', () => {
    const lilith = new CultMechanicRuntime('LILITH');
    lilith.targetCleared('pair-copy-1', 2);
    expect(lilith.targetExpired('pair-copy-2')).toBe(2);
    const nyarla = new CultMechanicRuntime('NYARLATHOTEP');
    expect(nyarla.scannerClue()).toBe('MAIN');
    expect(nyarla.failure().corruption).toBeCloseTo(1 / 3);
    expect(nyarla.scannerClue()).toBe('SUB');
    expect(nyarla.failure().corruption).toBeCloseTo(2 / 3);
    expect(nyarla.scannerClue()).toBe('COLOR');
    expect(nyarla.failure().losesHeart).toBe(true);
    expect(nyarla.scannerClue()).toBe('MAIN');
    nyarla.failure(false);
    expect(nyarla.scannerClue()).toBe('MAIN');
  });

  it('builds a taxonomy-verifiable OddOut cluster deterministically', () => {
    const catalog = [entry(1, 'Humanity', 'Animal'), entry(2, 'Humanity', 'Animal'), entry(3, 'Humanity', 'Animal'), entry(4, 'Food', 'Plant'), { ...entry(5, 'Nature', 'Plant'), colorCategories: ['Green' as const] }, { ...entry(6, 'Humanity', 'Animal'), colorCategories: ['Green' as const] }, { ...entry(7, 'Humanity', 'Plant'), colorCategories: ['Blue' as const] }];
    const first = buildOddOutCluster(catalog, new SeededRng('odd'), 3);
    const second = buildOddOutCluster(catalog, new SeededRng('odd'), 3);
    expect(first).toEqual(second);
    expect(first.members).toHaveLength(2);
    expect(first.members.every((member) => member.primaryCategories.includes(first.sharedCategories.main)
      && member.subCategories.includes(first.sharedCategories.sub)
      && member.colorCategories.includes(first.sharedCategories.color))).toBe(true);
    expect(first.outlier.primaryCategories).not.toContain(first.sharedCategories.main);
    expect(first.outlier.subCategories).not.toContain(first.sharedCategories.sub);
    expect(first.outlier.colorCategories).not.toContain(first.sharedCategories.color);
    expect(oddOutCategoryOverlapCount(first.decoy, first.sharedCategories)).toBe(2);
    expect(first.decoySharedAxes).toHaveLength(2);
  });

  it('keeps every OddOut cluster emoji main-category disjoint from the intruder', () => {
    const catalog: EmojiEntity[] = [
      { ...entry(10, 'Humanity', 'Animal'), primaryCategories: ['Humanity', 'Food'], subCategories: ['Animal'], colorCategories: ['Red'] },
      entry(11, 'Humanity', 'Animal'), entry(12, 'Food', 'Animal'),
      entry(13, 'Humanity', 'Plant'), entry(14, 'Nature', 'Plant'),
      { ...entry(15, 'Nature', 'Plant'), colorCategories: ['Green' as const] },
      { ...entry(16, 'Humanity', 'Animal'), colorCategories: ['Green' as const] },
    ];
    const cluster = buildOddOutCluster(catalog, new SeededRng('oddout-main-category'), 3);
    expect(cluster.members).toHaveLength(2);
    for (const member of cluster.members) {
      expect(member.primaryCategories.some((category) => cluster.outlier.primaryCategories.includes(category))).toBe(false);
      expect(member.primaryCategories).toContain(cluster.sharedCategories.main);
      expect(member.subCategories).toContain(cluster.sharedCategories.sub);
      expect(member.colorCategories).toContain(cluster.sharedCategories.color);
    }
    expect(cluster.outlier.primaryCategories).not.toContain(cluster.sharedCategories.main);
    expect(cluster.outlier.subCategories).not.toContain(cluster.sharedCategories.sub);
    expect(cluster.outlier.colorCategories).not.toContain(cluster.sharedCategories.color);
  });

  it('builds a three-category OddOut cluster from the shipped emoji catalog', () => {
    const cluster = buildOddOutCluster(generatedCatalog as EmojiEntity[], new SeededRng('shipped-oddout'));
    expect(cluster.members).toHaveLength(GAME_CONFIG.oddOut.clusterSize - 1);
    expect(cluster.members.every((member) => member.primaryCategories.includes(cluster.sharedCategories.main)
      && member.subCategories.includes(cluster.sharedCategories.sub)
      && member.colorCategories.includes(cluster.sharedCategories.color))).toBe(true);
    expect(cluster.members.every((member) => member.primaryCategories.every((category) => !cluster.outlier.primaryCategories.includes(category)))).toBe(true);
    expect(cluster.outlier.primaryCategories).not.toContain(cluster.sharedCategories.main);
    expect(cluster.outlier.subCategories).not.toContain(cluster.sharedCategories.sub);
    expect(cluster.outlier.colorCategories).not.toContain(cluster.sharedCategories.color);
    expect(oddOutCategoryOverlapCount(cluster.decoy, cluster.sharedCategories)).toBe(2);
    const narrowed = pickOddOutDecoy(generatedCatalog as EmojiEntity[], cluster.sharedCategories, new SeededRng('oddout-one-tag'), 1, [cluster.outlier.hexcode]);
    expect(oddOutCategoryOverlapCount(narrowed.emoji, cluster.sharedCategories)).toBe(1);
    expect(narrowed.sharedAxes).toHaveLength(1);
  });

  it('orders multiple cult hooks deterministically', () => {
    const stack = new EffectStack();
    stack.set([{ id: 'later', order: 2 }, { id: 'earlier', order: 1 }]);
    expect(stack.list().map((effect) => effect.id)).toEqual(['earlier', 'later']);
  });
});
