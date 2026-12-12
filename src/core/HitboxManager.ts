export type HitboxRole = 'TARGET' | 'AMBIENT' | 'DECOY';

/** Dimensions are provided by the round engine at the entity's current size. */
export interface ISpawnHitbox {
  entityId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  role: HitboxRole;
  spawnTimestamp: number;
}

export interface IClickAbsorber {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  untilMs: number;
}

export type RaycastResult =
  | { kind: 'TARGET'; entityId: string }
  | { kind: 'AMBIENT'; entityId: string }
  | { kind: 'ABSORBED'; absorberId: string }
  | { kind: 'MISS' };

export interface IHitboxManager {
  register(hitbox: ISpawnHitbox): void;
  unregister(entityId: string): void;
  addAbsorber(absorber: IClickAbsorber): void;
  raycast(x: number, y: number, nowMs: number): RaycastResult;
}

export class HitboxManager implements IHitboxManager {
  private readonly entities = new Map<string, ISpawnHitbox>();
  private readonly absorbers = new Map<string, IClickAbsorber>();

  register(hitbox: ISpawnHitbox): void {
    if (!hitbox.entityId) throw new Error('Hitbox entityId must not be empty');
    if (hitbox.width < 0 || hitbox.height < 0) throw new RangeError('Hitbox dimensions must be non-negative');
    // Copy on registration so the caller cannot change the stored geometry.
    this.entities.set(hitbox.entityId, { ...hitbox });
  }

  unregister(entityId: string): void {
    this.entities.delete(entityId);
  }

  addAbsorber(absorber: IClickAbsorber): void {
    if (!absorber.id) throw new Error('Absorber id must not be empty');
    this.absorbers.set(absorber.id, { ...absorber });
  }

  raycast(x: number, y: number, nowMs: number): RaycastResult {
    for (const absorber of this.absorbers.values()) {
      if (nowMs >= absorber.untilMs) {
        this.absorbers.delete(absorber.id);
        continue;
      }
      if (inside(x, y, absorber)) return { kind: 'ABSORBED', absorberId: absorber.id };
    }

    const sorted = Array.from(this.entities.values()).sort((a, b) => {
      const aTarget = a.role === 'TARGET';
      const bTarget = b.role === 'TARGET';
      if (aTarget !== bTarget) return aTarget ? -1 : 1;
      return b.zIndex - a.zIndex;
    });
    for (const hitbox of sorted) {
      if (!inside(x, y, hitbox)) continue;
      return hitbox.role === 'TARGET'
        ? { kind: 'TARGET', entityId: hitbox.entityId }
        : { kind: 'AMBIENT', entityId: hitbox.entityId };
    }
    return { kind: 'MISS' };
  }
}

function inside(x: number, y: number, box: { x: number; y: number; width: number; height: number }): boolean {
  const halfWidth = box.width / 2;
  const halfHeight = box.height / 2;
  return x >= box.x - halfWidth && x <= box.x + halfWidth
    && y >= box.y - halfHeight && y <= box.y + halfHeight;
}
