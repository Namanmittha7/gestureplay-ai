import { Hand, Play } from 'lucide-react';

interface AutoPauseOverlayProps {
  visible: boolean;
  handLostDurationMs: number;
  onManualResume?: () => void;
}

export function AutoPauseOverlay({
  visible,
  handLostDurationMs,
  onManualResume,
}: AutoPauseOverlayProps) {
  if (!visible) return null;

  return (
    <div className="gp-autopause-overlay" role="status" aria-live="polite">
      <div className="gp-autopause-card">
        <div className="gp-autopause-icon">
          <Hand size={30} />
        </div>
        <h3>Auto-Paused — Hand Not Detected</h3>
        <p>
          Raise your left or right hand into the webcam view to automatically resume gameplay.
        </p>
        <span className="gp-mono-tag">Tracking lost for {(handLostDurationMs / 1000).toFixed(1)}s</span>
        {onManualResume && (
          <button type="button" className="gp-btn-secondary gp-btn-sm" onClick={onManualResume}>
            <Play size={14} /> Resume Manually
          </button>
        )}
      </div>
    </div>
  );
}
