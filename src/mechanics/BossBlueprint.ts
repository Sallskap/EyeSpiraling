import type { DifficultyProfile } from '../config/GameConfig';

export type PatronId = 'LoL' | 'CoC' | 'ToT' | 'CoH' | 'TB' | 'NN' | 'Azathoth';
export interface CycleSpec { readonly id: string; readonly label: string; readonly durationMs: number; readonly priority: number; readonly group?: 'rule-disable' | 'control-viewport'; readonly nightmareOnly?: boolean; }
export interface InterventionSpec { readonly id: string; readonly trigger: 'Action' | 'Random' | 'click' | 'miss' | 'clear' | 'expire' | 'corruption' | 'bubble-pop' | 'phase-transition' | 'last-second'; readonly label: string; readonly nightmareOnly?: boolean; readonly specStatus?: 'specified' | 'derived-baseline'; }
const cycles = (entries: readonly (readonly [string, string, number, number, CycleSpec['group']?, boolean?])[]): readonly CycleSpec[] => entries.map(([id,label,durationMs,priority,group,nightmareOnly])=>({id,label,durationMs,priority,group,nightmareOnly}));
const actionTriggers: Readonly<Record<string, InterventionSpec['trigger']>> = {
  'hazy-loan':'clear','orphan-tax':'expire','severed-thread':'miss','swarm-dividend':'clear','copy-cull':'miss','halia-s-overdraft':'corruption',
  'pressure-check':'bubble-pop','brackish-eddy':'click','shell-barnacle':'expire','trench-crunch':'expire','brine-snag':'click','straight-harpoon':'click','abyssal-backwash':'bubble-pop',
  'bus-lock':'miss','laser-trace':'click','parity-check':'clear','puzzle-prison':'phase-transition','kernel-fault':'click','watchdog-trip':'expire','swipe-interrupt':'click',
  'seekout':'clear','pickout':'click','all-illusion':'miss','stage-slip':'miss','drag-snap':'miss','bloom-snare':'miss','false-choir':'expire','encore-lock':'corruption',
  'sign-surge':'click','drain-tax':'miss','forge-spark':'clear','socket-jam':'click','pocket-shuffle':'miss','quota-audit':'clear','meltdown-trim':'expire',
  'ledger-audit':'clear','debt-ripple':'corruption','pay-to-win':'last-second','wild-reroll':'expire','covenant-break':'corruption',
};
const actions = (labels: readonly string[]): readonly InterventionSpec[] => labels.map((label)=>{ const id=label.toLowerCase().replace(/[^a-z0-9]+/g,'-'); return {id,label,trigger:actionTriggers[id]??'Random'}; });
const derived = (labels: readonly string[]): readonly InterventionSpec[] => actions(labels).map(item => ({ ...item, specStatus: 'derived-baseline' }));
export const BOSS_BLUEPRINTS: Readonly<Record<PatronId, { readonly phases: readonly { readonly title: string; readonly cycles: readonly CycleSpec[]; readonly interventions: readonly InterventionSpec[] }[] }>> = {
  LoL:{phases:[{title:'Proliferation & Tithe',cycles:cycles([['cohort-quota','Cohort Quota Check',7500,70],['cross-cult-ledger','Cross-Cult Ledger',15000,60]]),interventions:actions(['Fecund Spike','Hazy Loan','Mirror Debt','Orphan Tax','Severed Thread'])},{title:'Severed Bargain',cycles:cycles([['ambient-spill','Ambient Spill',7500,70],['tithe-conversion','Tithe Conversion',12500,60]]),interventions:actions(['Swarm Dividend','Bargain Audit','Copy Cull','Ledger Tax',"Halia’s Overdraft"])}]},
  CoC:{phases:[{title:'Rising Foam & Coral',cycles:cycles([['bubble-accretion','Bubble Accretion',5000,70],['spiral-undertow','Spiral Undertow',12500,60]]),interventions:actions(['Current Shear','Raining Salty Octopus','Pressure Check','Brackish Eddy','Shell Barnacle'])},{title:'Abyssal Trench',cycles:cycles([['tidal-sweep','Tidal Sweep',10000,70],['held-pressure','Held Pressure',10000,65],['peppering-squids','Peppering Squids',10000,60]]),interventions:actions(['Trench Crunch','Kelp Curtain','Brine Snag','Straight Harpoon','Abyssal Backwash'])}]},
  ToT:{phases:[{title:'Grid & Calibration',cycles:cycles([['monochro-manic','Monochro-manic',8000,60],['scan-strobe','Scan Strobe',8000,60],['the-sun','The Sun',12000,70]]),interventions:actions(['Bus Lock','Laser Trace','Baud Drop','Parity Check','Clock Drift'])},{title:'Overclocked Kernel',cycles:cycles([['clock-skew','Clock Skew',18000,60],['pin-cycle','Pin Cycle',12000,70,'control-viewport']]),interventions:actions(['Puzzle Prison','Kernel Fault','DMA Drift','Watchdog Trip','Swipe Interrupt'])}]},
  CoH:{phases:[{title:'Masquerade & Outliers',cycles:cycles([['inverted-spotlight','Inverted Spotlight',10000,70],['category-ladder','Category Ladder',10000,60],['decoy-inversion','Decoy Inversion',10000,65]]),interventions:actions(['SeekOut','PickOut','All Illusion','Stage Slip','Curtain Call'])},{title:'The Yellow Curtain',cycles:cycles([['tethered-arrows','Tethered Arrows',20000,60],['collapse-bloom','Collapse & Bloom',10000,70],['ambush-targets','Ambush Targets',10000,65]]),interventions:actions(['Drag Snap','Bloom Snare','False Choir','Mask Tear','Encore Lock'])}]},
  TB:{phases:[{title:'Foundry & Sockets',cycles:cycles([['circle-hex-agon','Circle Hex-agon',18000,65],['rule-flip','RuleFlip',8000,70,'rule-disable',true]]),interventions:actions(['Sign Surge','Drain Tax','Forge Spark','Charter Shift','Rivet Slip'])},{title:'High-Voltage Assembly',cycles:cycles([['circle-hex-again','Circle Hex-again',8000,70,'rule-disable',true],['rule-shift','RuleShift',18000,60]]),interventions:actions(['Socket Jam','Pocket Shuffle','Arc Weld','Quota Audit','Meltdown Trim'])}]},
  NN:{phases:[{title:'Bazaar of Lies',cycles:cycles([['weekend','Weekend',15000,65],['thursday','Thursday',15000,60],['tuesday','Tuesday',15000,70]]),interventions:actions(['Just a Little Off the Top','Pawned Clue','Ledger Audit','Static Bargain','Debt Ripple'])},{title:'Crawling Chaos',cycles:cycles([['monday','Monday',15000,70],['friday','Friday',15000,60],['wednesday','Wednesday',15000,65,'rule-disable']]),interventions:actions(['Pay to Win','Down Payment','Wild Reroll','Facet Veil','Covenant Break'])}]},
  Azathoth:{phases:[{title:'Alternating Court',cycles:[],interventions:derived(['Pair Swap','Cross-Pool Volley','Cohort Bleed','Mirror Slip','Court Debt'])},{title:'Tri-Patron Convergence',cycles:[],interventions:derived(['Trio Shift','Twin Barrage','Stack Overload','Ransom Echo','Fracture Lock'])},{title:'Blind Idiot Apogee',cycles:[],interventions:derived(['Apogee Mesh','Hyper-Volley','Viewport Whiplash','Entropy Tax','Final Tithe'])}]},
};

