import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Bot, Cpu, Play, RotateCcw, Sparkles, Trophy, User } from 'lucide-react';
import { AutoPauseOverlay } from '../components/AutoPauseOverlay';
import type { CalibrationSettings, HandTelemetry, StaticGesture } from '../types/vision';
import { soundEngine } from '../utils/sound';

interface RockPaperScissorsProps {
  telemetryRef: RefObject<HandTelemetry>;
  telemetry: HandTelemetry;
  calibration: CalibrationSettings;
  bestStreak: number;
  totalWins: number;
  onRecordWin: (newStreak: number) => void;
}

type RpsMove = 'ROCK' | 'PAPER' | 'SCISSORS';
type RpsPhase = 'idle' | 'countdown' | 'autopause' | 'reveal';
type RoundOutcome = 'WIN' | 'LOSE' | 'DRAW';

interface RoundRecord {
  id: number;
  player: RpsMove;
  ai: RpsMove;
  outcome: RoundOutcome;
}

const MOVE_ICONS: Record<RpsMove, string> = {
  ROCK: '✊',
  PAPER: '✋',
  SCISSORS: '✌️',
};

const MOVE_LABELS: Record<RpsMove, string> = {
  ROCK: 'Rock (Closed Fist)',
  PAPER: 'Paper (Open Palm)',
  SCISSORS: 'Scissors (V-Sign)',
};

function gestureToMove(gesture: StaticGesture): RpsMove | null {
  if (gesture === 'CLOSED_FIST') return 'ROCK';
  if (gesture === 'OPEN_PALM') return 'PAPER';
  if (gesture === 'PEACE_SCISSORS') return 'SCISSORS';
  return null;
}

function decideOutcome(player: RpsMove, ai: RpsMove): RoundOutcome {
  if (player === ai) return 'DRAW';
  if (
    (player === 'ROCK' && ai === 'SCISSORS') ||
    (player === 'PAPER' && ai === 'ROCK') ||
    (player === 'SCISSORS' && ai === 'PAPER')
  ) {
    return 'WIN';
  }
  return 'LOSE';
}

