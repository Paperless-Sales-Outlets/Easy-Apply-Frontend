import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CART_DROP_LANDED_EVENT,
  computeDropArcKeyframes,
  prefersReducedMotion,
  triggerCartDropAnimation,
} from '../cartDropAnimation.js';

describe('cartDropAnimation helpers', () => {
  it('exports the landed event name', () => {
    assert.equal(CART_DROP_LANDED_EVENT, 'easyapply:cart-drop-landed');
  });

  it('computes a 4-frame parabolic drop arc from start to end', () => {
    const start = { x: 100, y: 200 };
    const end = { x: 500, y: 600 };
    const frames = computeDropArcKeyframes(start, end);

    assert.ok(Array.isArray(frames));
    assert.equal(frames.length, 4);
    assert.equal(frames[0].offset, 0);
    assert.equal(frames[0].transform, 'translate3d(0px, 0px, 0) scale(0.95)');
    assert.equal(frames[0].opacity, 1);

    assert.equal(frames[1].offset, 0.35);
    const midYMatch = frames[1].transform.match(/translate3d\([^,]+,\s*([^p]+)px,/);
    assert.ok(midYMatch);
    const midY = Number(midYMatch[1]);
    assert.ok(midY < Math.min(0, (end.y - start.y) * 0.25));

    assert.equal(frames[3].offset, 1);
    assert.equal(frames[3].transform, 'translate3d(400px, 400px, 0) scale(0.3)');
    assert.equal(frames[3].opacity, 0);
  });

  it('lifts mid-point above origin when moving upward', () => {
    const frames = computeDropArcKeyframes({ x: 200, y: 500 }, { x: 600, y: 100 });
    assert.ok(frames);
    const midYMatch = frames[1].transform.match(/translate3d\([^,]+,\s*([^p]+)px,/);
    assert.ok(midYMatch);
    const midY = Number(midYMatch[1]);
    assert.equal(midY, -138);
  });

  it('returns null for missing or non-finite coordinates', () => {
    assert.equal(computeDropArcKeyframes(null, { x: 10, y: 10 }), null);
    assert.equal(computeDropArcKeyframes({ x: 10, y: 10 }, undefined), null);
    assert.equal(computeDropArcKeyframes({ x: NaN, y: 10 }, { x: 20, y: 20 }), null);
    assert.equal(computeDropArcKeyframes({ x: 10, y: 10 }, { x: 20, y: Infinity }), null);
  });

  it('detects prefers-reduced-motion safely', () => {
    assert.equal(prefersReducedMotion(undefined), false);
    assert.equal(prefersReducedMotion({}), false);
    assert.equal(
      prefersReducedMotion({ matchMedia: () => ({ matches: false }) }),
      false
    );
    assert.equal(
      prefersReducedMotion({ matchMedia: () => ({ matches: true }) }),
      true
    );
  });

  it('safely no-ops triggerCartDropAnimation outside the browser', () => {
    assert.doesNotThrow(() => {
      triggerCartDropAnimation({ left: 0, top: 0, width: 100, height: 40 });
    });
  });
});
