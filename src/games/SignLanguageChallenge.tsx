import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BookOpen, CheckCircle2, Eye, EyeOff, SkipForward, Sparkles, Trophy } from 'lucide-react';
import { AslSignGuide } from '../components/AslSignGuide';
import { AutoPauseOverlay } from '../components/AutoPauseOverlay';
import type { AslLetter, CalibrationSettings, HandTelemetry } from '../types/vision';
import { soundEngine } from '../utils/sound';
import { ASL_DESCRIPTIONS, ASL_LETTERS } from '../vision/gestureClassifier';

interface SignLanguageChallengeProps {
  telemetryRef: RefObject<HandTelemetry>;
  telemetry: HandTelemetry;
  calibration: CalibrationSettings;
  bestScore: number;
  bestStreak: number;
  onUpdateStats: (score: number, streak: number) => void;
}

const HOLD_DURATION_MS = 720;

function pickRandomLetter(exclude?: AslLetter): AslLetter {
  const pool = exclude ? ASL_LETTERS.filter((l) => l !== exclude) : ASL_LETTERS;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function SignLanguageChallenge({
  telemetryRef,
  telemetry,
  calibration,
  bestScore,
  bestStreak,
  onUpdateStats,
}: SignLanguageChallengeProps) {
  const [targetLetter, setTargetLetter] = useState<AslLetter>(() => pickRandomLetter());
  const [showGuide, setShowGuide] = useState(true);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [completedLetters, setCompletedLetters] = useState<AslLetter[]>([]);
  const [holdProgress, setHoldProgress] = useState(0);
  const [justSolved, setJustSolved] = useState<AslLetter | null>(null);

  const targetRef = useRef<AslLetter>(targetLetter);
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const calibrationRef = useRef(calibration);
  const holdStartRef = useRef<number | null>(null);
  const lockedRef = useRef(false);

  useEffect(() => {
    targetRef.current = targetLetter;
  }, [targetLetter]);

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  const advanceLetter = useCallback((skip = false) => {
    holdStartRef.current = null;
    setHoldProgress(0);
    if (skip) {
      streakRef.current = 0;
      setStreak(0);
    }
    setTargetLetter((prev) => pickRandomLetter(prev));
  }, []);

  useEffect(() => {
    let rafId = 0;

    const tick = (now: number) => {
      const t = telemetryRef.current;
      const cal = calibrationRef.current;
      const minThreshold = Math.max(0.45, cal.minConfidence - 0.08);

      if (lockedRef.current || t.shouldAutoPause || !t.isHandDetected) {
        if (!t.isHandDetected) {
          holdStartRef.current = null;
          setHoldProgress(0);
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      const detected = t.aslDetection.letter;
      const matchedTarget =
        detected === targetRef.current && t.aslDetection.confidence >= minThreshold;

      // Also check top 2 candidate score slightly more leniently if it matches target with strong score
      const candidateMatch = t.aslDetection.candidates.find(
        (c) => c.letter === targetRef.current && c.score >= Math.max(0.54, minThreshold)
      );

      if (matchedTarget || candidateMatch) {
        if (holdStartRef.current === null) {
          holdStartRef.current = now;
        }
        const elapsed = now - holdStartRef.current;
        const pct = Math.min(1, elapsed / HOLD_DURATION_MS);
        setHoldProgress(pct);

        if (pct >= 1) {
          lockedRef.current = true;
          const solved = targetRef.current;
          streakRef.current += 1;
          const pts = 100 + (streakRef.current - 1) * 20;
          scoreRef.current += pts;

          setScore(scoreRef.current);
          setStreak(streakRef.current);
          setJustSolved(solved);
          setCompletedLetters((prev) => (prev.includes(solved) ? prev : [...prev, solved]));
          soundEngine.playWin();
          onUpdateStats(scoreRef.current, streakRef.current);

          window.setTimeout(() => {
            lockedRef.current = false;
            setJustSolved(null);
            advanceLetter(false);
          }, 950);
        }
      } else {
        holdStartRef.current = null;
        setHoldProgress((prev) => (prev > 0 ? Math.max(0, prev - 0.08) : 0));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [advanceLetter, onUpdateStats, telemetryRef]);

  const detectedLetter = telemetry.isHandDetected ? telemetry.aslDetection.letter : null;
  const detectedConf = telemetry.isHandDetected
    ? Math.round(telemetry.aslDetection.confidence * 100)
    : 0;

  const isMatchedNow = detectedLetter === targetLetter;
  const ringDashOffset = useMemo(() => 283 * (1 - holdProgress), [holdProgress]);

  return (
    <div className="gp-game-shell">
      <div className="gp-hud-bar">
        <div className="gp-hud-group">
          <div className="gp-hud-stat">
            <span>SCORE</span>
            <strong className="gp-accent-amber">{score.toLocaleString()}</strong>
          </div>
          <div className="gp-hud-stat">
            <span>STREAK</span>
            <strong className="gp-accent-emerald">{streak}</strong>
          </div>
          <div className="gp-hud-stat">
            <span>MASTERED</span>
            <strong className="gp-accent-cyan">
              {completedLetters.length} / {ASL_LETTERS.length}
            </strong>
          </div>
          <div className="gp-hud-stat">
            <Trophy size={14} className="gp-accent-amber" />
            <span>BEST</span>
            <strong>
              {Math.max(bestScore, score).toLocaleString()} ({Math.max(bestStreak, streak)}⚡)
            </strong>
          </div>
        </div>

        <div className="gp-hud-actions">
          <button
            type="button"
            className="gp-btn-secondary gp-btn-sm"
            onClick={() => setShowGuide((v) => !v)}
          >
            {showGuide ? <EyeOff size={14} /> : <Eye size={14} />}
            <span>{showGuide ? 'Hide Guide' : 'Show Guide'}</span>
          </button>
          <button
            type="button"
            className="gp-btn-secondary gp-btn-sm"
            onClick={() => advanceLetter(true)}
          >
            <SkipForward size={14} /> Skip Letter
          </button>
        </div>
      </div>

      <div className="gp-asl-stage">
        <AutoPauseOverlay
          visible={telemetry.shouldAutoPause}
          handLostDurationMs={telemetry.handLostDurationMs}
        />

        <div className="gp-asl-grid">
          <div className={`gp-asl-target-card ${justSolved ? 'is-solved' : ''}`}>
            <span className="gp-card-badge">Perform This ASL Sign</span>

            <div className="gp-asl-ring-wrap">
              <svg viewBox="0 0 100 100" className="gp-progress-ring">
                <circle cx="50" cy="50" r="45" className="gp-ring-bg" />
                <circle
                  cx="50"
                  cy="50"
                  r="45"
                  className={`gp-ring-fg ${justSolved ? 'is-done' : ''}`}
                  strokeDasharray="283"
                  strokeDashoffset={justSolved ? 0 : ringDashOffset}
                />
              </svg>
              <div className="gp-asl-letter-hero">{targetLetter}</div>
            </div>

            {justSolved ? (
              <div className="gp-asl-solved-msg">
                <CheckCircle2 size={18} />
                <span>Sign Verified! +100 pts</span>
              </div>
            ) : (
              <p className="gp-asl-hold-hint">
                {isMatchedNow
                  ? `Hold steady... ${Math.round(holdProgress * 100)}%`
                  : 'Match the hand shape and hold steady for 0.7s'}
              </p>
            )}
          </div>

          <div className="gp-asl-side-col">
            {showGuide && (
              <div className="gp-asl-guide-card">
                <div className="gp-guide-header">
                  <BookOpen size={15} className="gp-accent-cyan" />
                  <span>Visual Sign Hint — "{targetLetter}"</span>
                </div>
                <div className="gp-guide-body">
                  <AslSignGuide letter={targetLetter} />
                  <p>{ASL_DESCRIPTIONS[targetLetter]}</p>
                </div>
              </div>
            )}

            <div className="gp-asl-live-card">
              <div className="gp-guide-header">
                <Sparkles size={15} className="gp-accent-emerald" />
                <span>Live AI Classifier Output</span>
              </div>

              <div className="gp-asl-detected-row">
                <div className={`gp-asl-detected-badge ${isMatchedNow ? 'is-match' : ''}`}>
                  {detectedLetter ?? '?'}
                </div>
                <div className="gp-asl-detected-meta">
                  <strong>
                    {telemetry.isHandDetected
                      ? detectedLetter
                        ? `Detected "${detectedLetter}" (${detectedConf}%)`
                        : 'Adjust hand posture...'
                      : 'No hand in view'}
                  </strong>
                  <div className="gp-candidates-row">
                    {telemetry.aslDetection.candidates.map((c) => (
                      <span
                        key={c.letter}
                        className={`gp-cand-chip ${c.letter === targetLetter ? 'is-target' : ''}`}
                      >
                        {c.letter}: {Math.round(c.score * 100)}%
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="gp-asl-alphabet-strip" aria-label="Supported ASL Alphabet">
          {ASL_LETTERS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => {
                holdStartRef.current = null;
                setHoldProgress(0);
                setTargetLetter(l);
              }}
              className={`gp-alpha-chip ${
                l === targetLetter
                  ? 'is-current'
                  : completedLetters.includes(l)
                    ? 'is-done'
                    : ''
              }`}
              title={`Practice letter ${l}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