export function RockPaperScissors({
  telemetryRef,
  telemetry,
  calibration,
  bestStreak,
  totalWins,
  onRecordWin,
}: RockPaperScissorsProps) {
  const [phase, setPhase] = useState<RpsPhase>('idle');
  const [countdownVal, setCountdownVal] = useState<number>(3);
  const [playerMove, setPlayerMove] = useState<RpsMove | null>(null);
  const [aiMove, setAiMove] = useState<RpsMove | null>(null);
  const [outcome, setOutcome] = useState<RoundOutcome | null>(null);
  const [scores, setScores] = useState({ player: 0, ai: 0, draws: 0, streak: 0 });
  const [history, setHistory] = useState<RoundRecord[]>([]);
  const [noMoveWarning, setNoMoveWarning] = useState(false);

  const phaseRef = useRef<RpsPhase>('idle');
  const countdownTimerRef = useRef<number | null>(null);
  const calibrationRef = useRef(calibration);
  const streakRef = useRef(0);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  const clearTimers = () => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  };

  const resolveRound = useCallback(() => {
    const t = telemetryRef.current;
    const cal = calibrationRef.current;

    const detected =
      t.isHandDetected && t.gestureConfidence >= cal.minConfidence * 0.85
        ? gestureToMove(t.staticGesture)
        : null;

    if (!detected) {
      setNoMoveWarning(true);
      phaseRef.current = 'idle';
      setPhase('idle');
      soundEngine.playLose();
      return;
    }

    setNoMoveWarning(false);
    const moves: RpsMove[] = ['ROCK', 'PAPER', 'SCISSORS'];
    const ai = moves[Math.floor(Math.random() * moves.length)];
    const res = decideOutcome(detected, ai);

    setPlayerMove(detected);
    setAiMove(ai);
    setOutcome(res);
    phaseRef.current = 'reveal';
    setPhase('reveal');

    if (res === 'WIN') {
      streakRef.current += 1;
      onRecordWin(streakRef.current);
      soundEngine.playWin();
    } else if (res === 'LOSE') {
      streakRef.current = 0;
      soundEngine.playLose();
    } else {
      soundEngine.playShoot();
    }

    setScores((prev) => ({
      player: prev.player + (res === 'WIN' ? 1 : 0),
      ai: prev.ai + (res === 'LOSE' ? 1 : 0),
      draws: prev.draws + (res === 'DRAW' ? 1 : 0),
      streak: streakRef.current,
    }));

    setHistory((prev) => [
      { id: Date.now(), player: detected, ai, outcome: res },
      ...prev.slice(0, 5),
    ]);
  }, [onRecordWin, telemetryRef]);

  const startRound = useCallback(() => {
    clearTimers();
    setNoMoveWarning(false);
    setPlayerMove(null);
    setAiMove(null);
    setOutcome(null);
    setCountdownVal(3);
    phaseRef.current = 'countdown';
    setPhase('countdown');
    soundEngine.playTick();

    let count = 3;
    countdownTimerRef.current = window.setInterval(() => {
      if (phaseRef.current !== 'countdown') return;

      count -= 1;
      if (count > 0) {
        setCountdownVal(count);
        soundEngine.playTick();
      } else {
        clearTimers();
        soundEngine.playShoot();
        resolveRound();
      }
    }, 850);
  }, [resolveRound]);

  // Auto-pause if hand disappears during countdown
  useEffect(() => {
    if (phase === 'countdown' && telemetry.shouldAutoPause) {
      setPhase('autopause');
    } else if (phase === 'autopause' && telemetry.isHandDetected) {
      setPhase('countdown');
    }
  }, [phase, telemetry.isHandDetected, telemetry.shouldAutoPause]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const resetMatch = () => {
    clearTimers();
    streakRef.current = 0;
    setScores({ player: 0, ai: 0, draws: 0, streak: 0 });
    setHistory([]);
    setPlayerMove(null);
    setAiMove(null);
    setOutcome(null);
    setNoMoveWarning(false);
    setPhase('idle');
  };

  const liveMove = telemetry.isHandDetected ? gestureToMove(telemetry.staticGesture) : null;

  return (
    <div className="gp-game-shell">
      <div className="gp-hud-bar">
        <div className="gp-hud-group">
          <div className="gp-hud-stat">
            <span>YOU</span>
            <strong className="gp-accent-cyan">{scores.player}</strong>
          </div>
          <div className="gp-hud-stat">
            <span>AI RIVAL</span>
            <strong className="gp-accent-rose">{scores.ai}</strong>
          </div>
          <div className="gp-hud-stat">
            <span>DRAWS</span>
            <strong>{scores.draws}</strong>
          </div>
          <div className="gp-hud-stat">
            <span>STREAK</span>
            <strong className="gp-accent-amber">{scores.streak}</strong>
          </div>
          <div className="gp-hud-stat">
            <Trophy size={14} className="gp-accent-emerald" />
            <span>BEST STREAK</span>
            <strong>{Math.max(bestStreak, scores.streak)} ({totalWins} W)</strong>
          </div>
        </div>

        <div className="gp-hud-actions">
          <button type="button" className="gp-btn-secondary gp-btn-sm" onClick={resetMatch}>
            <RotateCcw size={14} /> Reset Score
          </button>
        </div>
      </div>

      <div className="gp-rps-arena">
        <AutoPauseOverlay
          visible={phase === 'autopause'}
          handLostDurationMs={telemetry.handLostDurationMs}
          onManualResume={() => setPhase('countdown')}
        />

        <div className="gp-rps-fighters">
          <div className={`gp-fighter-card ${outcome === 'WIN' ? 'is-winner' : ''}`}>
            <div className="gp-fighter-label">
              <User size={15} />
              <span>Your Hand Gesture</span>
            </div>
            <div className={`gp-fighter-hand ${phase === 'countdown' ? 'is-bobbing' : ''}`}>
              {phase === 'reveal' && playerMove
                ? MOVE_ICONS[playerMove]
                : liveMove
                  ? MOVE_ICONS[liveMove]
                  : '🤚'}
            </div>
            <div className="gp-fighter-status">
              {phase === 'reveal' && playerMove
                ? MOVE_LABELS[playerMove]
                : liveMove
                  ? `Live: ${MOVE_LABELS[liveMove]}`
                  : 'Show Fist, Palm, or Scissors'}
            </div>
          </div>

          <div className="gp-rps-center">
            {phase === 'idle' && (
              <div className="gp-rps-prompt">
                {noMoveWarning && (
                  <p className="gp-warn-text">
                    No Rock / Paper / Scissors gesture locked at shoot! Hold your gesture steady.
                  </p>
                )}
                <button
                  type="button"
                  className="gp-btn-primary gp-btn-lg"
                  onClick={startRound}
                >
                  <Play size={18} /> Start Countdown
                </button>
              </div>
            )}

            {phase === 'countdown' && (
              <div className="gp-countdown-ring">
                <span className="gp-countdown-num">{countdownVal}</span>
                <small>PREPARE GESTURE</small>
              </div>
            )}

            {phase === 'reveal' && outcome && (
              <div className="gp-outcome-stack">
                <div className={`gp-outcome-badge outcome-${outcome.toLowerCase()}`}>
                  {outcome === 'WIN' ? 'YOU WIN!' : outcome === 'LOSE' ? 'AI WINS!' : 'DRAW!'}
                </div>
                <button type="button" className="gp-btn-primary" onClick={startRound}>
                  <Sparkles size={15} /> Play Next Round
                </button>
              </div>
            )}
          </div>

          <div className={`gp-fighter-card ${outcome === 'LOSE' ? 'is-winner' : ''}`}>
            <div className="gp-fighter-label">
              <Bot size={15} />
              <span>Neural AI Rival</span>
            </div>
            <div className={`gp-fighter-hand ${phase === 'countdown' ? 'is-bobbing' : ''}`}>
              {phase === 'reveal' && aiMove ? MOVE_ICONS[aiMove] : <Cpu size={48} className="gp-accent-violet" />}
            </div>
            <div className="gp-fighter-status">
              {phase === 'reveal' && aiMove
                ? MOVE_LABELS[aiMove]
                : phase === 'countdown'
                  ? 'Computing move...'
                  : 'Ready for duel'}
            </div>
          </div>
        </div>

        {history.length > 0 && (
          <div className="gp-rps-history">
            <span>Recent Rounds:</span>
            <div className="gp-history-pills">
              {history.map((r) => (
                <span key={r.id} className={`gp-hist-pill outcome-${r.outcome.toLowerCase()}`}>
                  {MOVE_ICONS[r.player]} vs {MOVE_ICONS[r.ai]} • {r.outcome}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="gp-controls-strip">
        <div className={`gp-ctrl-pill ${liveMove === 'ROCK' ? 'is-active' : ''}`}>
          <span>✊ Closed Fist → Rock</span>
        </div>
        <div className={`gp-ctrl-pill ${liveMove === 'PAPER' ? 'is-active' : ''}`}>
          <span>✋ Open Palm → Paper</span>
        </div>
        <div className={`gp-ctrl-pill ${liveMove === 'SCISSORS' ? 'is-active' : ''}`}>
          <span>✌️ Peace V-Sign → Scissors</span>
        </div>
      </div>
    </div>
  );
}
