import { GAME_CONFIG } from '../config/GameConfig';
import type { ColorCategory, EmojiEntity, StaticPrimaryCategory, SubCategory } from '../data/emoji_taxonomy';
import type { ISeededRng } from '../core/Rng';
import type { IRoundEffect } from './IRoundEffect';

export type CultMechanicId = 'fecundity' | 'girlyPop' | 'spotDifference' | 'oddOut' | 'pinball' | 'eyeEsp';
export type ScannerClue = 'MAIN' | 'SUB' | 'COLOR';
export function scannerFlashWindowMs(imageFlashMs: number, categoryMode: boolean): number {
  const safeImageMs = Number.isFinite(imageFlashMs) ? Math.max(0, imageFlashMs) : 0;
  return categoryMode ? safeImageMs * 2 : safeImageMs;
}
export function shouldShowSpotDifferenceDirection(spotDifferenceActive: boolean, encounterPhase: number | undefined): boolean {
  return spotDifferenceActive && encounterPhase === 2;
}
export function directionalIndicationRules(stacks: number): { readonly activatesSpotDifference: boolean; readonly directionalCluesOnly: boolean } {
  const safeStacks = Number.isFinite(stacks) ? Math.max(0, Math.floor(stacks)) : 0;
  const enabled = safeStacks >= 2;
  return { activatesSpotDifference: enabled, directionalCluesOnly: enabled };
}
export interface OddOutCategories {
  readonly main: StaticPrimaryCategory;
  readonly sub: SubCategory;
  readonly color: ColorCategory;
}
export type OddOutCategoryAxis = 'main' | 'sub' | 'color';
export interface OddOutCluster { sharedCategories: OddOutCategories; members: readonly EmojiEntity[]; outlier: EmojiEntity; decoy: EmojiEntity; decoySharedAxes: readonly OddOutCategoryAxis[]; }
export function oddOutCategoryOverlapCount(emoji: EmojiEntity, categories: OddOutCategories): number {
  return Number(emoji.primaryCategories.includes(categories.main))
    + Number(emoji.subCategories.includes(categories.sub))
    + Number(emoji.colorCategories.includes(categories.color));
}
export interface CultMechanic extends IRoundEffect {
  readonly id: `cult.${CultMechanicId}`;
  scannerClue(): ScannerClue;
  onTargetSpawn(elapsedMs: number): void;
  failure(revealNextClue?: boolean): { corruption: number; losesHeart: boolean };
  targetHit(targetId: string, extraRequiredHits?: number, extraPops?: number): { cleared: boolean; souls: number; bubble: boolean; bubbleOpacity: number };
  primeTargetForShallows?(targetId: string, extraRequiredHits?: number): void;
  primeTargetForShallows?(targetId: string, extraRequiredHits?: number): void;
  targetCleared(targetId: string, soulsAwarded: number): number;
  targetExpired(targetId: string): number;
  scannerVisible(elapsedMs: number): boolean;
}

const MECHANICS: Readonly<Record<string, CultMechanicId>> = {
  LILITH: 'fecundity', CTHULHU: 'girlyPop', TECH: 'spotDifference', HASTUR: 'oddOut',
  BROTHERHOOD: 'pinball', NYARLATHOTEP: 'eyeEsp',
};

/** State and rules for one cult effect. Methods are deterministic and side-effect free except its local round state. */
export class CultMechanicRuntime implements CultMechanic {
  readonly id: `cult.${CultMechanicId}`;
  readonly order = 100;
  private readonly targetHits = new Map<string, number>();
  private readonly awardLedger = new Map<string, number>();
  private corruptionThirds = 0;
  private clueStep = 0;
  private scannerShownAt = 0;

