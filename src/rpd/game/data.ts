/** Worlds, characters and weapons from design doc v0.61. */
import type { RpdType } from '../data/registry';

/** The table's edges. Kept here, below everything else, so any module may read them while loading. */
export const LEFT = .15, RIGHT = 1.32, FLOOR = .6;
/** The ceiling. World 5's courses climb well above the usual one, so it follows the room you are in. */
export let TOP = .085;
export const setTop = (y: number): void => { TOP = y; };

export type Trigger = 'click' | 'e' | 'q' | 'f' | 'qe' | 'space' | 'flipper' | 'flipper3' | 'bounce4' | 'bounce10' | 'wall3' | 'wall6' | 'hex' | 'charm' | 'charm5' | 'charm8';
export interface WeaponDef { name: string; icon: string; type: RpdType; trigger: Trigger; cooldown: number; start: number }
export type CharacterId = 'randall' | 'chester' | 'paul' | 'mina';
export interface CharacterDef { name: string; ability: string; abilityHint: string; mains: readonly WeaponDef[] }

const w = (name: string, icon: string, type: RpdType, trigger: Trigger, cooldown: number, start = 0): WeaponDef => ({ name, icon, type, trigger, cooldown, start });

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  randall: { name: 'Randall', ability: 'DM', abilityHint: 'Right-drag a socket or Hex to move it. Mid-round, right-drag a Charm to turn it, or right-click it to delete it', mains: [
    w('Pinball Flipper', '1F3D3', 'Kinetic', 'click', .35), w('Cabinet Wrench', '1F527', 'Arc', 'e', 1.1), w('Spring Plunger', '1F3AF', 'Void', 'flipper3', 2),
  ] },
  chester: { name: 'Chester', ability: 'Check it Mate', abilityHint: 'Right-click to place a piece, then click a highlighted square', mains: [
    w('Folding Chessboard', '1F3C1', 'Kinetic', 'click', .65), w('Chess Clock', '23F1', 'Mind', 'qe', 1.4), w('Weighted King', '1F451', 'Frost', 'charm5', 1.8),
  ] },
  paul: { name: 'Paul', ability: 'Pool Que', abilityHint: 'Hover to aim, hold right button, drag for power, release', mains: [
    w('Cue Stick Breaker', '1F3B1', 'Kinetic', 'click', .55), w('Billiard Triangle Rack', '1F53A', 'Blight', 'e', 1.5), w('Pool Pocket Pocket', '1F573', 'Arc', 'wall6', 1.2),
  ] },
  mina: { name: 'Mina', ability: 'Bubble Sweep', abilityHint: 'Right-click to pop a square. Numbers count the mines near it, and mines hurt enemies', mains: [
    w('Bubble Wand', '1FA84', 'Mind', 'click', .5), w('Lipstick Detonator', '1F484', 'Blight', 'e', 1.4), w('Glitter Flag', '1F6A9', 'Arc', 'flipper3', 1.5),
  ] },
};

/** `start` is the tier a side weapon is found at; Rare and above begin with that capstone. */
export const SIDE_WEAPONS: readonly WeaponDef[] = [
  w('Thumbtack Volley', '1F4CC', 'Kinetic', 'click', .22), w('Static Sparker', '26A1', 'Arc', 'flipper', .15), w('Ice Cube Tray', '1F9CA', 'Frost', 'bounce4', .85),
  w('Spore Puff', '1F344', 'Blight', 'hex', .7), w('Ping Pong Paddles', '1F3D3', 'Kinetic', 'click', .28, 1), w('Glitch Dagger', '1F5E1', 'Mind', 'f', .9, 1),
  w('Neon Yo-Yo', '1FA80', 'Arc', 'e', 1, 1), w('Black Ink Dropper', '1F58B', 'Void', 'wall3', .6, 1), w('Spiral Prism', '1F537', 'Mind', 'charm5', 1.3, 2),
  w('Sleet Fan', '2744', 'Frost', 'click', .45, 2), w('Acid Flask', '1F9EA', 'Blight', 'q', 1.6, 2), w('Gravity Slingshot', '1F30C', 'Void', 'bounce10', 2.4, 3),
  w('Tesla Coil Turret', '1F5FC', 'Arc', 'charm', 5, 3), w('Mirror Shard Halo', '1FA9E', 'Mind', 'f', 3.2, 4), w('Event Horizon Disc', '1F4BF', 'Void', 'space', 4.8, 5),
  w('Bandage Dispenser', '1FA79', 'Frost', 'charm8', 4.5, 1),
];

export const TRIGGER_LABEL: Record<Trigger, string> = {
  click: 'left-click', e: 'E', q: 'Q', f: 'F', qe: 'Q / E / both', space: 'Space', flipper: 'on flipper hit', flipper3: 'every 3 flipper hits',
  bounce4: 'every 4 bounces', bounce10: 'every 10 bounces', wall3: 'every 3 wall hits', wall6: 'every 6 wall hits', hex: 'on Hex hit', charm: 'on Charm hit', charm5: 'every 5 Charm hits', charm8: 'every 8 Charm hits',
};

