import { GAME_CONFIG } from '../config/GameConfig';
import type { CultId } from './RoundEngine';

export type CampaignStep = 'ROUND' | 'SHOP' | 'BOSS' | 'GOOD_END' | 'BAD_END';
export interface CampaignSnapshot { cult: CultId; round: number; step: CampaignStep; draftPicks: number; souls: number; shopRound: number; }

/** Doubles the preceding round's required Blight picks for the pre-boss shop. */
export function preBossBlightPicks(previousRoundBlightCount: number): number {
  const count = Number.isFinite(previousRoundBlightCount) ? Math.max(0, Math.floor(previousRoundBlightCount)) : 0;
  return count * 2;
}

/** Five-round campaign cadence with persistent Souls and a boss finale. */
export class CampaignManager {
  private cult: CultId = 'LILITH';
  private round = 1;
  private step: CampaignStep = 'ROUND';
  private openingShop = false;
  private souls: number = GAME_CONFIG.shop.initialSouls;
  private readonly drafts = GAME_CONFIG.hazardCurve.draftsPerVisit;

  start(cult: CultId, souls: number = GAME_CONFIG.shop.initialSouls): CampaignSnapshot {
    if (cult === 'TEST') throw new Error('TEST is sandbox-only and cannot start a patron campaign');
    this.cult = cult; this.round = 1; this.step = 'SHOP'; this.souls = souls; this.openingShop = true;
    return this.snapshot();
  }
  resumeBeforeRound(cult: CultId, round: number, souls: number): CampaignSnapshot {
    if (cult === 'TEST') throw new Error('TEST saves cannot resume as patron campaigns');
    const targetRound = Math.max(1, Math.floor(round));
    this.cult = cult;
    this.round = Math.min(GAME_CONFIG.standardRound.count, Math.max(1, targetRound - 1));
    this.step = 'SHOP';
    this.openingShop = targetRound === 1;
    this.souls = Math.max(0, souls);
    return this.snapshot();
  }
  finishRound(souls: number): CampaignSnapshot {
    if (this.step !== 'ROUND') throw new Error(`Cannot finish campaign round while in ${this.step}`);
    this.souls = souls;
    this.step = 'SHOP';
    return this.snapshot();
  }
  finishShop(souls: number): CampaignSnapshot {
    if (this.step !== 'SHOP') throw new Error(`Cannot finish shop while in ${this.step}`);
    this.souls = souls;
    if (this.openingShop) { this.openingShop = false; this.step = 'ROUND'; }
    else if (this.round < GAME_CONFIG.standardRound.count) { this.round += 1; this.step = 'ROUND'; }
    else this.step = 'BOSS';
    return this.snapshot();
  }
  finishBoss(won: boolean): CampaignSnapshot {
    if (this.step !== 'BOSS') throw new Error(`Cannot finish boss while in ${this.step}`);
    this.step = won ? 'GOOD_END' : 'BAD_END';
    return this.snapshot();
  }
  restartEncounter(isBoss: boolean, souls: number): CampaignSnapshot {
    this.step = isBoss ? 'BOSS' : 'ROUND';
    this.souls = souls;
    return this.snapshot();
  }
  snapshot(): CampaignSnapshot {
    const shopRound = this.step === 'SHOP' ? this.openingShop ? this.round : Math.min(GAME_CONFIG.standardRound.count + 1, this.round + 1) : this.round;
    const nextRoundHazardPicks = this.step !== 'SHOP' ? 0
      : shopRound <= GAME_CONFIG.standardRound.count ? this.drafts[shopRound - 1] ?? 0
        : shopRound === GAME_CONFIG.standardRound.count + 1 ? preBossBlightPicks(this.drafts[shopRound - 2] ?? 0) : 0;
    return { cult: this.cult, round: this.round, step: this.step, draftPicks: nextRoundHazardPicks, souls: this.souls, shopRound };
  }
}
