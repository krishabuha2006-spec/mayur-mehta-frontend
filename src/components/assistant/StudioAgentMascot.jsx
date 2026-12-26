import React, { useEffect, useRef } from 'react';
import agentBotImg from '../../assets/studio-agent-bot.png';

/**
 * Flowing layered silk-ribbon soundwave canvas in Mayur Mehta Design Studio
 * warm bronze, taupe, and champagne-gold tones.
 * Reacts smoothly to idle, listening, and thinking states.
 */
function RibbonWaves({ state = 'idle' }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let phase = 0;
    let width = 0;
    let height = 0;
    let currentAmp = 1;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = Math.max(320, Math.round(rect.width));
      height = Math.max(160, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const ribbons = [
      {
        lines: 15,
        spread: 1.55,
        freq1: 2.15,
        freq2: 4.3,
        ampBase: 26,
        speed: 0.9,
        phaseOffset: 0,
        alpha: 0.36,
        stops: [
          [0, 'rgba(176, 141, 87, 0)'],
          [0.16, 'rgba(197, 160, 89, 0.58)'],
          [0.4, 'rgba(176, 141, 87, 0.88)'],
          [0.62, 'rgba(123, 111, 98, 0.8)'],
          [0.84, 'rgba(197, 160, 89, 0.52)'],
          [1, 'rgba(176, 141, 87, 0)']
        ]
      },
      {
        lines: 13,
        spread: 1.25,
        freq1: 1.75,
        freq2: 3.4,
        ampBase: 32,
        speed: -0.68,
        phaseOffset: 2.1,
        alpha: 0.3,
        stops: [
          [0, 'rgba(123, 111, 98, 0)'],
          [0.18, 'rgba(166, 140, 108, 0.48)'],
          [0.5, 'rgba(90, 70, 52, 0.74)'],
          [0.82, 'rgba(176, 141, 87, 0.5)'],
          [1, 'rgba(123, 111, 98, 0)']
        ]
      },
      {
        lines: 11,
        spread: 1.05,
        freq1: 2.7,
        freq2: 5.1,
        ampBase: 19,
        speed: 1.15,
        phaseOffset: 4.0,
        alpha: 0.28,
        stops: [
          [0, 'rgba(201, 167, 112, 0)'],
          [0.2, 'rgba(201, 167, 112, 0.68)'],
          [0.5, 'rgba(176, 141, 87, 0.85)'],
          [0.8, 'rgba(139, 111, 78, 0.6)'],
          [1, 'rgba(201, 167, 112, 0)']
        ]
      }
    ];

    const drawFrame = () => {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);

      const st = stateRef.current;
      const targetAmp = st === 'listening' ? 1.55 : st === 'thinking' ? 1.25 : 1.0;
      const speedMult = st === 'listening' ? 1.85 : st === 'thinking' ? 1.35 : 0.75;
      currentAmp += (targetAmp - currentAmp) * 0.06;

      const cy = height * 0.52;
      const step = 4;

      for (let r = 0; r < ribbons.length; r++) {
        const rb = ribbons[r];
        const grad = ctx.createLinearGradient(0, 0, width, 0);
        for (const [pos, col] of rb.stops) {
          grad.addColorStop(pos, col);
        }

        ctx.strokeStyle = grad;
        ctx.lineWidth = st === 'listening' ? 1.15 : 0.95;

        for (let i = 0; i < rb.lines; i++) {
          const norm = (i / (rb.lines - 1)) - 0.5;
          const ribbonShift = norm * rb.spread * 24;
          const lineFade = 1 - Math.abs(norm) * 1.15;
          ctx.globalAlpha = rb.alpha * Math.max(0.28, lineFade);

          ctx.beginPath();
          for (let x = 0; x <= width; x += step) {
            const u = x / width;
            const edgeEnv = Math.sin(u * Math.PI);
            const env = edgeEnv * edgeEnv;

            const t = phase * rb.speed + rb.phaseOffset;
            const twist = Math.sin(u * Math.PI * rb.freq1 + t * 0.85) * ribbonShift;
            const waveA = Math.sin(u * Math.PI * 2 * rb.freq1 + t) * rb.ampBase;
            const waveB = Math.cos(u * Math.PI * 2 * rb.freq2 - t * 0.7 + norm * 1.9) * (rb.ampBase * 0.42);
            const y = cy + (waveA + waveB + twist) * env * currentAmp;

            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      if (!prefersReduced) {
        phase += 0.018 * speedMult;
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    drawFrame();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      resize();
      if (prefersReduced) drawFrame();
    }) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);
    window.addEventListener('resize', resize);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="va-ribbon-canvas" aria-hidden="true" />;
}

/**
 * Transparent black & gold AI Studio Robot mascot with 3D architectural
 * medallion halo and flowing layered silk-ribbon soundwaves.
 */
export function StudioAgentMascot({ state = 'idle', size = 228 }) {
  return (
    <div
      className={`va-hero-wave-row va-hero-ribbon-row is-${state}`}
      aria-hidden="true"
    >
      {/* Flowing 3D silk-ribbon soundwave across the hero */}
      <RibbonWaves state={state} />

      {/* Center transparent AI robot mascot with 3D architectural halo rings */}
      <div className={`sa-mask-stage is-${state}`} style={{ width: size, height: size }}>
        <span className="va-mask-ring r1" />
        <span className="va-mask-ring r2" />
        <span className="va-mask-ring r3" />
        <span className="va-bot-pedestal" />
        <span className="sa-core-ripple r1" />
        <span className="sa-core-ripple r2" />
        <img
          src={agentBotImg}
          alt="Mayur Mehta AI Voice Assistant"
          className="sa-bot-img"
          draggable={false}
        />
      </div>
    </div>
  );
}

export default StudioAgentMascot;
