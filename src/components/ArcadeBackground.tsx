import { useEffect, useRef } from 'react';
import type { ThemeId } from '../types';

interface ArcadePalette {
  skyStops: [string, string, string, string];
  starColors: string[];
  invaderColors: string[];
  sweepColors: [string, string, string];
  sunGlow: [string, string, string];
  horizonLine: string;
  gridPrimary: string;
  gridSecondary: string;
  gridRowRgb: string;
  coinColor: string;
  coinHighlight: string;
  chompColor: string;
  ghostColors: [string, string, string];
}

const ARCADE_PALETTES: Record<'arcade' | 'blue' | 'cyan' | 'emerald' | 'amber' | 'crimson', ArcadePalette> = {
  arcade: {
    skyStops: ['#090418', '#130930', '#220b45', '#0b051c'],
    starColors: ['#ffffff', '#22d3ee', '#ff2e93', '#facc15', '#c4b5fd'],
    invaderColors: ['#22d3ee', '#ff2e93', '#a855f7', '#34d399'],
    sweepColors: ['rgba(255, 46, 147, 0.14)', 'rgba(34, 211, 238, 0.12)', 'rgba(250, 204, 21, 0.08)'],
    sunGlow: ['rgba(255, 46, 147, 0.28)', 'rgba(139, 92, 246, 0.12)', 'rgba(13, 7, 32, 0)'],
    horizonLine: 'rgba(34, 211, 238, 0.45)',
    gridPrimary: 'rgba(255, 46, 147, 0.24)',
    gridSecondary: 'rgba(34, 211, 238, 0.16)',
    gridRowRgb: '255, 46, 147',
    coinColor: '#facc15',
    coinHighlight: '#fef08a',
    chompColor: '#facc15',
    ghostColors: ['#22d3ee', '#ff2e93', '#fb923c'],
  },
  blue: {
    skyStops: ['#020717', '#061233', '#0a1f56', '#03091f'],
    starColors: ['#ffffff', '#38bdf8', '#3b82f6', '#93c5fd', '#facc15'],
    invaderColors: ['#3b82f6', '#38bdf8', '#60a5fa', '#818cf8'],
    sweepColors: ['rgba(59, 130, 246, 0.16)', 'rgba(56, 189, 248, 0.14)', 'rgba(129, 140, 248, 0.09)'],
    sunGlow: ['rgba(59, 130, 246, 0.30)', 'rgba(56, 189, 248, 0.14)', 'rgba(4, 11, 31, 0)'],
    horizonLine: 'rgba(56, 189, 248, 0.55)',
    gridPrimary: 'rgba(59, 130, 246, 0.28)',
    gridSecondary: 'rgba(56, 189, 248, 0.18)',
    gridRowRgb: '59, 130, 246',
    coinColor: '#facc15',
    coinHighlight: '#fef08a',
    chompColor: '#38bdf8',
    ghostColors: ['#3b82f6', '#60a5fa', '#facc15'],
  },
  cyan: {
    skyStops: ['#020d12', '#041c26', '#062b3a', '#021017'],
    starColors: ['#ffffff', '#06b6d4', '#67e8f9', '#22d3ee', '#fde047'],
    invaderColors: ['#06b6d4', '#22d3ee', '#67e8f9', '#38bdf8'],
    sweepColors: ['rgba(6, 182, 212, 0.16)', 'rgba(103, 232, 249, 0.13)', 'rgba(56, 189, 248, 0.09)'],
    sunGlow: ['rgba(6, 182, 212, 0.30)', 'rgba(34, 211, 238, 0.14)', 'rgba(3, 18, 25, 0)'],
    horizonLine: 'rgba(103, 232, 249, 0.52)',
    gridPrimary: 'rgba(6, 182, 212, 0.28)',
    gridSecondary: 'rgba(103, 232, 249, 0.18)',
    gridRowRgb: '6, 182, 212',
    coinColor: '#fde047',
    coinHighlight: '#fef9c3',
    chompColor: '#22d3ee',
    ghostColors: ['#06b6d4', '#67e8f9', '#fde047'],
  },
  emerald: {
    skyStops: ['#020f08', '#041f12', '#07331e', '#02120a'],
    starColors: ['#ffffff', '#10b981', '#34d399', '#6ee7b7', '#fde047'],
    invaderColors: ['#10b981', '#34d399', '#4ade80', '#2dd4bf'],
    sweepColors: ['rgba(16, 185, 129, 0.15)', 'rgba(52, 211, 153, 0.12)', 'rgba(45, 212, 191, 0.09)'],
    sunGlow: ['rgba(16, 185, 129, 0.28)', 'rgba(52, 211, 153, 0.13)', 'rgba(3, 20, 12, 0)'],
    horizonLine: 'rgba(52, 211, 153, 0.50)',
    gridPrimary: 'rgba(16, 185, 129, 0.27)',
    gridSecondary: 'rgba(52, 211, 153, 0.17)',
    gridRowRgb: '16, 185, 129',
    coinColor: '#fde047',
    coinHighlight: '#fef9c3',
    chompColor: '#34d399',
    ghostColors: ['#10b981', '#2dd4bf', '#fde047'],
  },
  amber: {
    skyStops: ['#100802', '#1d0f04', '#2e1806', '#120a03'],
    starColors: ['#ffffff', '#f59e0b', '#fbbf24', '#fb923c', '#fef08a'],
    invaderColors: ['#f59e0b', '#fbbf24', '#fb923c', '#facc15'],
    sweepColors: ['rgba(245, 158, 11, 0.15)', 'rgba(251, 191, 36, 0.12)', 'rgba(251, 146, 60, 0.09)'],
    sunGlow: ['rgba(245, 158, 11, 0.30)', 'rgba(251, 146, 60, 0.14)', 'rgba(20, 11, 3, 0)'],
    horizonLine: 'rgba(251, 191, 36, 0.52)',
    gridPrimary: 'rgba(245, 158, 11, 0.28)',
    gridSecondary: 'rgba(251, 146, 60, 0.17)',
    gridRowRgb: '245, 158, 11',
    coinColor: '#fef08a',
    coinHighlight: '#ffffff',
    chompColor: '#fbbf24',
    ghostColors: ['#f59e0b', '#fb923c', '#fef08a'],
  },
  crimson: {
    skyStops: ['#120308', '#220610', '#360919', '#140409'],
    starColors: ['#ffffff', '#f43f5e', '#fb7185', '#fb923c', '#facc15'],
    invaderColors: ['#f43f5e', '#fb7185', '#fb923c', '#e11d48'],
    sweepColors: ['rgba(244, 63, 94, 0.16)', 'rgba(251, 146, 60, 0.12)', 'rgba(250, 204, 21, 0.08)'],
    sunGlow: ['rgba(244, 63, 94, 0.30)', 'rgba(251, 146, 60, 0.13)', 'rgba(22, 4, 11, 0)'],
    horizonLine: 'rgba(251, 113, 133, 0.50)',
    gridPrimary: 'rgba(244, 63, 94, 0.28)',
    gridSecondary: 'rgba(251, 146, 60, 0.17)',
    gridRowRgb: '244, 63, 94',
    coinColor: '#facc15',
    coinHighlight: '#fef08a',
    chompColor: '#fb7185',
    ghostColors: ['#f43f5e', '#fb923c', '#facc15'],
  },
};

