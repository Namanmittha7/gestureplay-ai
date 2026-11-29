import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type {
  CalibrationSettings,
  HandednessLabel,
  HandTelemetry,
  Landmark,
} from '../types/vision';
import {
  classifyAslLetter,
  classifyStaticGesture,
  DynamicMovementTracker,
  extractHandFeatures,
  GestureVoteSmoother,
  LandmarkSmoother,
} from './gestureClassifier';
import { drawHandOverlay } from './handRenderer';

export type VisionStatus = 'idle' | 'initializing' | 'ready' | 'camera-denied' | 'no-camera' | 'error';

const INITIAL_TELEMETRY: HandTelemetry = {
  isHandDetected: false,
  handLostDurationMs: 0,
  shouldAutoPause: false,
  handedness: 'Unknown',
  handScore: 0,
  landmarks: null,
  rawLandmarks: null,
  palmCenter: { x: 0.5, y: 0.5 },
  calibratedX: 0,
  calibratedY: 0,
  velocityX: 0,
  staticGesture: 'NONE',
  gestureConfidence: 0,
  dynamicMovement: 'IDLE',
  aslDetection: { letter: null, confidence: 0, candidates: [] },
  fps: 0,
};

const MODEL_LOCAL_PATH = '/mediapipe/hand_landmarker.task';
const MODEL_CDN_PATH =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const WASM_LOCAL_PATH = '/mediapipe/wasm';
const WASM_CDN_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';

async function assetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

// Singleton loader prevents React StrictMode double-mount from racing WASM ModuleFactory
let sharedLandmarkerPromise: Promise<HandLandmarker> | null = null;
let sharedLandmarkerInstance: HandLandmarker | null = null;

