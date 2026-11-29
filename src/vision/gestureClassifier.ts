import type {
  AslDetection,
  AslLetter,
  DynamicMovement,
  GestureDetection,
  Landmark,
  StaticGesture,
} from '../types/vision';

export const ASL_LETTERS: AslLetter[] = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'K',
  'L',
  'O',
  'R',
  'U',
  'V',
  'W',
  'X',
  'Y',
];

export const ASL_DESCRIPTIONS: Record<AslLetter, string> = {
  A: 'Make a closed fist with your thumb resting upright along the side of your index finger.',
  B: 'Hold all four fingers straight up together and tuck your thumb across your palm.',
  C: 'Curve all four fingers and your thumb into a clear "C" arc shape.',
  D: 'Point your index finger straight up while touching your middle finger tip to your thumb.',
  E: 'Curl all four fingers down so fingertips rest above your tucked thumb.',
  F: 'Touch your thumb and index tips in an "OK" circle with middle, ring, and pinky straight up.',
  G: 'Point your index finger sideways (horizontally) with your thumb parallel above it.',
  H: 'Extend your index and middle fingers sideways together; curl ring and pinky.',
  I: 'Extend only your pinky finger straight up while curling the other fingers into a fist.',
  K: 'Raise index and middle fingers in a V and tuck your thumb up between their base knuckles.',
  L: 'Extend your index finger straight up and your thumb straight out to form an "L".',
  O: 'Curve all fingers and touch your fingertips to your thumb tip to form a round "O".',
  R: 'Extend index and middle fingers upward and cross or press their tips tightly together.',
  U: 'Extend index and middle fingers straight up pressed tightly together (parallel).',
  V: 'Extend index and middle fingers upward spread apart in a clear "V" shape.',
  W: 'Extend index, middle, and ring fingers spread out; keep pinky curled down.',
  X: 'Curl middle, ring, and pinky down and bend your index finger into a hook shape.',
  Y: 'Extend your thumb and pinky outward ("hang loose") with middle three fingers curled.',
};