export type Move = 'ring' | 'field' | 'zap' | 'hex' | 'shoot' | 'suction' | 'armor' | 'swarm' | 'heal' | 'dash' | 'decoy' | 'tether' | 'flight' | 'spawn' | 'sling' | 'gravity' | 'phase' | 'conduct' | 'parasite';
/** Second types for dual-type bosses. */
export const ALSO: Record<string, RpdType> = { 'Cinder Kiln': 'Blight', 'Chalk Phantom': 'Kinetic', 'Rime Pendulum': 'Arc', 'Ink Kraken': 'Blight', 'Prism Weaver': 'Frost', 'Hollow Plunger': 'Kinetic', 'Socket Wyrm': 'Kinetic', 'Prism Cathedral': 'Mind', 'Blight Furnace': 'Kinetic', 'Rime Conductor': 'Arc', 'Iron Centipede': 'Arc', 'Hollow Belltower': 'Void', 'Mire Engine': 'Frost', 'Static Matriarch': 'Blight', 'Mirror Golem': 'Kinetic', 'Frost Maw': 'Void', 'Spore Relay': 'Mind', 'Vault Pendulum': 'Kinetic',
  'Ratchet Cog': 'Arc', 'Vault Tumbler': 'Kinetic', 'Chime Acolyte': 'Frost', 'Kaleido-Moth': 'Blight', 'Stained Sentinel': 'Kinetic', 'Lens Seeker': 'Mind', 'CRT Gremlin': 'Mind', 'Heat-Sink Brute': 'Kinetic', 'Packet Drone': 'Arc', 'Orbit Bumper': 'Mind', 'Satellite Pod': 'Arc', 'Token Mimic': 'Mind',
  'The Grand Escapement': 'Arc', 'Master Vault-Keeper': 'Mind', 'Chrono-Spider': 'Blight', 'The Brass Carillon': 'Kinetic', 'Prism Sovereign': 'Frost', 'The Kaleido-Queen': 'Blight', 'Shattered Rose Window': 'Kinetic', 'Mirage Weaver': 'Void',
  'The Mainframe Leviathan': 'Kinetic', 'Bus-Wire Hydra': 'Void', 'Dead-Pixel Warden': 'Arc', 'Capacitor Overlord': 'Kinetic', 'Eclipse Pinball': 'Kinetic', 'Constellation Mothership': 'Arc', 'Singularity Core': 'Mind', 'High-Score Seraph': 'Mind' };
export type World = 1 | 2 | 3 | 4 | 5 | 6;

export interface FoeDef { name: string; icon: string; type: RpdType; also?: RpdType; third?: RpdType; hp: number; moves: readonly Move[]; anchored?: boolean; flies?: boolean }

const foe = (name: string, icon: string, type: RpdType, hp: number, moves: Move[], extra: Partial<FoeDef> = {}): FoeDef => ({ name, icon, type, also: ALSO[name], hp, moves, ...extra });
const pin = { anchored: true }, fly = { flies: true };

export const ENEMIES: readonly FoeDef[] = [
  foe('Tin Bumper', '1F941', 'Kinetic', 18, ['ring'], pin), foe('Chalk Goblin', '1F32B', 'Kinetic', 22, ['field']), foe('Gnat Drone', '1F99F', 'Arc', 12, ['zap'], fly),
  foe('Hex Weaver', '1F577', 'Mind', 20, ['hex']), foe('Pebble Spitter', '1F438', 'Blight', 24, ['shoot']), foe('Gulper Toad', '1F421', 'Void', 32, ['suction']),
  foe('Coil Beetle', '1FAB2', 'Arc', 28, ['armor']), foe('Mite Pod', '1FAE7', 'Blight', 20, ['swarm']), foe('Mending Urn', '1F3FA', 'Frost', 26, ['heal']),
  foe('Rail Hound', '1F415', 'Void', 30, ['dash']), foe('Glass Wisp', '1F52E', 'Mind', 18, ['decoy']), foe('Wire Tick', '1FAA2', 'Arc', 20, ['tether']),
];

export const BOSSES: readonly FoeDef[] = [
  foe('Brass Warden', '1F6E1', 'Kinetic', 300, ['ring', 'armor'], pin), foe('Gutter Leviathan', '1F40A', 'Void', 320, ['dash', 'suction']),
  foe('Static Conductor', '1F3BA', 'Arc', 330, ['tether', 'hex']), foe('Frostbell Matron', '1F514', 'Frost', 310, ['shoot', 'heal']),
  foe('Spore Sovereign', '1F344', 'Blight', 340, ['hex', 'swarm']), foe('Mirror Jester', '1F0CF', 'Mind', 260, ['decoy'], fly),
  foe('Cinder Kiln', '1F30B', 'Kinetic', 320, ['ring', 'shoot'], pin), foe('Chalk Phantom', '1F3B1', 'Mind', 280, ['field', 'decoy']),
  foe('Rime Pendulum', '1F570', 'Frost', 290, ['dash', 'field']), foe('Ink Kraken', '1F419', 'Void', 340, ['tether', 'suction']),
  foe('Prism Weaver', '1F537', 'Mind', 270, ['heal', 'field'], fly), foe('Hollow Plunger', '1F573', 'Void', 360, ['armor', 'swarm']),
];

