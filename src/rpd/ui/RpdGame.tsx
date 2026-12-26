import { useEffect, useRef, useState } from 'preact/hooks';
import { REPAIR_PRICE, type Goal } from '../game/rooms';
import { ALL_ICONS, BALLS, CHARACTERS, FX, SIDE_WEAPONS, TIERS, type CharacterId, type World } from '../game/data';
import { CHARMS, HEXES, PART_ICONS, at, canTurn, partSpec, socketsText, buildDown, buildMove, buildUp, building, choosePart, dragging, removeSocket, ringAct, ringNow, stockOf, type RingAction } from '../game/parts';
import { LEVELS, STEP, bossesOf, campfire, choosePath, chooseReward, enterRoom, skipReward, fire, maxHearts, pressClock, shatterLimit, pressLaunch, slotDef, startGame, step, weaponSummary, type Game } from '../game/engine';
import { DIRS, KIND, nodeOf } from '../game/dungeon';
import { flavor } from '../game/flavor';
import { ACTIVES, CONSUMABLES, PASSIVES, activeText, activeTier, readiness, useActive } from '../game/items';
import { EVENT_ICONS, NPC_ICONS, pokeNpc } from '../game/npcs';
import { saveRun, takeRun } from '../game/resume';
import { doorAt, doorState, exitAt, pokeDoor, travel, type CampPick } from '../game/rooms';
import { CHESS_ICONS } from '../game/gamerooms';
import { pace, tieRibbon } from '../game/minefield';
import { bagItems, dialogItems, drawMap, infoItems, laneItems, mapItems, mapStyle, plainly, rewardLabel, speech, told, type InfoTab } from './overlays';
import { skillItems, quitItems, settingItems } from './menus';
import { SKILLS, loadProfile, payThreshold, saveProfile, type Profile } from '../game/skills';
import { abilityDown, abilityMove, abilityUp } from '../game/abilities';
import { ballHud } from '../game/balls';
import { ball } from '../game/core';
import { land } from '../game/fold';
import { drawBoard, W, H, S } from './draw';
import { camera, canScroll, follow, pointAt, scroll, scrolls } from './camera';
import { BOARD, VW, VH, paint, wrap, type Item } from './screens';
import { crush, look, pixelSize, say } from './pixel';
import { chips, drawAbility, drawActive, drawBallGauge, drawChip, drawWeapon, weaponGauge } from './timers';
import { SeededRng } from '../../core/Rng';
import { STATUSES, STATUS_ICONS } from '../game/status';
import { activeMods, mod } from '../game/mods';
import { clue, clues } from '../game/clues';
import { dropInfo } from '../game/drops';
import { KINDS, ENTRIES, carried, entryById, loadCodex, practiceTick, saveCodex, startPractice, type EntryKind, type Practice, type RpdCodex } from '../game/practice';
import { loadSettings } from '../../meta/progress';
import { labItems, newLab, slotNames, type Lab } from './lab';
import './rpdGame.css';

const src = (code: string) => `/assets/openmoji/${code}.svg`;
const EXTRA_ICONS = [...NPC_ICONS, ...EVENT_ICONS, ...CHESS_ICONS, ...Object.values(KIND).map(k => k.icon), ...[...ACTIVES, ...PASSIVES, ...CONSUMABLES].map(i => i.icon), '1F383', '1F392', '1F52E', '1F4B0', '1F4A1', '1F5FA', '1F9EA', '1F4DC', '2139', '1F381', '1F3B0', ...SKILLS.map(s => s.icon)];
type Panel = 'practice' | 'lab' | 'map' | 'bag' | 'info' | 'quit';
interface Setup { character: CharacterId; main: number; sides: number[]; ball: number; world: World; level: number; tier: number; boss: number; note: string }