  constructor(readonly cult: keyof typeof MECHANICS) { this.id = `cult.${MECHANICS[cult]}`; }
  onRoundStart(): void { this.targetHits.clear(); this.awardLedger.clear(); this.corruptionThirds = 0; this.clueStep = 0; this.scannerShownAt = 0; }
  onTick(): void {}
  onRoundEnd(): void { this.corruptionThirds = 0; }
  scannerClue(): ScannerClue { return this.cult === 'NYARLATHOTEP' ? (['MAIN', 'SUB', 'COLOR'] as const)[this.clueStep] : 'MAIN'; }
  onTargetSpawn(elapsedMs: number): void {
    if (this.cult === 'TECH') this.scannerShownAt = elapsedMs || Number.EPSILON;
    if (this.cult === 'NYARLATHOTEP') this.clueStep = 0;
  }
  get corruption(): number { return this.corruptionThirds / 3; }
  /** Shows one more clue, at no cost. */
  revealClue(): void { if (this.cult === 'NYARLATHOTEP') this.clueStep = Math.min(2, this.clueStep + 1); }
  resetCorruption(): void { this.corruptionThirds = 0; if (this.cult === 'NYARLATHOTEP') this.clueStep = 0; }
  healCorruptionThird(): boolean {
    if (this.cult !== 'NYARLATHOTEP' || this.corruptionThirds <= 0) return false;
    this.corruptionThirds -= 1;
    return true;
  }
  failure(revealNextClue = true): { corruption: number; losesHeart: boolean } {
    if (this.cult !== 'NYARLATHOTEP') return { corruption: 0, losesHeart: false };
    if (revealNextClue) this.clueStep = Math.min(2, this.clueStep + 1);
    this.corruptionThirds += 1;
    const losesHeart = this.corruptionThirds >= 3;
    if (losesHeart) { this.corruptionThirds = 0; this.clueStep = 0; }
    return { corruption: losesHeart ? 0 : this.corruptionThirds / 3, losesHeart };
  }
  targetHit(targetId: string, extraRequiredHits = 0, extraPops = 0): { cleared: boolean; souls: number; bubble: boolean; bubbleOpacity: number } {
    if (this.cult !== 'CTHULHU') return { cleared: true, souls: 0, bubble: false, bubbleOpacity: 0 };
    const required = GAME_CONFIG.girlyPop.hitsToClearPerTarget + Math.max(0, extraRequiredHits), before = this.targetHits.get(targetId) ?? 0;
    const hits = before + 1 + Math.max(0, extraPops);
    this.targetHits.set(targetId, hits);
    // Only layers that were really there pay out.
    const popped = Math.max(1, Math.min(required, hits) - before);
    return { cleared: hits >= required, souls: GAME_CONFIG.girlyPop.soulsPerHit * popped, bubble: hits === 1, bubbleOpacity: extraRequiredHits > 0 ? hits >= required ? 1 : Math.min(0.9, hits * 0.1) : hits === 1 ? 1 : 0 };
  }
  primeTargetForShallows(targetId: string, extraRequiredHits = 0): void {
    if (this.cult === 'CTHULHU') this.targetHits.set(targetId, Math.max(0, GAME_CONFIG.girlyPop.hitsToClearPerTarget + Math.max(0, extraRequiredHits) - 1));
  }
  targetCleared(targetId: string, soulsAwarded: number): number {
    return this.recordSoulAward(targetId, soulsAwarded);
  }
  recordSoulAward(targetId: string, soulsAwarded: number): number {
    if (this.cult !== 'LILITH') return 0;
    const group = pairGroup(targetId);
    this.awardLedger.set(group, (this.awardLedger.get(group) ?? 0) + soulsAwarded);
    return 0;
  }
  targetExpired(targetId: string): number {
    if (this.cult !== 'LILITH') return 0;
    const group = pairGroup(targetId);
    const amount = this.awardLedger.get(group) ?? 0;
    this.awardLedger.delete(group);
    return amount;
  }
  scannerVisible(elapsedMs: number, flashBonusMs = 0, updateDelayMs = 0, categoryMode = false): boolean {
    if (this.cult !== 'TECH') return true;
    if (!this.scannerShownAt) this.scannerShownAt = elapsedMs || Number.EPSILON;
    const sinceSpawn = Math.max(0, elapsedMs - this.scannerShownAt);
    const imageFlashMs = Math.max(0, GAME_CONFIG.spotDifference.scannerFlashMs + (Number.isFinite(flashBonusMs) ? flashBonusMs : 0));
    return sinceSpawn >= Math.max(0, Number.isFinite(updateDelayMs) ? updateDelayMs : 0)
      && sinceSpawn < Math.max(0, Number.isFinite(updateDelayMs) ? updateDelayMs : 0) + scannerFlashWindowMs(imageFlashMs, categoryMode);
  }
}