/** World 2: two archetypes per enemy, four per boss. */
export const W2_ENEMIES: readonly FoeDef[] = [
  foe('Amp Turret', '1F50C', 'Arc', 30, ['shoot'], pin), foe('Chitin Plate', '1F6E1', 'Kinetic', 56, ['armor', 'field']), foe('Haze Moth', '1F98B', 'Mind', 24, ['decoy'], fly),
  foe('Canker Brood', '1FAE7', 'Blight', 38, ['hex', 'swarm']), foe('Leech Coil', '1FAA2', 'Void', 36, ['suction', 'tether']), foe('Glacier Ram', '1F40F', 'Frost', 44, ['heal', 'dash']),
  foe('Kiln Beetle', '1FAB2', 'Kinetic', 58, ['ring', 'armor'], pin), foe('Spool Runner', '1F9F5', 'Arc', 32, ['dash', 'tether']), foe('Frost Gnat', '2744', 'Frost', 20, ['heal'], fly),
  foe('Vile Maw', '1F445', 'Blight', 40, ['hex', 'suction']), foe('Gloom Spitter', '1F438', 'Void', 34, ['shoot', 'field']), foe('Shard Mimic', '1F52E', 'Mind', 30, ['swarm', 'decoy']),
];
export const W2_BOSSES: readonly FoeDef[] = [
  foe('Socket Wyrm', '1F41B', 'Void', 360, ['ring', 'swarm', 'dash', 'tether']), foe('Prism Cathedral', '1F3DB', 'Arc', 340, ['hex', 'armor', 'decoy'], fly),
  foe('Blight Furnace', '1F525', 'Blight', 350, ['ring', 'shoot', 'suction', 'swarm'], pin), foe('Rime Conductor', '1F3BC', 'Frost', 320, ['shoot', 'heal', 'tether', 'field']),
  foe('Iron Centipede', '1F9BE', 'Kinetic', 360, ['armor', 'swarm', 'dash', 'field']), foe('Hollow Belltower', '1F6CE', 'Mind', 310, ['shoot', 'suction', 'decoy'], fly),
  foe('Mire Engine', '2699', 'Blight', 340, ['ring', 'hex', 'heal', 'tether'], pin), foe('Static Matriarch', '1F41D', 'Arc', 320, ['hex', 'swarm', 'dash'], fly),
  foe('Mirror Golem', '1F5FF', 'Mind', 350, ['ring', 'armor', 'decoy', 'tether'], pin), foe('Frost Maw', '1F988', 'Frost', 330, ['suction', 'heal', 'dash', 'field']),
  foe('Spore Relay', '1F4E1', 'Blight', 320, ['hex', 'shoot', 'armor', 'decoy']), foe('Vault Pendulum', '1F512', 'Void', 360, ['ring', 'suction', 'armor', 'field'], pin),
];

/** World 3, the Shattered Relay: three or four archetypes per enemy, five to seven per boss. 'ring' is Bumper, 'shoot' Launcher, 'heal' Support, 'decoy' Trickster. */
export const W3_ENEMIES: readonly FoeDef[] = [
  // Clockwork Vault
  foe('Pendulum Blade', '1F570', 'Kinetic', 44, ['armor', 'dash', 'sling']), foe('Ratchet Cog', '2699', 'Kinetic', 54, ['ring', 'armor', 'tether'], pin), foe('Escapement Beetle', '1FAB2', 'Arc', 26, ['swarm', 'flight', 'dash'], fly),
  foe('Vault Tumbler', '1F510', 'Void', 60, ['armor', 'spawn', 'field']), foe('Mainspring Turret', '1F529', 'Kinetic', 44, ['ring', 'shoot', 'sling'], pin), foe('Chime Acolyte', '1F514', 'Mind', 36, ['heal', 'tether', 'field']),
  // Mirror Prism
  foe('Shard Wisp', '1F48E', 'Mind', 32, ['flight', 'decoy', 'dash'], fly), foe('Kaleido-Moth', '1F98B', 'Mind', 34, ['flight', 'heal', 'field', 'decoy'], fly), foe('Stained Sentinel', '1FA9F', 'Frost', 58, ['armor', 'ring', 'sling'], pin),
  foe('Refraction Slime', '1FAE7', 'Blight', 44, ['swarm', 'decoy', 'spawn']), foe('Lens Seeker', '1F50D', 'Arc', 38, ['shoot', 'decoy', 'tether']), foe('Glass Bell', '1F378', 'Frost', 40, ['heal', 'ring', 'field'], pin),
  // Deep Relay
  foe('CRT Gremlin', '1F4FA', 'Arc', 46, ['ring', 'sling', 'decoy'], pin), foe('Cable Serpent', '1F50C', 'Arc', 42, ['tether', 'dash', 'swarm']), foe('Heat-Sink Brute', '1F9CA', 'Blight', 68, ['armor', 'field', 'ring'], pin),
  foe('Packet Drone', '1F4E1', 'Void', 36, ['flight', 'spawn', 'shoot'], fly), foe('Fuse Imp', '26A1', 'Arc', 30, ['dash', 'sling', 'decoy', 'swarm']), foe('Patch Node', '1F9E9', 'Blight', 40, ['heal', 'tether', 'spawn']),
  // Astral Arcade
  foe('Comet Skater', '2604', 'Kinetic', 38, ['dash', 'flight', 'sling'], fly), foe('Orbit Bumper', '1FA90', 'Void', 50, ['ring', 'field', 'heal'], pin), foe('Satellite Pod', '1F6F0', 'Frost', 38, ['shoot', 'tether', 'flight'], fly),
  foe('Stardust Mite', '2728', 'Mind', 24, ['swarm', 'decoy', 'dash']), foe('Void Well', '1F573', 'Void', 64, ['field', 'tether', 'armor']), foe('Token Mimic', '1FA99', 'Kinetic', 42, ['decoy', 'ring', 'shoot']),
];
export const W3_BOSSES: readonly FoeDef[] = [
  foe('The Grand Escapement', '1F570', 'Kinetic', 390, ['armor', 'ring', 'tether', 'shoot', 'field'], pin), foe('Master Vault-Keeper', '1F510', 'Kinetic', 380, ['armor', 'spawn', 'sling', 'heal', 'decoy', 'tether']),
  foe('Chrono-Spider', '1F577', 'Arc', 360, ['dash', 'flight', 'tether', 'sling', 'field', 'ring'], fly), foe('The Brass Carillon', '1F514', 'Mind', 380, ['ring', 'heal', 'field', 'shoot', 'spawn'], pin),
  foe('Prism Sovereign', '1F48E', 'Mind', 350, ['flight', 'decoy', 'sling', 'shoot', 'field', 'heal'], fly), foe('The Kaleido-Queen', '1F98B', 'Mind', 350, ['flight', 'swarm', 'decoy', 'heal', 'field', 'spawn'], fly),
  foe('Shattered Rose Window', '1FA9F', 'Frost', 390, ['armor', 'ring', 'sling', 'shoot', 'tether'], pin), foe('Mirage Weaver', '1FA9E', 'Mind', 350, ['decoy', 'tether', 'field', 'dash', 'heal', 'sling']),
  foe('The Mainframe Leviathan', '1F5A5', 'Arc', 410, ['armor', 'spawn', 'shoot', 'tether', 'field', 'heal'], pin), foe('Bus-Wire Hydra', '1F50C', 'Arc', 390, ['tether', 'dash', 'sling', 'swarm', 'ring', 'armor', 'decoy']),
  foe('Dead-Pixel Warden', '1F4FA', 'Void', 360, ['decoy', 'field', 'flight', 'shoot', 'sling'], fly), foe('Capacitor Overlord', '1F50B', 'Arc', 400, ['ring', 'armor', 'field', 'shoot', 'dash', 'tether']),
  foe('Eclipse Pinball', '1F311', 'Void', 370, ['ring', 'dash', 'field', 'tether', 'shoot', 'decoy']), foe('Constellation Mothership', '1F6F8', 'Void', 380, ['flight', 'spawn', 'heal', 'shoot', 'sling', 'tether'], fly),
  foe('Singularity Core', '1F573', 'Void', 400, ['field', 'tether', 'armor', 'sling', 'decoy', 'spawn', 'shoot'], pin), foe('High-Score Seraph', '1F3C6', 'Arc', 370, ['flight', 'dash', 'ring', 'heal', 'decoy', 'shoot'], fly),
];