function resolveArcadePalette(theme: ThemeId): ArcadePalette {
  switch (theme) {
    case 'blue':
    case 'midnight':
      return ARCADE_PALETTES.blue;
    case 'cyan':
    case 'daylight':
      return ARCADE_PALETTES.cyan;
    case 'emerald':
    case 'sage':
      return ARCADE_PALETTES.emerald;
    case 'amber':
    case 'nocturne':
      return ARCADE_PALETTES.amber;
    case 'crimson':
      return ARCADE_PALETTES.crimson;
    case 'arcade':
    default:
      return ARCADE_PALETTES.arcade;
  }
}

interface Star {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
  color: string;
}

interface Invader {
  x: number;
  y: number;
  vx: number;
  row: number;
  scale: number;
  color: string;
  phase: number;
}

interface LightSweep {
  xRatio: number;
  angleOffset: number;
  speed: number;
  color: string;
  width: number;
}

const INVADER_FRAME_A = [
  '..1..1..',
  '...11...',
  '..1111..',
  '.1.11.1.',
  '11111111',
  '1.1..1.1',
];

const INVADER_FRAME_B = [
  '..1..1..',
  '.1.11.1.',
  '1.1111.1',
  '11111111',
  '.111111.',
  '.1....1.',
];

const GHOST_SPRITE = [
  '..111..',
  '.11111.',
  '1121121',
  '1121121',
  '1111111',
  '1111111',
  '1.1.1.1',
];