export function RpdGame({ onQuit, screen = 'play' }: { onQuit: () => void; screen?: 'play' | 'skills' | 'settings' }) {
  const game = useRef<Game | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const images = useRef(new Map<string, HTMLImageElement>());
  const items = useRef<Item[]>([]);
  const hover = useRef(-1);
  const held = useRef(false);
  const [setup, setSetup] = useState<Setup>({ character: 'randall', main: 0, sides: [0, 1], ball: 0, world: 1, level: 1, tier: -1, boss: 0, note: 'Pick a character, one main weapon, two side weapons and a ball.' });
  const [camp, setCamp] = useState<CampPick[]>([]);
  const [abilityMode, setAbilityMode] = useState(false);
  const [, setFrame] = useState(0);
  const [panel, setPanel] = useState<Panel | undefined>();
  const showLab = panel === 'lab', setShowLab = (on: boolean) => setPanel(on ? 'lab' : undefined), bag = useRef<{ pick?: string }>({});
  const lab = useRef<Lab>(newLab()), labOpen = useRef(false), rng = useRef(new SeededRng(`lab-${Date.now()}`));
  labOpen.current = !!panel;
  const info = useRef<{ tab: InfoTab; page: number }>({ tab: 'level', page: 0 }), menu = useRef({ text: '', sure: false });
  // Spirits are banked the moment they are earned, so closing the tab never loses them.
  const saved = useRef<Profile>(undefined as unknown as Profile), banked = useRef({ spirits: 0, paid: 0 });
  saved.current ??= loadProfile();
  mapStyle.upright = !!saved.current.upright;
  speech.plain = !!saved.current.plain;
  look.mode = saved.current.look ?? 'pixel';
  // Practice puts the run aside, whole, and hands it back after.
  const drill = useRef<{ p: Practice; aside: Game | null; bank: { spirits: number; paid: number } } | null>(null), codex = useRef<RpdCodex>(undefined as unknown as RpdCodex), shelf = useRef<EntryKind>('main'), offer = useRef<string | undefined>(undefined);
  codex.current ??= loadCodex();
  const practise = (id: string) => {
    const entry = entryById(id); if (!entry) return;
    const { g: room, p } = startPractice(entry), was = drill.current;
    drill.current = { p, aside: was ? was.aside : game.current, bank: was ? was.bank : banked.current };
    game.current = room; banked.current = { spirits: 0, paid: 0 }; offer.current = undefined; setPanel(undefined); setAbilityMode(false); redraw();
  };
  const leavePractice = () => { const was = drill.current; if (!was) return; drill.current = null; game.current = was.aside; banked.current = was.bank; setPanel(was.aside ? undefined : 'practice'); redraw(); };
  const noteEntry = (list: 'seenEntries' | 'completedTutorials', ids: readonly string[]) => { const c = codex.current, fresh = ids.filter(id => !c[list].includes(id)); if (fresh.length) { c[list].push(...fresh); saveCodex(c); } return fresh; };
  // Play picks up a saved run right where it was left.
  const looked = useRef(false);
  if (!looked.current) {
    looked.current = true;
    const kept = screen === 'play' ? takeRun() : undefined;
    if (kept) { game.current = kept.g; banked.current = { spirits: kept.g.spirits, paid: kept.paid }; lab.current = { ...lab.current, mods: kept.g.lab, free: kept.g.free }; }
  }
  const redraw = () => setFrame(n => n + 1);
  const change = (next: Partial<Setup>) => setSetup(old => ({ ...old, ...next }));
  const start = (testBoss = false) => {
    const next = startGame({ ...setup, tier: setup.tier < 0 ? undefined : setup.tier, seed: String(Date.now()), lab: lab.current.mods, bundles: lab.current.bundles, free: lab.current.free, skills: saved.current.skills });
    banked.current = { spirits: 0, paid: 0 };
    if (testBoss) { next.bossOrder[setup.level - 1] = setup.boss; enterRoom(next, 4); }
    noteEntry('seenEntries', carried(next));
    game.current = next; setCamp([]); setAbilityMode(false); redraw();
  };

  useEffect(() => {
    for (const code of [...ALL_ICONS, ...PART_ICONS, ...STATUS_ICONS, ...EXTRA_ICONS]) { const image = new Image(); image.src = src(code); images.current.set(code, image); }
    let frame = 0, last = performance.now(), owed = 0, hud = 0;
    const loop = (now: number) => {
      const passed = Math.min(.1, (now - last) / 1000);
      owed += passed;
      last = now;
      let g = game.current;
      // Paul's cue aim slows time by 65% while he drags.
      if (g && !drill.current) {
        const b = banked.current, p = saved.current;
        if (g.spirits > b.spirits) { p.spirits += g.spirits - b.spirits; b.spirits = g.spirits; saveProfile(p); }
        // Spirits spent in a run come out of the bank they already went into.
        if (g.spirits < b.spirits) { p.spirits = Math.max(0, p.spirits - (b.spirits - g.spirits)); b.spirits = g.spirits; saveProfile(p); }
        const paid = payThreshold(p, g.character, g.earned, b.paid);
        if (paid) { b.paid = 1; saveProfile(p); g.note = `${paid.goal} Souls in one run: +${paid.spirits} Spirits`; g.message = g.note; }
      }
      while (owed >= STEP) {
        if (g && !labOpen.current) {
          step(g, STEP * pace(g));
          const d = drill.current;
          if (d) {
            const stays = practiceTick(g, d.p, STEP);
            if (d.p.over) noteEntry('completedTutorials', [d.p.entry.id]);
            // Something carried you off: the same room again, with your progress.
            if (!stays) { const next = startPractice(d.p.entry); Object.assign(next.p, { done: d.p.done, over: d.p.over, seconds: d.p.seconds }); d.p = next.p; g = game.current = next.g; }
          }
        }
        owed -= STEP;
      }
      if (g && !labOpen.current) follow(g, passed);
      const ctx = canvas.current?.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        // Fit the backing canvas to whole blocks of the real screen.
        const el = canvas.current!, view = el.parentElement!, dpr = window.devicePixelRatio || 1, px = pixelSize(view.clientWidth * dpr);
        const wide = Math.max(VW, Math.floor(view.clientWidth * dpr / px)), tall = Math.round(wide * VH / VW);
        if (el.width !== wide || el.height !== tall) { el.width = wide; el.height = tall; el.style.width = `${wide * px / dpr}px`; el.style.height = `${tall * px / dpr}px`; }
        ctx.setTransform(wide / VW, 0, 0, tall / VH, 0, 0);
        ctx.fillStyle = '#080b10'; ctx.fillRect(0, 0, VW, VH);
        if (g) { ctx.save(); ctx.translate(BOARD.x, BOARD.y); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); drawBoard(ctx, g, images.current); ctx.restore(); }
        paint(ctx, items.current, images.current, hover.current);
        crush(ctx, wide, tall);
      }
      if (now - hud > (labOpen.current ? 33 : 100)) { hud = now; redraw(); }
      frame = requestAnimationFrame(loop);
    };
    const key = (event: KeyboardEvent) => {
      const g = game.current, k = event.key.toLowerCase(), down = event.type === 'keydown';
      if (g && down && !event.repeat && (k === 'm' || k === 'b' || k === 'i' || k === 'escape') && !g.dialog) { event.preventDefault(); setPanel(open => k === 'escape' || open ? undefined : k === 'm' ? 'map' : k === 'i' ? 'info' : 'bag'); return; }
      if (g && down && !labOpen.current && !g.dialog && !g.landing && ['1', '2', '3'].includes(k)) { useActive(g, Number(k) - 1); return; }
      if (g?.landing && down && !labOpen.current) {
        const move = ({ a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0], w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1] } as Record<string, [number, number]>)[k];
        if (move) { event.preventDefault(); const b = ball(g); g.pointer = { x: b.x + move[0] * .05, y: b.y + move[1] * .05 }; return; }
        if (k !== ' ') return;
      }
      if (!g || labOpen.current || g.dialog || !['a', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 's', ' ', 'e', 'q', 'f'].includes(k)) return;
      event.preventDefault(); event.stopPropagation();
      const side = k === 'a' || k === 'arrowleft' ? 'left' : k === 'd' || k === 'arrowright' ? 'right' : null;
      if (side) { if (down) g.table.pressFlipper(side); else g.table.releaseFlipper(side); return; }
      if (['arrowup', 'arrowdown', 'w', 's'].includes(k)) { if (down) scroll(g, k === 'w' || k === 'arrowup' ? -.12 : .12); return; }
      if (!down || event.repeat || g.chess || g.carry) return;
      if (k === ' ') pressLaunch(g);
      if (g.caught) return;
      for (let slot = 0; slot < 3; slot++) {
        const trigger = slotDef(g, slot)?.trigger;
        if (trigger === k) fire(g, slot);
        if (trigger === 'qe' && (k === 'q' || k === 'e')) pressClock(g, slot, k === 'q' ? -1 : 1);
      }
    };
    frame = requestAnimationFrame(loop);
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', key, true);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown', key, true); window.removeEventListener('keyup', key, true); };
  }, []);

  const g = game.current;
  const act = (fn: () => void) => () => { fn(); redraw(); };
  const list: Item[] = [];
  const add = (x: number, y: number, w: number, h: number, lines: string | string[], extra: Partial<Item> = {}) => list.push({ x, y, w, h, lines: Array.isArray(lines) ? lines : [lines], ...extra });

  if (!g && screen !== 'play') {
    if (screen === 'skills') skillItems(add, saved.current, menu.current, redraw, onQuit); else settingItems(add, saved.current, menu.current, redraw, onQuit);
  } else if (!g) {
    const who = CHARACTERS[setup.character];
    add(0, 1, 400, 12, "RANDALL'S PINBALL DUNGEONS", { size: 10 });
    (Object.keys(CHARACTERS) as CharacterId[]).forEach((id, i) => add(4 + i * 99, 15, 96, 20, [CHARACTERS[id].name, CHARACTERS[id].ability], { on: setup.character === id, onPress: () => change({ character: id, main: 0, note: CHARACTERS[id].abilityHint }) }));
    add(4, 37, 392, 9, 'Main weapon (one slot)');
    who.mains.forEach((m, i) => add(4 + i * 132, 47, 128, 20, [m.name, `${m.type}, ${weaponSummary(m, Math.max(0, setup.tier))}`], { icon: m.icon, size: 6, on: setup.main === i, onPress: () => change({ main: i, note: `${m.name}: ${m.type}, ${weaponSummary(m, Math.max(0, setup.tier))}. "${flavor(m.name)}"` }) }));
    add(4, 70, 392, 9, `Side weapons (${setup.sides.length}/2)`);
    SIDE_WEAPONS.forEach((w, i) => add(4 + (i % 4) * 99, 80 + Math.floor(i / 4) * 13, 96, 12, w.name, { icon: w.icon, size: 6, align: 'left', on: setup.sides.includes(i), onPress: () => change({ sides: setup.sides.includes(i) ? setup.sides.filter(s => s !== i) : [...setup.sides, i].slice(-2), note: `${w.name}: ${w.type}, found at ${TIERS[w.start]}, ${weaponSummary(w, Math.max(w.start, setup.tier))}. "${flavor(w.name)}"` }) }));
    add(4, 133, 392, 9, 'Pinball');
    BALLS.forEach((b, i) => add(4 + (i % 5) * 79, 143 + Math.floor(i / 5) * 13, 76, 12, b.name, { icon: b.icon, size: 6, align: 'left', on: setup.ball === i, onPress: () => change({ ball: i, note: `${b.name} (${b.type}): ${b.hint} "${flavor(`${b.name} ball`)}"` }) }));
    const stepper = (x: number, name: string, value: string, move: (d: number) => void) => {
      add(x, 184, 96, 17, [name, value], { kind: 'box', size: 6 });
      add(x + 1, 185, 13, 15, '<', { label: `Previous ${name}`, onPress: () => move(-1) });
      add(x + 82, 185, 13, 15, '>', { label: `Next ${name}`, onPress: () => move(1) });
    };
    const bosses = bossesOf(setup.world);
    const cycle = (v: number, d: number, n: number) => (v + d + n) % n;
    stepper(4, 'World', String(setup.world), d => change({ world: (1 + cycle(setup.world - 1, d, 6)) as World, boss: 0 }));
    stepper(103, 'Level', String(setup.level), d => change({ level: 1 + cycle(setup.level - 1, d, LEVELS) }));
    stepper(202, 'Tier', setup.tier < 0 ? 'Earned' : TIERS[setup.tier], d => change({ tier: cycle(setup.tier + 1, d, TIERS.length + 1) - 1 }));
    stepper(301, 'Boss', bosses[setup.boss].name, d => change({ boss: cycle(setup.boss, d, bosses.length) }));
    add(4, 204, 392, 22, wrap(setup.note, 90));
    const loaded = Object.keys(lab.current.mods).length + lab.current.bundles.flat().length;
    add(4, 232, 76, 18, 'Start run', { onPress: () => start() });
    add(83, 232, 76, 18, 'Practice', { onPress: () => setPanel('practice') });
    add(162, 232, 76, 18, 'Test the boss', { onPress: () => start(true) });
    add(241, 232, 76, 18, `Modifiers${loaded ? ` (${loaded})` : ''}`, { label: 'Modifiers', on: loaded > 0, onPress: () => setShowLab(true) });
    add(320, 232, 76, 18, 'Back to menu', { onPress: onQuit });
  } else {
    const who = CHARACTERS[g.character];
    add(73, 2, 255, 12, `World ${g.world}  Level ${g.level}/${LEVELS}  ${g.phase === 'paths' ? 'The way down' : g.here.hidden ?? KIND[g.here.kind].name}`, { size: 8 });
    if (g.goal && !drill.current && g.phase === 'fight' && !g.foes.some(f => f.boss)) {
      const count = (o: Goal) => o.met ? 'done' : o.heat !== undefined ? `Overload ${Math.round((o.full ?? 0) * 100)}%` : o.kind === 'relic' ? `${g.relic?.hits ?? 0} knocks left` : o.kind === 'kill' ? o.waves ? `Wave ${o.waves - g.waves} of ${o.waves}` : '' : o.kind === 'king' ? '' : o.kind === 'score' ? `${o.done ? `${o.done}00` : 0} of ${o.need}00` : `${Math.floor(o.done)} of ${o.need}`, line = (o: Goal) => `${o.text}${count(o) ? `: ${count(o)}` : ''}`, also = g.goal.also;
      if (also) [g.goal, also].forEach((o, i) => add(73 + i * 128, 11.5, 127, 8, line(o), { size: 5.5, color: o.met ? '#7ee07e' : '#ffe08a' }));
      else add(73, 11.5, 255, 8, `${line(g.goal)}${g.clockLeft > 0 ? `  ${Math.ceil(g.clockLeft)}s left` : ''}${g.failed ? '  (bonus lost)' : ''}`, { size: 6.5, color: g.failed ? '#ff9d8a' : '#ffe08a' });
    }
    // A long course can be looked over while the ball waits: wheel, W and S, or these.
    for (const way of [-1, 1] as const) if (canScroll(g, way) && !g.dialog) add(BOARD.x + 236, way < 0 ? BOARD.y + 4 : BOARD.y + H - 20, 15, 15, '', { kind: 'button', label: way < 0 ? 'Look up' : 'Look down', hint: way < 0 ? 'Look up the course (W)' : 'Look down the course (S)', onPress: act(() => scroll(g, way * .5)), draw: (ctx, it) => { ctx.fillStyle = '#eed29b'; for (let r = 0; r < 4; r++) ctx.fillRect(it.x + it.w / 2 - 1 - r, it.y + it.h / 2 + (way < 0 ? r - 2 : 1 - r), 2 + r * 2, 1); } });
    // Left column: your condition.
    add(2, 16, 68, 9, 'Hearts');
    const hearts = Math.max(maxHearts(g), g.hearts), gap = Math.min(19, 60 / hearts);
    for (let i = 0; i < hearts; i++) add(36 - hearts * gap / 2 + i * gap, 26, 15, 14, '', { icon: FX.heart, dim: i >= g.hearts });
    add(2, 41, 68, 8, `${g.hearts} left`);
    add(2, 51, 68, 8, `Cracks ${g.cracks}/${shatterLimit(g)}`);
    add(2, 59, 68, 8, `Souls ${g.souls}${g.spirits ? `  Spirits ${g.spirits}` : ''}`, { size: g.spirits ? 5.5 : 7 });
    add(2, 68, 68, 34, [who.ability, '', '', ''], { kind: 'box', size: 6, draw: (ctx, i) => drawAbility(ctx, g, i.x, i.y, i.w, i.h) });
    add(2, 105, 68, 34, [BALLS[g.ball].name, `${TIERS[g.ballTier]} ball`, ballHud(g) || `${BALLS[g.ball].type}`], { kind: 'box', size: 6, draw: (ctx, i) => drawBallGauge(ctx, g, i.x, i.y, i.w, i.h) });
    // Right column: weapon slots.
    for (let slot = 0; slot < 3; slot++) {
      const marks = g.bundles[slot].length ? ` +${g.bundles[slot].length}` : '';
      const def = slotDef(g, slot), gear = slot === 0 ? g.main : g.sides[slot - 1];
      add(330, 16 + slot * 46, 68, 44, def && gear
        ? [...wrap(def.name, 16), `${TIERS[gear.tier]}${marks}`, ...wrap(weaponSummary(def, gear.tier), 17)]
        : [`Side slot ${slot}`, 'empty'], { kind: 'box', size: 6 });
      if (def) add(330, 16 + slot * 46, 11, 11, '', { icon: def.icon, kind: 'text', label: `${def.name}: ${weaponGauge(g, slot).text}` });
      if (def) add(330, 16 + slot * 46, 68, 44, '', { kind: 'text', draw: (ctx, i) => drawWeapon(ctx, g, slot, i.x, i.y, i.w, i.h) });
    }
    // Arcade counter: eight places that fill from the right.
    add(2, 142, 68, 24, '', { kind: 'box', on: g.combo > 0 });
    add(2, 143, 68, 9, g.combo ? `Score  x2 for ${g.combo}` : 'Score', { size: 6 });
    const digits = String(g.score * 100), blank = Math.max(0, 8 - digits.length);
    for (let i = 0; i < blank; i++) add(3 + i * 8.2, 153, 8, 11, '0', { size: 9, kind: 'text', color: '#3a4250' });
    [...digits].forEach((d, i) => add(3 + (Math.max(0, 8 - digits.length) + i) * 8.2 * Math.min(1, 8 / digits.length), 153, 8, 11, d, { size: 9, kind: 'text', color: '#ffe08a' }));
    if (g.corruption > 0) add(2, 167, 68, 7, `Corruption ${Math.round(g.corruption)}%`, { size: 5.5, color: '#c98fd0' });
    // What is on the ball and the run right now.
    const now = STATUSES.filter(s => g.ballStatus[s.key] > 0).map(s => `${s.name} ${Math.ceil(g.ballStatus[s.key])}s`), run = activeMods(g).map(m => `${m.mod.name}${m.n > 1 ? ` x${m.n}` : ''}${m.cancelled ? ' (out)' : ''}`), lines = [...now.map(n => ({ n, c: '#ff9d8a' })), ...run.map(n => ({ n, c: '#9fd6a8' }))];
    lines.slice(0, 3).forEach((l, i) => add(2, 174 + i * 7, 68, 7, i === 2 && lines.length > 3 ? `+${lines.length - 2} more` : l.n, { size: 5.5, kind: 'text', color: l.c }));
    add(330, 155, 33, 13, 'Quit', { size: 6, label: 'Quit run', hint: 'Leave this run, saved or not', onPress: act(() => { if (g.phase === 'won' || g.phase === 'lost') { game.current = null; setPanel(undefined); return; } menu.current.text = ''; setPanel('quit'); }) });
    add(365, 155, 33, 13, 'Lab', { size: 6, label: 'Modifiers', onPress: () => setShowLab(true) });
    add(330, 170, 68, 26, '', { kind: 'button', label: 'Map', hint: 'Open the full map (M)', draw: (ctx, i) => drawMap(ctx, g, images.current, i.x, i.y, i.w, i.h, false), onPress: () => setPanel('map') });
    // Whatever is acting on you, spelled out. The list on the left opens it too.
    add(2, 173, 68, 22, '', { kind: 'text', label: 'What is affecting you', hint: 'What is affecting you (I)', onPress: () => setPanel('info') });
    // Chants, the bag and the map sit under the flippers.
    if (g.phase !== 'paths') g.actives.forEach((a, i) => {
      const def = a && ACTIVES.find(d => d.key === a.key)!, full = readiness(g, i);
      add(84 + i * 25, 173, 23, 19, '', { icon: def?.icon, tint: def ? full >= 1 ? '#cfe8d2' : '#5b6876' : undefined, kind: 'button', label: def ? def.name : `Chant slot ${i + 1}`, hint: def ? `${i + 1}: ${def.name}, ${TIERS[activeTier(a!)]}. ${activeText(a!)}` : `Chant slot ${i + 1}, empty`, onPress: act(() => useActive(g, i)),
        draw: (ctx, it) => { drawActive(ctx, g, i, it.x, it.y, it.w, it.h); say(ctx, String(i + 1), it.x + it.w - 6, it.y + 5, 5, def ? '#0d121b' : '#927346', 'left'); } });
    });
    // What is running out, or counting up, right now.
    if (g.phase !== 'paths') { const all = chips(g), room = all.length > 4 ? 3 : 4; all.slice(0, room).forEach((c, i) => add(247 + i * 20, 173, 19, 19, '', { icon: c.icon, tint: '#a9bccb', kind: 'button', label: c.name, hint: c.steps ? c.name : `${c.name}: ${c.text}s left`, draw: (ctx, it) => drawChip(ctx, c, it.x, it.y, it.w, it.h), onPress: () => setPanel('info') })); if (all.length > 4) add(307, 173, 19, 19, `+${all.length - 3}`, { size: 6, kind: 'button', label: 'More effects', hint: all.slice(3).map(c => c.name).join(', '), onPress: () => setPanel('info') }); }
    if (g.phase !== 'paths') add(204, 173, 40, 19, g.bundles[4].length ? `Info ${g.bundles[4].length}` : 'Info', { size: 6, icon: '2139', chip: true, label: 'Info', hint: 'Modifiers, potions and bundles, explained (I)', onPress: () => setPanel('info') });
    if (g.phase !== 'paths') add(161, 173, 40, 19, `Bag ${g.tab.length}`, { size: 6, icon: '1F392', chip: true, label: 'Bag', hint: 'Invocations and Sigils (B)', onPress: () => setPanel('bag') });
    const flip = (side: 'left' | 'right') => ({ onDown: () => game.current?.table.pressFlipper(side), onUp: () => game.current?.table.releaseFlipper(side) });
    const canBuild = building(g);
    // Point at something lying on the board to hear about it.
    const spot = g.pointer, ware = g.phase !== 'fight' ? g.wares.find(w => Math.hypot(w.x - spot.x, w.y - spot.y) < .045) : undefined, loot = g.pickups.find(p => p.loot && Math.hypot(p.x - spot.x, p.y - spot.y) < .05);
    const seen = loot ? dropInfo(loot.loot!, g) : undefined, gossip = seen ? `${seen.name}. ${seen.text}` : ware ? plainly(g) ? `${ware.name}. ${ware.text}` : `"${clues(`${g.level}-${g.here.id}-${ware.name}`, ware.text)}" Click for a closer look.` : undefined;
    const showRing = () => {
      // The option ring stays open around the chosen part until you click away.
      const pick = g.build.pick, sock = g.build.sock, art: Record<RingAction, string> = { flip: '2194', size: '2195', third: '1F517', remove: '1F5D1' }, words: Record<RingAction, string> = { flip: 'Flip', size: 'Size', third: 'Link a third', remove: 'Remove' };
      const ring: RingAction[] = pick ? ringNow(g) : sock ? ['remove'] : [];
      if (!g.build.drag?.moved && !g.build.drag?.turn && !g.carry) ring.forEach((action, i) => {
        const o = at((pick ?? sock)!), angle = -Math.PI / 2 + (i - (ring.length - 1) / 2) * .5, cam = camera(g), down = o.y - cam < .28 ? -1 : 1;
        const x = Math.max(76, Math.min(312, BOARD.x + (o.x + Math.cos(angle) * .19) * S - 7)), y = BOARD.y + (o.y - cam + Math.sin(angle) * .19 * down) * S - 7;
        add(x, y, 14, 14, '', { icon: art[action], kind: 'button', tint: '#cfd6dd', label: words[action], hint: words[action], onPress: act(() => { if (pick) ringAct(g, action); else { removeSocket(g, sock!); g.build = {}; } }) });
      });
    };
    if (g.landing) {
      add(2, 197, 396, 14, g.message, { size: 7, color: '#5eead4' });
      add(101, 212, 197, 40, ['Come out here', '(Space, or click the board)'], { label: 'Come out here', onPress: act(() => land(g)) });
    } else if (canBuild) {
      // Build mode: every Charm, every Hex, and personal sockets.
      const help = items.current[hover.current]?.hint ?? (g.message || (g.build.pick ? `${g.build.pick.spec.name}, ${socketsText(g.build.pick.spec)}: ${g.build.pick.spec.hint}${!canTurn(g.build.pick) ? '' : g.build.pick.spec.span === 2 ? ' Drag either end to another socket. Your own square sockets come along.' : ' Drag the handle to turn it.'}` : g.build.key === 'socket' ? 'Click open board space to add a personal socket' : g.build.key ? `${partSpec(g.build.key).name}, ${socketsText(partSpec(g.build.key))}: click a glowing socket${partSpec(g.build.key).span === 2 ? ', then a second' : ''}` : g.pachinko ? 'Bend the way down: place Charms on open pegs, then drop the ball when it swings where you want it.' : g.phase === 'fight' ? 'Build: pick a part, then a socket. Then launch.' : 'Doors are open. Shoot the ball through one, or click it. You can build here too.'));
      add(2, 196, 396, 11, wrap(help, help.length > 118 ? 140 : 200).slice(0, 2), { size: help.length > 118 ? 4.8 : 6, leading: help.length > 118 ? 5.4 : undefined });
      (g.pachinko ? [CHARMS] : [CHARMS, HEXES]).forEach((row, r) => row.forEach((part, i) => add(2 + i * 17.24, 207 + r * 16, 16.4, 15, '', { draw: (ctx, it) => {
        // One pip per socket it needs.
        if (part.key !== 'mount') for (let k = 0; k < part.span; k++) { ctx.fillStyle = '#0d121b'; ctx.fillRect(it.x + 1.4 + k * 3.6, it.y + it.h - 4.8, 3.4, 3.4); ctx.fillStyle = '#fff3bd'; ctx.fillRect(it.x + 2 + k * 3.6, it.y + it.h - 4.2, 2.2, 2.2); }
        if (!g.free && !r && stockOf(g, part.key)) say(ctx, String(stockOf(g, part.key)), it.x + it.w - 1.5, it.y + it.h - 4, 5, '#0d121b', 'right'); }, icon: part.icon, kind: 'button', label: part.name, hint: `${part.name}, ${socketsText(part)}: ${part.hint}`, on: g.build.key === part.key, tint: stockOf(g, part.key) > 0 && (g.free || !r) ? r ? '#c98f8f' : '#8fb4cc' : '#3a4250', onPress: act(() => choosePart(g, part.key)) })));
      if (!g.pachinko) add(2, 239, 96, 15, g.free ? 'Personal socket' : `Sockets: ${stockOf(g, 'socket')}`, { label: 'Personal socket', on: g.build.key === 'socket', hint: 'Personal socket: add your own square mounting point. You can move it any time you build.', onPress: act(() => choosePart(g, 'socket')) });
      add(101, 239, 196, 15, g.caught ? 'Fire (Space)' : g.pachinko ? 'Drop (Space)' : 'Launch (Space)', { onPress: act(() => pressLaunch(g)) });
      if (!g.pachinko) add(300, 239, 98, 15, who.ability, { on: abilityMode, hint: `${who.abilityHint}. This button swaps left-click to your ability.`, onPress: () => setAbilityMode(!abilityMode) });
      showRing();
    } else if (g.pachinko) add(2, 215, 396, 14, g.pachinko.state === 'done' ? `Lane ${g.pachinko.lane + 1}. Down you go` : 'Falling...', { size: 9, color: '#ffe08a' });
    else {
      const how = g.minefield && g.character === 'mina' ? 'Right-click checks a bubble. A mine gets a ribbon, anything else pops' : who.abilityHint;
      const tip = items.current[hover.current]?.hint ?? (g.message ? `${g.message}${/[.!?"]$/.test(g.message) ? '' : '.'} ${drill.current ? '' : how}` : drill.current ? drill.current.p.entry.text : how);
      // A boss introduces itself at length, so the message may take two lines.
      add(2, 197, 396, 14, wrap(tip.length > 118 && g.message ? g.message : tip, 118).slice(0, 2), { size: tip.length > 118 ? 5.2 : 6 });
      showRing();
      add(2, 212, 96, 40, ['Left flipper', '(A)'], flip('left'));
      add(101, 212, 96, 40, [g.ready ? 'Launch' : 'Reset', '(Space)'], { label: g.ready ? 'Launch (Space)' : 'Reset (Space)', onPress: act(() => pressLaunch(g)) });
      add(202, 212, 96, 40, [who.ability, '(or right button)'], { label: who.ability, on: abilityMode, onPress: () => setAbilityMode(!abilityMode) });
      add(302, 212, 96, 40, ['Right flipper', '(D)'], flip('right'));
    }

    // Something on the board that you are pointing at gets its own panel, with room for a few verses.
    if (gossip && !g.dialog) { const told2 = wrap(gossip, 62), tall = 6 + told2.length * 7.6; add(76, 170 - tall, 249, tall, '', { kind: 'panel' }); add(80, 173 - tall, 241, told2.length * 7.6, told2, { size: 6, kind: 'text' }); }

    const popup = (title: string, choices: [string | [string, string], () => void, boolean?][], riddles = false) => {
      const row = choices.length > 6 ? 18 : 22, h = 22 + choices.length * row + (g.note ? 9 : 0), y = Math.max(16, 106 - h / 2), wide = 270;
      add(200 - wide / 2, y, wide, h, '', { kind: 'panel' });
      add(200 - wide / 2, y + 3, wide, 14, title, { size: 8 });
      choices.forEach(([text, fn, on], i) => {
        const [label, sub] = Array.isArray(text) ? text : [text, ''];
        // Offers are riddles until you point at them. Something you already picked stays readable.
        const riddle = riddles && sub && !on && !told(g, items.current[hover.current]?.label === label);
        add(208 - wide / 2, y + 19 + i * row, wide - 16, row - 2, riddle ? clue(`${g.level}-${g.room}-${i}`, `${label}. ${sub}`) : sub ? [label, sub] : label, { label, on, color: riddle ? '#b9a8ff' : '#ffe08a', size: sub ? 6 : label.length > 58 ? 5.5 : 6.5, onPress: act(fn) });
      });
      if (g.note) add(200 - wide / 2, y + h - 10, wide, 8, g.note, { size: 6, color: '#7ee0c8' });
    };
    if (g.phase === 'reward') popup(g.picks > 1 ? 'Room cleared. Pick 2' : 'Room cleared. Pick a reward', [...g.rewards.map((r): [[string, string], () => void] => [rewardLabel(g, r), () => chooseReward(g, r)]), ['Skip', () => skipReward(g)]], true);
    if (g.phase === 'paths' && g.pachinko) laneItems(add, g, mod(g, 'fog') > 0, path => bossesOf(g.world)[g.bossOrder[path.bossAt ?? g.level]].name);
    else if (g.phase === 'paths') popup('Choose a path down', g.paths.map((p, i): [[string, string], () => void] => [[p.label, ''], () => choosePath(g, i)]));
    if (g.phase === 'campfire') popup('Campfire: pick 2', ([['patch', 'Patch', 'Free. Mends 1 crack'], ['mend', `Full repair: ${REPAIR_PRICE} Souls`, g.souls < REPAIR_PRICE ? `You have ${g.souls} Souls` : 'Mends every crack'], ['rest', 'Rest and warm up', 'Next fight starts with a shield'], ['polish', 'Polish', 'Weapons 25% faster next fight'], ['burn', 'Burn', 'Newest Invocation becomes Souls and mends 1 crack'], ['brew', 'Brew', 'Drink a random potion']] as const).map(([id, label, sub]) =>
      [[label, sub], () => { if (id === 'mend' && g.souls < REPAIR_PRICE) return; const next = camp.includes(id) ? camp.filter(c => c !== id) : [...camp, id]; if (next.length === 2) { campfire(g, next); setCamp([]); } else setCamp(next); }, camp.includes(id)]), true);
    // Doors double as buttons, so nobody is stuck behind a hard shot.
    if (['calm', 'doors'].includes(g.phase)) DIRS.filter(d => doorState(g, d) === 'open').forEach(d => { const to = nodeOf(g.dungeon, exitAt(g, d)!), name = to.known ? KIND[to.kind].name : 'Unknown room'; const p = doorAt(g, d); if (scrolls(g) && d === 'up' && camera(g) > p.y + .02) { add(BOARD.x + 95, BOARD.y + 5, 62, 11, `Up: ${name.replace(' Room', '')}`, { size: 5.5, color: '#7ee0c8', kind: 'button', hint: 'This door is up at the top of the course', onPress: act(() => travel(g, d)) }); return; } add(g.shape === 'square' ? d === 'left' ? 103 : d === 'right' ? 266 : 178 : BOARD.x + p.x * S - (d === 'up' ? 20 : 12), g.shape === 'square' ? d === 'up' ? 38 : 86 : Math.max(BOARD.y + 3, Math.min(BOARD.y + H - 12, BOARD.y + (p.y - camera(g)) * S + (d === 'up' ? 8 : 9))), d === 'up' ? 40 : 24, 7, name.replace(' Room', ''), { size: 5, color: '#7ee0c8', kind: 'text' }); });
    if (g.dialog) { list.length = 0; dialogItems(add, g, act, items.current[hover.current]?.label); }
    if (g.phase === 'won' || g.phase === 'lost') { if (!g.note) g.note = clue(`${g.level}-${g.room}-${g.score}`, g.phase === 'won' ? 'points and Souls' : 'crack in a Heart'); popup(g.phase === 'won' ? `World ${g.world} cleared` : 'Out of Hearts', [['New run', () => { game.current = null; }]]); }
  }
  if (g && drill.current && !panel) {
    // The run's own buttons make no sense in here.
    const { p } = drill.current, gone = new Set(['Quit run', 'Modifiers', 'Map']);
    for (let i = list.length - 1; i >= 0; i--) if (gone.has(list[i].label ?? '')) list.splice(i, 1);
    list.find(i => i.y === 2 && i.w === 255)!.lines = [`Practice: ${p.entry.name}`];
    add(73, 11.5, 255, 8, p.over ? 'That is how it works. Keep playing, or leave' : `${p.say}  ${p.need > 1 ? `${p.done} of ${p.need}` : ''}`, { size: 6.5, color: p.over ? '#7ee07e' : '#ffe08a' });
    add(330, 155, 68, 13, 'Leave', { size: 6, label: 'Leave practice', hint: 'Back to where you were', onPress: leavePractice });
    add(330, 170, 68, 13, 'Start over', { size: 6, label: 'Start over', onPress: () => practise(p.entry.id) });
  }
  // Something new in hand, and time to look at it.
  if (g && !drill.current && !panel && !g.dialog && ['calm', 'doors'].includes(g.phase)) {
    const fresh = noteEntry('seenEntries', carried(g));
    if (fresh.length && loadSettings().tutorialsEnabled_rpd) offer.current = fresh[fresh.length - 1];
    const entry = offer.current && entryById(offer.current);
    if (entry) { add(BOARD.x + 40, BOARD.y + 24, 150, 14, `New: ${entry.name}. Practice?`, { size: 6, icon: entry.icon, kind: 'button', color: '#ffe08a', label: `Practice ${entry.name}`, hint: 'Try it in a room of its own. The run waits', onPress: () => practise(entry.id) }); add(BOARD.x + 192, BOARD.y + 24, 14, 14, 'x', { size: 7, kind: 'button', label: 'Not now', onPress: act(() => { offer.current = undefined; }) }); }
  } else if (g && g.phase === 'fight') offer.current = undefined;
  if (panel === 'practice') {
    list.length = 0;
    const done = new Set(codex.current.completedTutorials), mine = ENTRIES.filter(e => e.kind === shelf.current), tip = items.current[hover.current]?.hint;
    add(0, 0, 400, 256, '', { kind: 'panel' });
    add(8, 3, 330, 13, `Practice  ${ENTRIES.filter(e => done.has(e.id)).length} of ${ENTRIES.length} done`, { size: 8, kind: 'text', color: '#eed29b' });
    add(346, 3, 50, 13, 'Close', { size: 6, kind: 'button', onPress: () => setPanel(undefined) });
    KINDS.forEach((k, i) => add(3 + i * 66, 19, 64, 13, k.name, { size: 5.5, kind: 'button', on: shelf.current === k.kind, onPress: act(() => { shelf.current = k.kind; }) }));
    mine.forEach((e, i) => add(3 + (i % 3) * 131.5, 36 + Math.floor(i / 3) * 14.2, 130, 13.4, `${e.name}${done.has(e.id) ? ' (done)' : ''}`, { size: 5.5, icon: e.icon, chip: true, align: 'left', on: done.has(e.id), kind: 'button', label: e.name, hint: `${e.name}. ${e.text}`, onPress: () => practise(e.id) }));
    add(4, 231, 392, 22, wrap(tip ?? 'Each one gets a room of its own with dummies to hit. Your run waits, and nothing here counts.', 100).slice(0, 3), { size: 6 });
  }
  if (g && panel === 'map') { list.length = 0; mapItems(add, g, images.current, () => setPanel(undefined)); }
  if (g && panel === 'bag') { list.length = 0; bagItems(add, g, act, bag.current, items.current[hover.current]?.hint, () => setPanel(undefined)); if (!drill.current) add(262, 230, 80, 17, 'Practice', { kind: 'button', hint: 'Try any weapon, ball or item in a room of its own', onPress: () => setPanel('practice') }); }
  if (g && panel === 'info') { list.length = 0; infoItems(add, g, act, info.current, () => setPanel(undefined)); }
  if (g && panel === 'quit') {
    list.length = 0;
    quitItems(add, g, menu.current.text, { keep: () => setPanel(undefined), drop: act(() => { game.current = null; setPanel(undefined); }),
      save: act(() => { if (saveRun(g, banked.current.paid)) { game.current = null; setPanel(undefined); onQuit(); } else menu.current.text = 'This browser would not let the game save. Nothing was lost.'; }) });
  }
  if (showLab) {
    // The Lab covers everything; the run waits.
    list.length = 0;
    labItems(add, { lab: lab.current, rng: rng.current, game: g ?? undefined, hint: items.current[hover.current]?.hint, change: redraw, close: () => setShowLab(false),
      names: g ? slotNames(g.character, g.main.id, g.sides.map(s => s?.id), g.ball) : slotNames(setup.character, setup.main, setup.sides, setup.ball) });
  }
  items.current = list;

  const point = (event: MouseEvent) => {
    const box = canvas.current!.getBoundingClientRect(), scale = box.width / VW;
    const at3 = { x: ((event.clientX - box.left) / scale - BOARD.x) / S, y: ((event.clientY - box.top) / scale - BOARD.y) / S };
    pointAt(at3);
    return { x: at3.x, y: at3.y + (g ? camera(g) : 0) };
  };
  const pointerDown = (e: PointerEvent) => {
    if (!g || panel || g.dialog) return;
    const at2 = point(e);
    if (g.landing) { if (e.button === 0) land(g, at2); redraw(); return; }
    if (e.button === 0 && !g.build.key && !g.build.pick && !g.chess && !abilityMode && (tieRibbon(g, at2) || pokeNpc(g, at2) || pokeDoor(g, at2))) { redraw(); return; }
    if (e.button === 2 || abilityMode || g.chess) {
      canvas.current!.setPointerCapture(e.pointerId);
      held.current = true;
      abilityDown(g, at2);
    } else if (e.button === 0 && !g.carry) {
      buildDown(g, at2);
      if (dragging(g)) canvas.current!.setPointerCapture(e.pointerId);
      else if (!building(g)) for (let slot = 0; slot < 3; slot++) if (slotDef(g, slot)?.trigger === 'click') fire(g, slot);
    }
    redraw();
  };
  const pointerUp = (e: PointerEvent) => { if (g && dragging(g)) { buildUp(g, point(e)); redraw(); } if (!g || !held.current) return; held.current = false; abilityUp(g, point(e)); redraw(); };
  const pct = (v: number, of: number) => `${v / of * 100}%`;

  return <section class="rpd-screen" aria-label={g ? 'Dungeon run' : 'Character select'}>
    <div class="rpd-view">
      <canvas ref={canvas} width={VW} height={VH} aria-label="Pinball dungeon board"
        onPointerDown={pointerDown} onPointerMove={e => { if (g) { abilityMove(g, point(e)); if (dragging(g)) buildMove(g, point(e), e.shiftKey); } }} onPointerUp={pointerUp} onPointerCancel={pointerUp}
        onWheel={e => { if (g && scrolls(g)) { e.preventDefault(); scroll(g, Math.sign(e.deltaY) * .16); } }} />
      {list.map((item, index) => (item.onPress || item.onDown) && <button type="button" key={index} class="rpd-hit"
        aria-label={item.label ?? item.lines[0]} aria-pressed={item.on}
        style={{ left: pct(item.x, VW), top: pct(item.y, VH), width: pct(item.w, VW), height: pct(item.h, VH) }}
        onClick={item.onPress} onPointerDown={item.onDown} onPointerUp={item.onUp}
        onPointerEnter={() => { hover.current = index; }} onPointerLeave={() => { hover.current = -1; item.onUp?.(); }}
        onFocus={() => { hover.current = index; }} />)}
      {list.map((item, index) => item.field && <input key={`f${index}`} class="rpd-field" aria-label="Name" maxLength={28} defaultValue={item.field.value}
        style={{ left: pct(item.x, VW), top: pct(item.y, VH), width: pct(item.w, VW), height: pct(item.h, VH) }}
        onKeyDown={e => e.stopPropagation()} onInput={e => item.field!.set(e.currentTarget.value)} />)}
    </div>
  </section>;
}
