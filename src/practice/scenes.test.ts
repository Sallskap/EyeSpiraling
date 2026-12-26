import { describe, expect, it } from 'vitest';
import { BLIGHT_CATALOG, BOON_CATALOG, MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { SCENES, SYNERGY_SCENES } from './scenes';
import { SYNERGY_CATALOG } from '../modifiers/SynergyCatalog';
describe('practice scenes', () => {
  it('has one for every Boon and Blight, and none for anything else', () => { expect(Object.keys(SCENES).sort()).toEqual([...BOON_CATALOG, ...BLIGHT_CATALOG].map(item => item.id).sort()); });
  it('has a title on every added part, and adds them only to something', () => { for (const [id, parts] of Object.entries(MORE_SCENES)) { expect(partsOf(id).length, id).toBe(parts.length + 1); for (const part of parts) expect(part.title, id).toBeTruthy(); } });
  it('reads out Omniscient Lens one copy at a time, against a scanner that names categories', () => {
    expect(partsOf('OMNISCIENT_LENS').slice(0, 3).map((_, part) => new PracticeWorld('OMNISCIENT_LENS', catalog, undefined, undefined, part).copies)).toEqual([1, 2, 3]);
    for (let part = 0; part < partsOf('OMNISCIENT_LENS').length; part += 1) expect(scannerInventoryForcesCategoryMode([], new PracticeWorld('OMNISCIENT_LENS', catalog, undefined, undefined, part).loadout.blights)).toBe(true);
  });
  it('only asks for things that exist, in full sentences', () => { for (const [id, scene] of [...Object.entries(SCENES), ...Object.entries(MORE_SCENES).flatMap(([id, parts]) => parts.filter(() => id in SCENES).map(part => [id, part] as const))]) { for (const other of scene.with ?? []) expect(MODIFIER_REGISTRY.getBoon(other) ?? MODIFIER_REGISTRY.getHazard(other), `${id}: ${other}`).toBeTruthy(); const item = MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id)!; expect(scene.copies ?? 1, id).toBeLessThanOrEqual(item.stackLimit); for (const step of scene.steps) { expect(step.say, id).toMatch(/\.$/); expect(step.n).toBeGreaterThan(0); } } });
});
import { readFileSync } from 'node:fs';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { PracticeWorld, partsOf } from './world';
import { MORE_SCENES } from './moreScenes';
import { MECHANICS, mechanicOpen } from './mechanics';
import { BOSS_BLUEPRINTS } from '../mechanics/BossBlueprint';
import { withCult, clearCult, freshMeta, unlockEverything } from '../meta/progress';
import { RoundEngine } from '../core/RoundEngine';
import { scannerInventoryForcesCategoryMode } from '../ui/BottomScanner';
const catalog = JSON.parse(readFileSync(new URL('../../public/data/emoji_catalog.json', import.meta.url), 'utf8')) as EmojiEntity[];
describe('the scanner', () => {
  it('never goes to tags because of a Boon, in the rules or on screen', () => {
    for (const cult of ['LILITH', 'CTHULHU', 'TECH', 'BROTHERHOOD'] as const) for (const boon of BOON_CATALOG) {
      const engine = new RoundEngine(catalog, boon.id, { cultStack: [cult], modifiers: Array.from({ length: boon.stackLimit }, () => ({ modifier: boon })) }); engine.startRound(900, 600, cult);
      const shot = engine.snapshot(); expect([(engine as unknown as { scannerCategoryFlashMode(): boolean }).scannerCategoryFlashMode(), shot.scannerUsesTaxonomy, shot.modeComposition.scannerLayer, shot.scannerOddOutClues], `${cult} ${boon.id}`).toEqual([false, false, null, null]);
    }
    expect(scannerInventoryForcesCategoryMode(BOON_CATALOG.map(boon => boon.id), [])).toBe(false);
  });
});
describe('playing them', () => {
  it('can be finished by doing what each step says', () => {
    const stuck: string[] = [];
    for (const id of [...Object.keys(SCENES), ...Object.keys(SYNERGY_SCENES), ...MECHANICS.map(one => one.id)]) for (let part = 0; part < partsOf(id).length; part += 1) {
      const world = new PracticeWorld(id, catalog, undefined, undefined, part);
      for (let n = 0; n < 7_500 && !world.done; n += 1) {
        world.tick(16);
        const shot = world.snapshot(), task = world.step?.task, target = shot?.targets[0];
        if (shot?.unlockDirection) { (world.engine as unknown as { unlockDirection: null }).unlockDirection = null; }
        if (shot?.heartTentacled) world.engine!.clearHeartTentacle();
        if (n % 12) continue;
        if ((task === 'clear' || task === 'earn' || task === 'heal') && shot && (id !== 'UNBLINKING_EYE' || task !== 'heal' || shot.ambient.some(item => item.modifierMarker === 'UNBLINKING_EYE'))) for (const one of shot.targets) if (!one.tentacled) { const hold = one.holdProgress; if (hold) { world.engine!.pointerDown(one.x, one.y); for (let held = 0; held < 60; held += 1) world.tick(16); world.engine!.pointerUp(one.x, one.y); } else world.click(one.x, one.y); }
        if ((task === 'wrong' || task === 'alike') && shot) { const other = shot.ambient.find(item => !item.modifierMarker && shot.targets.every(one => Math.hypot(one.x - item.x, one.y - item.y) > 90)); if (other) world.click(other.x, other.y); }
        if (task === 'hurt' && shot) {
          const marked = shot.ambient.find(item => item.modifierMarker && !item.modifierMarker.endsWith('ARROW')), patch = shot.scorches?.[0], heart = shot.leakingLife;
          if (marked) world.click(marked.x, marked.y); else if (patch) world.click(patch.x, patch.y); else if (heart?.count) world.engine!.clickHeart(heart.heartIndex);
          else if (shot.laserX !== null) world.move(shot.laserX + 8, shot.laserHalf === 'UPPER' ? 100 : 380);
          else if (['HOME_WARD', 'SOAP_NEEDLE', 'LUCID_ANCHOR', 'MODE_CATEGORY'].includes(id)) { const other = shot.ambient[0]; if (other) world.click(other.x, other.y); }
        }
        if (task === 'protect') world.protect(world.loadout.boons.find(boon => boon !== 'VAULT_LOCK' && !world.shop.protectedBoons().includes(boon))!);
        if (task === 'heart') [0, 1, 2, 3].some(slot => world.buyHeart(slot));
        if (task === 'puzzle') world.solved();
        if (task === 'grace' && target) { world.clickEnd(target.x, target.y, 'down', 0); world.clickEnd(target.x, target.y, 'up', 40); }
        for (const arrow of task === 'clear' ? shot?.boss?.arrows ?? [] : []) { const held = shot!.targets.find(one => Math.hypot(one.x - arrow.tx, one.y - arrow.ty) < 5); if (held) { world.engine!.pointerDown(arrow.x, arrow.y); world.engine!.pointerMove(held.x, held.y); world.engine!.pointerUp(held.x, held.y); } }
        if (task === 'empty') world.click(1, 1);
        if (task === 'hover' && target) world.move(n % 24 ? target.x : 0, n % 24 ? target.y : 0);
        if (task === 'finish') world.endRound(); if (task === 'fortune') { world.spend('1'); world.spend('2'); }
        if (task === 'buy') [0, 1, 2, 3].some(index => world.buy(index)); if (task === 'reroll') world.reroll(); if (task === 'blight') world.take(world.shop.offeredHazards[0]!.id);
        if (task === 'chess') { const game = world.chess!; outer: for (let from = 0; from < 64; from += 1) if (game.board[from]?.side === game.playerSide) for (let to = 0; to < 64; to += 1) { const was = game.playerTurn; game.move(from, to); if (was && !game.playerTurn) { world.chessMoved(true); break outer; } } }
        if (task === 'pool' && !world.pool!.anyMoving) { const cue = world.pool!.balls[0]!; world.pool!.pointerDown(cue.x, cue.y); world.pool!.pointerMove(cue.x - .2, cue.y); world.pool!.pointerUp(); }
        if (world.mines && ['mines', 'defuse', 'sweep', 'flag', 'hurt'].includes(task!)) {
          const game = world.mines, open = game.tiles.map((_, at) => at).filter(at => { const tile = game.tiles[at]!; return !tile.open && !tile.flag && !tile.defused; }), mines = open.filter(at => game.tiles[at]!.mine), safe = open.filter(at => !game.tiles[at]!.mine);
          if (task === 'flag') game.toggleFlag((mines.length ? mines : open)[0]!); else if (game.dig(((task === 'defuse' || task === 'hurt') && mines.length ? mines : safe)[0]!)) world.dug();
        }
        if (task === 'build') world.built();
        if (task === 'pinball') { if (n % 24) { world.pinball!.pressFlipper('left'); world.pinball!.pressFlipper('right'); } else { world.pinball!.releaseFlipper('left'); world.pinball!.releaseFlipper('right'); } }
      }
      if (!world.done) stuck.push(`${id} part ${part + 1} at step ${world.at + 1}: ${world.count}/${world.step?.n}`);
    }
    expect(stuck).toEqual([]);
  }, 120_000);
  it('has the thing it teaches switched on, as many times as it says', () => { for (const [id, scene] of Object.entries(SCENES)) { if (id === 'UN_RE_CUNDITY') continue; const { boons, blights } = new PracticeWorld(id, catalog).loadout; expect([...boons, ...blights].filter(other => other === id).length, id).toBeGreaterThanOrEqual(scene.copies ?? 1); } });
  it('has one for every synergy, with the synergy really on', () => {
    expect(Object.keys(SYNERGY_SCENES).sort()).toEqual(SYNERGY_CATALOG.map(one => one.id).sort());
    for (const { id, members } of SYNERGY_CATALOG) { const world = new PracticeWorld(id, catalog), { boons, blights } = world.loadout; for (const part of members) expect([...boons, ...blights], id).toContain(part); if (world.engine) expect(world.snapshot()!.activeSynergies.map(one => one.id), id).toContain(id); }
  });
  it('has one for every mode and boss rule, shut until its patron is open', () => {
    const cycles = Object.values(BOSS_BLUEPRINTS).flatMap(boss => boss.phases.flatMap(phase => phase.cycles.map(cycle => cycle.label))), names = MECHANICS.map(one => one.name);
    expect(cycles.filter(label => !names.includes(label))).toEqual([]); expect(Object.values(BOSS_BLUEPRINTS).flatMap(boss => boss.phases.map(phase => phase.title)).filter(title => !names.includes(title))).toEqual([]); expect(new Set(MECHANICS.map(one => one.id)).size).toBe(MECHANICS.length);
    const fresh = freshMeta(), homes = (meta: typeof fresh) => [...new Set(MECHANICS.filter(one => mechanicOpen(meta, one)).map(one => one.home))];
    expect(homes(fresh)).toEqual([null, 'LILITH']); expect(homes(clearCult(fresh, 'LILITH').meta)).toEqual([null, 'LILITH', 'CTHULHU']); expect(MECHANICS.every(one => mechanicOpen(unlockEverything(fresh), one))).toBe(true);
    const mines = MECHANICS.find(one => one.id === 'MODE_MINES')!, tables = withCult(fresh, 'BROTHERHOOD', { unlocked: true, level: 5 }); expect([mechanicOpen(tables, mines), mechanicOpen(withCult(tables, 'CTHULHU', { level: 5 }), mines)]).toEqual([false, true]);
  });
  it('really shows what the added parts promise', () => {
    const room = (id: string, part: number) => { const world = new PracticeWorld(id, catalog, undefined, undefined, part - 1); for (let n = 0; n < 60; n += 1) world.tick(16); return world; };
    // The shop pays Paws Off, and Nyarlathotep's boss leaves only what was kept.
    expect(room('VAULT_LOCK', 2).wallet.balance).toBe(110);
    const kept = room('VAULT_LOCK', 3), picks = ['STEADY_HAND', 'SOUL_TITHE', 'OVERPRESSURE']; expect(kept.choosing).toBe(true); for (const pick of picks) kept.protect(pick);
    expect(kept.choosing).toBe(false); expect(kept.loadout.boons.sort()).toEqual([...picks].sort()); expect(kept.shop.hazardsRemainingToTake).toBe(2);
    // A pair is never broken up, and more than a pair loses one target a copy.
    expect(room('UN_RE_CUNDITY', 1).loadout.boons).toEqual([]); expect([2, 3].map(part => room('UN_RE_CUNDITY', part).snapshot()!.targets.length)).toEqual([3, 3]);
    expect([1, 2].map(part => room('LOKI_S_2_CENTS', part).snapshot()!.targets.length)).toEqual([4, 6]);
    expect([1, 2].map(part => room('DIRECTIONAL_INDICATION', part).snapshot()!.splitField)).toEqual([false, true]);
    const hazy = room('HALIA_S_HAZY_BLIGHTS', 2); expect(hazy.loadout.temporary.length).toBe(3); hazy.endRound(); expect(hazy.loadout.temporary).toEqual([]);
  });
  it('starts over after a lost round without losing your place', () => { const world = new PracticeWorld('BRISK_DECAY', catalog); world.engine!.loseExternalHearts(9); world.tick(16); expect(world.ending).toContain('Out of Hearts'); for (let n = 0; n < 100; n += 1) world.tick(16); expect(world.ending).toBeNull(); expect(world.snapshot()!.hearts).toBe(3); });
});