/** World 4, warped gravity: four archetypes and two types per enemy, five to seven and two or three per boss. */
export const W4_ENEMIES: readonly FoeDef[] = [
  foe('Star-Skipper', '2B50', 'Kinetic', 38, ['dash', 'gravity', 'flight', 'decoy'], { also: 'Arc', flies: true }),
  foe('Ventricle Guard', '1FAC0', 'Kinetic', 62, ['armor', 'ring', 'gravity', 'field'], { also: 'Frost', anchored: true }),
  foe('Bend-Crawler', '1F4D0', 'Blight', 46, ['tether', 'parasite', 'armor', 'dash'], { also: 'Kinetic' }),
  foe('Gyro-Wisp', '1F300', 'Frost', 34, ['flight', 'phase', 'gravity', 'sling'], { also: 'Arc', flies: true }),
  foe('Arc-Nail', '1F4CC', 'Arc', 46, ['conduct', 'ring', 'tether', 'shoot'], { also: 'Frost', anchored: true }),
  foe('Hollow Prism', '1F537', 'Mind', 40, ['phase', 'decoy', 'field', 'sling'], { also: 'Frost' }),
  foe('Siphon Slug', '1F40C', 'Blight', 58, ['parasite', 'field', 'armor', 'heal'], { also: 'Void' }),
  foe('Plumb-Bob', '2696', 'Kinetic', 56, ['gravity', 'ring', 'shoot', 'armor'], { also: 'Void', anchored: true }),
  foe('Static Leech', '1F9A0', 'Arc', 24, ['parasite', 'conduct', 'swarm', 'dash'], { also: 'Blight' }),
  foe('Ghost-Gear', '2699', 'Void', 42, ['phase', 'ring', 'decoy', 'flight'], { also: 'Kinetic', flies: true }),
  foe('Pulse Heart', '1FA75', 'Frost', 44, ['heal', 'gravity', 'field', 'spawn'], { also: 'Mind', anchored: true }),
  foe('Rail Spark', '26A1', 'Arc', 34, ['conduct', 'dash', 'sling', 'swarm'], { also: 'Frost' }),
  foe('Corner Mite', '1FAB2', 'Blight', 26, ['swarm', 'parasite', 'tether', 'dash'], { also: 'Kinetic' }),
  foe('Eclipse Disc', '1F4BF', 'Void', 46, ['phase', 'gravity', 'flight', 'field'], { also: 'Frost', flies: true }),
  foe('Fuse-Moth', '1F98B', 'Mind', 32, ['conduct', 'flight', 'decoy', 'sling'], { also: 'Arc', flies: true }),
  foe('Anchor Clam', '1F9AA', 'Kinetic', 66, ['armor', 'tether', 'gravity', 'shoot'], { also: 'Void', anchored: true }),
  foe('Mirage Knot', '1FAA2', 'Mind', 40, ['decoy', 'phase', 'tether', 'heal'], { also: 'Void' }),
  foe('Coil-Tick', '1FAB0', 'Arc', 24, ['parasite', 'conduct', 'flight', 'swarm'], { also: 'Kinetic', flies: true }),
  foe('Tilt Totem', '1F5FF', 'Kinetic', 66, ['gravity', 'armor', 'field', 'sling'], { also: 'Frost', anchored: true }),
  foe('Phase Beetle', '1FAB3', 'Void', 50, ['phase', 'armor', 'dash', 'ring'], { also: 'Kinetic' }),
  foe('Voltaic Bloom', '1F33C', 'Arc', 50, ['conduct', 'spawn', 'heal', 'field'], { also: 'Blight', anchored: true }),
  foe('Loop Hound', '1F415', 'Frost', 42, ['dash', 'gravity', 'sling', 'tether'], { also: 'Kinetic' }),
  foe('Clot Bubble', '1FAE7', 'Blight', 40, ['parasite', 'swarm', 'spawn', 'field'], { also: 'Frost' }),
  foe('Drift Lantern', '1F3EE', 'Frost', 38, ['flight', 'phase', 'heal', 'gravity'], { also: 'Void', flies: true }),
];
export const W4_BOSSES: readonly FoeDef[] = [
  foe('The Compass Heart', '1F499', 'Frost', 420, ['gravity', 'armor', 'ring', 'tether', 'field'], { also: 'Void', third: 'Kinetic', anchored: true }),
  foe('Cardinal L-Lock', '1F512', 'Kinetic', 440, ['armor', 'gravity', 'conduct', 'shoot', 'sling', 'tether'], { also: 'Arc', third: 'Frost' }),
  foe('Astral Pentagram', '1F31F', 'Void', 400, ['gravity', 'phase', 'flight', 'sling', 'field', 'decoy'], { also: 'Frost', third: 'Arc', flies: true }),
  foe('Ring-Vault Colossus', '2B55', 'Kinetic', 450, ['armor', 'ring', 'conduct', 'spawn', 'field', 'gravity'], { also: 'Arc', third: 'Frost', anchored: true }),
  foe('The Parasite Sovereign', '1FAB1', 'Blight', 420, ['parasite', 'spawn', 'tether', 'field', 'heal', 'decoy'], { also: 'Void', third: 'Frost' }),
  foe('Phase-Glass Seraph', '1F54A', 'Frost', 390, ['phase', 'flight', 'decoy', 'sling', 'shoot', 'gravity'], { also: 'Void', third: 'Arc', flies: true }),
  foe('Tesla Pendulum', '1F50C', 'Arc', 410, ['conduct', 'gravity', 'ring', 'dash', 'tether', 'shoot'], { also: 'Kinetic', third: 'Frost' }),
  foe('Myocardium Engine', '1FAC0', 'Frost', 450, ['armor', 'gravity', 'parasite', 'field', 'spawn', 'heal', 'shoot'], { also: 'Blight', third: 'Kinetic', anchored: true }),
  foe('Orbiting Chime-Crown', '1F514', 'Arc', 400, ['flight', 'gravity', 'conduct', 'heal', 'ring', 'field'], { also: 'Frost', third: 'Void', flies: true }),
  foe('The Seam-Warden', '1F9F5', 'Void', 420, ['tether', 'phase', 'gravity', 'armor', 'sling', 'decoy'], { also: 'Kinetic', third: 'Blight' }),
  foe('Star-Eater Mimic', '1F320', 'Mind', 400, ['decoy', 'phase', 'parasite', 'dash', 'shoot', 'field', 'gravity'], { also: 'Void', third: 'Arc' }),
  foe('Dynamo Snail', '1F41A', 'Arc', 450, ['armor', 'conduct', 'parasite', 'field', 'sling', 'ring'], { also: 'Blight', third: 'Kinetic' }),
  foe('Polarity Twins', '1F9F2', 'Frost', 400, ['gravity', 'tether', 'dash', 'phase', 'sling', 'heal'], { also: 'Arc' }),
  foe('The Blind-Spot Eye', '1F441', 'Mind', 400, ['phase', 'decoy', 'field', 'shoot', 'gravity', 'conduct'], { also: 'Void', third: 'Arc' }),
  foe('Corrupt Cryo-Foundry', '1F3ED', 'Frost', 440, ['spawn', 'conduct', 'parasite', 'armor', 'ring', 'field', 'shoot'], { also: 'Arc', third: 'Blight', anchored: true }),
  foe('Event-Horizon Jester', '1F0CF', 'Mind', 410, ['decoy', 'gravity', 'phase', 'parasite', 'dash', 'sling', 'heal'], { also: 'Void', third: 'Blight' }),
];

