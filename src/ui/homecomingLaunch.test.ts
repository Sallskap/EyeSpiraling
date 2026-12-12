import { describe, expect, it } from 'vitest';
import { homecomingLaunchBlockReason } from './homecomingLaunch';

describe('Homecoming launch readiness', () => {
  it('blocks start until both the catalog and ritual field are ready', () => {
    expect(homecomingLaunchBlockReason(0, 640)).toMatch(/catalog/i);
    expect(homecomingLaunchBlockReason(12, 0)).toMatch(/field/i);
    expect(homecomingLaunchBlockReason(12, 640)).toBeNull();
  });
});