async function getSharedHandLandmarker(minConfidence: number): Promise<HandLandmarker> {
  if (sharedLandmarkerInstance) {
    return sharedLandmarkerInstance;
  }
  if (!sharedLandmarkerPromise) {
    sharedLandmarkerPromise = (async () => {
      const hasLocalWasm = await assetExists(`${WASM_LOCAL_PATH}/vision_wasm_internal.js`);
      const hasLocalModel = await assetExists(MODEL_LOCAL_PATH);

      const vision = await FilesetResolver.forVisionTasks(
        hasLocalWasm ? WASM_LOCAL_PATH : WASM_CDN_PATH
      );
      const modelPath = hasLocalModel ? MODEL_LOCAL_PATH : MODEL_CDN_PATH;

      const createWithDelegate = (delegate: 'GPU' | 'CPU') =>
        HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate,
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: Math.min(0.5, minConfidence),
          minHandPresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        });

      let instance: HandLandmarker;
      try {
        instance = await createWithDelegate('GPU');
      } catch {
        instance = await createWithDelegate('CPU');
      }
      sharedLandmarkerInstance = instance;
      return instance;
    })().catch((err) => {
      sharedLandmarkerPromise = null;
      throw err;
    });
  }
  return sharedLandmarkerPromise;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function useHandVision(calibration: CalibrationSettings) {
  const [status, setStatus] = useState<VisionStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<HandTelemetry>(INITIAL_TELEMETRY);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const telemetryRef = useRef<HandTelemetry>(INITIAL_TELEMETRY);
  const calibrationRef = useRef<CalibrationSettings>(calibration);

  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const runIdRef = useRef(0);
  const lastDetectTsRef = useRef(0);

  const landmarkSmootherRef = useRef(new LandmarkSmoother());
  const gestureSmootherRef = useRef(new GestureVoteSmoother(3));
  const movementTrackerRef = useRef(new DynamicMovementTracker());

  useEffect(() => {
    calibrationRef.current = calibration;
    if (sharedLandmarkerInstance) {
      try {
        sharedLandmarkerInstance.setOptions({
          minHandDetectionConfidence: clamp(calibration.minConfidence - 0.1, 0.3, 0.8),
          minHandPresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        });
      } catch {
        // Ignore transient option update issues
      }
    }
  }, [calibration]);

  const stopVision = useCallback(() => {
    runIdRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startVision = useCallback(async () => {
    stopVision();
    const myRunId = ++runIdRef.current;

    setStatus('initializing');
    setErrorMessage(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus('no-camera');
      setErrorMessage('Camera API is unavailable in this browser context (HTTPS or localhost required).');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      });

      if (myRunId !== runIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await new Promise<void>((resolve) => {
          if (video.readyState >= 2 && video.videoWidth > 0) {
            resolve();
            return;
          }
          const onLoaded = () => {
            video.removeEventListener('loadeddata', onLoaded);
            resolve();
          };
          video.addEventListener('loadeddata', onLoaded);
        });
        if (myRunId !== runIdRef.current) return;
        await video.play();
      }

      const landmarker = await getSharedHandLandmarker(calibrationRef.current.minConfidence);
      if (myRunId !== runIdRef.current) return;

      setStatus('ready');

      let lastVideoTime = -1;
      let lastHandSeenAt = performance.now();
      let fpsCounter = 0;
      let fpsWindowStart = performance.now();
      let currentFps = 0;
      let lastUiSyncAt = 0;

      const tick = (now: number) => {
        if (myRunId !== runIdRef.current) return;

        const v = videoRef.current;
        const cal = calibrationRef.current;

        if (!v || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        if (v.currentTime !== lastVideoTime) {
          lastVideoTime = v.currentTime;
          fpsCounter += 1;
          if (now - fpsWindowStart >= 1000) {
            currentFps = Math.round((fpsCounter * 1000) / (now - fpsWindowStart));
            fpsCounter = 0;
            fpsWindowStart = now;
          }

          let result;
          try {
            const ts = Math.max(lastDetectTsRef.current + 1, Math.round(performance.now()));
            lastDetectTsRef.current = ts;
            result = landmarker.detectForVideo(v, ts);
          } catch (detectErr) {
            console.warn('HandLandmarker detectForVideo transient error:', detectErr);
            rafRef.current = requestAnimationFrame(tick);
            return;
          }

          const hasHand = Boolean(result.landmarks && result.landmarks.length > 0);

          if (hasHand) {
            lastHandSeenAt = now;
            const rawLandmarks: Landmark[] = result.landmarks[0].map((p) => ({
              x: cal.mirrorCamera ? 1 - p.x : p.x,
              y: p.y,
              z: p.z,
            }));

            const smoothedLandmarks = landmarkSmootherRef.current.smooth(
              rawLandmarks,
              cal.smoothingAlpha
            );

            const rawCategory = result.handednesses?.[0]?.[0];
            const rawLabel = rawCategory?.categoryName ?? 'Unknown';
            let handedness: HandednessLabel = 'Unknown';
            if (rawLabel === 'Left' || rawLabel === 'Right') {
              handedness = cal.mirrorCamera
                ? rawLabel === 'Left'
                  ? 'Right'
                  : 'Left'
                : rawLabel;
            }
            const handScore = rawCategory?.score ?? 0.9;

            const features = extractHandFeatures(smoothedLandmarks);
            const rawStatic = classifyStaticGesture(smoothedLandmarks);
            const smoothedStatic = gestureSmootherRef.current.push(rawStatic, cal.minConfidence);
            const aslDetection = classifyAslLetter(smoothedLandmarks);
            const { movement, velocityX } = movementTrackerRef.current.update(
              features.palmCenter.x,
              now,
              cal.actionCooldownMs
            );

            const calibratedX = clamp(
              (features.palmCenter.x - cal.centerX) * cal.horizontalSensitivity * 2,
              -1,
              1
            );
            const calibratedY = clamp(
              (features.palmCenter.y - cal.centerY) * cal.horizontalSensitivity * 2,
              -1,
              1
            );

            const nextTelemetry: HandTelemetry = {
              isHandDetected: true,
              handLostDurationMs: 0,
              shouldAutoPause: false,
              handedness,
              handScore: Number(handScore.toFixed(3)),
              landmarks: smoothedLandmarks,
              rawLandmarks,
              palmCenter: features.palmCenter,
              calibratedX,
              calibratedY,
              velocityX,
              staticGesture: smoothedStatic.gesture,
              gestureConfidence: smoothedStatic.confidence,
              dynamicMovement: movement,
              aslDetection,
              fps: currentFps,
            };

            telemetryRef.current = nextTelemetry;

            const canvas = overlayCanvasRef.current;
            if (canvas) {
              const ctx = canvas.getContext('2d');
              if (ctx) {
                drawHandOverlay(
                  ctx,
                  canvas.width,
                  canvas.height,
                  smoothedLandmarks,
                  smoothedStatic.gesture,
                  handedness,
                  handScore,
                  { x: cal.centerX, y: cal.centerY }
                );
              }
            }
          } else {
            const lostMs = now - lastHandSeenAt;
            const shouldAutoPause = lostMs >= cal.autoPauseGraceMs;

            if (lostMs > 300) {
              landmarkSmootherRef.current.reset();
              gestureSmootherRef.current.reset();
              movementTrackerRef.current.reset();
            }

            const prev = telemetryRef.current;
            const nextTelemetry: HandTelemetry = {
              ...INITIAL_TELEMETRY,
              palmCenter: prev.palmCenter,
              calibratedX: prev.calibratedX,
              calibratedY: prev.calibratedY,
              isHandDetected: false,
              handLostDurationMs: Math.round(lostMs),
              shouldAutoPause,
              fps: currentFps,
            };
            telemetryRef.current = nextTelemetry;

            const canvas = overlayCanvasRef.current;
            if (canvas) {
              const ctx = canvas.getContext('2d');
              if (ctx) {
                drawHandOverlay(
                  ctx,
                  canvas.width,
                  canvas.height,
                  null,
                  'NONE',
                  'Unknown',
                  0,
                  { x: cal.centerX, y: cal.centerY }
                );
              }
            }
          }

          if (now - lastUiSyncAt >= 66) {
            lastUiSyncAt = now;
            setTelemetry(telemetryRef.current);
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      if (myRunId !== runIdRef.current) return;
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setStatus('camera-denied');
        setErrorMessage('Camera permission was denied. Allow webcam access in your browser to play.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setStatus('no-camera');
        setErrorMessage('No webcam device was found on this system.');
      } else {
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to initialize MediaPipe Hand Landmarker.'
        );
      }
    }
  }, [stopVision]);

  useEffect(() => {
    return () => {
      stopVision();
    };
  }, [stopVision]);

  return {
    status,
    errorMessage,
    telemetry,
    telemetryRef,
    videoRef,
    overlayCanvasRef,
    startVision,
    stopVision,
  };
}