export interface ActiveCycle extends CycleSpec { readonly startedAt: number; remainingMs: number; readonly pinned: boolean; }
/** Cycle lifetimes are independent from Azathoth's injection cadence. */
export class CycleManager {
  private now = 0; private seq = 0; private active: ActiveCycle[] = []; private evicted: string[] = [];
  constructor(readonly caps: readonly [number,number,number] = [2,3,5]) {}
  inject(spec: CycleSpec, phase: 1|2|3, profile: DifficultyProfile = 'standard', pinned = false): boolean {
    if (spec.nightmareOnly && profile !== 'nightmare_insanity') return false;
    if (this.active.some(c=>c.id===spec.id)) return true;
    if (spec.group && this.active.some(c=>c.group===spec.group)) return false;
    if (spec.id==='pay-to-win' && profile!=='nightmare_insanity') return false;
    this.active.push({...spec,startedAt:++this.seq,remainingMs:spec.durationMs,pinned});
    const cap=this.caps[phase-1];
    while(this.active.length>cap){const victim=this.active.filter(c=>!c.pinned).sort((a,b)=>Number(!!a.group)-Number(!!b.group)||a.priority-b.priority||a.startedAt-b.startedAt)[0]; if(!victim) break; this.active=this.active.filter(c=>c!==victim); this.evicted.push(victim.id);}
    return this.active.some(c=>c.id===spec.id);
  }
  tick(ms:number): void { if(ms<=0)return; this.now+=ms; this.active=this.active.flatMap(c=>{const remainingMs=c.remainingMs-ms; return remainingMs>0?[{...c,remainingMs}]:[];}); }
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