function pairGroup(targetId: string): string { return targetId.replace(/-copy-[12]$/, ''); }

/** Selects a verifiable one-tag outlier and cluster from catalog metadata. */
export function pickOddOutDecoy(catalog: readonly EmojiEntity[], categories: OddOutCategories, rng: ISeededRng, matchingAxisCount: 1 | 2 = 2, excludedHexcodes: readonly string[] = []): { emoji: EmojiEntity; sharedAxes: readonly OddOutCategoryAxis[] } {
  const axes: OddOutCategoryAxis[] = ['main', 'sub', 'color'];
  for (const sharedAxes of rng.shuffle(axes.map(axis => axis)).flatMap((first, index, shuffled) => {
    const rest = shuffled.slice(index + 1);
    if (matchingAxisCount === 1) return [[first], ...rest.map(axis => [axis])];
    return rest.map(axis => [first, axis]);
  })) {
    const candidates = catalog.filter(emoji => {
      if (excludedHexcodes.includes(emoji.hexcode)) return false;
      return oddOutCategoryOverlapCount(emoji, categories) === matchingAxisCount
        && sharedAxes.every(axis => axis === 'main' ? emoji.primaryCategories.includes(categories.main) : axis === 'sub' ? emoji.subCategories.includes(categories.sub) : emoji.colorCategories.includes(categories.color));
    });
    if (candidates.length) return { emoji: rng.pick(rng.shuffle(candidates)), sharedAxes };
  }
  throw new Error(`Catalog cannot form an OddOut decoy sharing ${matchingAxisCount} scanner categories`);
}

export function buildOddOutCluster(catalog: readonly EmojiEntity[], rng: ISeededRng, clusterSize: number = GAME_CONFIG.oddOut.clusterSize, decoyCategoryCount: 1 | 2 = 2): OddOutCluster {
  const groups = new Map<string, { sharedCategories: OddOutCategories; members: EmojiEntity[] }>();
  for (const emoji of catalog) {
    for (const main of emoji.primaryCategories) for (const sub of emoji.subCategories) for (const color of emoji.colorCategories) {
      const key = `${main}\u0000${sub}\u0000${color}`;
      let group = groups.get(key);
      if (!group) {
        group = { sharedCategories: { main, sub, color }, members: [] };
        groups.set(key, group);
      }
      group.members.push(emoji);
    }
  }
  const possibleOutliers = rng.shuffle(catalog);
  for (const group of rng.shuffle([...groups.values()])) {
    if (group.members.length < clusterSize - 1) continue;
    for (const outlier of possibleOutliers) {
      if (outlier.primaryCategories.includes(group.sharedCategories.main)
        || outlier.subCategories.includes(group.sharedCategories.sub)
        || outlier.colorCategories.includes(group.sharedCategories.color)) continue;
      const compatibleMembers = group.members.filter((member) => !member.primaryCategories.some((category) => outlier.primaryCategories.includes(category)));
      if (compatibleMembers.length < clusterSize - 1) continue;
      const members = rng.shuffle(compatibleMembers).slice(0, clusterSize - 1);
      try {
        const decoy = pickOddOutDecoy(catalog, group.sharedCategories, rng, decoyCategoryCount, [...members.map(member => member.hexcode), outlier.hexcode]);
        return { sharedCategories: group.sharedCategories, members, outlier, decoy: decoy.emoji, decoySharedAxes: decoy.sharedAxes };
      } catch { /* Try another shared-category tuple if this tuple has no valid decoy. */ }
    }
  }
  throw new Error(`Catalog cannot form an OddOut cluster of ${clusterSize}`);
}
