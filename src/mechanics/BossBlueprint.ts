import type { DifficultyProfile } from '../config/GameConfig';

export type PatronId = 'LoL' | 'CoC' | 'ToT' | 'CoH' | 'TB' | 'NN' | 'Azathoth';
export type CycleGroup = 'rule-disable' | 'control-viewport';
/** One timed boss mechanic. A patron runs one at a time and hands over to one of `next` when it ends. */
export interface CycleSpec { readonly id: string; readonly label: string; readonly durationMs: number; readonly minMs?: number; readonly priority: number; readonly group?: CycleGroup; readonly nightmareOnly?: boolean; readonly next?: readonly string[]; /** One plain sentence for the player. */ readonly text?: string; }
/** `trigger` is 'Random' (fires on a timer) or the name of the thing the player did. */
export interface InterventionSpec { readonly id: string; readonly trigger: string; readonly label: string; readonly text?: string; readonly cooldownMs?: number; readonly nightmareOnly?: boolean; }
export interface PhaseSpec { readonly title: string; readonly rule: string; readonly cycles: readonly CycleSpec[]; readonly interventions: readonly InterventionSpec[]; }

const C = (id: string, label: string, seconds: number | readonly [number, number], priority: number, next: readonly string[], text: string, group?: CycleGroup): CycleSpec => {
  const [min, max] = typeof seconds === 'number' ? [seconds, seconds] : seconds;
  return { id, label, durationMs: max * 1_000, minMs: min * 1_000, priority, next, text, ...(group ? { group } : {}) };
};
const I = (label: string, trigger: string, text: string, cooldownMs = 2_500, nightmareOnly = false): InterventionSpec =>
  ({ id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), label, trigger, text, cooldownMs, ...(nightmareOnly ? { nightmareOnly } : {}) });

