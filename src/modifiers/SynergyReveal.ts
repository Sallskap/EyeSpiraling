import { catText } from './CatNames';
import { MODIFIER_REGISTRY } from './ModifierCatalog';
import { SYNERGY_CATALOG, type ModifierSynergy } from './SynergyCatalog';

export interface RevealedSynergy {
  readonly id: string;
  readonly name: string;
  readonly components: readonly string[];
  readonly unlocked: boolean;
  readonly rebound?: string;
  readonly primary?: string;
}

function componentName(id: string): string {
  const name = MODIFIER_REGISTRY.getBoon(id)?.name ?? MODIFIER_REGISTRY.getHazard(id)?.name ?? id;
  return name.replace(/^\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?\s*/u, '').replace(/^The\s+/i, '');
}

export function revealSynergy(synergy: ModifierSynergy, ownedIds: readonly string[]): RevealedSynergy {
  const owned = new Set(ownedIds);
  const unlocked = synergy.members.every(id => owned.has(id));
  return {
    id: synergy.id,
    name: unlocked ? synergy.name : '???',
    components: synergy.members.map(id => owned.has(id) ? componentName(id) : '???'),
    unlocked,
    ...(unlocked ? { rebound: synergy.rebound, primary: synergy.primary } : {}),
  };
}

export function formatSynergyReveal(synergy: ModifierSynergy, ownedIds: readonly string[]): string {
  const reveal = revealSynergy(synergy, ownedIds);
  const text = `${reveal.name} (${reveal.components.join(' + ')})`;
  return catText(reveal.unlocked ? `${text}\nRebound: ${reveal.rebound}\nPrimary: ${reveal.primary}` : text);
}

export function synergyRevealsForComponent(componentId: string, ownedIds: readonly string[]): readonly RevealedSynergy[] {
  return SYNERGY_CATALOG.filter(synergy => synergy.members.includes(componentId)).map(synergy => revealSynergy(synergy, ownedIds));
}

export function formatComponentSynergies(componentId: string, ownedIds: readonly string[]): readonly string[] {
  return SYNERGY_CATALOG.filter(synergy => synergy.members.includes(componentId)).map(synergy => formatSynergyReveal(synergy, ownedIds));
}

export function formatAllSynergies(ownedIds: readonly string[]): readonly string[] {
  return SYNERGY_CATALOG.map(synergy => formatSynergyReveal(synergy, ownedIds));
}
