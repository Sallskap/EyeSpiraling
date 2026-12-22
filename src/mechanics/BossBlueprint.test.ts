import { describe, expect, it } from 'vitest';
import { difficultyEnabled } from '../config/GameConfig';
import { resolveActiveModeComposition, modeCompositionHas } from '../modifiers/ModifierRuntime';
import { BOSS_BLUEPRINTS, CycleManager, ModalPauseGate } from './BossBlueprint';

describe('boss escalation support',()=>{
  it('declares all six patrons and Azathoth with phase cycles and intervention pools',()=>{
    expect(Object.keys(BOSS_BLUEPRINTS)).toHaveLength(7);
    expect(BOSS_BLUEPRINTS.LoL.phases).toHaveLength(2);
    expect(BOSS_BLUEPRINTS.Azathoth.phases).toHaveLength(3);
    expect(BOSS_BLUEPRINTS.CoC.phases[1]!.interventions).toHaveLength(5);
  });
  it('marks every Azathoth-only baseline intervention for debug telemetry',()=>{
    const azathoth = BOSS_BLUEPRINTS.Azathoth.phases.flatMap(phase => phase.interventions);
    expect(azathoth).toHaveLength(15);
    expect(azathoth.every(intervention => intervention.specStatus === 'derived-baseline')).toBe(true);
  });
  it('keeps native cycle expiry independent of injection cadence and applies lockouts/caps',()=>{
    const manager=new CycleManager([2,3,5]);
    manager.inject({id:'pin',label:'Pin Cycle',durationMs:12_000,priority:4,group:'control-viewport'},2);
    expect(manager.inject({id:'prison',label:'Puzzle Prison',durationMs:5_000,priority:5,group:'control-viewport'},2)).toBe(false);
    manager.tick(5_000); expect(manager.snapshot().active[0]?.remainingMs).toBe(7_000);
    manager.tick(7_000); expect(manager.snapshot().active).toHaveLength(0);
  });
  it('gates Pay to Win and nightmare-only RuleFlip',()=>{
    const manager=new CycleManager();
    expect(manager.inject({id:'pay-to-win',label:'Pay to Win',durationMs:1_000,priority:1},3,'standard')).toBe(false);
    expect(manager.inject({id:'rule-flip',label:'RuleFlip',durationMs:1_000,priority:1,nightmareOnly:true},1,'homecoming')).toBe(false);
    expect(difficultyEnabled('homecoming','standard')).toBe(true);
  });
  it('serializes and deduplicates blocking prompt modals and exposes timer pause reasons',()=>{
    const gate=new ModalPauseGate();
    expect(gate.request('pay-to-win')).toBe(true); expect(gate.request('pay-to-win')).toBe(false);
    gate.request('down-payment'); expect(gate.paused).toBe(true); gate.close();
    expect(gate.snapshot().active?.id).toBe('down-payment');
    gate.close(); expect(gate.paused).toBe(false);
  });
  it('expires queued prompts by TTL and promotes the next live slot in FIFO order',()=>{
    const gate=new ModalPauseGate();
    gate.request('pay-to-win',undefined,1000); gate.request('down-payment',undefined,5000);
    gate.tick(1200);
    expect(gate.snapshot().active?.id).toBe('down-payment');
    gate.tick(5000);
    expect(gate.paused).toBe(false);
  });
  it('resolves all pairwise and three-way mode compositions through one layer map',()=>{
    for(const flags of [[true,true,false],[true,false,true],[false,true,true],[true,true,true]]){
      const composed=resolveActiveModeComposition(...flags as [boolean,boolean,boolean]);
      expect(composed.composed).toBe(true);
      expect(modeCompositionHas(composed,'StD')).toBe(composed.std);
      expect(modeCompositionHas(composed,'OddOut')).toBe(composed.oddOut);
      expect(modeCompositionHas(composed,'EyeSpy')).toBe(composed.eyeSpy);
    }
  });
});
