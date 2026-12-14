import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/GameConfig';
import { PinballWidget, pinballFlipperSegment } from './PinballWidget';
import { canPinballAdvance } from './pinballAvailability';

describe('PinballWidget', () => {
  it('scores bumper flips and awards each 1,000-point Soul milestone once', () => {
    const pinball = new PinballWidget();
    for (let hit = 0; hit < 10; hit += 1) expect(pinball.flip()).toBe(true);
    expect(pinball.score).toBe(10 * GAME_CONFIG.pinball.bumperPoints);
    expect(pinball.consumeSoulMilestones()).toBe(1);
    expect(pinball.consumeSoulMilestones()).toBe(0);
    pinball.addScore(GAME_CONFIG.pinball.pointsPerSoul);
    expect(pinball.consumeSoulMilestones()).toBe(1);
  });
  it('charges a Heart when drained, cools down for three seconds, and buffers 400 points at zero', () => {
    const pinball = new PinballWidget();
    pinball.addScore(50);
    expect(pinball.drainBall()).toBe(true);
    expect(pinball.consumeHeartLosses()).toBe(GAME_CONFIG.pinball.drainHeartPenalty);
    expect(pinball.flip()).toBe(false);
    pinball.tick(GAME_CONFIG.pinball.drainCooldownMs - 1);
    expect(pinball.isActive).toBe(false);
    pinball.tick(1);
    expect(pinball.isActive).toBe(true);
    pinball.score = 1;
    pinball.baseDrainRatePerSecond = 1_000;
    pinball.tick(1_000);
    expect(pinball.score).toBe(GAME_CONFIG.pinball.scoreBufferAfterHeartLoss);
    expect(pinball.consumeHeartLosses()).toBe(GAME_CONFIG.pinball.zeroScoreHeartLoss);
  });

  it('freezes ball movement, cooldowns, and passive drain when disabled', () => {
    const pinball = new PinballWidget(100);
    pinball.baseDrainRatePerSecond = 100;
    expect(pinball.drainBall()).toBe(true);
    const ball = { ...pinball.ball };
    const score = pinball.score;
    const cooldown = pinball.cooldownRemainingMs;

    pinball.setEnabled(false);
    pinball.pressFlipper('left');
    pinball.tick(5_000);

    expect(pinball.ball).toEqual(ball);
    expect(pinball.score).toBe(score);
    expect(pinball.cooldownRemainingMs).toBe(cooldown);
    expect(pinball.leftFlipper).toBe(false);
    expect(pinball.drainBall()).toBe(false);
    expect(pinball.flip()).toBe(false);
  });

  it('blocks advancement for pause, zero Hearts, and bad ending phases', () => {
    expect(canPinballAdvance(true, 3, 'ACTIVE', 'ROUND_ACTIVE')).toBe(false);
    expect(canPinballAdvance(false, 0, 'ACTIVE', 'ROUND_ACTIVE')).toBe(false);
    expect(canPinballAdvance(false, 0, 'BAD_END', 'TRUE_BAD_END')).toBe(false);
    expect(canPinballAdvance(false, 2, 'ACTIVE', 'ROUND_ACTIVE')).toBe(true);
  });

  it('shares squid flipper pivots and endpoints with the collision geometry', () => {
    const left = pinballFlipperSegment('left', true);
    const right = pinballFlipperSegment('right', true);
    expect(left[0]).toBeCloseTo(.49);
    expect(left[1]).toBeCloseTo(.8);
    expect(left[2]).toBeLessThan(left[0]);
    expect(left[3]).toBeLessThan(left[1]);
    expect(right[0]).toBeCloseTo(.51);
    expect(right[2]).toBeGreaterThan(right[0]);
    expect(right[3]).toBeLessThan(right[1]);
  });

  it('adds spin to the emoji ball when it strikes a bumper', () => {
    const pinball = new PinballWidget();
    pinball.ball = { x: .34, y: .337, vx: .1, vy: -.2, radius: .021, angle: 0, spin: 0 };
    pinball.tick(32);
    expect(pinball.ball.spin).not.toBe(0);
    expect(pinball.ball.angle).not.toBe(0);
  });
});
