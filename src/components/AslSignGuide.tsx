import type { AslLetter } from '../types/vision';

interface AslSignGuideProps {
  letter: AslLetter;
}

type FingerState = 'up' | 'curl' | 'curve' | 'side' | 'cross' | 'hook';

interface HandDiagramConfig {
  thumb: 'up' | 'out' | 'across' | 'touchIndex' | 'touchMiddle' | 'side';
  index: FingerState;
  middle: FingerState;
  ring: FingerState;
  pinky: FingerState;
}

const DIAGRAMS: Record<AslLetter, HandDiagramConfig> = {
  A: { thumb: 'side', index: 'curl', middle: 'curl', ring: 'curl', pinky: 'curl' },
  B: { thumb: 'across', index: 'up', middle: 'up', ring: 'up', pinky: 'up' },
  C: { thumb: 'out', index: 'curve', middle: 'curve', ring: 'curve', pinky: 'curve' },
  D: { thumb: 'touchMiddle', index: 'up', middle: 'curl', ring: 'curl', pinky: 'curl' },
  E: { thumb: 'across', index: 'hook', middle: 'hook', ring: 'hook', pinky: 'hook' },
  F: { thumb: 'touchIndex', index: 'curve', middle: 'up', ring: 'up', pinky: 'up' },
  G: { thumb: 'side', index: 'side', middle: 'curl', ring: 'curl', pinky: 'curl' },
  H: { thumb: 'across', index: 'side', middle: 'side', ring: 'curl', pinky: 'curl' },
  I: { thumb: 'across', index: 'curl', middle: 'curl', ring: 'curl', pinky: 'up' },
  K: { thumb: 'up', index: 'up', middle: 'up', ring: 'curl', pinky: 'curl' },
  L: { thumb: 'out', index: 'up', middle: 'curl', ring: 'curl', pinky: 'curl' },
  O: { thumb: 'touchIndex', index: 'curve', middle: 'curve', ring: 'curve', pinky: 'curve' },
  R: { thumb: 'across', index: 'cross', middle: 'cross', ring: 'curl', pinky: 'curl' },
  U: { thumb: 'across', index: 'up', middle: 'up', ring: 'curl', pinky: 'curl' },
  V: { thumb: 'across', index: 'up', middle: 'up', ring: 'curl', pinky: 'curl' },
  W: { thumb: 'across', index: 'up', middle: 'up', ring: 'up', pinky: 'curl' },
  X: { thumb: 'across', index: 'hook', middle: 'curl', ring: 'curl', pinky: 'curl' },
  Y: { thumb: 'out', index: 'curl', middle: 'curl', ring: 'curl', pinky: 'up' },
};

function FingerShape({
  baseX,
  state,
  spreadOffset = 0,
  isCross = false,
}: {
  baseX: number;
  state: FingerState;
  spreadOffset?: number;
  isCross?: boolean;
}) {
  if (state === 'up') {
    return (
      <path
        d={`M ${baseX} 74 L ${baseX + spreadOffset} 24`}
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />
    );
  }
  if (state === 'cross') {
    const targetX = isCross ? baseX + 10 : baseX - 10;
    return (
      <path
        d={`M ${baseX} 74 L ${targetX} 26`}
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />
    );
  }
  if (state === 'side') {
    return (
      <path
        d={`M ${baseX} 74 L ${baseX + 38} 68`}
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />
    );
  }
  if (state === 'curve') {
    return (
      <path
        d={`M ${baseX} 74 Q ${baseX + 4} 38 ${baseX + 18} 48`}
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />
    );
  }
  if (state === 'hook') {
    return (
      <path
        d={`M ${baseX} 74 L ${baseX} 44 Q ${baseX} 36 ${baseX + 12} 48`}
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />
    );
  }
  // curl
  return (
    <circle
      cx={baseX}
      cy={72}
      r={6.5}
      fill="currentColor"
      opacity={0.55}
    />
  );
}

export function AslSignGuide({ letter }: AslSignGuideProps) {
  const cfg = DIAGRAMS[letter];
  const isV = letter === 'V' || letter === 'K' || letter === 'W';

  return (
    <svg
      viewBox="0 0 140 135"
      className="gp-asl-svg"
      aria-label={`ASL sign diagram for letter ${letter}`}
    >
      {/* Palm */}
      <rect x="40" y="72" width="60" height="44" rx="16" fill="currentColor" opacity={0.22} stroke="currentColor" strokeWidth="2.5" />

      {/* Four fingers */}
      <FingerShape baseX={48} state={cfg.index} spreadOffset={isV ? -8 : 0} isCross={true} />
      <FingerShape baseX={63} state={cfg.middle} spreadOffset={isV ? 4 : 0} isCross={false} />
      <FingerShape baseX={78} state={cfg.ring} spreadOffset={isV ? 10 : 0} />
      <FingerShape baseX={93} state={cfg.pinky} spreadOffset={letter === 'Y' ? 8 : 0} />

      {/* Thumb */}
      {cfg.thumb === 'out' && (
        <path d="M 42 96 L 14 72" stroke="#38bdf8" strokeWidth="9" strokeLinecap="round" fill="none" />
      )}
      {cfg.thumb === 'side' && (
        <path d="M 42 94 L 34 62" stroke="#38bdf8" strokeWidth="9" strokeLinecap="round" fill="none" />
      )}
      {cfg.thumb === 'up' && (
        <path d="M 44 96 L 56 54" stroke="#38bdf8" strokeWidth="9" strokeLinecap="round" fill="none" />
      )}
      {cfg.thumb === 'across' && (
        <path d="M 42 96 Q 62 94 76 86" stroke="#38bdf8" strokeWidth="9" strokeLinecap="round" fill="none" />
      )}
      {cfg.thumb === 'touchIndex' && (
        <path d="M 42 96 Q 48 64 62 56" stroke="#38bdf8" strokeWidth="9" strokeLinecap="round" fill="none" />
      )}
      {cfg.thumb === 'touchMiddle' && (
        <path d="M 42 96 Q 56 80 65 72" stroke="#38bdf8" strokeWidth="9" strokeLinecap="round" fill="none" />
      )}
    </svg>
  );
}
