import type { CalibrationSettings, HighScores } from '../types/vision';

const CALIBRATION_KEY = 'gestureplay_calibration_v2';
const SCORES_KEY = 'gestureplay_highscores_v1';
const SOUND_KEY = 'gestureplay_sound_enabled_v1';

export const DEFAULT_CALIBRATION: CalibrationSettings = {
  centerX: 0.5,
  centerY: 0.5,
  horizontalSensitivity: 1.75,
  minConfidence: 0.5,
  smoothingAlpha: 0.45,
  actionCooldownMs: 280,
  mirrorCamera: true,
  autoPauseGraceMs: 550,
};

export const DEFAULT_HIGH_SCORES: HighScores = {
  runner: 0,
  catch: 0,
  rpsBestStreak: 0,
  rpsWins: 0,
  aslBestScore: 0,
  aslBestStreak: 0,
};

export function loadCalibration(): CalibrationSettings {
  try {
    const raw = localStorage.getItem(CALIBRATION_KEY);
    if (!raw) return { ...DEFAULT_CALIBRATION };
    const parsed = JSON.parse(raw) as Partial<CalibrationSettings>;
    return { ...DEFAULT_CALIBRATION, ...parsed };
  } catch {
    return { ...DEFAULT_CALIBRATION };
  }
}

export function saveCalibration(settings: CalibrationSettings): void {
  try {
    localStorage.setItem(CALIBRATION_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHighScores(): HighScores {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return { ...DEFAULT_HIGH_SCORES };
    const parsed = JSON.parse(raw) as Partial<HighScores>;
    return { ...DEFAULT_HIGH_SCORES, ...parsed };
  } catch {
    return { ...DEFAULT_HIGH_SCORES };
  }
}

export function saveHighScores(scores: HighScores): void {
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(scores));
  } catch {
    // Ignore storage errors
  }
}

export function loadSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}