/** World 5, the long courses: five or six archetypes and two types per enemy, seven to ten and three per boss. */
export const W5_ENEMIES: readonly FoeDef[] = [
  foe('Switchback Viper', '1F40D', 'Blight', 46, ['dash', 'tether', 'phase', 'sling', 'parasite'], { also: 'Void' }),
  foe('Track-Weasel', '1F9A1', 'Kinetic', 42, ['dash', 'conduct', 'ring', 'decoy', 'gravity'], { also: 'Arc' }),
  foe('Relay Crab', '1F980', 'Arc', 66, ['armor', 'conduct', 'tether', 'heal', 'ring'], { also: 'Kinetic', anchored: true }),
  foe('Hairpin Wraith', '1F47B', 'Mind', 40, ['phase', 'flight', 'decoy', 'field', 'sling'], { also: 'Frost', flies: true }),
  foe('Conduit Eel', '1F41F', 'Arc', 38, ['conduct', 'parasite', 'tether', 'dash', 'swarm'], { also: 'Blight' }),
  foe('Gutter Gargoyle', '1F5FF', 'Kinetic', 64, ['armor', 'gravity', 'flight', 'shoot', 'field'], { also: 'Void', flies: true }),
  foe('Siphon Chariot', '1F6D2', 'Frost', 56, ['parasite', 'dash', 'armor', 'ring', 'shoot'], { also: 'Blight' }),
  foe('Bend-Bell', '1F514', 'Arc', 50, ['conduct', 'heal', 'ring', 'field', 'phase'], { also: 'Frost', anchored: true }),
  foe('Spool Spider', '1F577', 'Blight', 46, ['tether', 'spawn', 'parasite', 'flight', 'sling'], { also: 'Kinetic', flies: true }),
  foe('Pulse Runner', '1F3C3', 'Arc', 36, ['dash', 'conduct', 'decoy', 'swarm', 'flight'], { also: 'Frost' }),
  foe('Curve-Slime', '1FAE0', 'Blight', 52, ['parasite', 'phase', 'field', 'spawn', 'ring'], { also: 'Frost' }),
  foe('Signal Crow', '1F426', 'Mind', 38, ['flight', 'decoy', 'conduct', 'sling', 'heal'], { also: 'Arc', flies: true }),
  foe('Rime Roller', '1F6DE', 'Frost', 62, ['dash', 'ring', 'gravity', 'shoot', 'armor'], { also: 'Kinetic' }),
  foe('Mirror Leach', '1FA9E', 'Mind', 42, ['parasite', 'phase', 'decoy', 'tether', 'field'], { also: 'Blight' }),
  foe('Fuse-Beetle', '1FAB2', 'Frost', 28, ['conduct', 'swarm', 'dash', 'armor', 'sling'], { also: 'Arc' }),
  foe('Valve Golem', '1F916', 'Kinetic', 74, ['armor', 'field', 'gravity', 'tether', 'heal'], { also: 'Frost', anchored: true }),
  foe('Draft Moth', '1F98B', 'Frost', 38, ['flight', 'gravity', 'phase', 'decoy', 'heal'], { also: 'Void', flies: true }),
  foe('Cable Rat', '1F400', 'Blight', 26, ['swarm', 'parasite', 'dash', 'conduct', 'decoy'], { also: 'Arc' }),
  foe('Pendulum Knight', '2694', 'Kinetic', 64, ['armor', 'dash', 'ring', 'sling', 'conduct'], { also: 'Arc' }),
  foe('Drain-Dweller', '1F573', 'Void', 62, ['field', 'gravity', 'parasite', 'tether', 'armor'], { also: 'Blight' }),
  foe('Beacon Wasp', '1F41D', 'Arc', 28, ['flight', 'conduct', 'shoot', 'swarm', 'heal'], { also: 'Frost', flies: true }),
  foe('Split-Runner', '1F3AD', 'Mind', 42, ['decoy', 'phase', 'dash', 'sling', 'spawn'], { also: 'Void' }),
  foe('Floe Turtle', '1F422', 'Frost', 72, ['armor', 'field', 'ring', 'shoot', 'gravity'], { also: 'Kinetic', anchored: true }),
  foe('Latch-Star', '2B50', 'Arc', 42, ['parasite', 'gravity', 'ring', 'phase', 'conduct'], { also: 'Void' }),
  foe('Static Toad', '1F438', 'Arc', 48, ['ring', 'conduct', 'field', 'sling', 'decoy'], { also: 'Blight' }),
  foe('Drift-Skiff', '1F6F6', 'Frost', 46, ['flight', 'tether', 'field', 'heal', 'shoot'], { also: 'Kinetic', flies: true }),
  foe('Coil-Warden', '1F529', 'Arc', 68, ['armor', 'conduct', 'gravity', 'tether', 'phase'], { also: 'Kinetic', anchored: true }),
  foe('Echo-Bat', '1F987', 'Void', 26, ['phase', 'flight', 'sling', 'decoy', 'swarm'], { also: 'Frost', flies: true }),
  foe('Tar-Bouncer', '1FAE7', 'Blight', 54, ['parasite', 'ring', 'field', 'spawn', 'tether'], { also: 'Frost' }),
  foe('Overrun Engine', '1F682', 'Frost', 74, ['dash', 'armor', 'conduct', 'shoot', 'gravity', 'field'], { also: 'Arc' }),
];
export const W5_BOSSES: readonly FoeDef[] = [
  foe('The Grand Switchback', '1F6E4', 'Kinetic', 480, ['armor', 'gravity', 'conduct', 'dash', 'tether', 'field', 'shoot'], { also: 'Arc', third: 'Frost' }),
  foe('Viaduct Leviathan', '1F409', 'Blight', 470, ['tether', 'armor', 'phase', 'gravity', 'sling', 'shoot', 'spawn', 'field'], { also: 'Void', third: 'Arc' }),
  foe('Relay Overlord', '1F4E1', 'Arc', 450, ['conduct', 'spawn', 'heal', 'decoy', 'field', 'shoot', 'tether'], { also: 'Frost', third: 'Mind' }),
  foe('The Endless Plunger', '1F680', 'Kinetic', 450, ['dash', 'ring', 'gravity', 'shoot', 'sling', 'armor', 'conduct'], { also: 'Frost', third: 'Arc' }),
  foe('Cathedral of Curves', '1F3DB', 'Frost', 500, ['armor', 'phase', 'gravity', 'conduct', 'heal', 'field', 'tether', 'sling'], { also: 'Void', third: 'Arc' }),
  foe('Plague-Rail Express', '1F69E', 'Blight', 480, ['parasite', 'dash', 'armor', 'spawn', 'field', 'shoot', 'tether', 'ring'], { also: 'Frost', third: 'Kinetic' }),
  foe('Mirror-Course Sovereign', '1FA9E', 'Mind', 440, ['decoy', 'phase', 'flight', 'gravity', 'tether', 'sling', 'field', 'heal'], { also: 'Frost', third: 'Arc', flies: true }),
  foe('The Parasite Chorus', '1F9A0', 'Blight', 460, ['parasite', 'swarm', 'spawn', 'heal', 'field', 'tether', 'decoy'], { also: 'Void', third: 'Frost' }),
  foe('Dynamo Serpentine', '1F329', 'Arc', 440, ['conduct', 'dash', 'gravity', 'phase', 'ring', 'sling', 'shoot', 'tether'], { also: 'Kinetic', third: 'Frost' }),
  foe('The Dual-Key Warden', '1F5DD', 'Kinetic', 470, ['armor', 'decoy', 'gravity', 'phase', 'heal', 'shoot', 'field'], { also: 'Void', third: 'Mind' }),
  foe('Gravity-Sluice Kraken', '1F419', 'Frost', 470, ['gravity', 'tether', 'parasite', 'field', 'spawn', 'sling', 'armor'], { also: 'Blight', third: 'Void' }),
  foe('Kill-Switch Architect', '1F39B', 'Mind', 450, ['conduct', 'decoy', 'phase', 'field', 'shoot', 'sling', 'heal', 'armor'], { also: 'Arc', third: 'Frost' }),
  foe('Loop-Breaker Titan', '1F528', 'Kinetic', 510, ['armor', 'ring', 'dash', 'gravity', 'field', 'shoot', 'tether', 'conduct'], { also: 'Frost', third: 'Arc' }),
  foe('Spectral Caravan', '1F47B', 'Void', 440, ['phase', 'flight', 'spawn', 'decoy', 'heal', 'sling', 'tether', 'field'], { also: 'Frost', third: 'Blight', flies: true }),
  foe('Volt-Weaver Matriarch', '1F578', 'Arc', 470, ['conduct', 'tether', 'parasite', 'spawn', 'sling', 'field', 'armor', 'heal'], { also: 'Blight', third: 'Kinetic' }),
  foe('The Apex Flipper', '1F579', 'Kinetic', 470, ['ring', 'dash', 'conduct', 'gravity', 'decoy', 'shoot', 'field'], { also: 'Arc', third: 'Frost' }),
  foe('Obsidian Coils', '1F40D', 'Void', 490, ['armor', 'gravity', 'phase', 'tether', 'sling', 'field', 'parasite', 'dash'], { also: 'Frost', third: 'Blight' }),
  foe('The Choir of Switches', '1F514', 'Mind', 440, ['heal', 'conduct', 'phase', 'gravity', 'field', 'spawn', 'sling', 'decoy'], { also: 'Arc', third: 'Frost' }),
  foe('Rift-Runner Prime', '2604', 'Void', 430, ['dash', 'phase', 'flight', 'gravity', 'decoy', 'shoot', 'conduct', 'sling', 'heal'], { also: 'Frost', third: 'Arc', flies: true }),
  foe('Heart-of-the-Track', '1FAC0', 'Frost', 500, ['gravity', 'parasite', 'armor', 'field', 'spawn', 'heal', 'tether', 'shoot', 'conduct'], { also: 'Blight', third: 'Arc' }),
  foe('The Gilded Gauntlet', '1F9E4', 'Kinetic', 490, ['armor', 'ring', 'dash', 'tether', 'shoot', 'sling', 'field', 'decoy'], { also: 'Frost', third: 'Void' }),
  foe('Null-Signal Hydra', '1F4FA', 'Mind', 470, ['decoy', 'phase', 'conduct', 'tether', 'sling', 'field', 'spawn', 'parasite', 'armor'], { also: 'Arc', third: 'Blight' }),
  foe('Crown of Gravity', '1F451', 'Frost', 490, ['gravity', 'phase', 'conduct', 'armor', 'heal', 'field', 'shoot', 'sling', 'decoy'], { also: 'Arc', third: 'Void' }),
  foe('The Infinite Table', '267E', 'Kinetic', 540, ['armor', 'ring', 'flight', 'spawn', 'shoot', 'sling', 'gravity', 'phase', 'conduct', 'parasite'], { also: 'Arc', third: 'Void' }),
];

