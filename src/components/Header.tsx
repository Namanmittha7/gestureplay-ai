import {
  Camera,
  CameraOff,
  Gamepad2,
  Hand,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameId } from '../types/vision';
import type { VisionStatus } from '../vision/useHandVision';

interface HeaderProps {
  activeGame: GameId;
  onSelectGame: (game: GameId) => void;
  visionStatus: VisionStatus;
  onRetryCamera: () => void;
  onOpenCalibration: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  handDetected: boolean;
}

const NAV_ITEMS: Array<{ id: GameId; label: string }> = [
  { id: 'home', label: 'Arcade Hub' },
  { id: 'runner', label: 'Gesture Runner' },
  { id: 'catch', label: 'Gesture Catch' },
  { id: 'rps', label: 'Rock Paper Scissors' },
  { id: 'asl', label: 'Sign Language' },
];

export function Header({
  activeGame,
  onSelectGame,
  visionStatus,
  onRetryCamera,
  onOpenCalibration,
  soundEnabled,
  onToggleSound,
  handDetected,
}: HeaderProps) {
  return (
    <header className="gp-header">
      <div className="gp-header-inner">
        <button
          type="button"
          className="gp-brand"
          onClick={() => onSelectGame('home')}
          aria-label="GesturePlay AI Home"
        >
          <span className="gp-brand-icon">
            <Hand size={20} />
          </span>
          <span className="gp-brand-text">
            <strong>GesturePlay</strong>
            <span className="gp-brand-badge">
              <Sparkles size={11} /> AI
            </span>
          </span>
        </button>

        <nav className="gp-nav" aria-label="Games">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`gp-nav-btn ${activeGame === item.id ? 'is-active' : ''}`}
              onClick={() => onSelectGame(item.id)}
            >
              {item.id === 'home' && <Gamepad2 size={14} />}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="gp-header-actions">
          {visionStatus === 'ready' ? (
            <div className={`gp-cam-pill ${handDetected ? 'is-tracking' : 'is-searching'}`}>
              <span className="gp-pulse-dot" />
              <Camera size={14} />
              <span>{handDetected ? 'Hand Locked' : 'Show Hand'}</span>
            </div>
          ) : (
            <button
              type="button"
              className="gp-cam-pill is-offline"
              onClick={onRetryCamera}
              title="Enable Camera"
            >
              <CameraOff size={14} />
              <span>{visionStatus === 'initializing' ? 'Starting CV...' : 'Enable Cam'}</span>
            </button>
          )}

          <button
            type="button"
            className="gp-icon-btn"
            onClick={onOpenCalibration}
            title="Vision Calibration & Sensitivity"
          >
            <SlidersHorizontal size={16} />
            <span className="gp-hide-sm">Calibrate</span>
          </button>

          <button
            type="button"
            className="gp-icon-btn"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute Audio' : 'Unmute Audio'}
            aria-label={soundEnabled ? 'Mute Audio' : 'Unmute Audio'}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        </div>
      </div>
    </header>
  );
}