const COIN_SPRITE = [
  '..111..',
  '.12221.',
  '1221221',
  '1221221',
  '1221221',
  '.12221.',
  '..111..',
];

export function ArcadeBackground({ theme = 'arcade' }: { theme?: ThemeId }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const palette = resolveArcadePalette(theme);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      if (!canvas) return;
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize);

    const stars: Star[] = Array.from({ length: 68 }, () => ({
      x: Math.random() * 1920,
      y: Math.random() * 680,
      size: Math.random() > 0.72 ? 3 : 2,
      phase: Math.random() * Math.PI * 2,
      speed: 0.9 + Math.random() * 1.8,
      color: palette.starColors[Math.floor(Math.random() * palette.starColors.length)],
    }));

    const invaders: Invader[] = Array.from({ length: 10 }, (_, idx) => {
      const row = idx % 2;
      return {
        x: ((idx * 185) % Math.max(width, 1200)) - 60,
        y: 88 + row * 56,
        vx: (row === 0 ? 1 : -1) * (18 + (idx % 3) * 6),
        row,
        scale: 3,
        color: palette.invaderColors[idx % palette.invaderColors.length],
        phase: idx * 0.7,
      };
    });

    const lightSweeps: LightSweep[] = [
      { xRatio: 0.18, angleOffset: -0.22, speed: 0.48, color: palette.sweepColors[0], width: 220 },
      { xRatio: 0.5, angleOffset: 0.15, speed: 0.36, color: palette.sweepColors[1], width: 250 },
      { xRatio: 0.82, angleOffset: -0.1, speed: 0.55, color: palette.sweepColors[2], width: 200 },
    ];

    const coins = Array.from({ length: 6 }, (_, i) => ({
      x: 120 + i * 240,
      y: 260 + (i % 3) * 90,
      phase: i * 1.1,
      vy: 14 + (i % 2) * 8,
    }));

    let runnerX = -80;
    const laneSpeed = 76;

    function drawPixelMatrix(
      matrix: string[],
      x: number,
      y: number,
      scale: number,
      primaryColor: string,
      secondaryColor = '#ffffff'
    ) {
      if (!ctx) return;
      for (let r = 0; r < matrix.length; r++) {
        const line = matrix[r];
        for (let c = 0; c < line.length; c++) {
          const ch = line[c];
          if (ch === '.') continue;
          ctx.fillStyle = ch === '2' ? secondaryColor : primaryColor;
          ctx.fillRect(Math.round(x + c * scale), Math.round(y + r * scale), scale, scale);
        }
      }
    }

    function drawChompCharacter(x: number, y: number, radius: number, mouthAngle: number, color: string) {
      if (!ctx) return;
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, radius, mouthAngle, Math.PI * 2 - mouthAngle);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    let rafId = 0;
    let lastTs = performance.now();

    function render(now: number) {
      if (!ctx) return;
      const dt = prefersReducedMotion ? 0 : Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      const t = prefersReducedMotion ? 0 : now / 1000;

      // 1. Deep arcade sky gradient tinted to selected arcade theme
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, palette.skyStops[0]);
      skyGrad.addColorStop(0.54, palette.skyStops[1]);
      skyGrad.addColorStop(0.62, palette.skyStops[2]);
      skyGrad.addColorStop(1, palette.skyStops[3]);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      const horizonY = Math.round(height * 0.58);

      // 2. Moving arcade spotlight beams sweeping across backdrop
      for (const sweep of lightSweeps) {
        const originX = width * sweep.xRatio;
        const originY = horizonY + 12;
        const swing = Math.sin(t * sweep.speed + sweep.angleOffset * 4) * 0.34 + sweep.angleOffset;
        const topX = originX + Math.sin(swing) * height * 0.95;

        const beamGrad = ctx.createLinearGradient(originX, originY, topX, 0);
        beamGrad.addColorStop(0, sweep.color);
        beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(originX - 18, originY);
        ctx.lineTo(originX + 18, originY);
        ctx.lineTo(topX + sweep.width, 0);
        ctx.lineTo(topX - sweep.width, 0);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Twinkling arcade marquee & starfield pixels
      for (const s of stars) {
        const sx = s.x % width;
        const sy = Math.min(s.y, horizonY - 12);
        const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.fillRect(Math.round(sx), Math.round(sy), s.size, s.size);
      }
      ctx.globalAlpha = 1;

      // 4. Subtle horizon glow tinted to theme
      const sunRadius = Math.min(110, width * 0.14);
      const sunGrad = ctx.createRadialGradient(
        width * 0.5,
        horizonY,
        sunRadius * 0.15,
        width * 0.5,
        horizonY,
        sunRadius * 2.1
      );
      sunGrad.addColorStop(0, palette.sunGlow[0]);
      sunGrad.addColorStop(0.5, palette.sunGlow[1]);
      sunGrad.addColorStop(1, palette.sunGlow[2]);
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, horizonY - sunRadius * 2, width, sunRadius * 2.2);

      // 5. Animated Retro Perspective Grid Floor
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, horizonY, width, height - horizonY);
      ctx.clip();

      const gridHeight = height - horizonY;
      const centerX = width / 2;

      ctx.strokeStyle = palette.horizonLine;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 1);
      ctx.lineTo(width, horizonY + 1);
      ctx.stroke();

      const numCols = 18;
      ctx.lineWidth = 1;
      for (let i = -numCols; i <= numCols; i++) {
        const bottomX = centerX + i * (width / 10);
        const topX = centerX + i * 26;
        ctx.strokeStyle = i % 2 === 0 ? palette.gridPrimary : palette.gridSecondary;
        ctx.beginPath();
        ctx.moveTo(topX, horizonY);
        ctx.lineTo(bottomX, height);
        ctx.stroke();
      }

      const numRows = 12;
      const scrollOffset = (t * 0.65) % 1;
      for (let r = 0; r < numRows; r++) {
        const progress = (r + scrollOffset) / numRows;
        const eased = progress * progress;
        const y = horizonY + eased * gridHeight;
        ctx.strokeStyle = `rgba(${palette.gridRowRgb}, ${(0.08 + eased * 0.26).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      // 6. Floating pixel coins / arcade pickups
      for (const coin of coins) {
        coin.y -= coin.vy * dt;
        if (coin.y < 36) {
          coin.y = height - 40;
          coin.x = (coin.x + 173) % Math.max(width - 60, 200);
        }
        const bobX = (coin.x % Math.max(width - 40, 200)) + Math.sin(t * 2 + coin.phase) * 10;
        ctx.globalAlpha = 0.34;
        drawPixelMatrix(COIN_SPRITE, bobX, coin.y, 2.5, palette.coinColor, palette.coinHighlight);
      }
      ctx.globalAlpha = 1;

      // 7. Animated Pixel Invader Patrols
      const spriteFrame = Math.floor(t * 2.4) % 2 === 0 ? INVADER_FRAME_A : INVADER_FRAME_B;
      for (const inv of invaders) {
        inv.x += inv.vx * dt;
        if (inv.vx > 0 && inv.x > width + 40) inv.x = -40;
        if (inv.vx < 0 && inv.x < -40) inv.x = width + 40;

        const bobY = inv.y + Math.sin(t * 2.2 + inv.phase) * 6;
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.shadowColor = inv.color;
        ctx.shadowBlur = 10;
        drawPixelMatrix(spriteFrame, inv.x, bobY, inv.scale, inv.color);
        ctx.restore();
      }

      // 8. Classic Chomp & Neon Pixel Ghosts cruising along arcade track
      runnerX += laneSpeed * dt;
      if (runnerX > width + 240) runnerX = -120;
      const trackY = Math.max(horizonY - 26, 220);

      ctx.fillStyle = `rgba(${palette.gridRowRgb}, 0.25)`;
      for (let px = 28; px < width; px += 34) {
        if (px > runnerX + 16) {
          ctx.fillRect(px, trackY - 2, 4, 4);
        }
      }

      ctx.globalAlpha = 0.5;
      const mouthOpen = 0.14 + Math.abs(Math.sin(t * 9)) * 0.42;
      drawChompCharacter(runnerX, trackY, 11, mouthOpen, palette.chompColor);

      palette.ghostColors.forEach((gColor, i) => {
        const gx = runnerX - 48 - i * 36;
        const gy = trackY - 11 + Math.sin(t * 5 + i) * 2.5;
        ctx.save();
        ctx.globalAlpha = 0.46;
        ctx.shadowColor = gColor;
        ctx.shadowBlur = 8;
        drawPixelMatrix(GHOST_SPRITE, gx, gy, 3, gColor, '#ffffff');
        ctx.restore();
      });
      ctx.globalAlpha = 1;

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    }

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [theme]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="arcade-scanline-overlay absolute inset-0" />
    </div>
  );
}
