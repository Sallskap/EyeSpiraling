import { describe, expect, it } from 'vitest';
import { HitboxManager, type ISpawnHitbox } from './HitboxManager';

const box = (entityId: string, role: ISpawnHitbox['role'], zIndex: number, width = 40): ISpawnHitbox => ({
  entityId, role, zIndex, width, height: 40, x: 100, y: 100, spawnTimestamp: 0,
});

describe('HitboxManager', () => {
  it('copies registered geometry, gives targets priority, then sorts by z-index', () => {
    const manager = new HitboxManager();
    const target = box('target', 'TARGET', 0, 40);
    manager.register(target);
    manager.register(box('ambient-high', 'AMBIENT', 100));
    target.width = 2;
    expect(manager.raycast(118, 100, 1)).toEqual({ kind: 'TARGET', entityId: 'target' });

    manager.unregister('target');
    expect(manager.raycast(100, 100, 1)).toEqual({ kind: 'AMBIENT', entityId: 'ambient-high' });
    manager.register(box('decoy-higher', 'DECOY', 200));
    expect(manager.raycast(100, 100, 1)).toEqual({ kind: 'AMBIENT', entityId: 'decoy-higher' });
  });

  it('absorbs clicks during the grace buffer and removes the absorber at expiry', () => {
    const manager = new HitboxManager();
    manager.register(box('target', 'TARGET', 1));
    manager.addAbsorber({ id: 'grace', x: 100, y: 100, width: 40, height: 40, untilMs: 200 });
    expect(manager.raycast(100, 100, 199)).toEqual({ kind: 'ABSORBED', absorberId: 'grace' });
    expect(manager.raycast(100, 100, 200)).toEqual({ kind: 'TARGET', entityId: 'target' });
  });

  it('distinguishes an empty-canvas miss', () => {
    expect(new HitboxManager().raycast(0, 0, 0)).toEqual({ kind: 'MISS' });
  });
});
