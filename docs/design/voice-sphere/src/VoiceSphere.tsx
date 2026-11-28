'use client';

/**
 * Apna Credit · VoiceSphere (liquid glass, final look)
 * Drop-in replacement for the CSS VoiceSphere. Same props: state + size.
 * WebGL with no dependencies; falls back to a static CSS sphere if WebGL is unavailable.
 *
 * <VoiceSphere state="listening" size={170} analyser={micAnalyser} />
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { VoiceSphereEngine, type VoiceSphereState } from '../lib/voice-sphere/engine';

export type { VoiceSphereState };

/** Default accessible names. The visible state word lives in the call bar, not here. */
const LABELS: Record<VoiceSphereState, string> = {
  idle: 'Apna Credit',
  listening: 'सुन रहा है…',
  speaking: 'बोल रहा है…',
  thinking: 'सोच रहा है…',
};

export interface VoiceSphereProps {
  state?: VoiceSphereState;
  /** Full component size in CSS px. The sphere is 74% of it; the rest is its glow. */
  size?: number;
  /** Mic analyser while listening, TTS analyser while speaking. Omit for the automatic level. */
  analyser?: AnalyserNode | null;
  /** Manual voice level 0..1. Overrides the analyser. null = automatic. */
  level?: number | null;
  /** Page colour directly behind the sphere. Tints the glass rim. */
  background?: string;
  /** Accessible name. Pass '' when a visible label next to it already says the state. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

export function VoiceSphere({
  state = 'idle',
  size = 150,
  analyser = null,
  level = null,
  background = '#EEE9FB',
  label,
  className,
  style,
}: VoiceSphereProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<VoiceSphereEngine | null>(null);
  const [fallback, setFallback] = useState(false);

  // Create once per mount. Prop changes below are pushed into the running engine.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new VoiceSphereEngine(canvas, { state, background });
    if (!engine.supported) {
      setFallback(true);
      return;
    }
    engine.setAnalyser(analyser);
    engine.setLevel(level);
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => engineRef.current?.setState(state), [state]);
  useEffect(() => engineRef.current?.setAnalyser(analyser), [analyser]);
  useEffect(() => engineRef.current?.setLevel(level), [level]);
  useEffect(() => engineRef.current?.setBackground(background), [background]);

  const name = label ?? LABELS[state];
  const a11y = name ? { role: 'img' as const, 'aria-label': name } : { 'aria-hidden': true };

  return (
    <div
      className={className}
      style={{ width: size, height: size, position: 'relative', flex: 'none', ...style }}
      data-state={state}
      {...a11y}
    >
      {fallback ? (
        <CssSphere size={size} state={state} />
      ) : (
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
      )}
    </div>
  );
}

/** Static fallback for devices without WebGL. Colours only, no motion. */
function CssSphere({ size, state }: { size: number; state: VoiceSphereState }) {
  const d = size * 0.74;
  const glow =
    state === 'listening'
      ? '0 0 0 3px rgba(247,197,90,0.55), 0 0 28px rgba(247,197,90,0.45)'
      : state === 'speaking'
        ? '0 0 0 4px rgba(142,107,232,0.25), 0 0 28px rgba(108,70,214,0.45)'
        : '0 0 24px rgba(108,70,214,0.30)';
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
      <div
        style={{
          width: d,
          height: d,
          borderRadius: '50%',
          background:
            'radial-gradient(circle at 32% 28%, #C9B8F8 0%, #8E6BE8 26%, #6C46D6 52%, #4C2AAE 78%, #2E0A56 100%)',
          boxShadow: glow,
        }}
      />
    </div>
  );
}

export default VoiceSphere;
