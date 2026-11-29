import { useCallback, useEffect, useState } from 'react';
import { CalibrationModal } from './components/CalibrationModal';
import { Header } from './components/Header';
import { HomeHub } from './components/HomeHub';
import { VisionDock } from './components/VisionDock';
import { GestureCatch } from './games/GestureCatch';
import { GestureRunner } from './games/GestureRunner';
import { RockPaperScissors } from './games/RockPaperScissors';
import { SignLanguageChallenge } from './games/SignLanguageChallenge';
import type { CalibrationSettings, GameId, HighScores } from './types/vision';
import { soundEngine } from './utils/sound';
import {
  loadCalibration,
  loadHighScores,
  loadSoundEnabled,
  saveCalibration,
  saveHighScores,
  saveSoundEnabled,
} from './utils/storage';
import { useHandVision } from './vision/useHandVision';

export function App() {
  const [activeGame, setActiveGame] = useState<GameId>('home');
  const [calibration, setCalibration] = useState<CalibrationSettings>(() => loadCalibration());
  const [highScores, setHighScores] = useState<HighScores>(() => loadHighScores());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const [isCalibrationOpen, setIsCalibrationOpen] = useState(false);

  const {
    status,
    errorMessage,
    telemetry,
    telemetryRef,
    videoRef,
    overlayCanvasRef,
    startVision,
  } = useHandVision(calibration);

  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    void startVision();
  }, [startVision]);

  const handleCalibrationChange = useCallback((next: CalibrationSettings) => {
    setCalibration(next);
    saveCalibration(next);
  }, []);

  const handleRecenter = useCallback(() => {
    const t = telemetryRef.current;
    if (!t.isHandDetected) return;
    handleCalibrationChange({
      ...calibration,
      centerX: Number(t.palmCenter.x.toFixed(3)),
      centerY: Number(t.palmCenter.y.toFixed(3)),
    });
  }, [calibration, handleCalibrationChange, telemetryRef]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundEnabled(next);
      return next;
    });
  }, []);

  const updateRunnerHighScore = useCallback((score: number) => {
    setHighScores((prev) => {
      if (score <= prev.runner) return prev;
      const next = { ...prev, runner: score };
      saveHighScores(next);
      return next;
    });
  }, []);

  const updateCatchHighScore = useCallback((score: number) => {
    setHighScores((prev) => {
      if (score <= prev.catch) return prev;
      const next = { ...prev, catch: score };
      saveHighScores(next);
      return next;
    });
  }, []);

  const recordRpsWin = useCallback((streak: number) => {
    setHighScores((prev) => {
      const next = {
        ...prev,
        rpsWins: prev.rpsWins + 1,
        rpsBestStreak: Math.max(prev.rpsBestStreak, streak),
      };
      saveHighScores(next);
      return next;
    });
  }, []);

  const updateAslStats = useCallback((score: number, streak: number) => {
    setHighScores((prev) => {
      const next = {
        ...prev,
        aslBestScore: Math.max(prev.aslBestScore, score),
        aslBestStreak: Math.max(prev.aslBestStreak, streak),
      };
      saveHighScores(next);
      return next;
    });
  }, []);

  return (
    <div className="gp-app">
      <Header
        activeGame={activeGame}
        onSelectGame={setActiveGame}
        visionStatus={status}
        onRetryCamera={() => void startVision()}
        onOpenCalibration={() => setIsCalibrationOpen(true)}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        handDetected={telemetry.isHandDetected}
      />

      <main className="gp-main-layout">
        <div className="gp-stage-column">
          {activeGame === 'home' && (
            <HomeHub
              onSelectGame={setActiveGame}
              highScores={highScores}
              visionStatus={status}
              telemetry={telemetry}
              onRetryCamera={() => void startVision()}
              onOpenCalibration={() => setIsCalibrationOpen(true)}
            />
          )}

          {activeGame === 'runner' && (
            <GestureRunner
              telemetryRef={telemetryRef}
              telemetry={telemetry}
              calibration={calibration}
              highScore={highScores.runner}
              onUpdateHighScore={updateRunnerHighScore}
            />
          )}

          {activeGame === 'catch' && (
            <GestureCatch
              telemetryRef={telemetryRef}
              telemetry={telemetry}
              calibration={calibration}
              highScore={highScores.catch}
              onUpdateHighScore={updateCatchHighScore}
            />
          )}

          {activeGame === 'rps' && (
            <RockPaperScissors
              telemetryRef={telemetryRef}
              telemetry={telemetry}
              calibration={calibration}
              bestStreak={highScores.rpsBestStreak}
              totalWins={highScores.rpsWins}
              onRecordWin={recordRpsWin}
            />
          )}

          {activeGame === 'asl' && (
            <SignLanguageChallenge
              telemetryRef={telemetryRef}
              telemetry={telemetry}
              calibration={calibration}
              bestScore={highScores.aslBestScore}
              bestStreak={highScores.aslBestStreak}
              onUpdateStats={updateAslStats}
            />
          )}
        </div>

        <VisionDock
          videoRef={videoRef}
          overlayCanvasRef={overlayCanvasRef}
          status={status}
          errorMessage={errorMessage}
          telemetry={telemetry}
          calibration={calibration}
          onRetryCamera={() => void startVision()}
          onOpenCalibration={() => setIsCalibrationOpen(true)}
          onRecenter={handleRecenter}
        />
      </main>

      <CalibrationModal
        isOpen={isCalibrationOpen}
        onClose={() => setIsCalibrationOpen(false)}
        calibration={calibration}
        onChange={handleCalibrationChange}
        telemetry={telemetry}
      />
    </div>
  );
}

export default App;
