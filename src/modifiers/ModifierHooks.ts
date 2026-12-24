export type ModifierScope = 'GLOBAL' | 'CULT_SPECIFIC' | 'GOD_SPECIFIC' | 'SCANNER';
export type ModifierTier = 'Common' | 'Uncommon' | 'Rare' | 'Mythic' | 'Legendary' | 'Ancient';
export const MODIFIER_TIERS: readonly ModifierTier[] = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'];
export interface ModifierContext { readonly round: number; }
export interface IModifierDefinition {
  readonly kind?: 'BOON' | 'BLIGHT';
  readonly roster?: string;
  readonly id: string; readonly name: string; readonly scope: ModifierScope; readonly tier: ModifierTier;
  readonly group: 'Main' | 'Other'; readonly stackLimit: number; readonly cost?: number;
  readonly description?: string;
  /** Concise HUD copy. `description` retains the complete canonical mechanics text. */
  readonly summary?: string;
  readonly mechanic?: string; readonly activatesMechanic?: string; readonly opensShopMidRound?: boolean; readonly thematic?: boolean; readonly expiryDeltaSeconds?: number;
  /** Optional live-state gates for offers that consume a specific encounter feature. */
  readonly prerequisites?: { readonly mechanic?: string; readonly minigame?: string; readonly boss?: string; readonly hazard?: string;
    /** This cult's own rounds meet the requirement by themselves. */
    readonly orCult?: string };
  readonly roundTimerDeltaSeconds?: number; readonly statDeltas?: Readonly<Record<string, number>>;
}
export interface IBoonModifier extends IModifierDefinition {
  readonly kind: 'BOON'; onRoundStart?(context: ModifierContext): void; onTargetExcised?(context: ModifierContext): void;
  onTimerTick?(deltaMs: number, context: ModifierContext): void;
}
export interface IHazardModifier extends IModifierDefinition {
  readonly kind: 'BLIGHT'; readonly temporary?: boolean; readonly drainAmplifier?: number; readonly scannerObfuscation?: boolean;
  onIntruderSpawn?(intruderId: string): void; onMistakeMade?(context: ModifierContext): void;
}
export interface IShopDraftStub { offeredBoons: IBoonModifier[]; offeredHazards: IHazardModifier[]; draftHazardSlot(index: number): IHazardModifier; draftBoonSlot(index: number): IBoonModifier; }
export interface IModifierRegistry { getBoon(id: string): IBoonModifier | undefined; getHazard(id: string): IHazardModifier | undefined; }
