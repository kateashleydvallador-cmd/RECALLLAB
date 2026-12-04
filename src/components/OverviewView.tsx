import { useEffect, useRef } from 'react';
import { ArrowRight, LogIn, UserPlus } from 'lucide-react';
import type { UserAccount } from '../types';

interface OverviewViewProps {
  user: UserAccount | null;
  onOpenAuthFlow: (mode: 'login' | 'register') => void;
  onStartStudying: () => void;
}

// 9x9 Pixel Cat Companion Sprite (1 = body, 2 = eye/collar highlight)
const CAT_SPRITE = [
  '.1.....1.',
  '.11...11.',
  '.1111111.',
  '.1211121.',
  '.1111111.',
  '..11111..',
  '..11111..',
  '..1.1.1..',
  '.11...11.',
];

// 8x6 Pixel Invader
const INVADER_A = [
  '..1..1..',
  '...11...',
  '..1111..',
  '.1.11.1.',
  '11111111',
  '1.1..1.1',
];

const INVADER_B = [
  '..1..1..',
  '.1.11.1.',
  '1.1111.1',
  '11111111',
  '.111111.',
  '.1....1.',
];

// 7x7 Pixel Star Pickup
const STAR_SPRITE = [
  '...1...',
  '...1...',
  '.1.1.1.',
  '1112111',
  '.1.1.1.',
  '...1...',
  '...1...',
];

