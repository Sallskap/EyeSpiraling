import { catalog } from './catalog';

export const RPD_TYPES = ['Kinetic', 'Void', 'Arc', 'Frost', 'Blight', 'Mind'] as const;
export type RpdType = typeof RPD_TYPES[number];
export type RegistryName = keyof typeof catalog;

export const TYPE_CHART: Readonly<Record<RpdType, { strong: readonly RpdType[]; weak: readonly RpdType[] }>> = {
  Kinetic: { strong: ['Blight', 'Mind'], weak: ['Frost', 'Arc'] },
  Void: { strong: ['Mind', 'Kinetic'], weak: ['Arc', 'Blight'] },
  Arc: { strong: ['Frost', 'Kinetic'], weak: ['Blight', 'Mind'] },
  Frost: { strong: ['Kinetic', 'Void'], weak: ['Arc', 'Blight'] },
  Blight: { strong: ['Frost', 'Arc'], weak: ['Kinetic', 'Void'] },
  Mind: { strong: ['Void', 'Arc'], weak: ['Kinetic', 'Frost'] },
};

export const RPD_REGISTRIES = catalog;
export const RPD_REGISTRY_COUNTS = {
  weapons: 9, sideWeapons: 16, balls: 14, activeItems: 12, passiveItems: 26,
  miscConsumables: 40, statusEffects: 17, enchantments: 12, curses: 12,
  world1Enemies: 12, world1Bosses: 12, world2Enemies: 12, world2Bosses: 12,
  eventStories: 5,
} as const;

export const SHARED_ARCHETYPES = [
  'Bumper', 'Flier', 'Spawner', 'Launcher', 'Slinger', 'Armored', 'Swarm',
  'Support', 'Dasher', 'Trickster', 'Tether', 'Field',
] as const;
export const HIDDEN_ROOMS = [
  'Vault Room', 'Rush Room', 'Infini Forge', 'Time Capsule', 'Black Market Room',
  'Mirror Gallery', 'Sanctum of the Dice',
] as const;
export const ROOM_KINDS = [
  'calm', 'objective', 'shop', 'forge', 'alchemy', 'game', 'event', 'hidden',
  'trial', 'treasure', 'gauntlet', 'trap', 'campfire', 'boss',
] as const;

export function typeMultiplier(attack: RpdType, defense: RpdType): 0.65 | 1 | 1.5 {
  if (TYPE_CHART[attack].strong.includes(defense)) return 1.5;
  if (TYPE_CHART[attack].weak.includes(defense)) return 0.65;
  return 1;
}

export function validateRpdRegistries(): string[] {
  const errors: string[] = [];
  for (const [key, expected] of Object.entries(RPD_REGISTRY_COUNTS)) {
    const actual = RPD_REGISTRIES[key as keyof typeof RPD_REGISTRIES].length;
    if (actual !== expected) errors.push(`${key}: expected ${expected}, received ${actual}`);
  }
  return errors;
}