export const BOSS_BLUEPRINTS: Readonly<Record<PatronId, { readonly phases: readonly PhaseSpec[] }>> = {
  LoL: { phases: [
    { title: 'Proliferation & Tithe', rule: 'Every target and copy carries a temporary Blight until it is gone.', cycles: [
      C('cohort-quota', 'Cohort Quota Check', [5, 10], 70, ['cross-cult-ledger'], 'Clear a whole wave in half its time and the next one grows by 1.'),
      C('cross-cult-ledger', 'Cross-Cult Ledger', [10, 20], 60, ['cohort-quota'], 'Target clicks lend you a Blight. Misclicks lend you a Boon.'),
    ], interventions: [
      I('Fecund Spike', 'Random', '2 extra copies for 5s'), I('Hazy Loan', 'clears-10', 'A Boon and a Blight for 10s'), I('Mirror Debt', 'Random', 'A target and an ambient trade places and faintness for 6s'),
      I('Orphan Tax', 'expire', 'A lookalike appears for 6s'), I('Severed Thread', 'miss', '-0.8s, and the next trick comes at once', 4_000),
    ] },
    { title: 'Severed Bargain', rule: 'Every spawn leaves a permanent Blight behind.', cycles: [
      C('ambient-spill', 'Ambient Spill', [5, 10], 70, ['tithe-conversion'], 'Every click spills 5 ambients.'),
      C('tithe-conversion', 'Tithe Conversion', [10, 15], 60, ['ambient-spill'], 'Your Boons call in temporary Blights. Target clicks strip them, misclicks add a permanent one.'),
    ], interventions: [
      I('Swarm Dividend', 'clears-2-fast', 'A temporary Blight becomes 15 Souls. The scanner lags for 4s', 8_000), I('Bargain Audit', 'Random', 'No temporary Boons for 5s, then the next is doubled'),
      I('Copy Cull', 'misclick', 'The oldest extra copy turns into a decoy for 6s'), I('Ledger Tax', 'Random', '-0.4s for every 3 Boons, up to -1.5s'), I("Halia’s Overdraft", 'corruption', 'A temporary Blight until 5 full clears', 6_000),
    ] },
  ] },
  CoC: { phases: [
    { title: 'Rising Foam & Coral', rule: 'Tentacled emojis grab a Heart. Click the Heart to free it before a second one does.', cycles: [
      C('bubble-accretion', 'Bubble Accretion', 5, 70, ['spiral-undertow'], 'Targets gain a bubble layer every second.'),
      C('spiral-undertow', 'Spiral Undertow', [10, 15], 60, ['bubble-accretion'], 'Everything circles the chamber, fastest at the rim. Targets out of view stop their clock.'),
    ], interventions: [
      I('Current Shear', 'Random', 'Each emoji has a 50/50 chance to reverse'), I('Raining Salty Octopus', 'Random', 'A blast throws everything out, then pulls it back'), I('Pressure Check', 'pops-4', 'A false seal: one more bubble, -0.3s', 4_000),
      I('Brackish Eddy', 'click', 'An emoji swirls around its neighbour for 3s', 5_000), I('Shell Barnacle', 'bubble-expire', 'Smaller click areas for 5s'),
    ] },
    { title: 'Abyssal Trench', rule: 'Coral chains link the tentacled emojis. Touching one grabs a Heart.', cycles: [
      C('tidal-sweep', 'Tidal Sweep', 10, 70, ['peppering-squids'], 'Coral lanes sweep across the chamber.'),
      C('held-pressure', 'Held Pressure', 10, 65, ['peppering-squids'], 'Ringed targets must be held for 1-2s.'),
      C('peppering-squids', 'Peppering Squids', 10, 60, ['tidal-sweep', 'held-pressure'], 'Squids rain down as coral lines. Misclicks call more.'),
    ], interventions: [
      I('Trench Crunch', 'stall', 'Too slow: the time left is cut by 35%', 5_000), I('Kelp Curtain', 'Random', 'The outer lanes go dark for 5s'), I('Brine Snag', 'coral', 'The line bursts and tentacles what is near it'),
      I('Harpoon', 'auto-5', 'New bubbles, and your Harpoon and yarn are cut', 6_000), I('Abyssal Backwash', 'pop', 'The bubble comes back, and burns for 0.3s', 3_000),
    ] },
  ] },
  ToT: { phases: [
    { title: 'Grid & Calibration', rule: 'The field is line art only.', cycles: [
      C('monochro-manic', 'Monochro-manic', 8, 60, ['the-sun'], 'Ambients look like the target.'),
      C('scan-strobe', 'Scan Strobe', 8, 60, ['the-sun'], 'The scanner blinks HELLO WORLD in Morse code.'),
      C('the-sun', 'The Sun', 12, 70, ['scan-strobe', 'monochro-manic'], 'A laser turns around the centre, faster and faster. Keep the cursor out of it.'),
    ], interventions: [
      I('Bus Lock', 'misclick', 'The scanner lags 0.4s for 5s'), I('Laser Trace', 'click', 'A line sweeps the centre. Targets on it gain 0.4s', 5_000), I('Baud Drop', 'Random', 'One scanner badge is scrambled for 4s'),
      I('Parity Check', 'clean-5', 'The scanner and the field disagree for 3s', 5_000), I('Clock Drift', 'Random', 'Target clocks run 15% off for 5s'),
    ] },
    { title: 'Overclocked Kernel', rule: 'The scanner only gives a direction. Lookalikes cost 0.1s.', cycles: [
      C('clock-skew', 'Clock Skew', 18, 60, ['pin-cycle'], 'Target clocks speed up and slow down.'),
      C('pin-cycle', 'Pin Cycle', 12, 70, ['clock-skew'], 'One sector is locked at a time, and the cursor is pinned every 4s.', 'control-viewport'),
    ], interventions: [
      I('Puzzle Prison', 'phase-transition', 'Put the picture back together'), I('Kernel Fault', 'pinned-click', 'Clicked while pinned: -0.6s'), I('DMA Drift', 'Random', 'Targets slide toward the sector borders'),
      I('Watchdog Trip', 'sector-expire', 'A target ran out in a locked sector: pinned for 1.5s'), I('Swipe Interrupt', 'sector-click', 'That sector is locked: -0.4s'),
    ] },
  ] },
  CoH: { phases: [
    { title: 'Masquerade & Outliers', rule: 'The scanner shows an emoji from the group. Find the one that does not belong.', cycles: [
      C('inverted-spotlight', 'Inverted Spotlight', 10, 70, ['category-ladder', 'decoy-inversion'], '3 outliers. Hover one and it flips: click that one first.'),
      C('category-ladder', 'Category Ladder', 10, 60, ['inverted-spotlight', 'decoy-inversion'], 'The target shares 1 category, decoys share 2, ambients all 3.'),
      C('decoy-inversion', 'Decoy Inversion', 10, 65, ['category-ladder', 'inverted-spotlight'], 'The decoy is the target now.'),
    ], interventions: [
      I('SeekOut', 'clears-3', '3 faint arrows point at the wrong emojis', 4_000), I('PickOut', 'hover', 'Click the 3 arrows before the target', 8_000), I('All Illusion', 'invert-fail', 'The target fades and 3 illusions appear for 2s'),
      I('Stage Slip', 'decoy-click', '-0.4s, and the clue moves to another category'), I('Curtain Call', 'Random', 'Two emojis swap places, and one more arrives'),
    ] },
    { title: 'The Yellow Curtain', rule: 'The clue shows for 1s. The chamber can turn upside down.', cycles: [
      C('tethered-arrows', 'Tethered Arrows', 20, 60, ['collapse-bloom', 'ambush-targets'], 'Drag the arrow onto its target to free it.'),
      C('collapse-bloom', 'Collapse & Bloom', 10, 70, ['tethered-arrows'], 'Emojis shrink away and grow back. Click targets in the middle.'),
      C('ambush-targets', 'Ambush Targets', 10, 65, ['tethered-arrows'], 'Green-ringed ambients are targets. Leave the ones with arrows alone.'),
    ], interventions: [
      I('Drag Snap', 'drag-miss', 'Missed the target: -0.3s', 500), I('Bloom Snare', 'bloom-miss', 'Smaller click areas for 4s'), I('False Choir', 'ambush-expire', 'A flickering decoy for 4s'),
      I('Mask Tear', 'Random', 'The clue is torn off the scanner for 4s'), I('Encore Lock', 'corruption', 'The next target drifts'),
    ] },
  ] },
  TB: { phases: [
    { title: 'Foundry & Sockets', rule: 'Your Pinball score drains. At 0 it takes a Heart. Every excision adds 100.', cycles: [
      C('circle-hex-agon', 'Circle Hex-agon', 18, 65, ['rule-flip', 'circle-hex-agon'], 'Every number flips: what paid now costs, and what cost now pays.'),
      C('rule-flip', 'RuleFlip', 8, 70, ['circle-hex-agon'], 'Rules flip: let targets expire, click ambients to heal, and lose your side games.', 'rule-disable'),
    ], interventions: [
      I('Sign Surge', 'flipped-hit', 'A flipped part pays or takes 15 Souls', 5_000), I('Drain Tax', 'drain', '-0.5s'), I('Forge Spark', 'floors-2', 'One part flips its sign. -0.25s on the next target'),
      I('Charter Shift', 'Random', 'The drain moves faster on one board for 6s. -0.3s'), I('Rivet Slip', 'Random', 'Pinball pays half for 4s'),
    ] },
    { title: 'High-Voltage Assembly', rule: 'The drain doubles, or doubles twice in Homecoming.', cycles: [
      C('circle-hex-again', 'Circle Hex-again', 8, 70, ['rule-shift'], 'All Boons and Charms are switched off.', 'rule-disable'),
      C('rule-shift', 'RuleShift', 18, 60, ['circle-hex-again', 'rule-shift'], 'Side games change their rules: chess pieces swap moves, pockets move, parts change value.'),
    ], interventions: [
      I('Socket Jam', 'jam', 'One more ambient for 5s'), I('Pocket Shuffle', 'drain', 'A Pool pocket moves. -0.3s'), I('Arc Weld', 'Random', 'The ball jitters for 4s. -0.3s'),
      I('Quota Audit', 'score-beat', 'The drain runs 25% faster for 4s. -0.25s'), I('Meltdown Trim', 'expire', 'The next wave has 0.4s less'),
    ] },
  ] },
  NN: { phases: [
    { title: 'Bazaar of Lies', rule: 'Your Blights are stripped. Pick one new one for each.', cycles: [
      C('weekend', 'Weekend', 15, 65, ['tuesday'], 'Gold auras give a Soul and a Boon. Sickly ones give a Blight.'),
      C('tuesday', 'Tuesday', 15, 70, ['thursday'], 'Half your clicks pay nothing, and Blights grow or change every 4s.'),
      C('thursday', 'Thursday', 15, 60, ['weekend'], '1.5x damage and 1.75x Souls. A Boon and a Blight switch off for 3s at a time.'),
    ], interventions: [
      I('Just a Little Off the Top', 'Random', 'Your Souls are draining. Click SOULS BANKED 3 times', 12_000), I('Pawned Clue', 'Random', 'One scanner axis is hidden for 5s. -0.25s'), I('Ledger Audit', 'clean-3', 'Your next Souls arrive 5s late. -0.25s', 6_000),
      I('Static Bargain', 'Random', 'The scanner fades in and out for 4s. -0.3s'), I('Debt Ripple', 'corruption', '-0.35s'),
    ] },
    { title: 'Crawling Chaos', rule: 'Your inventory is shuffled and the scanner is blank.', cycles: [
      C('monday', 'Monday', 15, 70, ['wednesday'], 'Clicks pay nothing, clues take 2 misclicks, and a Blight grows every 2s.'),
      C('wednesday', 'Wednesday', 15, 65, ['friday'], 'Your Boons and Blights are off. Random ones take their place.', 'rule-disable'),
      C('friday', 'Friday', 15, 60, ['monday'], 'Double damage, triple Souls. A Boon switches off every 5s.'),
    ], interventions: [
      I('Pay to Win', 'last-second', 'One way out, or go again'), I('Down Payment', 'Random', '100 Souls, or a Heart', 25_000), I('Wild Reroll', 'disable', '-0.5s', 4_000),
      I('Facet Veil', 'Random', 'The clues are shuffled for 5s. -0.35s'), I('Covenant Break', 'heart', 'The next wave has 0.7s less'),
    ] },
  ] },
  Azathoth: { phases: [
    { title: 'Alternating Court', rule: 'Two bosses at a time, changing every 5s.', cycles: [], interventions: [
      I('Pair Swap', 'rotate', 'A new pair of bosses', 0), I('Cross-Pool Volley', 'volley', 'A trick from any boss', 0), I('Cohort Bleed', 'partial-clear', '-0.35s', 4_000),
      I('Mirror Slip', 'misclick', 'The clue flickers for 4s', 5_000), I('Court Debt', 'corruption', 'One more ambient for 5s'),
    ] },
    { title: 'Tri-Patron Convergence', rule: 'Three bosses at a time, changing every 10s.', cycles: [], interventions: [
      I('Trio Shift', 'rotate', 'A new trio of bosses', 0), I('Twin Barrage', 'volley', 'Two tricks from any boss', 0), I('Stack Overload', 'cycle-end', '-0.3s', 4_000),
      I('Ransom Echo', 'closing', 'The clue goes blank for a moment', 9_000), I('Fracture Lock', 'heart', 'Pins and drifts last 3s longer'),
    ] },
    { title: 'Blind Idiot Apogee', rule: 'All six bosses at once.', cycles: [], interventions: [
      I('Apogee Mesh', 'rotate', 'More cycles join in', 0), I('Hyper-Volley', 'volley', 'Two tricks from any boss', 0), I('Viewport Whiplash', 'flip', 'The chamber turns over', 8_000),
      I('Entropy Tax', 'stacked', 'New targets have 0.4s less', 0), I('Final Tithe', 'last-second', 'One last toll'),
    ] },
  ] },
};
const CYCLES = new Map(Object.values(BOSS_BLUEPRINTS).flatMap(boss => boss.phases.flatMap(phase => phase.cycles)).map(cycle => [cycle.id, cycle]));
/** Tricks that stop the game or need their own encounter; Azathoth's volleys leave them out. */
const NO_VOLLEY = new Set(['puzzle-prison', 'pay-to-win', 'down-payment', 'brine-snag', 'sign-surge']);
export const PATRON_ORDER: readonly Exclude<PatronId, 'Azathoth'>[] = ['LoL', 'CoC', 'ToT', 'CoH', 'TB', 'NN'];
export const VOLLEY_POOL: readonly InterventionSpec[] = PATRON_ORDER.flatMap(patron => BOSS_BLUEPRINTS[patron].phases.flatMap(phase => phase.interventions)).filter(item => !NO_VOLLEY.has(item.id));
export const cycleSpec = (id: string): CycleSpec | undefined => CYCLES.get(id);

