import { describe, expect, it } from 'vitest';
import { bounce, heading, teleport } from './edges';
describe('the edge of the field', () => {
  it('bounces things back by as much as they overshot, however far', () => {
    expect([bounce(-10, 0, 100), bounce(110, 0, 100), bounce(50, 0, 100), bounce(250, 0, 100), bounce(0, 0, 100)]).toEqual([10, 90, 50, 50, 0]); expect(bounce(5, 30, 10)).toBe(20);
  });
  it('sends things out one side and in at the other', () => { expect([teleport(-10, 0, 100), teleport(110, 0, 100), teleport(50, 0, 100), teleport(100, 0, 100)]).toEqual([90, 10, 50, 100]); });
  it('always heads away from the wall', () => { expect([heading(-3, -1, 0, 10), heading(3, -1, 0, 10), heading(3, 11, 0, 10), heading(-3, 11, 0, 10), heading(-3, 5, 0, 10)]).toEqual([3, 3, -3, -3, -3]); });
});