/** The 14 pinballs. */
export interface BallDef { name: string; icon: string; type: RpdType; hint: string }
const ballDef = (name: string, icon: string, type: RpdType, hint: string): BallDef => ({ name, icon, type, hint });
export const BALLS: readonly BallDef[] = [
  ballDef('Basic', '1F914', 'Kinetic', 'Plain and dependable. Every tier it is shoved around less, keeps its pace and finds enemies off the flippers. Ancient: a different ball every launch.'),
  ballDef('Attraction', '1F60D', 'Mind', 'Drifts toward Charms and loot, and Charms it reaches ring out into enemies. Longer reach and a harder ring every tier.'),
  ballDef('Repulsion', '1F92E', 'Blight', 'Steers clear of Hexes and bullets, and every bounce shoves enemies and shots back. A bigger shove every tier.'),
  ballDef('Magnet', '1F9F2', 'Arc', 'Pulls in loose Souls and loot, pushes loose Hexes and shots away, harder every tier. Ancient: Charms lean in, set Hexes lean out.'),
  ballDef('Zippy', '26A1', 'Arc', 'Fast, snappy and hard to slow. Every tier it lives a little further ahead of everyone else.'),
  ballDef('Floaty', '1F388', 'Mind', 'Low gravity, long hang time, and it hits harder the longer it has been up. Lighter every tier.'),
  ballDef('Elastic', '1F3C0', 'Kinetic', 'Bouncier off everything, and never leaves a bounce tired. Livelier every tier.'),
  ballDef('Wildcard', '1F0CF', 'Mind', 'Chaos on a bounce. More of it, and luckier, every tier.'),
  ballDef('Ghost', '1F47B', 'Void', 'Slips through harm every 10s, hurting what it passes. Longer, sooner and harder every tier.'),
  ballDef('Dense', '2693', 'Frost', 'Heavy. Hits harder, hard to push, and fast slams leave craters. Heavier every tier.'),
  ballDef('Ooze', '1F40C', 'Blight', 'Clings, then kicks off, and leaves puddles that slow and burn. A longer cling, bigger puddles and a harder kick every tier.'),
  ballDef('Slick', '1F9CA', 'Frost', 'Barely any friction: it keeps gathering speed and chills what it clips. Slicker and colder every tier.'),
  ballDef('Twin', '1FA9E', 'Void', 'An echo ball every 7 bounces. More, stronger and longer-lived echoes, sooner, every tier.'),
  ballDef('Volatile', '1F4A3', 'Blight', 'Blasts everything near it every 7 bounces. A bigger bang, sooner, every tier.'),
];

