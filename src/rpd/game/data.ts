/** Worlds, characters and weapons from design doc v0.61. */
import type { RpdType } from '../data/registry';

/** The table's edges. Kept here, below everything else, so any module may read them while loading. */
export const LEFT = .15, RIGHT = 1.32, TOP = .085, FLOOR = .6;

export type Trigger = 'click' | 'e' | 'q' | 'f' | 'qe' | 'space' | 'flipper' | 'flipper3' | 'bounce4' | 'bounce10' | 'wall3' | 'wall6' | 'hex' | 'charm' | 'charm5' | 'charm8';
export interface WeaponDef { name: string; icon: string; type: RpdType; trigger: Trigger; cooldown: number; start: number }
export type CharacterId = 'randall' | 'chester' | 'paul';
export interface CharacterDef { name: string; ability: string; abilityHint: string; mains: readonly WeaponDef[] }

const w = (name: string, icon: string, type: RpdType, trigger: Trigger, cooldown: number, start = 0): WeaponDef => ({ name, icon, type, trigger, cooldown, start });

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  randall: { name: 'Randall', ability: 'DM', abilityHint: 'Right-drag a socket or Hex to move it', mains: [
    w('Pinball Flipper', '1F3D3', 'Kinetic', 'click', .35), w('Cabinet Wrench', '1F527', 'Arc', 'e', 1.1), w('Spring Plunger', '1F3AF', 'Void', 'flipper3', 2),
  ] },
  chester: { name: 'Chester', ability: 'Check it Mate', abilityHint: 'Right-click to place a piece, then click a highlighted square', mains: [
    w('Folding Chessboard', '1F3C1', 'Kinetic', 'click', .65), w('Chess Clock', '23F1', 'Mind', 'qe', 1.4), w('Weighted King', '1F451', 'Frost', 'charm5', 1.8),
  ] },
  paul: { name: 'Paul', ability: 'Pool Que', abilityHint: 'Hover to aim, hold right button, drag for power, release', mains: [
    w('Cue Stick Breaker', '1F3B1', 'Kinetic', 'click', .55), w('Billiard Triangle Rack', '1F53A', 'Blight', 'e', 1.5), w('Pool Pocket Pocket', '1F573', 'Arc', 'wall6', 1.2),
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

export type Move = 'ring' | 'field' | 'zap' | 'hex' | 'shoot' | 'suction' | 'armor' | 'swarm' | 'heal' | 'dash' | 'decoy' | 'tether';
/** Second types for dual-type bosses. */
export const ALSO: Record<string, RpdType> = { 'Cinder Kiln': 'Blight', 'Chalk Phantom': 'Kinetic', 'Rime Pendulum': 'Arc', 'Ink Kraken': 'Blight', 'Prism Weaver': 'Frost', 'Hollow Plunger': 'Kinetic', 'Socket Wyrm': 'Kinetic', 'Prism Cathedral': 'Mind', 'Blight Furnace': 'Kinetic', 'Rime Conductor': 'Arc', 'Iron Centipede': 'Arc', 'Hollow Belltower': 'Void', 'Mire Engine': 'Frost', 'Static Matriarch': 'Blight', 'Mirror Golem': 'Kinetic', 'Frost Maw': 'Void', 'Spore Relay': 'Mind', 'Vault Pendulum': 'Kinetic' };

export interface FoeDef { name: string; icon: string; type: RpdType; also?: RpdType; hp: number; moves: readonly Move[]; anchored?: boolean; flies?: boolean }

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

/** The 14 pinballs. */
export interface BallDef { name: string; icon: string; type: RpdType; hint: string }
const ballDef = (name: string, icon: string, type: RpdType, hint: string): BallDef => ({ name, icon, type, hint });
export const BALLS: readonly BallDef[] = [
  ballDef('Basic', '1F914', 'Kinetic', 'Plain and dependable. Every tier it is shoved around less, keeps its pace and finds enemies off the flippers. Ancient: a different ball every launch.'),
  ballDef('Attraction', '1F60D', 'Mind', 'Drifts toward Charms.'),
  ballDef('Repulsion', '1F92E', 'Blight', 'Drifts away from Hexes and bullets.'),
  ballDef('Magnet', '1F9F2', 'Arc', 'Pulls in loose Souls and loot, pushes loose Hexes and shots away, harder every tier. Ancient: Charms lean in, set Hexes lean out.'),
  ballDef('Zippy', '26A1', 'Arc', 'Fast, snappy and hard to slow. Every tier it lives a little further ahead of everyone else.'),
  ballDef('Floaty', '1F388', 'Mind', 'Low gravity, long hang time.'),
  ballDef('Elastic', '1F3C0', 'Kinetic', 'Bouncier off everything.'),
  ballDef('Wildcard', '1F0CF', 'Mind', 'Chaos on every bounce.'),
  ballDef('Ghost', '1F47B', 'Void', 'Phases through harm 1s every 10s.'),
  ballDef('Dense', '2693', 'Frost', 'Heavy. Hits harder, hard to push.'),
  ballDef('Ooze', '1F40C', 'Blight', 'Clings, then kicks off.'),
  ballDef('Slick', '1F9CA', 'Frost', 'Barely any friction.'),
  ballDef('Twin', '1FA9E', 'Void', 'Echo ball every 7 bounces.'),
  ballDef('Volatile', '1F4A3', 'Blight', 'Blasts sockets away every 7 bounces.'),
];

export const FX = { double: '1F4A2', hover: '1F4AB', web: '1F578', mend: '2728', plate: '1F9F1', slash: '2694', tooth: '1F9B7', snail: '1F40C', pod: '1F344', sac: '1FAE7', cloud: '2623', shimmer: '1F3AD', ember: '2604', cinder: '1FAA8', ice: '1F9CA', alarm: '23F0', squid: '1F991', gleam: '1F4A0', pane: '1FA9F', vine: '1F33F', egg: '1F95A', bell: '1F514', shieldPlate: '1F6E1', hole: '1F573', mirror: '1FA9E', white: '26AA', rook: '265C', tile: '25AB', dial: '1F550', clock: '1F570', down: '1F53B', toxic: '2623', crown: '1F451', ring: '1F4A5', field: '1F32B', zap: '26A1', warn: '26A0', glob: '1F7E2', reticle: '1F3AF', suction: '1F300', arrow: '27A1', wall: '1F9F1', mite: '1F41C', heal: '1F49A', trail: '1F4A8', flash: '2728', link: '1F517', heart: '2764', frost: '2744', fire: '1F525', ink: '26AB', spore: '1F344', tack: '1F4CC', ball: '1F7E0', band: '1FA79', ghost: '1F47B', shield: '1FAE7', bead: '1F538', knight: '265E' } as const;
export const PIECE_ICONS = { pawn: '2659', rook: '265C', knight: '265E', bishop: '265D', queen: '265B', king: '265A' } as const;

export const BALL_DAMAGE = [6, 9, 13, 18, 25, 35] as const;
export const WEAPON_DAMAGE = [8, 12, 17, 24, 33, 46] as const;
export const SIDE_DAMAGE = [5, 8, 11, 16, 22, 30] as const;
export const ABILITY_DAMAGE = [14, 20, 28, 39, 54, 75] as const;
export const TIERS = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'] as const;
export const TYPE_COLORS: Record<RpdType, string> = { Kinetic: '#e8b04a', Void: '#8a6bd1', Arc: '#4fd0f0', Frost: '#a9d8f5', Blight: '#8bc34a', Mind: '#ee7fc0' };
export const ALL_ICONS: readonly string[] = [...new Set([...ENEMIES, ...BOSSES, ...W2_ENEMIES, ...W2_BOSSES].map(f => f.icon)
  .concat(BALLS.map(b => b.icon), Object.values(FX), Object.values(PIECE_ICONS), SIDE_WEAPONS.map(s => s.icon), Object.values(CHARACTERS).flatMap(c => c.mains.map(m => m.icon))))];