export interface ActiveCycle extends CycleSpec { readonly startedAt: number; remainingMs: number; readonly pinned: boolean; }
/** Cycle lifetimes are independent from Azathoth's injection cadence. */
export class CycleManager {
  private now = 0; private seq = 0; private active: ActiveCycle[] = []; private evicted: string[] = [];
  /** A whole pair or trio of patrons always fits; past the cap, the least important cycle leaves. */
  constructor(readonly caps: readonly [number, number, number] = [6, 8, 8]) {}
  inject(spec: CycleSpec, phase: 1|2|3, profile: DifficultyProfile = 'standard', pinned = false, durationMs = spec.durationMs): boolean {
    if (spec.nightmareOnly && profile !== 'nightmare_insanity') return false;
    if (this.active.some(c=>c.id===spec.id)) return true;
    if (spec.group && this.active.some(c=>c.group===spec.group)) return false;
    this.active.push({...spec,startedAt:++this.seq,remainingMs:durationMs,durationMs,pinned});
    const cap=this.caps[phase-1];
    while(this.active.length>cap){const victim=this.active.filter(c=>!c.pinned).sort((a,b)=>Number(!!a.group)-Number(!!b.group)||a.priority-b.priority||a.startedAt-b.startedAt)[0]; if(!victim) break; this.active=this.active.filter(c=>c!==victim); this.evicted.push(victim.id);}
    return this.active.some(c=>c.id===spec.id);
  }
  /** Returns the cycles that ran out on their own clock. */
  tick(ms: number): readonly ActiveCycle[] {
    if (ms <= 0) return [];
    this.now += ms;
    for (const cycle of this.active) cycle.remainingMs -= ms;
    const ended = this.active.filter(cycle => cycle.remainingMs <= 0);
    if (ended.length) this.active = this.active.filter(cycle => cycle.remainingMs > 0);
    return ended;
  }
  has(id: string): boolean { return this.active.some(cycle => cycle.id === id); }
  evict(id:string): boolean { const before=this.active.length; this.active=this.active.filter(c=>c.id!==id); if(this.active.length===before)return false; this.evicted.push(id); return true; }
  snapshot(){return {active:this.active.map(c=>({...c})),evicted:this.evicted.splice(0),now:this.now};}
  clear(){this.active=[]; this.evicted=[];}
}

