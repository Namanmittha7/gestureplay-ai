import type { RefObject } from 'react';
import { Activity, AlertTriangle, Camera, Crosshair, Hand, RefreshCw, SlidersHorizontal } from 'lucide-react';
import type { CalibrationSettings, HandTelemetry, StaticGesture } from '../types/vision';
import type { VisionStatus } from '../vision/useHandVision';

interface VisionDockProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  status: VisionStatus;
  errorMessage: string | null;
  telemetry: HandTelemetry;
  calibration: CalibrationSettings;
  onRetryCamera: () => void;
  onOpenCalibration: () => void;
  onRecenter: () => void;
}

const GESTURE_LABELS: Record<StaticGesture, string> = {
  NONE: 'Neutral / Scanning',
  OPEN_PALM: 'Open Palm',
  CLOSED_FIST: 'Closed Fist',
  PEACE_SCISSORS: 'Scissors (V-Sign)',
  POINT_UP: 'Point Up',
  THUMBS_UP: 'Thumbs Up',
  PINCH: 'Pinch',
};

export function VisionDock({
  videoRef,
  overlayCanvasRef,
  status,
  errorMessage,
  telemetry,
  calibration,
  onRetryCamera,
  onOpenCalibration,
  onRecenter,
}: VisionDockProps) {
  const confidencePct = Math.round(telemetry.gestureConfidence * 100);
  const handPct = Math.round(telemetry.handScore * 100);

  return (
    <aside className="gp-vision-dock" aria-label="Live Hand Vision Telemetry">
      <div className="gp-dock-header">
        <div className="gp-dock-title">
          <Activity size={15} className="gp-accent-cyan" />
          <span>21-Landmark Vision Feed</span>
        </div>
        <div className="gp-dock-meta">
          <span className="gp-mono-tag">{telemetry.fps} FPS</span>
          <button
            type="button"
            className="gp-mini-btn"
            onClick={onRecenter}
            disabled={!telemetry.isHandDetected}
            title="Recenter Hand Position Now"
          >
            <Crosshair size={13} />
          </button>
          <button
            type="button"
            className="gp-mini-btn"
            onClick={onOpenCalibration}
            title="Calibrate Vision"
          >
            <SlidersHorizontal size={13} />
          </button>
        </div>
      </div>

      <div className="gp-video-stage">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`gp-video-el ${calibration.mirrorCamera ? 'is-mirrored' : ''}`}
        />
        <canvas
          ref={overlayCanvasRef}
          width={480}
          height={360}
          className="gp-overlay-canvas"
        />

        {status === 'initializing' && (
          <div className="gp-video-state">
            <RefreshCw size={26} className="gp-spin" />
            <p>Loading MediaPipe Hand Landmarker...</p>
          </div>
        )}

        {(status === 'camera-denied' || status === 'no-camera' || status === 'error' || status === 'idle') && (
          <div className="gp-video-state is-error">
            {status === 'idle' ? <Camera size={26} /> : <AlertTriangle size={26} />}
            <p>{errorMessage ?? 'Webcam feed inactive. Click below to start hand tracking.'}</p>
            <button type="button" className="gp-btn-primary gp-btn-sm" onClick={onRetryCamera}>
              <Camera size={14} /> Start Camera
            </button>
          </div>
        )}

        {status === 'ready' && !telemetry.isHandDetected && (
          <div className="gp-no-hand-banner">
            <Hand size={14} />
            <span>Place either hand in frame</span>
          </div>
        )}
      </div>

      <div className="gp-telemetry-grid">
        <div className="gp-tele-card">
          <span className="gp-tele-label">Detected Gesture</span>
          <span className="gp-tele-value gp-accent-emerald">
            {telemetry.isHandDetected ? GESTURE_LABELS[telemetry.staticGesture] : 'No Hand'}
          </span>
          <div className="gp-conf-bar">
            <div
              className="gp-conf-fill"
              style={{ width: `${telemetry.isHandDetected ? confidencePct : 0}%` }}
            />
          </div>
          <span className="gp-tele-sub">
            Confidence: {telemetry.isHandDetected ? `${confidencePct}%` : '—'}
          </span>
        </div>

        <div className="gp-tele-card">
          <span className="gp-tele-label">Hand & Motion</span>
          <span className="gp-tele-value">
            {telemetry.isHandDetected ? `${telemetry.handedness} Hand` : 'Standby'}
          </span>
          <div className="gp-axis-bar" title="Calibrated X Position">
            <div className="gp-axis-center" />
            <div
              className="gp-axis-thumb"
              style={{ left: `${50 + telemetry.calibratedX * 45}%` }}
            />
          </div>
          <span className="gp-tele-sub">
            {telemetry.isHandDetected
              ? `${telemetry.dynamicMovement.replace('_', ' ')} (${handPct}%)`
              : `Lost ${telemetry.handLostDurationMs}ms`}
          </span>
        </div>
      </div>

      {telemetry.isHandDetected && telemetry.aslDetection.letter && (
        <div className="gp-asl-pill-bar">
          <span>ASL Sign Match:</span>
          <strong className="gp-mono-tag">
            {telemetry.aslDetection.letter} ({Math.round(telemetry.aslDetection.confidence * 100)}%)
          </strong>
        </div>
      )}
    </aside>
  );
}
