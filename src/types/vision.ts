export interface Landmark {
  x: number;
  y: number;
  z: number;
}

export type HandednessLabel = 'Left' | 'Right' | 'Unknown';

export type StaticGesture =
  | 'NONE'
  | 'OPEN_PALM'
  | 'CLOSED_FIST'
  | 'PEACE_SCISSORS'
  | 'POINT_UP'
  | 'THUMBS_UP'
  | 'PINCH';

export type DynamicMovement = 'IDLE' | 'MOVING_LEFT' | 'MOVING_RIGHT' | 'SWIPE_LEFT' | 'SWIPE_RIGHT';

export type AslLetter =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'K'
  | 'L'
  | 'O'
  | 'R'
  | 'U'
  | 'V'
  | 'W'
  | 'X'
  | 'Y';

export interface GestureDetection {
  gesture: StaticGesture;
  confidence: number;
}

export interface AslDetection {
  letter: AslLetter | null;
  confidence: number;
  candidates: Array<{ letter: AslLetter; score: number }>;
}

export interface CalibrationSettings {
  centerX: number; // Normalized [0.2 .. 0.8], default 0.5
  centerY: number; // Normalized [0.2 .. 0.8], default 0.5
  horizontalSensitivity: number; // Multiplier [0.8 .. 3.0], default 1.65
  minConfidence: number; // [0.35 .. 0.9], default 0.62
  smoothingAlpha: number; // EMA factor [0.15 .. 0.85], default 0.42
  actionCooldownMs: number; // [150 .. 800], default 340
  mirrorCamera: boolean; // Default true
  autoPauseGraceMs: number; // Grace period before auto-pause [200 .. 1200], default 450
}

export interface HandTelemetry {
  isHandDetected: boolean;
  handLostDurationMs: number;
  shouldAutoPause: boolean;
  handedness: HandednessLabel;
  handScore: number; // MediaPipe handedness confidence [0..1]
  landmarks: Landmark[] | null; // Smoothed 21 landmarks (already mirrored if mirrorCamera=true)
  rawLandmarks: Landmark[] | null;
  palmCenter: { x: number; y: number }; // Smoothed palm center [0..1]
  calibratedX: number; // Mapped horizontal control [-1 .. +1]
  calibratedY: number; // Mapped vertical control [-1 .. +1]
  velocityX: number; // Normalized horizontal velocity
  staticGesture: StaticGesture;
  gestureConfidence: number;
  dynamicMovement: DynamicMovement;
  aslDetection: AslDetection;
  fps: number;
}

export type GameId = 'home' | 'runner' | 'catch' | 'rps' | 'asl';

export interface HighScores {
  runner: number;
  catch: number;
  rpsBestStreak: number;
  rpsWins: number;
  aslBestScore: number;
  aslBestStreak: number;
}