export type BlockingModalId = 'pay-to-win'|'down-payment';
interface QueuedModal { id: BlockingModalId; payload?: unknown; expiresAt: number; }
/** FIFO prompt slot with dedupe and explicit timer-pause reasons. */
export class ModalPauseGate {
  private now=0; private current:QueuedModal|null=null; private queue:QueuedModal[]=[]; private pauses=new Set<string>(); private suppressed:string[]=[];
  request(id:BlockingModalId,payload?:unknown,ttlMs=10_000):boolean { if(this.current?.id===id||this.queue.some(m=>m.id===id)){this.suppressed.push(id);return false;} const modal={id,payload,expiresAt:this.now+Math.max(1,ttlMs)}; if(!this.current)this.current=modal;else this.queue.push(modal); return true; }
  close():void { this.current=null; this.promote(); }
  tick(ms:number):void { this.now+=Math.max(0,ms); this.queue=this.queue.filter(m=>m.expiresAt>this.now); if(this.current&&this.current.expiresAt<=this.now)this.current=null; this.promote(); }
  setPause(reason:string,active:boolean):void { if(active)this.pauses.add(reason);else this.pauses.delete(reason); }
  get paused():boolean{return this.pauses.size>0||!!this.current;}
  snapshot(){return {active:this.current,queued:this.queue.map(m=>({...m})),suppressed:this.suppressed.splice(0),pauseReasons:[...this.pauses,...(this.current?['modal:'+this.current.id]:[])],now:this.now};}
  private promote(){if(this.current)return; this.queue=this.queue.filter(m=>m.expiresAt>this.now); this.current=this.queue.shift()??null;}
}