/** World 6: the folded halls. They know about the second floor, and about the walls that are not there. */
export const W6_ENEMIES: readonly FoeDef[] = [
  foe('Doormouse', '1F42D', 'Kinetic', 26, ['dash', 'phase', 'shoot', 'field'], { also: 'Mind' }),
  foe('Stair Stalker', '1F9CD', 'Void', 34, ['flight', 'shoot', 'tether', 'ring'], { also: 'Mind' }),
  foe('Attic Bat', '1F987', 'Void', 22, ['flight', 'shoot', 'dash', 'phase'], { also: 'Arc', ...fly }),
  foe('Hinge Imp', '1F479', 'Arc', 30, ['phase', 'shoot', 'armor', 'zap'], { also: 'Kinetic' }),
  foe('Trapdoor Spider', '1F577', 'Blight', 32, ['sling', 'tether', 'swarm', 'field'], { also: 'Void' }),
  foe('Keyhole Peeper', '1F511', 'Mind', 28, ['zap', 'phase', 'decoy', 'shoot'], { also: 'Arc' }),
  foe('Dust Bunny', '1F407', 'Blight', 20, ['swarm', 'phase', 'field', 'dash'], { also: 'Frost' }),
  foe('Banister Snake', '1F40D', 'Blight', 30, ['dash', 'tether', 'field', 'shoot'], { also: 'Kinetic' }),
  foe('Wobbly Stool', '1FA91', 'Kinetic', 36, ['armor', 'ring', 'sling', 'shoot'], { also: 'Frost', ...pin }),
  foe('Echo Butler', '1F6CE', 'Mind', 32, ['heal', 'spawn', 'decoy', 'shoot'], { also: 'Frost' }),
  foe('Moving Sofa', '1F6CB', 'Kinetic', 44, ['dash', 'ring', 'armor', 'phase'], { also: 'Blight' }),
  foe('Cold Landing', '1F56F', 'Frost', 30, ['field', 'shoot', 'gravity', 'flight'], { also: 'Void', ...fly }),
];
export const W6_BOSSES: readonly FoeDef[] = [
  foe('The Landlord', '1F9D0', 'Mind', 420, ['flight', 'swarm', 'phase', 'shoot', 'armor', 'ring', 'field'], { also: 'Kinetic', third: 'Void' }),
  foe('Hall of Doors', '1F6AA', 'Arc', 460, ['zap', 'phase', 'shoot', 'spawn', 'armor', 'field', 'ring'], { also: 'Mind', third: 'Kinetic' }),
  foe('Penrose Cat', '1F408', 'Mind', 400, ['dash', 'phase', 'gravity', 'decoy', 'shoot', 'sling', 'ring'], { also: 'Void', third: 'Frost' }),
  foe('Stairwell Dragon', '1F409', 'Blight', 470, ['flight', 'dash', 'field', 'shoot', 'ring', 'swarm', 'tether'], { also: 'Kinetic', third: 'Arc' }),
  foe('The Attic', '1F3DA', 'Void', 480, ['suction', 'swarm', 'sling', 'field', 'shoot', 'armor', 'gravity'], { also: 'Blight', third: 'Frost' }),
  foe('Mobius Worm', '1FAB1', 'Frost', 430, ['phase', 'dash', 'shoot', 'tether', 'field', 'ring', 'conduct'], { also: 'Blight', third: 'Void' }),
];

