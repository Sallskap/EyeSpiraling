/** Data-driven modifier synergies. G is the highest owned member stack count,
 * clamped to the largest member cap (a capped member contributes its own cap). */
export interface ModifierSynergy {
  readonly id: string;
  readonly name: string;
  readonly kind: 'BOON' | 'BLIGHT';
  readonly members: readonly string[];
  readonly rebound: string;
  readonly primary: string;
  readonly hooks: readonly string[];
}

const synergy = (kind: ModifierSynergy['kind'], id: string, name: string, members: string[], rebound: string, primary: string, hooks: string[] = []): ModifierSynergy => ({ kind, id, name, members, rebound, primary, hooks });

export const SYNERGY_CATALOG: readonly ModifierSynergy[] = [
  synergy('BOON','TITHE_LEDGER','Tithe Ledger',['SOUL_TITHE_DEBT','SOUL_LEDGER'], 'Skipped Tithe payouts enter Ledger reserve; Ledger banks advance Tithe cycle progress, while corruption resets clear unbuffered progress.', 'Every max(1, 3 − G) skipped Souls awards 1 × G bonus Soul.', ['soul-skip','soul-bank']),
  synergy('BOON','BARGAIN_RACK','Bargain Rack',['BLIGHT_BARGAIN','DEMAND_OF_KAREN_S'], 'Free shop picks roll discounts; acquiring a Blight biases the next free-slot check.', 'The first reroll after a Blight acquisition rolls discounts 1 + G times and adds 5% × G discount odds.', ['free-shop-pick','blight-acquired','reroll']),
  synergy('BOON','FADED_CROWD','Faded Crowd',['WHISPERING_DECOY','QUANTUM_RETICLE'], 'Whispering Decoy lowers opacity on non-intruder decoys/ambients by Quantum Reticle stacks while preserving base effects.', 'Near-expiry targets remove 10% × G opacity from remaining decoy intruders.', ['decoy-spawn','target-near-expiry']),
  synergy('BOON','SECTOR_BEACON','Sector Beacon',['TEST','QUADRANT_LOCK'], 'TEST tints the active region teal; Quadrant Lock tints target sectors yellow and blends overlap.', 'Every max(1, 4 − G) seconds, pulse the nearest valid target for 0.4s × G.', ['region-change','target-spawn','tick']),
  synergy('BOON','SPOTLIGHT_SHIFT','Spotlight Shift',['OUTLIER_INTUITION','THESPIAN_S_GRACE'], 'Clear Grace refresh triggers and rotate the highlighted OddOut emoji; expiry, click, or trim rerolls it.', 'Each reroll trims 15% × G remaining visibility from one non-target decoy, rerolling if it expires.', ['oddout-reroll','target-clear','target-expire','decoy-trim']),
  synergy('BOON','PROLIFERATING_TWIN','Proliferating Twin',['TIMECUNDITY','WILD_PROLIFERATION'], 'Proliferation copies inherit Timecundity time; Timecundity triggers can reroll Proliferation.', 'Extra spawns grant 0.25s × G grace pausing target expiry and round clock.', ['extra-spawn','timecundity-trigger']),
  synergy('BOON','SHALLOW_MEMBRANE_NEEDLE','Shallow Membrane Needle',['SOAP_NEEDLE','THICKENED_MEMBRANE','FROM_THE_SHALLOWS'], 'Shallowed bubble layers share Needle healing, roll Membrane Souls per would-be layer and strip one overlay; reciprocal layer/proc rerolls use diminishing odds.', 'Shallowed bubbles or failed Membrane pops add original layers to G for full heal odds (5% × (G + layers)); 1% × (G + shallow layers + rerolls) may grant temporary white 4th/5th Hearts, removed permanently on loss and never carried between rounds.', ['bubble-shallowed','membrane-proc','membrane-fail','needle-pop','shallow-cleared','heart-lost']),
  synergy('BOON','FLASH_CRIER','Flash Crier',['CALIBRATION_FLASH','COURT_CRIER'], 'Calibration Flash extends clue handoffs into Court Crier; Court Crier stabilizes flash timing across phase changes.', 'Adds 0.35s × G boss clue persistence and slows Azathoth pattern switching by 10% × G.', ['clue-handoff','phase-change','boss-pattern']),
  synergy('BOON','BUBBLE_BENEDICT','Bubble Benedict',['HELPING_BUBBLE','R_LYEH_BENEDICTION'], 'Hovering Helping Bubble channels Benediction into nearby emojis; Benediction widens the channel radius.', 'Ambient visuals slow 50% + 15% × G (cap 95%); targets/decoys slow by 60% − 15% × G, floored at 15%; expiry timers are unchanged.', ['helping-hover','visual-motion']),
  synergy('BOON','GRID_ANCHOR','Grid Anchor',['RECAPTCHA','GROUP_MENTALITY'], 'Use a uniform 20×10 grid (10×10 per Spot the Difference half; 10×5 per W4Y quadrant), resolving overlap Target > Decoy > Ambient and moving in Ambient > Decoy > Target priority.', 'Targets spawn within max(1, 4 − G) grid squares of each other.', ['entity-placement','target-spawn']),
  synergy('BOON','HARPOON_RIPPLE','Harpoon Ripple',['HARPOON','ECHO_POP'], 'Harpoon impacts chain into Echo Pop clicks; Echo Pop clears shorten Harpoon cooldown.', 'Every max(1, 4 − G) triggers fires an angled flag sweep scaling with G.', ['harpoon-impact','echo-clear']),
  synergy('BOON','SIGIL_SEVER','Sigil Sever',['SIGIL_SEVERANCE','FOOL_S_BOON'], 'Fool’s temporary Boons feed Sigil mitigation rolls; severed Blights briefly nudge temporary-Boon refresh.', 'Adds 10% × G temporary-Blight sever odds; each cleared temporary Blight has 5% × G chance to promote a temporary Boon permanently.', ['temporary-boon','temporary-blight-cleared']),
  synergy('BOON','COUNTER_PULSE','Counter-Pulse',['EARLY_WARNING_RING','THESPIAN_S_GRACE'], 'Target clicks accelerate Warning Ring cadence; target-finding pulses reset Grace refresh timers (excluding ambient pulses and Primary waves).', 'Every max(1, 5 − G) target clicks emits a wave revealing nearest target primary tag for 0.5s × G.', ['target-click','warning-pulse']),
  synergy('BOON','EYE_LOCK','Eye Lock',['UNBLINKING_EYE','MONOCHROME_LENS'], 'Monochrome Lens lookalike penalties activate early on watched targets; Eye Marks adapt contrast to field color mode.', 'Lookalike penalties resonate for +5 × G clean-clear Souls and trim 10% × G from the next penalty.', ['lookalike-penalty','clean-clear','eye-mark']),
  synergy('BOON','LEDGER_LOCK','Ledger Lock',['VAULT_LOCK','HUMAN_MACHINE_LEARNING','MACHINE_LEARNING'], 'Vault Lock freely protects Human Machine Learning and itself; Machine Learning penalty becomes 1/3 Heart corruption; HML skips cooldown only when blocking Machine Learning and heals 1/3 corruption.', 'Any Vault Lock trigger completes HML cooldown; each Machine Learning miss proc permanently protects one extra random Boon for the round, with +5% × G mitigation consistency.', ['vault-trigger','machine-learning-miss']),
  synergy('BLIGHT','SWARM_SHIFT','Swarm Shift',['WILD_PROLIFERATION','MIRROR_JITTER'], 'Proliferation spawns feed Jitter teleport rolls; Jitter arrivals can reroll Proliferation.', 'Copies are distinct from base target; shift odds scale with G.', ['extra-spawn','jitter-arrival']),
  synergy('BLIGHT','SHELL_LOCK','Shell Lock',['DOUBLE_BUBBLE','THICKENED_MEMBRANE'], 'Extra bubble layers feed Membrane rolls; Membrane delays bubble-break momentum.', 'Absorb/deflect centered hits at 15% × G while edge hits pass normally.', ['bubble-layer','center-hit','bubble-break']),
  synergy('BLIGHT','RAZOR_CLUE','Razor Clue',['BRISK_DECAY','FLEETING_OMEN'], 'Brisk Decay shortens target shrink clocks; Fleeting Omen caps clue duration at base target duration / (stacks + 1).', 'Final 10% × G of target timer strobes; misses award/cost extra Souls instead of score.', ['target-near-expiry','target-missed']),
  synergy('BLIGHT','FRACTURE_ECHO','Fracture Echo',['HALIA_S_HAZY_BLIGHTS','FOOL_S_BLIGHT','LINGERING_CURSE'], 'Halia expiry feeds Fool expiry rolls; Fool delays Halia cleanup by a wave; Lingering Curse joins remaining temporary Blights to conversion.', 'Successful clears add 5% × G chance to lock a temporary Blight as round-long hazard and promote up to G eligible Blights when others remain active.', ['target-clear','temporary-blight-expire']),
  synergy('BLIGHT','HALL_OF_MIRRORS','Hall of Mirrors',['MIRROR_MIRAGE','IMPOSTER_IMPASTA'], 'Mirrors inherit Imposter timers and grow/shrink slower than baseline but faster than ordinary ambients/decoys; Imposter adds 20% mirror opacity.', 'Every max(2, 6 − G) seconds, mirrors and imposters swap with each other or a target.', ['mirror-spawn','imposter-spawn','tick']),
  synergy('BLIGHT','BLIND_COMPASS','Blind Compass',['DIRECTIONAL_INDICATION','BLIND_HORIZON'], 'Blind Horizon blackouts affect direction clues; pointers hide leftmost category on left/down and rightmost on up/right.', 'After direction swaps, original left/right category masks persist 1s × G.', ['direction-swap','target-spawn','blackout']),
  synergy('BLIGHT','HAIR_TRIGGER','Hair-Trigger',['HEAVY_HAND','DOUBLE_AGENT'], 'Misclicks trim target timers by Heavy Hand grace delta and mirror that trim onto active agent timers.', 'Misses outside the final 15% convert another ambient into agent, retaining its timer; cap +1 × G per wave.', ['miss','agent-spawn']),
  synergy('BLIGHT','TIDE_SNARE','Tide Snare',['CORAL_CORRALLING','BUBBLE_DRIFT'], 'Crossing coral affixes tentacle/squid overlays; Bubble Drift sometimes pulls paths toward coral.', 'Every emoji collides and bounces; crossing coral multiplies velocity by G.', ['coral-cross','entity-collision']),
  synergy('BLIGHT','PINCH_LOCK','Pinch Lock',['CURSOR_PIN','PLEASE_UNLOCK_RITUAL'], 'Cursor locks interrupt swipe recovery; swipe success/failure immediately rearms pin window.', 'Each G gives a 15% × G chance for lock to reopen swipe-unlock screen.', ['cursor-lock','swipe-resolve']),
  synergy('BLIGHT','CINDER_DRIFT','Cinder Drift',['INVERSION','CORNER_TENDRIL'], 'Corner Tendril reverses target grow/shrink; Inversion reverses tendril color and biases push vectors.', 'Each sweep has a constant 5% × G chance to select another corner and repeat.', ['corner-sweep','target-growth']),
  synergy('BLIGHT','FREQUENCY_POINT','Frequency Point',['SCRAMBLED_FREQUENCIES','POINTOUT'], 'Every frequency scramble sends PointOut arrows to a new target, position, and rotation.', 'Missed arrows, including clicks at ≤1s × G remaining, carry into next round clusters.', ['frequency-scramble','arrow-miss','round-end']),
  synergy('BLIGHT','ASH_VEIL','Ash Veil',['LINE_NOISE','BLIND_HORIZON'], 'Line Noise blur/dimming feeds Blind Horizon fade lag; post-clear blackouts have 20% chance to reactivate mid-expiry.', 'Screen is fully blurred for 1s × G at round start.', ['round-start','blackout-clear']),
  synergy('BLIGHT','MIRROR_SNARE','Mirror Snare',['MIRROR_JITTER','CORAL_CORRALLING'], 'Jitter teleports can land in coral lanes; coral hits cause a brief jitter hop.', 'Teleported emojis have 15% × G chance to ricochet off next coral line.', ['jitter-teleport','coral-hit']),
  synergy('BLIGHT','RIFT_SWARM','Rift Swarm',['ADDITION','MIRROR_MIRAGE'], 'Decoy intruders carry extended-lived Mirage reflections; G decoy intruders are fake outliers distinct from the real outlier at 50% + 10% × G opacity.', 'Clicking a decoy outlier clears target but removes one Heart instead of awarding a Soul.', ['decoy-spawn','decoy-outlier-click']),
  synergy('BLIGHT','AMBIENCE_INTRUSION','Ambience Intrusion',['ADDED_AMBIENCE','INTRUDING_INTRUDERS'], 'Intruders have 50% tendency to copy an ambient; ambients have 5% tendency to copy any active target.', 'Each missed Intruding Intruder spawns G ambients and a same-timer Intruder.', ['intruder-spawn','intruder-miss','ambient-spawn']),
];

export type SynergyScannerCategory = 'MAIN' | 'SUB' | 'COLOR';
export type SynergyDirection = 'LEFT' | 'RIGHT' | 'UP' | 'DOWN';
/** Blind Compass hides the category at the indicated edge of the scanner row. */
export function blindCompassMaskedCategory(direction: SynergyDirection | null | undefined): Exclude<SynergyScannerCategory, 'SUB'> | null {
  if (direction === 'LEFT' || direction === 'DOWN') return 'MAIN';
  if (direction === 'UP' || direction === 'RIGHT') return 'COLOR';
  return null;
}

export function synergyGroupStack(definition: ModifierSynergy, counts: Readonly<Record<string, number>>, caps: Readonly<Record<string, number>>): number {
  const ceiling = Math.max(0, ...definition.members.map(id => finiteFloor(caps[id])));
  if (ceiling === 0) return 0;
  return Math.max(0, ...definition.members.map(id => {
    const cap = finiteFloor(caps[id]);
    const count = finiteFloor(counts[id]);
    return cap > 0 && count >= cap ? ceiling : Math.min(count, ceiling);
  }));
}
const finiteFloor = (value: number | undefined): number => Number.isFinite(value) ? Math.max(0, Math.floor(value!)) : 0;
