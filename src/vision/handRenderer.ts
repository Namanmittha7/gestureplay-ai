import type { HandednessLabel, Landmark, StaticGesture } from '../types/vision';

export const HAND_CONNECTIONS: Array<[number, number]> = [
  // Palm
  [0, 1],
  [0, 5],
  [0, 9],
  [0, 13],
  [0, 17],
  [5, 9],
  [9, 13],
  [13, 17],
  // Thumb
  [1, 2],
  [2, 3],
  [3, 4],
  // Index
  [5, 6],
  [6, 7],
  [7, 8],
  // Middle
  [9, 10],
  [10, 11],
  [11, 12],
  // Ring
  [13, 14],
  [14, 15],
  [15, 16],
  // Pinky
  [17, 18],
  [18, 19],
  [19, 20],
];

const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

const GESTURE_COLORS: Record<StaticGesture, string> = {
  NONE: '#38bdf8',
  OPEN_PALM: '#10b981',
  CLOSED_FIST: '#f43f5e',
  PEACE_SCISSORS: '#a855f7',
  POINT_UP: '#f59e0b',
  THUMBS_UP: '#22d3ee',
  PINCH: '#ec4899',
};

export function drawHandOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmarks: Landmark[] | null,
  gesture: StaticGesture,
  handedness: HandednessLabel,
  confidence: number,
  centerCalibration?: { x: number; y: number }
): void {
  ctx.clearRect(0, 0, width, height);

  // Subtle calibration crosshair
  if (centerCalibration) {
    const cx = centerCalibration.x * width;
    const cy = centerCalibration.y * height;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, height);
    ctx.moveTo(0, cy);
    ctx.lineTo(width, cy);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (!landmarks || landmarks.length < 21) return;

  const accent = GESTURE_COLORS[gesture] ?? '#38bdf8';

  // Compute bounding box
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const lm of landmarks) {
    if (lm.x < minX) minX = lm.x;
    if (lm.y < minY) minY = lm.y;
    if (lm.x > maxX) maxX = lm.x;
    if (lm.y > maxY) maxY = lm.y;
  }

  const pad = 12;
  const bx = Math.max(4, minX * width - pad);
  const by = Math.max(4, minY * height - pad);
  const bw = Math.min(width - bx - 4, (maxX - minX) * width + pad * 2);
  const bh = Math.min(height - by - 4, (maxY - minY) * height + pad * 2);

  // Corner brackets bounding frame
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  const cLen = 14;
  // Top-left
  ctx.beginPath();
  ctx.moveTo(bx, by + cLen);
  ctx.lineTo(bx, by);
  ctx.lineTo(bx + cLen, by);
  // Top-right
  ctx.moveTo(bx + bw - cLen, by);
  ctx.lineTo(bx + bw, by);
  ctx.lineTo(bx + bw, by + cLen);
  // Bottom-left
  ctx.moveTo(bx, by + bh - cLen);
  ctx.lineTo(bx, by + bh);
  ctx.lineTo(bx + cLen, by + bh);
  // Bottom-right
  ctx.moveTo(bx + bw - cLen, by + bh);
  ctx.lineTo(bx + bw, by + bh);
  ctx.lineTo(bx + bw, by + bh - cLen);
  ctx.stroke();
  ctx.restore();

  // Draw bone connections with soft glow
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 8;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.6;

  for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
    const start = landmarks[startIdx];
    const end = landmarks[endIdx];
    ctx.beginPath();
    ctx.moveTo(start.x * width, start.y * height);
    ctx.lineTo(end.x * width, end.y * height);
    ctx.stroke();
  }
  ctx.restore();

  // Draw all 21 landmarks
  for (let i = 0; i < landmarks.length; i++) {
    const lm = landmarks[i];
    const x = lm.x * width;
    const y = lm.y * height;
    const isTip = FINGERTIPS.has(i);
    const isWrist = i === 0;

    ctx.beginPath();
    ctx.arc(x, y, isTip ? 5.2 : isWrist ? 5.5 : 3.4, 0, Math.PI * 2);
    ctx.fillStyle = isTip ? '#ffffff' : isWrist ? accent : '#0f172a';
    ctx.fill();
    ctx.lineWidth = isTip ? 2 : 1.6;
    ctx.strokeStyle = accent;
    ctx.stroke();
  }

  // Handedness + confidence pill near wrist
  const label = `${handedness} • ${Math.round(confidence * 100)}%`;
  const pillX = Math.max(8, Math.min(width - 110, bx));
  const pillY = Math.max(20, by - 6);
  ctx.save();
  ctx.font = '600 11px "JetBrains Mono", monospace';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(7, 9, 19, 0.82)';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY - 15, tw + 14, 20, 6);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(label, pillX + 7, pillY - 1);
  ctx.restore();
}
