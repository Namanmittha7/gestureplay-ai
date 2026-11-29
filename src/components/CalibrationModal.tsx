import { Crosshair, RotateCcw, X } from 'lucide-react';
import type { CalibrationSettings, HandTelemetry } from '../types/vision';
import { DEFAULT_CALIBRATION } from '../utils/storage';

interface CalibrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  calibration: CalibrationSettings;
  onChange: (next: CalibrationSettings) => void;
  telemetry: HandTelemetry;
}

export function CalibrationModal({
  isOpen,
  onClose,
  calibration,
  onChange,
  telemetry,
}: CalibrationModalProps) {
  if (!isOpen) return null;

  const handleCaptureCenter = () => {
    if (!telemetry.isHandDetected) return;
    onChange({
      ...calibration,
      centerX: Number(telemetry.palmCenter.x.toFixed(3)),
      centerY: Number(telemetry.palmCenter.y.toFixed(3)),
    });
  };

  const handleReset = () => {
    onChange({ ...DEFAULT_CALIBRATION });
  };

  return (
    <div className="gp-modal-backdrop" role="dialog" aria-modal="true" aria-label="Vision Calibration">
      <div className="gp-modal">
        <div className="gp-modal-header">
          <div>
            <h2>Hand Vision Calibration</h2>
            <p>Tune deadzone, smoothing, confidence thresholds, and action cooldowns.</p>
          </div>
          <button type="button" className="gp-mini-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="gp-modal-body">
          <div className="gp-cal-live-box">
            <div>
              <strong>Neutral Center Point</strong>
              <p>
                Hold your hand comfortably in front of your camera and click Capture Center.
                Current center: <code>({calibration.centerX.toFixed(2)}, {calibration.centerY.toFixed(2)})</code>
              </p>
            </div>
            <button
              type="button"
              className="gp-btn-primary gp-btn-sm"
              onClick={handleCaptureCenter}
              disabled={!telemetry.isHandDetected}
            >
              <Crosshair size={14} />
              {telemetry.isHandDetected ? 'Capture Center' : 'Show Hand First'}
            </button>
          </div>

          <div className="gp-cal-sliders">
            <label className="gp-slider-row">
              <div className="gp-slider-top">
                <span>Horizontal Sensitivity</span>
                <code>{calibration.horizontalSensitivity.toFixed(2)}x</code>
              </div>
              <input
                type="range"
                min={0.8}
                max={3.0}
                step={0.05}
                value={calibration.horizontalSensitivity}
                onChange={(e) =>
                  onChange({ ...calibration, horizontalSensitivity: Number(e.target.value) })
                }
              />
            </label>

            <label className="gp-slider-row">
              <div className="gp-slider-top">
                <span>Landmark Smoothing (EMA)</span>
                <code>{Math.round(calibration.smoothingAlpha * 100)}% responsiveness</code>
              </div>
              <input
                type="range"
                min={0.15}
                max={0.85}
                step={0.05}
                value={calibration.smoothingAlpha}
                onChange={(e) =>
                  onChange({ ...calibration, smoothingAlpha: Number(e.target.value) })
                }
              />
            </label>

            <label className="gp-slider-row">
              <div className="gp-slider-top">
                <span>Confidence Threshold</span>
                <code>{Math.round(calibration.minConfidence * 100)}%</code>
              </div>
              <input
                type="range"
                min={0.35}
                max={0.88}
                step={0.02}
                value={calibration.minConfidence}
                onChange={(e) =>
                  onChange({ ...calibration, minConfidence: Number(e.target.value) })
                }
              />
            </label>

            <label className="gp-slider-row">
              <div className="gp-slider-top">
                <span>Action Cooldown</span>
                <code>{calibration.actionCooldownMs} ms</code>
              </div>
              <input
                type="range"
                min={150}
                max={750}
                step={25}
                value={calibration.actionCooldownMs}
                onChange={(e) =>
                  onChange({ ...calibration, actionCooldownMs: Number(e.target.value) })
                }
              />
            </label>

            <label className="gp-slider-row">
              <div className="gp-slider-top">
                <span>Auto-Pause Grace Delay</span>
                <code>{calibration.autoPauseGraceMs} ms</code>
              </div>
              <input
                type="range"
                min={200}
                max={1200}
                step={50}
                value={calibration.autoPauseGraceMs}
                onChange={(e) =>
                  onChange({ ...calibration, autoPauseGraceMs: Number(e.target.value) })
                }
              />
            </label>

            <label className="gp-toggle-row">
              <span>Mirror Webcam Feed (Natural Selfie Controls)</span>
              <input
                type="checkbox"
                checked={calibration.mirrorCamera}
                onChange={(e) => onChange({ ...calibration, mirrorCamera: e.target.checked })}
              />
            </label>
          </div>
        </div>

        <div className="gp-modal-footer">
          <button type="button" className="gp-btn-secondary gp-btn-sm" onClick={handleReset}>
            <RotateCcw size={14} /> Reset Defaults
          </button>
          <button type="button" className="gp-btn-primary gp-btn-sm" onClick={onClose}>
            Save & Return
          </button>
        </div>
      </div>
    </div>
  );
}