export function dist2D(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function dist3D(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function angleDeg3D(a: Landmark, b: Landmark, c: Landmark): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v1z = a.z - b.z;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const v2z = c.z - b.z;
  const mag1 = Math.hypot(v1x, v1y, v1z);
  const mag2 = Math.hypot(v2x, v2y, v2z);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 180;
  const dot = v1x * v2x + v1y * v2y + v1z * v2z;
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export interface HandFeatures {
  palmSize: number;
  palmCenter: { x: number; y: number };
  thumbExt: number;
  indexExt: number;
  middleExt: number;
  ringExt: number;
  pinkyExt: number;
  thumbToIndex: number;
  thumbToMiddle: number;
  thumbToRing: number;
  thumbToPinky: number;
  indexMiddleSpread: number;
  middleRingSpread: number;
  thumbTuckedInPalm: boolean;
  thumbOutwardDist: number;
  thumbUpward: boolean;
  indexPointingUp: boolean;
  indexHorizontal: boolean;
  middleHorizontal: boolean;
  indexHooked: boolean;
  indexMiddleCrossed: boolean;
}

function fingerExtensionScore(
  wrist: Landmark,
  mcp: Landmark,
  pip: Landmark,
  dip: Landmark,
  tip: Landmark,
  palmSize: number
): number {
  const pipAngle = angleDeg3D(mcp, pip, dip);
  const dipAngle = angleDeg3D(pip, dip, tip);
  const avgAngle = (pipAngle + dipAngle) * 0.5;
  const angleScore = clamp01((avgAngle - 90) / 75);

  const dTipWrist = dist3D(wrist, tip);
  const dPipWrist = dist3D(wrist, pip);
  const dMcpWrist = Math.max(0.02, dist3D(wrist, mcp));
  const wristStretch = clamp01(((dTipWrist / dMcpWrist) - 1.05) / 0.72);
  const tipPastPip = clamp01(((dTipWrist - dPipWrist) / palmSize + 0.08) / 0.48);

  return 0.42 * angleScore + 0.33 * wristStretch + 0.25 * tipPastPip;
}

export function extractHandFeatures(landmarks: Landmark[]): HandFeatures {
  const wrist = landmarks[0];
  const thumbCmc = landmarks[1];
  const thumbMcp = landmarks[2];
  const thumbIp = landmarks[3];
  const thumbTip = landmarks[4];

  const indexMcp = landmarks[5];
  const indexPip = landmarks[6];
  const indexDip = landmarks[7];
  const indexTip = landmarks[8];

  const middleMcp = landmarks[9];
  const middlePip = landmarks[10];
  const middleDip = landmarks[11];
  const middleTip = landmarks[12];

  const ringMcp = landmarks[13];
  const ringPip = landmarks[14];
  const ringDip = landmarks[15];
  const ringTip = landmarks[16];

  const pinkyMcp = landmarks[17];
  const pinkyPip = landmarks[18];
  const pinkyDip = landmarks[19];
  const pinkyTip = landmarks[20];

  const palmSize = Math.max(0.04, dist3D(wrist, middleMcp));

  const palmCenter = {
    x: (wrist.x + indexMcp.x + middleMcp.x + ringMcp.x + pinkyMcp.x) / 5,
    y: (wrist.y + indexMcp.y + middleMcp.y + ringMcp.y + pinkyMcp.y) / 5,
  };

  const thumbAngle = angleDeg3D(thumbCmc, thumbMcp, thumbIp);
  const thumbIpAngle = angleDeg3D(thumbMcp, thumbIp, thumbTip);
  const thumbOutwardDist = dist2D(thumbTip, pinkyMcp) / palmSize;
  const thumbMcpToPinky = dist2D(thumbMcp, pinkyMcp) / palmSize;
  const thumbExt = clamp01(
    0.45 * clamp01(((thumbAngle + thumbIpAngle) * 0.5 - 115) / 52) +
      0.55 * clamp01((thumbOutwardDist - thumbMcpToPinky + 0.12) / 0.62)
  );

  const indexExt = fingerExtensionScore(wrist, indexMcp, indexPip, indexDip, indexTip, palmSize);
  const middleExt = fingerExtensionScore(wrist, middleMcp, middlePip, middleDip, middleTip, palmSize);
  const ringExt = fingerExtensionScore(wrist, ringMcp, ringPip, ringDip, ringTip, palmSize);
  const pinkyExt = fingerExtensionScore(wrist, pinkyMcp, pinkyPip, pinkyDip, pinkyTip, palmSize);

  const thumbToIndex = dist2D(thumbTip, indexTip) / palmSize;
  const thumbToMiddle = dist2D(thumbTip, middleTip) / palmSize;
  const thumbToRing = dist2D(thumbTip, ringTip) / palmSize;
  const thumbToPinky = dist2D(thumbTip, pinkyTip) / palmSize;

  const indexMiddleSpread = dist2D(indexTip, middleTip) / palmSize;
  const middleRingSpread = dist2D(middleTip, ringTip) / palmSize;

  const distThumbToMiddleMcp = dist2D(thumbTip, middleMcp) / palmSize;
  const distThumbToRingMcp = dist2D(thumbTip, ringMcp) / palmSize;
  const thumbTuckedInPalm =
    Math.min(distThumbToMiddleMcp, distThumbToRingMcp) < 0.56 || thumbOutwardDist < 0.78;

  const thumbUpward = thumbTip.y < thumbMcp.y - 0.14 * palmSize && thumbTip.y < indexMcp.y + 0.04 * palmSize;

  const idxDx = indexTip.x - indexMcp.x;
  const idxDy = indexTip.y - indexMcp.y;
  const midDx = middleTip.x - middleMcp.x;
  const midDy = middleTip.y - middleMcp.y;

  const indexPointingUp = idxDy < -0.35 * palmSize && Math.abs(idxDy) > Math.abs(idxDx) * 0.95;
  const indexHorizontal = Math.abs(idxDx) > 0.45 * palmSize && Math.abs(idxDx) > Math.abs(idxDy) * 1.15;
  const middleHorizontal = Math.abs(midDx) > 0.45 * palmSize && Math.abs(midDx) > Math.abs(midDy) * 1.15;

  const idxPipAngle = angleDeg3D(indexMcp, indexPip, indexDip);
  const idxDipAngle = angleDeg3D(indexPip, indexDip, indexTip);
  const indexHooked =
    idxPipAngle < 150 &&
    idxPipAngle > 60 &&
    idxDipAngle < 155 &&
    dist2D(wrist, indexPip) > dist2D(wrist, indexMcp) * 1.08 &&
    indexTip.y > indexPip.y - 0.16 * palmSize;

  const mcpXDiff = indexMcp.x - middleMcp.x;
  const tipXDiff = indexTip.x - middleTip.x;
  const mcpGap = Math.abs(mcpXDiff);
  const indexMiddleCrossed =
    (mcpXDiff !== 0 && Math.sign(tipXDiff) !== Math.sign(mcpXDiff) && Math.abs(tipXDiff) > 0.008) ||
    indexMiddleSpread < Math.max(0.18, (mcpGap / palmSize) * 0.78);

  return {
    palmSize,
    palmCenter,
    thumbExt,
    indexExt,
    middleExt,
    ringExt,
    pinkyExt,
    thumbToIndex,
    thumbToMiddle,
    thumbToRing,
    thumbToPinky,
    indexMiddleSpread,
    middleRingSpread,
    thumbTuckedInPalm,
    thumbOutwardDist,
    thumbUpward,
    indexPointingUp,
    indexHorizontal,
    middleHorizontal,
    indexHooked,
    indexMiddleCrossed,
  };
}

export function classifyStaticGesture(landmarks: Landmark[]): GestureDetection {
  const f = extractHandFeatures(landmarks);
  const scores: Array<{ gesture: StaticGesture; score: number }> = [];

  const openFingersAvg = (f.indexExt + f.middleExt + f.ringExt + f.pinkyExt) / 4;
  const minOpenFinger = Math.min(f.indexExt, f.middleExt, f.ringExt, f.pinkyExt);
  const maxFingerExt = Math.max(f.indexExt, f.middleExt, f.ringExt, f.pinkyExt);
  const curledAvg = 1 - openFingersAvg;

  // 1. OPEN_PALM: smooth scoring tolerant of slight pinky/camera tilt
  const openPalmScore =
    openFingersAvg > 0.56 && minOpenFinger > 0.38
      ? clamp01(0.55 * openFingersAvg + 0.3 * minOpenFinger + 0.15 * Math.max(f.thumbExt, 0.4))
      : 0;
  scores.push({ gesture: 'OPEN_PALM', score: openPalmScore });

  // 2. CLOSED_FIST: smooth scoring for curled fingers (when not thumbs-up)
  const fistScore =
    openFingersAvg < 0.42 && maxFingerExt < 0.56 && !f.thumbUpward
      ? clamp01(0.7 * curledAvg + 0.3 * (1 - maxFingerExt))
      : 0;
  scores.push({ gesture: 'CLOSED_FIST', score: fistScore });

  // 3. PEACE_SCISSORS: index & middle clearly extended, ring & pinky curled
  const peaceIdxMid = (f.indexExt + f.middleExt) * 0.5;
  const peaceRingPinky = 1 - (f.ringExt + f.pinkyExt) * 0.5;
  const peaceScore =
    f.indexExt > 0.52 &&
    f.middleExt > 0.52 &&
    f.ringExt < 0.5 &&
    f.pinkyExt < 0.5 &&
    f.indexMiddleSpread > 0.18
      ? clamp01(
          0.42 * peaceIdxMid +
            0.38 * peaceRingPinky +
            0.2 * clamp01(f.indexMiddleSpread / 0.42)
        )
      : 0;
  scores.push({ gesture: 'PEACE_SCISSORS', score: peaceScore });

  // 4. POINT_UP: index extended, other 3 fingers curled
  const otherThreeCurled = 1 - (f.middleExt + f.ringExt + f.pinkyExt) / 3;
  const pointScore =
    f.indexExt > 0.58 && f.middleExt < 0.46 && f.ringExt < 0.46 && f.pinkyExt < 0.46
      ? clamp01(0.52 * f.indexExt + 0.48 * otherThreeCurled)
      : 0;
  scores.push({ gesture: 'POINT_UP', score: pointScore });

  // 5. THUMBS_UP: thumb clearly up & extended, 4 fingers curled
  const thumbsUpScore =
    f.thumbUpward && f.thumbExt > 0.46 && openFingersAvg < 0.42
      ? clamp01(0.55 * f.thumbExt + 0.45 * curledAvg)
      : 0;
  scores.push({ gesture: 'THUMBS_UP', score: thumbsUpScore });

  // 6. PINCH: thumb & index tips close, middle/ring open
  const pinchScore =
    f.thumbToIndex < 0.34 && f.middleExt > 0.45 && f.ringExt > 0.4
      ? clamp01(0.6 * (1 - f.thumbToIndex / 0.38) + 0.4 * Math.min(f.middleExt, f.ringExt))
      : 0;
  scores.push({ gesture: 'PINCH', score: pinchScore });

  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  if (!top || top.score < 0.42) {
    return { gesture: 'NONE', confidence: top ? Number(top.score.toFixed(3)) : 0 };
  }
  return { gesture: top.gesture, confidence: Number(top.score.toFixed(3)) };
}

export function classifyAslLetter(landmarks: Landmark[]): AslDetection {
  const f = extractHandFeatures(landmarks);
  const rawScores: Record<AslLetter, number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    E: 0,
    F: 0,
    G: 0,
    H: 0,
    I: 0,
    K: 0,
    L: 0,
    O: 0,
    R: 0,
    U: 0,
    V: 0,
    W: 0,
    X: 0,
    Y: 0,
  };

  const fourCurled =
    (1 - f.indexExt + (1 - f.middleExt) + (1 - f.ringExt) + (1 - f.pinkyExt)) / 4;
  const avgFour = (f.indexExt + f.middleExt + f.ringExt + f.pinkyExt) / 4;
  const maxFour = Math.max(f.indexExt, f.middleExt, f.ringExt, f.pinkyExt);
  const minFour = Math.min(f.indexExt, f.middleExt, f.ringExt, f.pinkyExt);

  // A: 4 fingers curled, thumb upright along side
  if (avgFour < 0.42 && maxFour < 0.54 && f.thumbExt > 0.36 && !f.thumbTuckedInPalm && f.thumbToIndex > 0.32) {
    rawScores.A = clamp01(0.55 * fourCurled + 0.45 * f.thumbExt);
  }

  // B: 4 fingers straight & together, thumb tucked across palm
  if (minFour > 0.52 && avgFour > 0.62 && f.thumbTuckedInPalm && f.indexMiddleSpread < 0.46) {
    rawScores.B = clamp01(0.58 * avgFour + 0.27 * (1 - f.indexMiddleSpread) + 0.15);
  }

  // C: curved arc
  if (
    avgFour > 0.25 &&
    avgFour < 0.8 &&
    f.thumbToIndex > 0.38 &&
    f.thumbToIndex < 1.2 &&
    f.thumbExt > 0.38 &&
    f.thumbToMiddle > 0.38
  ) {
    const midCurve = 1 - Math.abs(avgFour - 0.52) * 1.6;
    const arcFit = 1 - Math.abs(f.thumbToIndex - 0.72) * 1.1;
    rawScores.C = clamp01(0.55 * midCurve + 0.45 * arcFit);
  }

  // D: index straight up, others curled & thumb near middle tip
  if (
    f.indexExt > 0.6 &&
    f.middleExt < 0.5 &&
    f.ringExt < 0.48 &&
    f.pinkyExt < 0.48 &&
    f.thumbToMiddle < 0.62 &&
    f.indexPointingUp
  ) {
    rawScores.D = clamp01(0.5 * f.indexExt + 0.3 * (1 - f.ringExt) + 0.2 * (1 - f.thumbToMiddle / 0.7));
  }

  // E: all 4 fingers curled over tucked thumb
  if (avgFour < 0.38 && maxFour < 0.48 && f.thumbTuckedInPalm && f.thumbToIndex < 0.62) {
    rawScores.E = clamp01(0.6 * fourCurled + 0.4 * (1 - f.thumbToIndex / 0.7));
  }

  // F: thumb & index touching circle, middle/ring/pinky up
  if (f.thumbToIndex < 0.4 && f.middleExt > 0.52 && f.ringExt > 0.52 && f.pinkyExt > 0.48) {
    rawScores.F = clamp01(
      0.45 * (1 - f.thumbToIndex / 0.42) +
        0.55 * ((f.middleExt + f.ringExt + f.pinkyExt) / 3)
    );
  }

  // G: index pointing horizontally
  if (
    f.indexExt > 0.54 &&
    f.indexHorizontal &&
    f.middleExt < 0.46 &&
    f.ringExt < 0.46 &&
    f.pinkyExt < 0.46
  ) {
    rawScores.G = clamp01(0.6 * f.indexExt + 0.4 * (1 - Math.max(f.middleExt, f.ringExt)));
  }

  // H: index & middle pointing horizontally
  if (
    f.indexExt > 0.54 &&
    f.middleExt > 0.54 &&
    f.indexHorizontal &&
    f.middleHorizontal &&
    f.ringExt < 0.46 &&
    f.pinkyExt < 0.46
  ) {
    rawScores.H = clamp01(0.5 * Math.min(f.indexExt, f.middleExt) + 0.5 * (1 - f.ringExt));
  }

  // I: only pinky up
  if (
    f.pinkyExt > 0.56 &&
    f.indexExt < 0.44 &&
    f.middleExt < 0.44 &&
    f.ringExt < 0.44 &&
    f.thumbExt < 0.6
  ) {
    rawScores.I = clamp01(0.58 * f.pinkyExt + 0.42 * (1 - (f.indexExt + f.middleExt + f.ringExt) / 3));
  }

  const thumbBetweenIdxMid =
    dist2D(landmarks[4], landmarks[6]) / f.palmSize < 0.52 ||
    dist2D(landmarks[4], landmarks[10]) / f.palmSize < 0.55;

  // K: index & middle up in V, thumb up between them
  if (
    f.indexExt > 0.56 &&
    f.middleExt > 0.56 &&
    f.ringExt < 0.46 &&
    f.pinkyExt < 0.46 &&
    f.indexMiddleSpread > 0.2 &&
    f.thumbExt > 0.46 &&
    thumbBetweenIdxMid
  ) {
    rawScores.K = clamp01(0.45 * Math.min(f.indexExt, f.middleExt) + 0.35 * f.thumbExt + 0.2);
  }

  // L: index up + thumb out
  if (
    f.indexExt > 0.58 &&
    f.indexPointingUp &&
    f.thumbExt > 0.55 &&
    !f.thumbTuckedInPalm &&
    f.thumbToIndex > 0.65 &&
    f.middleExt < 0.46 &&
    f.ringExt < 0.46 &&
    f.pinkyExt < 0.46
  ) {
    rawScores.L = clamp01(
      0.45 * f.indexExt + 0.35 * f.thumbExt + 0.2 * (1 - Math.max(f.middleExt, f.ringExt))
    );
  }

  // O: fingertips gathered to thumb
  if (
    f.thumbToIndex < 0.42 &&
    f.thumbToMiddle < 0.52 &&
    f.middleExt < 0.65 &&
    f.ringExt < 0.65 &&
    f.pinkyExt < 0.65 &&
    avgFour > 0.14
  ) {
    rawScores.O = clamp01(
      0.5 * (1 - f.thumbToIndex / 0.45) + 0.5 * (1 - f.thumbToMiddle / 0.55)
    );
  }

  // R: index & middle up and crossed
  if (
    f.indexExt > 0.54 &&
    f.middleExt > 0.54 &&
    f.ringExt < 0.46 &&
    f.pinkyExt < 0.46 &&
    f.indexMiddleCrossed &&
    !f.indexHorizontal
  ) {
    rawScores.R = clamp01(0.55 * Math.min(f.indexExt, f.middleExt) + 0.45 * (1 - f.ringExt));
  }

  // U: index & middle straight up, together
  if (
    f.indexExt > 0.56 &&
    f.middleExt > 0.56 &&
    f.ringExt < 0.46 &&
    f.pinkyExt < 0.46 &&
    !f.indexHorizontal &&
    !f.indexMiddleCrossed &&
    f.indexMiddleSpread < 0.32
  ) {
    rawScores.U = clamp01(
      0.55 * Math.min(f.indexExt, f.middleExt) +
        0.25 * (1 - f.indexMiddleSpread / 0.36) +
        0.2 * (1 - f.ringExt)
    );
  }

  // V: index & middle up, spread apart
  if (
    f.indexExt > 0.56 &&
    f.middleExt > 0.56 &&
    f.ringExt < 0.46 &&
    f.pinkyExt < 0.46 &&
    !f.indexHorizontal &&
    f.indexMiddleSpread >= 0.28 &&
    !thumbBetweenIdxMid
  ) {
    rawScores.V = clamp01(
      0.5 * Math.min(f.indexExt, f.middleExt) +
        0.3 * clamp01(f.indexMiddleSpread / 0.52) +
        0.2 * (1 - f.ringExt)
    );
  }

  // W: index, middle, ring straight up; pinky curled
  if (f.indexExt > 0.54 && f.middleExt > 0.54 && f.ringExt > 0.5 && f.pinkyExt < 0.48) {
    rawScores.W = clamp01(
      0.65 * ((f.indexExt + f.middleExt + f.ringExt) / 3) + 0.35 * (1 - f.pinkyExt)
    );
  }

  // X: index hooked, others curled
  if (
    f.indexHooked &&
    f.indexExt < 0.76 &&
    f.indexExt > 0.16 &&
    f.middleExt < 0.44 &&
    f.ringExt < 0.44 &&
    f.pinkyExt < 0.44
  ) {
    rawScores.X = clamp01(0.65 + 0.35 * (1 - Math.max(f.middleExt, f.ringExt, f.pinkyExt)));
  }

  // Y: thumb & pinky out
  if (
    f.thumbExt > 0.52 &&
    f.pinkyExt > 0.54 &&
    !f.thumbTuckedInPalm &&
    f.indexExt < 0.46 &&
    f.middleExt < 0.46 &&
    f.ringExt < 0.46
  ) {
    rawScores.Y = clamp01(
      0.45 * f.thumbExt + 0.45 * f.pinkyExt + 0.1 * (1 - Math.max(f.indexExt, f.middleExt))
    );
  }

  const candidates = (Object.entries(rawScores) as Array<[AslLetter, number]>)
    .map(([letter, score]) => ({ letter, score: Number(score.toFixed(3)) }))
    .filter((c) => c.score > 0.32)
    .sort((a, b) => b.score - a.score);

  if (candidates.length === 0) {
    return { letter: null, confidence: 0, candidates: [] };
  }

  return {
    letter: candidates[0].letter,
    confidence: candidates[0].score,
    candidates: candidates.slice(0, 3),
  };
}

export class LandmarkSmoother {
  private prev: Landmark[] | null = null;

  public reset(): void {
    this.prev = null;
  }

  public smooth(landmarks: Landmark[], alpha: number): Landmark[] {
    const a = Math.max(0.1, Math.min(0.95, alpha));
    if (!this.prev || this.prev.length !== landmarks.length) {
      this.prev = landmarks.map((l) => ({ ...l }));
      return this.prev;
    }

    const next = landmarks.map((l, i) => {
      const p = this.prev![i];
      return {
        x: a * l.x + (1 - a) * p.x,
        y: a * l.y + (1 - a) * p.y,
        z: a * l.z + (1 - a) * p.z,
      };
    });
    this.prev = next;
    return next;
  }
}

export class GestureVoteSmoother {
  private window: Array<{ gesture: StaticGesture; confidence: number }> = [];
  private readonly maxWindow: number;

  constructor(maxWindow = 3) {
    this.maxWindow = maxWindow;
  }

  public reset(): void {
    this.window = [];
  }

  public push(detection: GestureDetection, minConfidence: number): GestureDetection {
    const normalized: GestureDetection =
      detection.confidence >= minConfidence
        ? detection
        : { gesture: 'NONE', confidence: detection.confidence };

    this.window.push(normalized);
    if (this.window.length > this.maxWindow) {
      this.window.shift();
    }

    const totals = new Map<StaticGesture, { weight: number; count: number }>();
    for (const item of this.window) {
      const current = totals.get(item.gesture) ?? { weight: 0, count: 0 };
      current.weight += item.gesture === 'NONE' ? 0.35 : item.confidence;
      current.count += 1;
      totals.set(item.gesture, current);
    }

    let bestGesture: StaticGesture = 'NONE';
    let bestWeight = -1;
    let bestAvg = 0;

    for (const [g, stats] of totals.entries()) {
      if (stats.weight > bestWeight) {
        bestWeight = stats.weight;
        bestGesture = g;
        bestAvg = stats.weight / stats.count;
      }
    }

    return {
      gesture: bestGesture,
      confidence: Number(clamp01(bestAvg).toFixed(3)),
    };
  }
}

export class DynamicMovementTracker {
  private history: Array<{ x: number; t: number }> = [];
  private lastSwipeAt = -Infinity;

  public reset(): void {
    this.history = [];
  }

  public update(
    palmX: number,
    nowMs: number,
    cooldownMs: number
  ): { movement: DynamicMovement; velocityX: number } {
    this.history.push({ x: palmX, t: nowMs });
    while (this.history.length > 0 && nowMs - this.history[0].t > 220) {
      this.history.shift();
    }

    if (this.history.length < 2) {
      return { movement: 'IDLE', velocityX: 0 };
    }

    const first = this.history[0];
    const last = this.history[this.history.length - 1];
    const dtSec = Math.max(0.016, (last.t - first.t) / 1000);
    const dx = last.x - first.x;
    const velocityX = dx / dtSec;

    if (nowMs - this.lastSwipeAt >= cooldownMs) {
      if (velocityX <= -0.85 && dx <= -0.08) {
        this.lastSwipeAt = nowMs;
        return { movement: 'SWIPE_LEFT', velocityX };
      }
      if (velocityX >= 0.85 && dx >= 0.08) {
        this.lastSwipeAt = nowMs;
        return { movement: 'SWIPE_RIGHT', velocityX };
      }
    }

    if (velocityX < -0.22) return { movement: 'MOVING_LEFT', velocityX };
    if (velocityX > 0.22) return { movement: 'MOVING_RIGHT', velocityX };
    return { movement: 'IDLE', velocityX };
  }
}

export class ActionCooldown {
  private lastFired = new Map<string, number>();

  public canTrigger(action: string, cooldownMs: number, nowMs = performance.now()): boolean {
    const prev = this.lastFired.get(action) ?? -Infinity;
    if (nowMs - prev >= cooldownMs) {
      this.lastFired.set(action, nowMs);
      return true;
    }
    return false;
  }

  public reset(action?: string): void {
    if (action) {
      this.lastFired.delete(action);
    } else {
      this.lastFired.clear();
    }
  }
}
