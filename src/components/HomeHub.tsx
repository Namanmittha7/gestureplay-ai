import { ArrowRight, Award, Camera, Hand, ShieldCheck, Sparkles, Trophy, Zap } from 'lucide-react';
import type { GameId, HandTelemetry, HighScores } from '../types/vision';
import type { VisionStatus } from '../vision/useHandVision';

interface HomeHubProps {
  onSelectGame: (game: GameId) => void;
  highScores: HighScores;
  visionStatus: VisionStatus;
  telemetry: HandTelemetry;
  onRetryCamera: () => void;
  onOpenCalibration: () => void;
}

const GAMES: Array<{
  id: Exclude<GameId, 'home'>;
  title: string;
  tagline: string;
  controls: string[];
  accent: string;
  badge: string;
}> = [
  {
    id: 'runner',
    title: 'Gesture Runner',
    tagline: 'Sprint across 3 neon lanes, dodge barriers, and collect cyber-coins using real hand motion.',
    controls: ['Move Left / Right → Switch Lanes', 'Open Palm → Jump', 'Closed Fist → Brake / Stop'],
    accent: 'cyan',
    badge: 'Endless Arcade',
  },
  {
    id: 'catch',
    title: 'Gesture Catch',
    tagline: 'Slide a magnetic energy basket to catch falling stars & gems while dodging hazard bombs.',
    controls: ['Slide Hand Left / Right → Move Basket', 'Smooth EMA Tracking', 'Levels + 3 Lives'],
    accent: 'emerald',
    badge: 'Reflex Catcher',
  },
  {
    id: 'rps',
    title: 'Rock Paper Scissors',
    tagline: 'Face off against an AI rival in real-time gesture duels with countdown & streak tracking.',
    controls: ['Closed Fist → Rock', 'Open Palm → Paper', 'Peace V-Sign → Scissors'],
    accent: 'violet',
    badge: 'AI Duel',
  },
  {
    id: 'asl',
    title: 'Sign Language Challenge',
    tagline: 'Master ASL alphabet signs with live 21-landmark geometric validation and hold-to-lock accuracy.',
    controls: ['18 ASL Letters', 'Hold Sign to Verify', 'Toggleable Visual Guide'],
    accent: 'amber',
    badge: 'Educational AI',
  },
];

export function HomeHub({
  onSelectGame,
  highScores,
  visionStatus,
  telemetry,
  onRetryCamera,
  onOpenCalibration,
}: HomeHubProps) {
  return (
    <div className="gp-home">
      <section className="gp-hero">
        <div className="gp-hero-content">
          <div className="gp-hero-eyebrow">
            <Sparkles size={14} />
            <span>Zero-Controller Computer Vision Gaming</span>
          </div>
          <h1>
            Play Every Game With <span className="gp-gradient-text">Real-Time Hand Gestures</span>
          </h1>
          <p>
            Powered by MediaPipe 21-point hand landmark tracking, gesture smoothing, adaptive
            calibration, and automatic hand-loss pause protection. Supports both left and right hands.
          </p>

          <div className="gp-hero-cta">
            <button
              type="button"
              className="gp-btn-primary"
              onClick={() => onSelectGame('runner')}
            >
              <span>Launch Gesture Runner</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="gp-btn-secondary"
              onClick={visionStatus === 'ready' ? onOpenCalibration : onRetryCamera}
            >
              <Camera size={16} />
              <span>{visionStatus === 'ready' ? 'Calibrate Hand Range' : 'Enable Webcam'}</span>
            </button>
          </div>

          <div className="gp-feature-strip">
            <div className="gp-feature-chip">
              <Zap size={14} /> 21 Landmarks @ Live FPS
            </div>
            <div className="gp-feature-chip">
              <Hand size={14} /> Left &amp; Right Hand Support
            </div>
            <div className="gp-feature-chip">
              <ShieldCheck size={14} /> Auto-Pause When Hand Leaves
            </div>
          </div>
        </div>

        <div className="gp-hero-stats">
          <div className="gp-stat-card">
            <Trophy size={18} className="gp-accent-cyan" />
            <div>
              <span>Runner Best</span>
              <strong>{highScores.runner.toLocaleString()}</strong>
            </div>
          </div>
          <div className="gp-stat-card">
            <Trophy size={18} className="gp-accent-emerald" />
            <div>
              <span>Catch Best</span>
              <strong>{highScores.catch.toLocaleString()}</strong>
            </div>
          </div>
          <div className="gp-stat-card">
            <Award size={18} className="gp-accent-violet" />
            <div>
              <span>RPS Best Streak</span>
              <strong>{highScores.rpsBestStreak} Wins</strong>
            </div>
          </div>
          <div className="gp-stat-card">
            <Award size={18} className="gp-accent-amber" />
            <div>
              <span>ASL Best Score</span>
              <strong>{highScores.aslBestScore.toLocaleString()}</strong>
            </div>
          </div>
          <div className="gp-status-banner">
            <span className={`gp-dot ${telemetry.isHandDetected ? 'is-on' : ''}`} />
            <span>
              {visionStatus !== 'ready'
                ? 'Waiting for webcam permission'
                : telemetry.isHandDetected
                  ? `${telemetry.handedness} hand active (${Math.round(telemetry.handScore * 100)}%)`
                  : 'Camera ready — show your hand to test tracking'}
            </span>
          </div>
        </div>
      </section>

      <section className="gp-games-grid" aria-label="Available Games">
        {GAMES.map((game) => (
          <article key={game.id} className={`gp-game-card accent-${game.accent}`}>
            <div className="gp-card-top">
              <span className="gp-card-badge">{game.badge}</span>
              <span className="gp-card-high">
                {game.id === 'runner' && `Best: ${highScores.runner}`}
                {game.id === 'catch' && `Best: ${highScores.catch}`}
                {game.id === 'rps' && `Wins: ${highScores.rpsWins}`}
                {game.id === 'asl' && `Best: ${highScores.aslBestScore}`}
              </span>
            </div>
            <h3>{game.title}</h3>
            <p>{game.tagline}</p>
            <ul className="gp-control-list">
              {game.controls.map((ctrl) => (
                <li key={ctrl}>{ctrl}</li>
              ))}
            </ul>
            <button
              type="button"
              className="gp-card-play"
              onClick={() => onSelectGame(game.id)}
            >
              <span>Play Now</span>
              <ArrowRight size={15} />
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}
