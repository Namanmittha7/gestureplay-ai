import { describe, expect, it } from 'vitest';
import type { Landmark } from '../types/vision';
import {
  ActionCooldown,
  classifyAslLetter,
  classifyStaticGesture,
  DynamicMovementTracker,
  GestureVoteSmoother,
  LandmarkSmoother,
} from './gestureClassifier';

/**
 * Helper to synthesize a realistic 21-landmark hand pose in normalized [0..1] image coordinates.
 * Origin (0,0) is top-left; wrist is near (0.5, 0.8).
 */
function buildSyntheticHand(options: {
  thumb?: 'out' | 'up' | 'across' | 'side' | 'touchIndex' | 'touchMiddle';
  index?: 'up' | 'curl' | 'side' | 'hook' | 'curve';
  middle?: 'up' | 'curl' | 'side' | 'curve';
  ring?: 'up' | 'curl' | 'curve';
  pinky?: 'up' | 'curl' | 'curve';
  spreadIndexMiddle?: number;
  crossIndexMiddle?: boolean;
  mirrorX?: boolean;
}): Landmark[] {
  const wrist: Landmark = { x: 0.5, y: 0.8, z: 0 };
  const lms: Landmark[] = new Array(21).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
  lms[0] = wrist;

  const setFinger = (
    baseIdx: number,
    mcpX: number,
    mcpY: number,
    state: 'up' | 'curl' | 'side' | 'hook' | 'curve',
    tipOffsetX = 0
  ) => {
    lms[baseIdx] = { x: mcpX, y: mcpY, z: 0 };
    if (state === 'up') {
      lms[baseIdx + 1] = { x: mcpX + tipOffsetX * 0.35, y: mcpY - 0.11, z: 0 };
      lms[baseIdx + 2] = { x: mcpX + tipOffsetX * 0.7, y: mcpY - 0.21, z: 0 };
      lms[baseIdx + 3] = { x: mcpX + tipOffsetX, y: mcpY - 0.3, z: 0 };
    } else if (state === 'side') {
      lms[baseIdx + 1] = { x: mcpX + 0.1, y: mcpY - 0.01, z: 0 };
      lms[baseIdx + 2] = { x: mcpX + 0.19, y: mcpY - 0.01, z: 0 };
      lms[baseIdx + 3] = { x: mcpX + 0.28, y: mcpY, z: 0 };
    } else if (state === 'hook') {
      lms[baseIdx + 1] = { x: mcpX, y: mcpY - 0.09, z: 0 };
      lms[baseIdx + 2] = { x: mcpX + 0.04, y: mcpY - 0.04, z: 0 };
      lms[baseIdx + 3] = { x: mcpX + 0.03, y: mcpY + 0.03, z: 0 };
    } else if (state === 'curve') {
      lms[baseIdx + 1] = { x: mcpX - 0.02, y: mcpY - 0.09, z: 0 };
      lms[baseIdx + 2] = { x: mcpX - 0.06, y: mcpY - 0.12, z: 0 };
      lms[baseIdx + 3] = { x: mcpX - 0.1, y: mcpY - 0.09, z: 0 };
    } else {
      // tightly curled into palm
      lms[baseIdx + 1] = { x: mcpX, y: mcpY - 0.04, z: 0 };
      lms[baseIdx + 2] = { x: mcpX, y: mcpY + 0.04, z: 0 };
      lms[baseIdx + 3] = { x: mcpX, y: mcpY + 0.08, z: 0 };
    }
  };

  const spread = options.spreadIndexMiddle ?? 0.03;
  const idxOffset = options.crossIndexMiddle ? 0.06 : -spread * 0.5;
  const midOffset = options.crossIndexMiddle ? -0.02 : spread * 0.5;

  setFinger(5, 0.43, 0.55, options.index ?? 'up', idxOffset);
  setFinger(9, 0.49, 0.53, options.middle ?? 'up', midOffset);
  setFinger(13, 0.55, 0.55, options.ring ?? 'up', 0.03);
  setFinger(17, 0.61, 0.58, options.pinky ?? 'up', 0.06);

  // Thumb (1..4)
  lms[1] = { x: 0.42, y: 0.72, z: 0 };
  lms[2] = { x: 0.37, y: 0.64, z: 0 };
  const thumbMode = options.thumb ?? 'out';
  if (thumbMode === 'out') {
    lms[3] = { x: 0.29, y: 0.59, z: 0 };
    lms[4] = { x: 0.22, y: 0.54, z: 0 };
  } else if (thumbMode === 'up') {
    lms[3] = { x: 0.35, y: 0.51, z: 0 };
    lms[4] = { x: 0.34, y: 0.4, z: 0 };
  } else if (thumbMode === 'side') {
    lms[3] = { x: 0.35, y: 0.56, z: 0 };
    lms[4] = { x: 0.34, y: 0.49, z: 0 };
  } else if (thumbMode === 'touchIndex') {
    lms[3] = { x: 0.36, y: 0.56, z: 0 };
    lms[4] = { x: lms[8].x, y: lms[8].y, z: 0 };
  } else if (thumbMode === 'touchMiddle') {
    lms[3] = { x: 0.43, y: 0.59, z: 0 };
    lms[4] = { x: lms[12].x, y: lms[12].y, z: 0 };
  } else {
    // across palm
    lms[3] = { x: 0.45, y: 0.6, z: 0 };
    lms[4] = { x: 0.52, y: 0.58, z: 0 };
  }

  if (options.mirrorX) {
    return lms.map((p) => ({ ...p, x: 1 - p.x }));
  }
  return lms;
}

