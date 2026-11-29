import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Flame, Hand, Pause, Play, RotateCcw, ShieldAlert, Trophy, Zap } from 'lucide-react';
import { AutoPauseOverlay } from '../components/AutoPauseOverlay';
import type { CalibrationSettings, HandTelemetry, StaticGesture } from '../types/vision';
import { soundEngine } from '../utils/sound';
import { ActionCooldown } from '../vision/gestureClassifier';

interface GestureRunnerProps {
  telemetryRef: RefObject<HandTelemetry>;
  telemetry: HandTelemetry;
  calibration: CalibrationSettings;
  highScore: number;
  onUpdateHighScore: (score: number) => void;
}

type RunnerPhase = 'ready' | 'playing' | 'paused' | 'autopause' | 'gameover';
type LaneControlMode = 'position' | 'swipe';

interface Obstacle {
  id: number;
  lane: 0 | 1 | 2;
  z: number; // 1.0 = far horizon, 0.0 = player line
  kind: 'hurdle' | 'barrier';
}

interface Coin {
  id: number;
  lane: 0 | 1 | 2;
  z: number;
  elevated: boolean;
  collected: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export function GestureRunner({
  telemetryRef,
  telemetry,
  calibration,
  highScore,
  onUpdateHighScore,
}: GestureRunnerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [phase, setPhase] = useState<RunnerPhase>('ready');
  const [controlMode, setControlMode] = useState<LaneControlMode>('position');
  const [hud, setHud] = useState({
    score: 0,
    coins: 0,
    distance: 0,
    speedMult: 1,
    isBraking: false,
    lane: 1,
    isJumping: false,
  });

  const phaseRef = useRef<RunnerPhase>('ready');
  const controlModeRef = useRef<LaneControlMode>('position');
  const calibrationRef = useRef(calibration);
  const highScoreRef = useRef(highScore);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    controlModeRef.current = controlMode;
  }, [controlMode]);

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  useEffect(() => {
    highScoreRef.current = highScore;
  }, [highScore]);

  const gameStateRef = useRef({
    lane: 1 as 0 | 1 | 2,
    visualLane: 1,
    jumpY: 0,
    jumpVel: 0,
    isBraking: false,
    speed: 0.48, // z units per second
    score: 0,
    coins: 0,
    distance: 0,
    nextEntityId: 1,
    spawnTimer: 0.8,
    coinTimer: 0.4,
    obstacles: [] as Obstacle[],
    coinsList: [] as Coin[],
    particles: [] as Particle[],
    cooldown: new ActionCooldown(),
    lastGestureForStartHold: 0,
    screenShake: 0,
    trackScroll: 0,
  });

  const resetGame = useCallback(() => {
    const s = gameStateRef.current;
    s.lane = 1;
    s.visualLane = 1;
    s.jumpY = 0;
    s.jumpVel = 0;
    s.isBraking = false;
    s.speed = 0.48;
    s.score = 0;
    s.coins = 0;
    s.distance = 0;
    s.spawnTimer = 0.9;
    s.coinTimer = 0.35;
    s.obstacles = [];
    s.coinsList = [];
    s.particles = [];
    s.cooldown.reset();
    s.screenShake = 0;
    s.trackScroll = 0;
    setHud({
      score: 0,
      coins: 0,
      distance: 0,
      speedMult: 1,
      isBraking: false,
      lane: 1,
      isJumping: false,
    });
  }, []);

  const startGame = useCallback(() => {
    resetGame();
    phaseRef.current = 'playing';
    setPhase('playing');
    soundEngine.playShoot();
  }, [resetGame]);

  const spawnParticles = (x: number, y: number, color: string, count = 12) => {
    const s = gameStateRef.current;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 190;
      s.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 40,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color,
        size: 2.5 + Math.random() * 3.5,
      });
    }
  };

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const t = telemetryRef.current;
      const cal = calibrationRef.current;
      const s = gameStateRef.current;
      const currentPhase = phaseRef.current;

      // Auto-pause / auto-resume handling
      if (currentPhase === 'playing' && t.shouldAutoPause) {
        phaseRef.current = 'autopause';
        setPhase('autopause');
      } else if (currentPhase === 'autopause' && t.isHandDetected) {
        phaseRef.current = 'playing';
        setPhase('playing');
      }

      // Touchless start/restart with sustained Open Palm
      if (
        (currentPhase === 'ready' || currentPhase === 'gameover') &&
        t.isHandDetected &&
        t.staticGesture === 'OPEN_PALM' &&
        t.gestureConfidence >= cal.minConfidence
      ) {
        if (s.lastGestureForStartHold === 0) {
          s.lastGestureForStartHold = now;
        } else if (now - s.lastGestureForStartHold > 950) {
          s.lastGestureForStartHold = 0;
          startGame();
        }
      } else {
        s.lastGestureForStartHold = 0;
      }

      if (phaseRef.current === 'playing') {
        // 1. Lane switching
        if (t.isHandDetected) {
          if (controlModeRef.current === 'position') {
            let targetLane = s.lane;
            if (t.calibratedX < -0.32) targetLane = 0;
            else if (t.calibratedX > 0.32) targetLane = 2;
            else if (Math.abs(t.calibratedX) < 0.22) targetLane = 1;

            if (targetLane !== s.lane && s.cooldown.canTrigger('lane', Math.min(220, cal.actionCooldownMs), now)) {
              s.lane = targetLane;
              soundEngine.playLaneShift();
            }
          } else {
            if (t.dynamicMovement === 'SWIPE_LEFT' && s.lane > 0) {
              if (s.cooldown.canTrigger('lane', cal.actionCooldownMs, now)) {
                s.lane = (s.lane - 1) as 0 | 1 | 2;
                soundEngine.playLaneShift();
              }
            } else if (t.dynamicMovement === 'SWIPE_RIGHT' && s.lane < 2) {
              if (s.cooldown.canTrigger('lane', cal.actionCooldownMs, now)) {
                s.lane = (s.lane + 1) as 0 | 1 | 2;
                soundEngine.playLaneShift();
              }
            }
          }

          // 2. Closed Fist -> Stop / Brake
          const isFist =
            t.staticGesture === 'CLOSED_FIST' && t.gestureConfidence >= cal.minConfidence;
          s.isBraking = isFist;

          // 3. Open Palm -> Jump
          if (
            !isFist &&
            t.staticGesture === 'OPEN_PALM' &&
            t.gestureConfidence >= cal.minConfidence &&
            s.jumpY <= 0.01 &&
            s.cooldown.canTrigger('jump', cal.actionCooldownMs, now)
          ) {
            s.jumpVel = 4.6;
            soundEngine.playJump();
          }
        } else {
          s.isBraking = false;
        }

        // Smooth lane interpolation
        s.visualLane += (s.lane - s.visualLane) * Math.min(1, dt * 15);

        // Jump physics
        if (s.jumpY > 0 || s.jumpVel > 0) {
          s.jumpY += s.jumpVel * dt;
          s.jumpVel -= 13.5 * dt;
          if (s.jumpY <= 0) {
            s.jumpY = 0;
            s.jumpVel = 0;
          }
        }

        // Speed & distance progression
        const targetBaseSpeed = Math.min(1.25, 0.48 + s.distance * 0.0014);
        const effectiveSpeed = s.isBraking ? 0 : targetBaseSpeed;
        s.speed += (effectiveSpeed - s.speed) * Math.min(1, dt * (s.isBraking ? 14 : 6));

        s.trackScroll = (s.trackScroll + s.speed * dt * 2.5) % 1;
        s.distance += s.speed * dt * 28;
        s.score = Math.floor(s.distance + s.coins * 25);

        // Spawning obstacles & coins only while moving
        if (s.speed > 0.08) {
          s.spawnTimer -= dt * (s.speed / 0.5);
          if (s.spawnTimer <= 0) {
            const laneA = Math.floor(Math.random() * 3) as 0 | 1 | 2;
            const kind = Math.random() < 0.58 ? 'hurdle' : 'barrier';
            s.obstacles.push({
              id: s.nextEntityId++,
              lane: laneA,
              z: 1.05,
              kind,
            });

            // At higher speeds, occasionally spawn a second obstacle leaving at least 1 lane open
            if (s.distance > 120 && Math.random() < 0.35) {
              const otherLanes = ([0, 1, 2] as const).filter((l) => l !== laneA);
              const laneB = otherLanes[Math.floor(Math.random() * otherLanes.length)];
              s.obstacles.push({
                id: s.nextEntityId++,
                lane: laneB,
                z: 1.05,
                kind: 'hurdle',
              });
            }

            s.spawnTimer = Math.max(0.55, 1.32 - s.distance * 0.0009);
          }

          s.coinTimer -= dt * (s.speed / 0.5);
          if (s.coinTimer <= 0) {
            const coinLane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
            const elevated = Math.random() < 0.25;
            for (let k = 0; k < 3; k++) {
              s.coinsList.push({
                id: s.nextEntityId++,
                lane: coinLane,
                z: 1.05 + k * 0.09,
                elevated,
                collected: false,
              });
            }
            s.coinTimer = 1.15;
          }
        }

        // Advance obstacles & collision check
        const canvas = canvasRef.current;
        const cw = canvas?.width ?? 760;
        const ch = canvas?.height ?? 440;

        for (let i = s.obstacles.length - 1; i >= 0; i--) {
          const obs = s.obstacles[i];
          obs.z -= s.speed * dt;

          // Collision window around player plane z in [0.04, 0.14]
          if (obs.z <= 0.14 && obs.z >= 0.02 && Math.abs(s.visualLane - obs.lane) < 0.42) {
            const clearedByJump = obs.kind === 'hurdle' && s.jumpY > 0.36;
            if (!clearedByJump) {
              s.screenShake = 0.4;
              const px = cw * (0.5 + (s.visualLane - 1) * 0.2);
              spawnParticles(px, ch * 0.78, '#f43f5e', 26);
              soundEngine.playHit();
              if (s.score > highScoreRef.current) {
                onUpdateHighScore(s.score);
              }
              phaseRef.current = 'gameover';
              setPhase('gameover');
              break;
            }
          }

          if (obs.z < -0.1) {
            s.obstacles.splice(i, 1);
          }
        }

        // Advance coins
        for (let i = s.coinsList.length - 1; i >= 0; i--) {
          const c = s.coinsList[i];
          c.z -= s.speed * dt;
          if (!c.collected && c.z <= 0.16 && c.z >= 0.01 && Math.abs(s.visualLane - c.lane) < 0.48) {
            const heightOk = c.elevated ? s.jumpY > 0.18 : s.jumpY < 0.55;
            if (heightOk) {
              c.collected = true;
              s.coins += 1;
              s.score = Math.floor(s.distance + s.coins * 25);
              const px = cw * (0.5 + (c.lane - 1) * 0.2);
              spawnParticles(px, ch * (0.76 - s.jumpY * 0.2), '#facc15', 10);
              soundEngine.playCoin();
            }
          }
          if (c.collected || c.z < -0.1) {
            s.coinsList.splice(i, 1);
          }
        }
      }

      // Particles update
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        p.life -= dt;
        if (p.life <= 0) s.particles.splice(i, 1);
      }

      if (s.screenShake > 0) {
        s.screenShake = Math.max(0, s.screenShake - dt);
      }

      // Render 2.5D cyber highway
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderRunnerScene(ctx, canvas.width, canvas.height, s, t.staticGesture, now);
        }
      }

      if (now - lastHudSync >= 75) {
        lastHudSync = now;
        setHud({
          score: s.score,
          coins: s.coins,
          distance: Math.floor(s.distance),
          speedMult: Number((s.speed / 0.48).toFixed(1)),
          isBraking: s.isBraking,
          lane: s.lane,
          isJumping: s.jumpY > 0.05,
        });
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [onUpdateHighScore, startGame, telemetryRef]);

  return (
    <div className="gp-game-shell">
      <div className="gp-hud-bar">
        <div className="gp-hud-group">
          <div className="gp-hud-stat">
            <span>SCORE</span>
            <strong>{hud.score.toLocaleString()}</strong>
          </div>
          <div className="gp-hud-stat">
            <span>COINS</span>
            <strong className="gp-accent-amber">{hud.coins}</strong>
          </div>
          <div className="gp-hud-stat">
            <span>SPEED</span>
            <strong className="gp-accent-cyan">{hud.speedMult.toFixed(1)}x</strong>
          </div>
          <div className="gp-hud-stat">
            <Trophy size={14} className="gp-accent-emerald" />
            <span>BEST</span>
            <strong>{Math.max(highScore, hud.score).toLocaleString()}</strong>
          </div>
        </div>

        <div className="gp-hud-actions">
          <div className="gp-segmented" title="Lane Control Mode">
            <button
              type="button"
              className={controlMode === 'position' ? 'is-active' : ''}
              onClick={() => setControlMode('position')}
            >
              Zone Position
            </button>
            <button
              type="button"
              className={controlMode === 'swipe' ? 'is-active' : ''}
              onClick={() => setControlMode('swipe')}
            >
              Dynamic Swipe
            </button>
          </div>

          {phase === 'playing' ? (
            <button type="button" className="gp-btn-secondary gp-btn-sm" onClick={() => setPhase('paused')}>
              <Pause size={14} /> Pause
            </button>
          ) : phase === 'paused' ? (
            <button type="button" className="gp-btn-primary gp-btn-sm" onClick={() => setPhase('playing')}>
              <Play size={14} /> Resume
            </button>
          ) : null}

          <button type="button" className="gp-btn-secondary gp-btn-sm" onClick={startGame}>
            <RotateCcw size={14} /> Restart
          </button>
        </div>
      </div>

      <div className="gp-canvas-wrap">
        <canvas ref={canvasRef} width={760} height={440} className="gp-game-canvas" />

        {hud.isBraking && phase === 'playing' && (
          <div className="gp-status-float is-brake">
            <ShieldAlert size={15} />
            <span>CLOSED FIST — BRAKE ACTIVE</span>
          </div>
        )}

        <AutoPauseOverlay
          visible={phase === 'autopause'}
          handLostDurationMs={telemetry.handLostDurationMs}
          onManualResume={() => setPhase('playing')}
        />

        {phase === 'ready' && (
          <div className="gp-stage-overlay">
            <div className="gp-stage-card">
              <span className="gp-card-badge">Game 1 • Endless Runner</span>
              <h2>Gesture Runner</h2>
              <p>
                Move your hand left or right to switch lanes, open your palm to jump hurdles, and
                make a closed fist to brake!
              </p>
              <div className="gp-gesture-legend">
                <div><strong>Left / Right</strong><span>Switch Lanes</span></div>
                <div><strong>Open Palm</strong><span>Jump</span></div>
                <div><strong>Closed Fist</strong><span>Stop / Brake</span></div>
              </div>
              <button type="button" className="gp-btn-primary" onClick={startGame}>
                <Play size={16} /> Start Run (or Hold Open Palm)
              </button>
            </div>
          </div>
        )}

        {phase === 'paused' && (
          <div className="gp-stage-overlay">
            <div className="gp-stage-card">
              <h2>Run Paused</h2>
              <p>Raise your hand and press Resume when ready.</p>
              <button type="button" className="gp-btn-primary" onClick={() => setPhase('playing')}>
                <Play size={16} /> Resume Run
              </button>
            </div>
          </div>
        )}

        {phase === 'gameover' && (
          <div className="gp-stage-overlay">
            <div className="gp-stage-card">
              <span className="gp-card-badge is-danger">Collision Detected</span>
              <h2>Run Complete</h2>
              <div className="gp-final-metrics">
                <div><span>Final Score</span><strong>{hud.score.toLocaleString()}</strong></div>
                <div><span>Coins</span><strong>{hud.coins}</strong></div>
                <div><span>Best</span><strong>{Math.max(highScore, hud.score).toLocaleString()}</strong></div>
              </div>
              <button type="button" className="gp-btn-primary" onClick={startGame}>
                <RotateCcw size={16} /> Run Again (or Hold Open Palm)
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="gp-controls-strip">
        <div className={`gp-ctrl-pill ${telemetry.isHandDetected ? 'is-live' : ''}`}>
          <Hand size={14} />
          <span>Lane {hud.lane + 1} / 3</span>
        </div>
        <div className={`gp-ctrl-pill ${telemetry.staticGesture === 'OPEN_PALM' ? 'is-active' : ''}`}>
          <Zap size={14} />
          <span>Open Palm → Jump</span>
        </div>
        <div className={`gp-ctrl-pill ${telemetry.staticGesture === 'CLOSED_FIST' ? 'is-danger' : ''}`}>
          <Flame size={14} />
          <span>Closed Fist → Stop</span>
        </div>
      </div>
    </div>
  );
}

function renderRunnerScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: {
    visualLane: number;
    jumpY: number;
    isBraking: boolean;
    obstacles: Obstacle[];
    coinsList: Coin[];
    particles: Particle[];
    screenShake: number;
    trackScroll: number;
  },
  _gesture: StaticGesture,
  now: number
) {
  ctx.save();
  if (s.screenShake > 0) {
    const mag = s.screenShake * 18;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#050814');
  sky.addColorStop(0.45, '#0b1228');
  sky.addColorStop(1, '#070913');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const horizonY = h * 0.34;
  const roadTopW = w * 0.22;
  const roadBotW = w * 0.78;
  const cx = w * 0.5;

  // Horizon neon glow
  const glow = ctx.createRadialGradient(cx, horizonY, 10, cx, horizonY, w * 0.45);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, horizonY + 80);

  // Road trapezoid
  ctx.beginPath();
  ctx.moveTo(cx - roadTopW / 2, horizonY);
  ctx.lineTo(cx + roadTopW / 2, horizonY);
  ctx.lineTo(cx + roadBotW / 2, h);
  ctx.lineTo(cx - roadBotW / 2, h);
  ctx.closePath();
  const roadGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  roadGrad.addColorStop(0, '#0f172a');
  roadGrad.addColorStop(1, '#111c36');
  ctx.fillStyle = roadGrad;
  ctx.fill();

  // Road outer neon borders
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - roadTopW / 2, horizonY);
  ctx.lineTo(cx - roadBotW / 2, h);
  ctx.moveTo(cx + roadTopW / 2, horizonY);
  ctx.lineTo(cx + roadBotW / 2, h);
  ctx.stroke();

  // Lane dividers (3 lanes -> 2 internal dividers)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([16, 16]);
  ctx.lineDashOffset = -s.trackScroll * 64;
  for (const frac of [1 / 3, 2 / 3]) {
    const topX = cx - roadTopW / 2 + roadTopW * frac;
    const botX = cx - roadBotW / 2 + roadBotW * frac;
    ctx.beginPath();
    ctx.moveTo(topX, horizonY);
    ctx.lineTo(botX, h);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Horizontal perspective grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const t = ((i / 9 + s.trackScroll * 0.111) % 1);
    const p = t * t; // perspective foreshortening
    const y = horizonY + (h - horizonY) * p;
    const rw = roadTopW + (roadBotW - roadTopW) * p;
    ctx.beginPath();
    ctx.moveTo(cx - rw / 2, y);
    ctx.lineTo(cx + rw / 2, y);
    ctx.stroke();
  }

  const projectLane = (lane: number, z: number) => {
    const depth = Math.max(0, Math.min(1.15, 1 - z));
    const p = Math.pow(depth, 1.55);
    const y = horizonY + (h * 0.86 - horizonY) * p;
    const rw = roadTopW + (roadBotW - roadTopW) * ((y - horizonY) / (h - horizonY));
    const laneOffset = (lane - 1) * (rw / 3);
    const scale = 0.25 + 0.9 * p;
    return { x: cx + laneOffset, y, scale, rw };
  };

  // Draw obstacles sorted back-to-front
  const sortedObs = [...s.obstacles].sort((a, b) => b.z - a.z);
  for (const obs of sortedObs) {
    if (obs.z > 1.05 || obs.z < -0.05) continue;
    const { x, y, scale } = projectLane(obs.lane, obs.z);
    const bw = 64 * scale;
    const bh = (obs.kind === 'barrier' ? 76 : 36) * scale;

    ctx.save();
    ctx.fillStyle = obs.kind === 'barrier' ? '#e11d48' : '#f97316';
    ctx.shadowColor = obs.kind === 'barrier' ? '#f43f5e' : '#fb923c';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.roundRect(x - bw / 2, y - bh, bw, bh, 8 * scale);
    ctx.fill();

    // Hazard stripe
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x - bw * 0.36, y - bh * 0.72, bw * 0.72, 6 * scale);
    ctx.restore();
  }

  // Draw coins
  for (const coin of s.coinsList) {
    if (coin.collected || coin.z > 1.05 || coin.z < -0.05) continue;
    const { x, y, scale } = projectLane(coin.lane, coin.z);
    const cy = y - (coin.elevated ? 64 : 24) * scale;
    const r = 14 * scale;
    const spinW = Math.max(0.28, Math.abs(Math.cos(now * 0.006 + coin.id))) * r;

    ctx.save();
    ctx.fillStyle = '#facc15';
    ctx.shadowColor = '#eab308';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.ellipse(x, cy, spinW, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Draw Runner Avatar
  const playerProj = projectLane(s.visualLane, 0.08);
  const px = playerProj.x;
  const groundY = playerProj.y;
  const py = groundY - s.jumpY * 95;

  // Shadow on track
  const shadowScale = Math.max(0.45, 1 - s.jumpY * 0.45);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(px, groundY + 4, 28 * shadowScale, 9 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Player glowing pod/runner
  ctx.save();
  const bodyColor = s.isBraking ? '#f43f5e' : s.jumpY > 0.05 ? '#34d399' : '#38bdf8';
  ctx.shadowColor = bodyColor;
  ctx.shadowBlur = 20;
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.roundRect(px - 22, py - 56, 44, 52, 14);
  ctx.fill();

  // Visor
  ctx.fillStyle = '#070913';
  ctx.beginPath();
  ctx.roundRect(px - 14, py - 46, 28, 13, 6);
  ctx.fill();

  // Brake shield ring
  if (s.isBraking) {
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py - 30, 36, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Particles
  for (const p of s.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}
