import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import type { IModifierDefinition } from '../modifiers/ModifierHooks';

export const VITAL_SIGNS_BLIGHTS_LABEL = 'BLIGHTS';

export interface ModifierDisplayItem {
  readonly id: string;
  readonly temporary?: boolean;
  readonly stackLimit?: number;
}

export interface ModifierInventoryPreviewItem {
  readonly id: string;
  readonly kind: 'BOON' | 'HAZARD';
  readonly temporary: boolean;
  readonly count: number;
  readonly label: string;
  readonly modifier: IModifierDefinition;
}

export function modifierInventoryPreviewItems(
  boons: readonly string[],
  hazards: readonly string[],
  temporaryHazardIds: readonly string[] = [],
): ModifierInventoryPreviewItem[] {
  const temporaryIndexes = new Set<number>();
  const unmatchedTemporaryIds = [...temporaryHazardIds];
  for (let index = hazards.length - 1; index >= 0; index -= 1) {
    const match = unmatchedTemporaryIds.indexOf(hazards[index]!);
    if (match >= 0) { temporaryIndexes.add(index); unmatchedTemporaryIds.splice(match, 1); }
  }
  const grouped = new Map<string, ModifierInventoryPreviewItem>();
  const append = (id: string, kind: 'BOON' | 'HAZARD', temporary: boolean) => {
    const modifier = kind === 'BOON' ? MODIFIER_REGISTRY.getBoon(id) : MODIFIER_REGISTRY.getHazard(id);
    if (!modifier) return;
    const key = `${kind}:${id}:${temporary}`;
    const previous = grouped.get(key);
    const count = (previous?.count ?? 0) + 1;
    grouped.set(key, {
      id, kind, temporary, count, modifier,
      label: `${temporary ? '(' : '['}${modifier.name}${count > 1 ? ` x${count}` : ''}${temporary ? ')' : ']'}`,
    });
  };
  boons.forEach(id => append(id, 'BOON', false));
  hazards.forEach((id, index) => append(id, 'HAZARD', temporaryIndexes.has(index)));
  return [...grouped.values()];
}

const idBase = (id: string) => id;
const labelFor = (id: string) => {
  const registered = MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id);
  if (registered) return registered.name;
  const label = idBase(id).replace(/^(BOON|HAZARD)_/, '').replaceAll('_', ' ').toLowerCase();
  return label.charAt(0).toUpperCase() + label.slice(1);
};

export function formatModifiers(modifiers: readonly ModifierDisplayItem[]): string {
  const groups = new Map<string, { baseId: string; temporary: boolean; stackLimit: number; count: number }>();
  for (const modifier of modifiers) {
    const baseId = idBase(modifier.id);
    const temporary = modifier.temporary ?? false;
    const key = `${baseId}:${temporary}`;
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { baseId, temporary, stackLimit: Math.max(1, modifier.stackLimit ?? 3), count: 1 });
  }
  const output: string[] = [];
  for (const group of groups.values()) {
    const label = labelFor(group.baseId);
    const delimiter = group.temporary ? ['(', ')'] : ['[', ']'];
    const stackCount = Math.ceil(group.count / group.stackLimit);
    for (let stack = 0; stack < stackCount; stack += 1) {
      const count = Math.min(group.stackLimit, group.count - stack * group.stackLimit);
      output.push(`${delimiter[0]}${label}${count > 1 ? ` x${count}` : ''}${delimiter[1]}`);
    }
  }
  return output.join(', ');
}

export function formatHazards(hazards: readonly string[], temporaryIds: readonly string[], stackLimitForId: (id: string) => number = () => 3): string {
  const remaining = [...temporaryIds];
  const temporaryIndexes = new Set<number>();
  for (let index = hazards.length - 1; index >= 0; index -= 1) {
    const match = remaining.indexOf(hazards[index]!);
    if (match >= 0) { temporaryIndexes.add(index); remaining.splice(match, 1); }
  }
  return formatModifiers(hazards.map((id, index) => ({ id, temporary: temporaryIndexes.has(index), stackLimit: stackLimitForId(id) })));
}
export const formatBlights = formatHazards;