describe('Gesture Classifier & Vision Pipeline', () => {
  it('detects OPEN_PALM for both right and mirrored left hands', () => {
    const rightOpen = buildSyntheticHand({
      thumb: 'out',
      index: 'up',
      middle: 'up',
      ring: 'up',
      pinky: 'up',
      spreadIndexMiddle: 0.08,
    });
    const leftOpen = buildSyntheticHand({
      thumb: 'out',
      index: 'up',
      middle: 'up',
      ring: 'up',
      pinky: 'up',
      spreadIndexMiddle: 0.08,
      mirrorX: true,
    });

    const resR = classifyStaticGesture(rightOpen);
    const resL = classifyStaticGesture(leftOpen);

    expect(resR.gesture).toBe('OPEN_PALM');
    expect(resR.confidence).toBeGreaterThan(0.6);
    expect(resL.gesture).toBe('OPEN_PALM');
    expect(resL.confidence).toBeGreaterThan(0.6);
  });

  it('detects CLOSED_FIST and PEACE_SCISSORS reliably', () => {
    const fist = buildSyntheticHand({
      thumb: 'across',
      index: 'curl',
      middle: 'curl',
      ring: 'curl',
      pinky: 'curl',
    });
    const scissors = buildSyntheticHand({
      thumb: 'across',
      index: 'up',
      middle: 'up',
      ring: 'curl',
      pinky: 'curl',
      spreadIndexMiddle: 0.14,
    });

    expect(classifyStaticGesture(fist).gesture).toBe('CLOSED_FIST');
    expect(classifyStaticGesture(scissors).gesture).toBe('PEACE_SCISSORS');
  });

  it('detects THUMBS_UP and POINT_UP', () => {
    const thumbsUp = buildSyntheticHand({
      thumb: 'up',
      index: 'curl',
      middle: 'curl',
      ring: 'curl',
      pinky: 'curl',
    });
    const pointUp = buildSyntheticHand({
      thumb: 'across',
      index: 'up',
      middle: 'curl',
      ring: 'curl',
      pinky: 'curl',
    });

    expect(classifyStaticGesture(thumbsUp).gesture).toBe('THUMBS_UP');
    expect(classifyStaticGesture(pointUp).gesture).toBe('POINT_UP');
  });

  it('recognizes key ASL alphabet signs (B, I, L, V, W, Y, F)', () => {
    const signB = buildSyntheticHand({
      thumb: 'across',
      index: 'up',
      middle: 'up',
      ring: 'up',
      pinky: 'up',
      spreadIndexMiddle: 0.01,
    });
    const signI = buildSyntheticHand({
      thumb: 'across',
      index: 'curl',
      middle: 'curl',
      ring: 'curl',
      pinky: 'up',
    });
    const signL = buildSyntheticHand({
      thumb: 'out',
      index: 'up',
      middle: 'curl',
      ring: 'curl',
      pinky: 'curl',
    });
    const signV = buildSyntheticHand({
      thumb: 'across',
      index: 'up',
      middle: 'up',
      ring: 'curl',
      pinky: 'curl',
      spreadIndexMiddle: 0.14,
    });
    const signW = buildSyntheticHand({
      thumb: 'across',
      index: 'up',
      middle: 'up',
      ring: 'up',
      pinky: 'curl',
      spreadIndexMiddle: 0.08,
    });
    const signY = buildSyntheticHand({
      thumb: 'out',
      index: 'curl',
      middle: 'curl',
      ring: 'curl',
      pinky: 'up',
    });
    const signF = buildSyntheticHand({
      thumb: 'touchIndex',
      index: 'curve',
      middle: 'up',
      ring: 'up',
      pinky: 'up',
    });

    expect(classifyAslLetter(signB).letter).toBe('B');
    expect(classifyAslLetter(signI).letter).toBe('I');
    expect(classifyAslLetter(signL).letter).toBe('L');
    expect(classifyAslLetter(signV).letter).toBe('V');
    expect(classifyAslLetter(signW).letter).toBe('W');
    expect(classifyAslLetter(signY).letter).toBe('Y');
    expect(classifyAslLetter(signF).letter).toBe('F');
  });

  it('smooths landmarks, votes gestures, detects swipes, and enforces cooldowns', () => {
    const smoother = new LandmarkSmoother();
    const p1 = Array.from({ length: 21 }, () => ({ x: 0.2, y: 0.5, z: 0 }));
    const p2 = Array.from({ length: 21 }, () => ({ x: 0.8, y: 0.5, z: 0 }));
    smoother.smooth(p1, 0.5);
    const smoothed = smoother.smooth(p2, 0.5);
    expect(smoothed[0].x).toBeCloseTo(0.5, 4);

    const voter = new GestureVoteSmoother(3);
    voter.push({ gesture: 'OPEN_PALM', confidence: 0.88 }, 0.6);
    voter.push({ gesture: 'OPEN_PALM', confidence: 0.85 }, 0.6);
    const voted = voter.push({ gesture: 'CLOSED_FIST', confidence: 0.62 }, 0.6);
    expect(voted.gesture).toBe('OPEN_PALM');

    const tracker = new DynamicMovementTracker();
    tracker.update(0.3, 100, 300);
    const swipeRight = tracker.update(0.52, 200, 300);
    expect(swipeRight.movement).toBe('SWIPE_RIGHT');

    const cd = new ActionCooldown();
    expect(cd.canTrigger('jump', 300, 1000)).toBe(true);
    expect(cd.canTrigger('jump', 300, 1150)).toBe(false);
    expect(cd.canTrigger('jump', 300, 1350)).toBe(true);
  });
});
