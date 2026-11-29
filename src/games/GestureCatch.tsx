import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Heart, Pause, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { AutoPauseOverlay } from '../components/AutoPauseOverlay';
import type { CalibrationSettings, HandTelemetry } from '../types/vision';
import { soundEngine } from '../utils/sound';

interface GestureCatchProps {
  telemetryRef: RefObject<HandTelemetry>;
  telemetry: HandTelemetry;
  calibration: CalibrationSettings;
  highScore: number;
  onUpdateHighScore: (score: number) => void;
}

type CatchPhase = 'ready' | 'playing' | 'paused' | 'autopause' | 'gameover';

type ItemKind = 'star' | 'gem' | 'crown' | 'heart' | 'bomb' | 'spike';

interface FallingObject {
  id: number;
  x: number;
  y: number;
  vy: number;
  radius: number;
  kind: ItemKind;
  rot: number;
  rotSpeed: number;
}

interface CatchParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  text?: string;
}

export function GestureCatch({
  telemetryRef,
  telemetry,
  calibration,
  highScore,
  onUpdateHighScore,
}: GestureCatchProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<CatchPhase>('ready');
  const [hud, setHud] = useState({
    score: 0,
    lives: 3,
    level: 1,
    combo: 0,
  });

  const phaseRef = useRef<CatchPhase>('ready');
  const calibrationRef = useRef(calibration);
  const highScoreRef = useRef(highScore);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  useEffect(() => {
    highScoreRef.current = highScore;
  }, [highScore]);

  const stateRef = useRef({
    basketX: 380,
    basketWidth: 112,
    score: 0,
    lives: 3,
    level: 1,
    combo: 0,
    items: [] as FallingObject[],
    particles: [] as CatchParticle[],
    spawnTimer: 0.6,
    nextId: 1,
    shake: 0,
    holdStartMs: 0,
  });

  const resetGame = useCallback(() => {
    const s = stateRef.current;
    s.basketX = 380;
    s.basketWidth = 112;
    s.score = 0;
    s.lives = 3;
    s.level = 1;
    s.combo = 0;
    s.items = [];
    s.particles = [];
    s.spawnTimer = 0.55;
    s.shake = 0;
    setHud({ score: 0, lives: 3, level: 1, combo: 0 });
  }, []);

  const startGame = useCallback(() => {
    resetGame();
    phaseRef.current = 'playing';
    setPhase('playing');
    soundEngine.playShoot();
  }, [resetGame]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;

    const addBurst = (x: number, y: number, color: string, label?: string) => {
      const s = stateRef.current;
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 50 + Math.random() * 140;
        s.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 35,
          life: 0.55,
          color,
        });
      }
      if (label) {
        s.particles.push({
          x,
          y: y - 14,
          vx: 0,
          vy: -48,
          life: 0.85,
          color,
          text: label,
        });
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const t = telemetryRef.current;
      const cal = calibrationRef.current;
      const s = stateRef.current;
      const canvas = canvasRef.current;
      const w = canvas?.width ?? 760;
      const h = canvas?.height ?? 440;

      if (phaseRef.current === 'playing' && t.shouldAutoPause) {
        phaseRef.current = 'autopause';
        setPhase('autopause');
      } else if (phaseRef.current === 'autopause' && t.isHandDetected) {
        phaseRef.current = 'playing';
        setPhase('playing');
      }

      if (
        (phaseRef.current === 'ready' || phaseRef.current === 'gameover') &&
        t.isHandDetected &&
        t.staticGesture === 'OPEN_PALM' &&
        t.gestureConfidence >= cal.minConfidence
      ) {
        if (s.holdStartMs === 0) s.holdStartMs = now;
        else if (now - s.holdStartMs > 950) {
          s.holdStartMs = 0;
          startGame();
        }
      } else {
        s.holdStartMs = 0;
      }

      if (phaseRef.current === 'playing') {
        // Smooth horizontal basket tracking from calibratedX [-1..1]
        if (t.isHandDetected) {
          const halfB = s.basketWidth / 2 + 12;
          const targetX = halfB + ((t.calibratedX + 1) * 0.5) * (w - halfB * 2);
          s.basketX += (targetX - s.basketX) * Math.min(1, dt * 16);
        }

        // Level progression every 160 points
        const nextLevel = Math.min(12, 1 + Math.floor(s.score / 160));
        if (nextLevel > s.level) {
          s.level = nextLevel;
          s.basketWidth = Math.max(82, 114 - (s.level - 1) * 3);
          soundEngine.playLevelUp();
          addBurst(w / 2, h * 0.35, '#38bdf8', `LEVEL ${s.level}!`);
        }

        // Spawn falling objects
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const roll = Math.random();
          let kind: ItemKind = 'star';
          const hazardChance = Math.min(0.42, 0.2 + s.level * 0.022);
          if (roll < hazardChance * 0.55) kind = 'bomb';
          else if (roll < hazardChance) kind = 'spike';
          else if (roll > 0.96 && s.lives < 4) kind = 'heart';
          else if (roll > 0.86) kind = 'crown';
          else if (roll > 0.65) kind = 'gem';

          const baseSpeed = 145 + s.level * 26 + Math.random() * 55;
          s.items.push({
            id: s.nextId++,
            x: 34 + Math.random() * (w - 68),
            y: -24,
            vy: baseSpeed,
            radius: kind === 'crown' ? 18 : 16,
            kind,
            rot: 0,
            rotSpeed: (Math.random() - 0.5) * 3,
          });

          s.spawnTimer = Math.max(0.28, 0.92 - s.level * 0.055);
        }

        // Update items & collisions with basket
        const basketTop = h - 54;
        const basketBot = h - 22;
        const halfBasket = s.basketWidth / 2;

        for (let i = s.items.length - 1; i >= 0; i--) {
          const item = s.items[i];
          item.y += item.vy * dt;
          item.rot += item.rotSpeed * dt;

          const hitsY = item.y + item.radius >= basketTop && item.y - item.radius <= basketBot;
          const hitsX = Math.abs(item.x - s.basketX) <= halfBasket + item.radius * 0.65;

          if (hitsY && hitsX) {
            if (item.kind === 'bomb' || item.kind === 'spike') {
              s.lives -= 1;
              s.combo = 0;
              s.shake = 0.35;
              soundEngine.playHit();
              addBurst(item.x, basketTop, '#f43f5e', '-1 LIFE');
              if (s.lives <= 0) {
                if (s.score > highScoreRef.current) {
                  onUpdateHighScore(s.score);
                }
                phaseRef.current = 'gameover';
                setPhase('gameover');
              }
            } else if (item.kind === 'heart') {
              s.lives = Math.min(4, s.lives + 1);
              soundEngine.playLevelUp();
              addBurst(item.x, basketTop, '#fb7185', '+1 HEART');
            } else {
              s.combo += 1;
              const mult = 1 + Math.floor(s.combo / 5) * 0.5;
              const basePts = item.kind === 'crown' ? 40 : item.kind === 'gem' ? 25 : 15;
              const pts = Math.round(basePts * mult);
              s.score += pts;
              soundEngine.playCatch();
              addBurst(
                item.x,
                basketTop,
                item.kind === 'crown' ? '#facc15' : item.kind === 'gem' ? '#34d399' : '#38bdf8',
                `+${pts}`
              );
            }
            s.items.splice(i, 1);
            continue;
          }

          if (item.y - item.radius > h + 10) {
            // Missing a collectible resets combo
            if (item.kind !== 'bomb' && item.kind !== 'spike') {
              s.combo = 0;
            }
            s.items.splice(i, 1);
          }
        }
      }

      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (!p.text) p.vy += 260 * dt;
        p.life -= dt;
        if (p.life <= 0) s.particles.splice(i, 1);
      }

      if (s.shake > 0) s.shake = Math.max(0, s.shake - dt);

      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderCatchScene(ctx, w, h, s);
        }
      }

      if (now - lastHudSync >= 75) {
        lastHudSync = now;
        setHud({
          score: s.score,
          lives: s.lives,
          level: s.level,
          combo: s.combo,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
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
            <span>LEVEL</span>
            <strong className="gp-accent-cyan">{hud.level}</strong>
          </div>
          <div className="gp-hud-stat">
            <span>COMBO</span>
            <strong className="gp-accent-amber">{hud.combo}x</strong>
          </div>
          <div className="gp-hud-stat">
            <span>LIVES</span>
            <div className="gp-hearts">
              {Array.from({ length: 4 }).map((_, i) => (
                <Heart
                  key={i}
                  size={15}
                  className={i < hud.lives ? 'gp-heart-on' : 'gp-heart-off'}
                  fill={i < hud.lives ? 'currentColor' : 'none'}
                />
              ))}
            </div>
          </div>
          <div className="gp-hud-stat">
            <Trophy size={14} className="gp-accent-emerald" />
            <span>BEST</span>
            <strong>{Math.max(highScore, hud.score).toLocaleString()}</strong>
          </div>
        </div>

        <div className="gp-hud-actions">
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

        <AutoPauseOverlay
          visible={phase === 'autopause'}
          handLostDurationMs={telemetry.handLostDurationMs}
          onManualResume={() => setPhase('playing')}
        />

        {phase === 'ready' && (
          <div className="gp-stage-overlay">
            <div className="gp-stage-card">
              <span className="gp-card-badge">Game 2 • Reflex Catcher</span>
              <h2>Gesture Catch</h2>
              <p>
                Slide your hand left and right to steer the magnetic collector. Catch falling stars,
                gems, and crowns while dodging bombs and spikes!
              </p>
              <div className="gp-gesture-legend">
                <div><strong>Move Hand ↔</strong><span>Slide Basket</span></div>
                <div><strong>Stars / Gems / Crowns</strong><span>+15 to +40 pts</span></div>
                <div><strong>Bombs / Spikes</strong><span>-1 Life</span></div>
              </div>
              <button type="button" className="gp-btn-primary" onClick={startGame}>
                <Play size={16} /> Start Catching (or Hold Open Palm)
              </button>
            </div>
          </div>
        )}

        {phase === 'paused' && (
          <div className="gp-stage-overlay">
            <div className="gp-stage-card">
              <h2>Game Paused</h2>
              <button type="button" className="gp-btn-primary" onClick={() => setPhase('playing')}>
                <Play size={16} /> Resume
              </button>
            </div>
          </div>
        )}

        {phase === 'gameover' && (
          <div className="gp-stage-overlay">
            <div className="gp-stage-card">
              <span className="gp-card-badge is-danger">Out of Lives</span>
              <h2>Game Over</h2>
              <div className="gp-final-metrics">
                <div><span>Final Score</span><strong>{hud.score.toLocaleString()}</strong></div>
                <div><span>Level Reached</span><strong>{hud.level}</strong></div>
                <div><span>Best</span><strong>{Math.max(highScore, hud.score).toLocaleString()}</strong></div>
              </div>
              <button type="button" className="gp-btn-primary" onClick={startGame}>
                <RotateCcw size={16} /> Play Again (or Hold Open Palm)
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="gp-controls-strip">
        <div className={`gp-ctrl-pill ${telemetry.isHandDetected ? 'is-live' : ''}`}>
          <Sparkles size={14} />
          <span>Move Hand Left / Right → Steer Collector</span>
        </div>
        <div className="gp-ctrl-pill">
          <span>Every 160 pts → Next Level</span>
        </div>
      </div>
    </div>
  );
}

function renderCatchScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: {
    basketX: number;
    basketWidth: number;
    items: FallingObject[];
    particles: CatchParticle[];
    shake: number;
  }
) {
  ctx.save();
  if (s.shake > 0) {
    const mag = s.shake * 16;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#060a17');
  bg.addColorStop(1, '#0b152a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical guide grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 76; gx < w; gx += 76) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }

  // Draw falling items
  for (const item of s.items) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rot);

    if (item.kind === 'star') {
      ctx.fillStyle = '#38bdf8';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      drawStar(ctx, 0, 0, 5, item.radius, item.radius * 0.48);
    } else if (item.kind === 'gem') {
      ctx.fillStyle = '#34d399';
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(0, -item.radius);
      ctx.lineTo(item.radius * 0.85, 0);
      ctx.lineTo(0, item.radius);
      ctx.lineTo(-item.radius * 0.85, 0);
      ctx.closePath();
      ctx.fill();
    } else if (item.kind === 'crown') {
      ctx.fillStyle = '#facc15';
      ctx.shadowColor = '#eab308';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, item.radius * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
    } else if (item.kind === 'heart') {
      ctx.fillStyle = '#fb7185';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(-5, -3, 7, 0, Math.PI * 2);
      ctx.arc(5, -3, 7, 0, Math.PI * 2);
      ctx.moveTo(-11.5, -1);
      ctx.lineTo(0, 12);
      ctx.lineTo(11.5, -1);
      ctx.fill();
    } else if (item.kind === 'bomb') {
      ctx.fillStyle = '#ef4444';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 2, item.radius * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -item.radius * 0.7);
      ctx.lineTo(7, -item.radius * 1.2);
      ctx.stroke();
    } else {
      // spike hazard
      ctx.fillStyle = '#f97316';
      ctx.shadowColor = '#ea580c';
      ctx.shadowBlur = 12;
      drawStar(ctx, 0, 0, 8, item.radius, item.radius * 0.55);
    }
    ctx.restore();
  }

  // Draw magnetic energy basket
  const bx = s.basketX;
  const by = h - 42;
  const bw = s.basketWidth;

  ctx.save();
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 18;
  const basketGrad = ctx.createLinearGradient(bx - bw / 2, by, bx + bw / 2, by);
  basketGrad.addColorStop(0, '#0284c7');
  basketGrad.addColorStop(0.5, '#38bdf8');
  basketGrad.addColorStop(1, '#10b981');
  ctx.fillStyle = basketGrad;
  ctx.beginPath();
  ctx.roundRect(bx - bw / 2, by - 8, bw, 22, 11);
  ctx.fill();

  // Energy catch rim
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(bx - bw / 2 + 8, by - 10);
  ctx.lineTo(bx + bw / 2 - 8, by - 10);
  ctx.stroke();
  ctx.restore();

  // Particles & floating labels
  for (const p of s.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6));
    ctx.fillStyle = p.color;
    if (p.text) {
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.closePath();
  ctx.fill();
}