export const FX = { bubble: '1FAE7', ribbon: '1F380', bomb: '1F4A3', coin: '1FA99', sprung: '1F47E', gear: '2699', pin: '1F5DD', bolt: '1F529', sound: '1F50A', shard: '1F4A0', prism: '1F48E', pixel: '1F7E9', dead: '2B1B', packet: '1F4E6', plug: '1F50C', heat: '2668', star: '2B50', orbit: '1FA90', comet: '2604', moth: '1F98B', digit: '1F522', wing: '1FABD', data: '1F4BE', double: '1F4A2', hover: '1F4AB', web: '1F578', mend: '2728', plate: '1F9F1', slash: '2694', tooth: '1F9B7', snail: '1F40C', pod: '1F344', sac: '1FAE7', cloud: '2623', shimmer: '1F3AD', ember: '2604', cinder: '1FAA8', ice: '1F9CA', alarm: '23F0', squid: '1F991', gleam: '1F4A0', pane: '1FA9F', vine: '1F33F', egg: '1F95A', bell: '1F514', shieldPlate: '1F6E1', hole: '1F573', mirror: '1FA9E', white: '26AA', rook: '265C', tile: '25AB', dial: '1F550', clock: '1F570', down: '1F53B', toxic: '2623', crown: '1F451', ring: '1F4A5', field: '1F32B', zap: '26A1', warn: '26A0', glob: '1F7E2', reticle: '1F3AF', suction: '1F300', arrow: '27A1', wall: '1F9F1', mite: '1F41C', heal: '1F49A', trail: '1F4A8', flash: '2728', link: '1F517', heart: '2764', frost: '2744', fire: '1F525', ink: '26AB', spore: '1F344', tack: '1F4CC', ball: '1F7E0', band: '1FA79', ghost: '1F47B', shield: '1FAE7', bead: '1F538', knight: '265E' } as const;
export const PIECE_ICONS = { pawn: '2659', rook: '265C', knight: '265E', bishop: '265D', queen: '265B', king: '265A' } as const;

export const BALL_DAMAGE = [6, 9, 13, 18, 25, 35] as const;
export const WEAPON_DAMAGE = [8, 12, 17, 24, 33, 46] as const;
export const SIDE_DAMAGE = [5, 8, 11, 16, 22, 30] as const;
export const ABILITY_DAMAGE = [14, 20, 28, 39, 54, 75] as const;
export const TIERS = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'] as const;
export const TYPE_COLORS: Record<RpdType, string> = { Kinetic: '#e8b04a', Void: '#8a6bd1', Arc: '#4fd0f0', Frost: '#a9d8f5', Blight: '#8bc34a', Mind: '#ee7fc0' };
export const ALL_ICONS: readonly string[] = [...new Set([...ENEMIES, ...BOSSES, ...W2_ENEMIES, ...W2_BOSSES, ...W3_ENEMIES, ...W3_BOSSES, ...W4_ENEMIES, ...W4_BOSSES, ...W5_ENEMIES, ...W5_BOSSES, ...W6_ENEMIES, ...W6_BOSSES].map(f => f.icon)
  .concat(BALLS.map(b => b.icon), Object.values(FX), Object.values(PIECE_ICONS), SIDE_WEAPONS.map(s => s.icon), Object.values(CHARACTERS).flatMap(c => c.mains.map(m => m.icon))))];