export function OverviewView({
  user,
  onOpenAuthFlow,
  onStartStudying,
}: OverviewViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = canvas.parentElement?.clientWidth || window.innerWidth;
    let height = canvas.parentElement?.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      if (!canvas) return;
      width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.parentElement?.clientHeight || window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize);

    const stars = Array.from({ length: 75 }, () => ({
      x: Math.random() * 1920,
      y: Math.random() * 620,
      size: Math.random() > 0.72 ? 3 : 2,
      phase: Math.random() * Math.PI * 2,
      speed: 1.0 + Math.random() * 2.1,
      color: ['#ffffff', '#22d3ee', '#ff2e93', '#a5f3fc', '#facc15'][Math.floor(Math.random() * 5)],
    }));

    const orbs = Array.from({ length: 14 }, (_, i) => ({
      x: (i * 157) % 1600,
      y: 80 + (i * 73) % 440,
      vy: 14 + (i % 4) * 6,
      phase: i * 0.9,
      color: i % 2 === 0 ? '#22d3ee' : '#ff2e93',
    }));

    const invaders = Array.from({ length: 6 }, (_, i) => ({
      x: i * 260,
      y: i % 2 === 0 ? 78 : 118,
      vx: (i % 2 === 0 ? 1 : -1) * (24 + (i % 3) * 8),
      color: ['#22d3ee', '#ff2e93', '#a855f7'][i % 3],
      phase: i * 0.8,
    }));

    function drawPixelSprite(
      sprite: string[],
      x: number,
      y: number,
      scale: number,
      primary: string,
      secondary = '#ffffff'
    ) {
      if (!ctx) return;
      for (let r = 0; r < sprite.length; r++) {
        const line = sprite[r];
        for (let c = 0; c < line.length; c++) {
          const ch = line[c];
          if (ch === '.') continue;
          ctx.fillStyle = ch === '2' ? secondary : primary;
          ctx.fillRect(Math.round(x + c * scale), Math.round(y + r * scale), scale, scale);
        }
      }
    }

    let rafId = 0;
    let lastTs = performance.now();

    function drawScene(now: number) {
      if (!ctx) return;
      const dt = prefersReducedMotion ? 0 : Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      const t = prefersReducedMotion ? 0 : now / 1000;

      // 1. Deep night-arcade ocean/sky gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#070a24');
      bgGrad.addColorStop(0.45, '#101542');
      bgGrad.addColorStop(0.75, '#1b114d');
      bgGrad.addColorStop(1, '#09061d');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Diagonal arcade spotlight rays sweeping across top (scenic composition)
      const rays = [
        { x: width * 0.14, w: 180, angle: 0.25, color: 'rgba(34, 211, 238, 0.10)' },
        { x: width * 0.42, w: 230, angle: 0.28, color: 'rgba(56, 189, 248, 0.11)' },
        { x: width * 0.72, w: 190, angle: 0.24, color: 'rgba(255, 46, 147, 0.09)' },
      ];
      for (const ray of rays) {
        const sway = Math.sin(t * 0.45 + ray.x * 0.01) * 32;
        const grad = ctx.createLinearGradient(ray.x, 0, ray.x - ray.angle * height, height * 0.85);
        grad.addColorStop(0, ray.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(ray.x + sway, 0);
        ctx.lineTo(ray.x + ray.w + sway, 0);
        ctx.lineTo(ray.x + ray.w - height * ray.angle + sway, height * 0.85);
        ctx.lineTo(ray.x - height * ray.angle + sway, height * 0.85);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Twinkling pixel starfield
      for (const s of stars) {
        const sx = s.x % width;
        const sy = s.y % (height * 0.72);
        const alpha = 0.28 + 0.68 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.fillRect(Math.round(sx), Math.round(sy), s.size, s.size);
      }
      ctx.globalAlpha = 1;

      // 4. Pixel Crescent Moon (top-left, crisp & nostalgic)
      const moonX = Math.max(68, width * 0.11);
      const moonY = Math.max(76, height * 0.15);
      ctx.save();
      ctx.shadowColor = '#67e8f9';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#090d2c';
      ctx.beginPath();
      ctx.arc(moonX + 10, moonY - 4, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 5. Pixel arcade skyline / clouds silhouettes along left & right horizon
      const waterY = height * 0.74;
      ctx.fillStyle = 'rgba(14, 23, 58, 0.85)';
      // Left silhouette towers/arcade blocks
      const blocksLeft = [
        [0, waterY - 90, 56, 90],
        [52, waterY - 62, 42, 62],
        [90, waterY - 115, 38, 115],
        [124, waterY - 48, 52, 48],
      ];
      for (const [bx, by, bw, bh] of blocksLeft) {
        ctx.fillRect(bx, by, bw, bh);
      }
      // Right pixel castle / tower blocks
      const blocksRight = [
        [width - 70, waterY - 110, 70, 110],
        [width - 135, waterY - 76, 68, 76],
        [width - 185, waterY - 50, 54, 50],
      ];
      for (const [bx, by, bw, bh] of blocksRight) {
        ctx.fillRect(bx, by, bw, bh);
      }

      // 6. Glowing Arcade Water / Horizon Grid Floor
      const waterGrad = ctx.createLinearGradient(0, waterY, 0, height);
      waterGrad.addColorStop(0, 'rgba(14, 116, 144, 0.35)');
      waterGrad.addColorStop(0.5, 'rgba(30, 27, 75, 0.72)');
      waterGrad.addColorStop(1, '#09051a');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, waterY, width, height - waterY);

      // Shimmering pixel water ripples
      ctx.fillStyle = 'rgba(103, 232, 249, 0.25)';
      for (let i = 0; i < 16; i++) {
        const rx = ((i * 130 + t * (i % 2 === 0 ? 18 : -14)) % (width + 80)) - 40;
        const ry = waterY + 14 + (i % 4) * 18;
        ctx.fillRect(Math.round(rx), Math.round(ry), 28 + (i % 3) * 14, 2);
      }

      // 7. Animated Pixel Invader Patrols in upper sky
      const invFrame = Math.floor(t * 2.5) % 2 === 0 ? INVADER_A : INVADER_B;
      for (const inv of invaders) {
        inv.x += inv.vx * dt;
        if (inv.vx > 0 && inv.x > width + 40) inv.x = -40;
        if (inv.vx < 0 && inv.x < -40) inv.x = width + 40;
        const bobY = inv.y + Math.sin(t * 2.4 + inv.phase) * 5;
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.shadowColor = inv.color;
        ctx.shadowBlur = 10;
        drawPixelSprite(invFrame, inv.x, bobY, 3, inv.color);
        ctx.restore();
      }

      // 8. Floating Pixel Sparkle Pickups
      for (const orb of orbs) {
        orb.y -= orb.vy * dt;
        if (orb.y < 30) {
          orb.y = waterY - 20;
          orb.x = (orb.x + 193) % Math.max(width - 40, 200);
        }
        const ox = (orb.x % Math.max(width - 40, 200)) + Math.sin(t * 1.8 + orb.phase) * 8;
        ctx.save();
        ctx.globalAlpha = 0.42;
        drawPixelSprite(STAR_SPRITE, ox, orb.y, 2, orb.color, '#ffffff');
        ctx.restore();
      }

      // 9. Pixel Dock & Two Animated Arcade Companions (nodding to pixel welcome scene)
      const dockWidth = Math.min(460, width * 0.48);
      const dockX = width / 2 - dockWidth / 2;
      const dockY = waterY + 28;
      ctx.fillStyle = '#1e295b';
      ctx.fillRect(dockX, dockY, dockWidth, 10);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(dockX, dockY, dockWidth, 2);
      // Dock pillars
      for (let px = dockX + 26; px < dockX + dockWidth - 18; px += 72) {
        ctx.fillStyle = '#151c48';
        ctx.fillRect(px, dockY + 10, 8, height - dockY);
      }

      // Pair of pixel companions gently bobbing on the dock
      const catScale = 4;
      const bobA = Math.round(Math.sin(t * 3.1) * 2);
      const bobB = Math.round(Math.sin(t * 3.1 + 1.1) * 2);
      drawPixelSprite(CAT_SPRITE, width / 2 - 44, dockY - 36 + bobA, catScale, '#0f172a', '#22d3ee');
      drawPixelSprite(CAT_SPRITE, width / 2 + 10, dockY - 36 + bobB, catScale, '#f8fafc', '#ff2e93');

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(drawScene);
      }
    }

    rafId = requestAnimationFrame(drawScene);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <section
      className="relative -mx-4 sm:-mx-8 -my-6 sm:-my-10 min-h-[calc(100vh-65px)] flex flex-col items-center justify-center overflow-hidden px-6 py-16 text-center"
    >
      {/* Dedicated Animated Arcade Scenic Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      <div className="arcade-scanline-overlay pointer-events-none absolute inset-0 opacity-60" />

      {/* Center Scenic Hero Typography (Zero heavy boxes covering the artwork) */}
      <div className="relative z-10 mx-auto max-w-3xl space-y-5 pb-12">
        <h1
          className="font-pixel text-3xl font-bold uppercase tracking-wider text-white sm:text-5xl lg:text-6xl"
          style={{
            textShadow:
              '0 0 18px rgba(103, 232, 249, 0.85), 0 0 38px rgba(255, 46, 147, 0.55), 0 4px 0 rgba(13, 7, 32, 0.9)',
          }}
        >
          Welcome to RecallLab!
        </h1>

        <p
          className="font-display text-xl italic font-medium tracking-wide sm:text-2xl"
          style={{
            color: '#a5f3fc',
            textShadow: '0 2px 12px rgba(9, 13, 44, 0.9)',
          }}
        >
          level up your study &amp; review sessions
        </p>

        <p
          className="mx-auto max-w-xl text-sm leading-relaxed sm:text-base"
          style={{
            color: '#e2e8f0',
            textShadow: '0 2px 10px rgba(7, 10, 36, 0.95)',
          }}
        >
          Upload photos of your notebook or teacher PDFs for an instant study reviewer, train with 11 active recall methods, and test yourself with up to 50 arcade quiz questions.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3.5 pt-3">
          {user ? (
            <button
              type="button"
              onClick={onStartStudying}
              className="inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-bold tracking-wide uppercase cursor-pointer transition-transform hover:scale-105"
              style={{
                backgroundColor: '#ff2e93',
                color: '#ffffff',
                boxShadow: '0 0 24px rgba(255, 46, 147, 0.55)',
              }}
            >
              Start Studying
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenAuthFlow('register')}
                className="inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-bold tracking-wide uppercase cursor-pointer transition-transform hover:scale-105"
                style={{
                  backgroundColor: '#ff2e93',
                  color: '#ffffff',
                  boxShadow: '0 0 24px rgba(255, 46, 147, 0.55)',
                }}
              >
                <UserPlus className="h-4 w-4" />
                Get Started
              </button>

              <button
                type="button"
                onClick={() => onOpenAuthFlow('login')}
                className="inline-flex items-center gap-2 rounded-full border px-6 py-3.5 text-sm font-semibold cursor-pointer backdrop-blur-sm transition-colors hover:bg-white/10"
                style={{
                  borderColor: 'rgba(165, 243, 252, 0.55)',
                  backgroundColor: 'rgba(13, 7, 32, 0.55)',
                  color: '#ffffff',
                }}
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </button>
            </>
          )}
        </div>
      </div>

      {/* Curved Neon Arcade Horizon Wave at Bottom (nodding to reference wave silhouette) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-10 overflow-hidden leading-none">
        <svg viewBox="0 0 1440 90" preserveAspectRatio="none" className="h-12 w-full sm:h-16">
          <path
            d="M0,48 C320,96 640,0 1020,44 C1220,66 1340,34 1440,22 L1440,90 L0,90 Z"
            fill="var(--bg-canvas)"
            opacity="0.96"
          />
          <path
            d="M0,48 C320,96 640,0 1020,44 C1220,66 1340,34 1440,22"
            fill="none"
            stroke="#22d3ee"
            strokeWidth="2.5"
            opacity="0.7"
          />
        </svg>
      </div>
    </section>
  );
}
