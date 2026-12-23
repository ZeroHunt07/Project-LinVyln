import { useEffect, useRef, useState } from 'react';
import type { KittenCoat } from '../types';
import { VIBE_PARTICLES, type SongVibe } from '../lib/vibe';

interface PixelKittenProps {
  isPlaying: boolean;
  coat: KittenCoat;
  size: number;
  /** Flip horizontally so the kitten always faces inward toward the vinyl disk */
  facing: 'left' | 'right';
  vibe?: SongVibe;
  /** Changing this key triggers a cute surprise reaction when a new song starts */
  trackKey?: string;
}

type ClickReaction = 'purr' | 'hop' | 'wave' | 'stretch' | 'spin';
type IdlePose = 'loaf' | 'groom' | 'lookaround';

const CLICK_REACTIONS: ClickReaction[] = ['purr', 'hop', 'wave', 'stretch', 'spin'];
const IDLE_POSES: IdlePose[] = ['loaf', 'groom', 'lookaround'];

interface CoatPalette {
  body: string;
  shade: string;
  patch: string;
  belly: string;
  earInner: string;
  eye: string;
  nose: string;
  outline: string;
  cheek: string;
}

const COAT_PALETTES: Record<KittenCoat, CoatPalette> = {
  calico: {
    body: '#f2ead8',
    shade: '#d5cbb5',
    patch: '#d97a38',
    belly: '#fbf6ea',
    earInner: '#d98a82',
    eye: '#1c1f24',
    nose: '#d67874',
    outline: '#14161a',
    cheek: '#e6a095',
  },
  tuxedo: {
    body: '#22262e',
    shade: '#16191f',
    patch: '#2d323d',
    belly: '#ece8df',
    earInner: '#c87c78',
    eye: '#e8b954',
    nose: '#d4807b',
    outline: '#0d0e11',
    cheek: '#9c6360',
  },
  ginger: {
    body: '#df8c46',
    shade: '#b9692d',
    patch: '#c26d2c',
    belly: '#f5dfc0',
    earInner: '#e09386',
    eye: '#1b1d20',
    nose: '#cb6d66',
    outline: '#1c130e',
    cheek: '#eb9d86',
  },
  void: {
    body: '#181b21',
    shade: '#101216',
    patch: '#242933',
    belly: '#222730',
    earInner: '#6b4d52',
    eye: '#f0b84d',
    nose: '#5e5563',
    outline: '#090a0d',
    cheek: '#453542',
  },
};

const GRID = 24;

interface FloatingParticle {
  id: number;
  x: number;
  glyph: string;
  color: string;
}

/**
 * Interactive 24x24 pixel-art sitting kitten companion that reacts to song vibe
 * (hype, sad, chill, night, love, groovy), bursts into surprise animations on song
 * change, cycles cute idle poses when paused (loaf, groom, look around), and cycles
 * 5 click reactions (purr, hop, wave, stretch, spin).
 */
export function PixelKitten({
  isPlaying,
  coat,
  size,
  facing,
  vibe = 'default',
  trackKey,
}: PixelKittenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef(0);
  const reactionIdxRef = useRef(0);
  const reactionRef = useRef<ClickReaction | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const idlePoseRef = useRef<IdlePose>('loaf');
  const lastTrackKeyRef = useRef<string | undefined>(trackKey);
  const particleIdRef = useRef(1);

  const [animClass, setAnimClass] = useState<string>('');
  const [particles, setParticles] = useState<FloatingParticle[]>([]);

  const spawnBurst = (glyphs: string[], colors: string[], count = 1) => {
    const newItems: FloatingParticle[] = [];
    for (let i = 0; i < count; i++) {
      const id = particleIdRef.current++;
      newItems.push({
        id,
        x: (Math.random() - 0.5) * (size * 0.65) + (i - (count - 1) / 2) * 10,
        glyph: glyphs[Math.floor(Math.random() * glyphs.length)],
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
    setParticles((prev) => [...prev.slice(-4), ...newItems]);
    for (const item of newItems) {
      window.setTimeout(() => {
        setParticles((prev) => prev.filter((p) => p.id !== item.id));
      }, 2000);
    }
  };

  const triggerReaction = (kind: ClickReaction, burst?: { glyphs: string[]; colors: string[]; count?: number }) => {
    reactionRef.current = kind;
    setAnimClass(
      kind === 'hop'
        ? 'kitten-hop'
        : kind === 'spin'
          ? 'kitten-spin'
          : kind === 'purr'
            ? 'kitten-purr'
            : kind === 'stretch'
              ? 'kitten-stretch'
              : 'kitten-wave',
    );
    if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => {
      reactionRef.current = null;
      setAnimClass('');
    }, 1150);

    if (burst) {
      spawnBurst(burst.glyphs, burst.colors, burst.count ?? 2);
    }
  };

  // Cycle custom idle poses gently when paused (loaf -> groom -> lookaround)
  useEffect(() => {
    if (isPlaying) return;
    let idx = 0;
    const timer = window.setInterval(() => {
      idx = (idx + 1) % IDLE_POSES.length;
      idlePoseRef.current = IDLE_POSES[idx];
    }, 5200);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  // Surprise reaction when the song changes
  useEffect(() => {
    if (!trackKey || trackKey === lastTrackKeyRef.current) return;
    lastTrackKeyRef.current = trackKey;
    const cfg = VIBE_PARTICLES[vibe];
    triggerReaction(vibe === 'hype' || vibe === 'groovy' ? 'hop' : vibe === 'love' ? 'purr' : 'wave', {
      glyphs: cfg.glyphs,
      colors: cfg.colors,
      count: 2,
    });
  }, [trackKey, vibe]);

  // Ambient vibe-matched particles (playing) or sleepy Zs / idle blinks (paused)
  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (prefersReduced) return;

    const cfg = VIBE_PARTICLES[vibe];
    const intervalMs = isPlaying ? cfg.intervalMs : 2500;
    const timer = window.setInterval(() => {
      if (isPlaying) {
        spawnBurst(cfg.glyphs, cfg.colors, 1);
      } else if (idlePoseRef.current === 'loaf') {
        spawnBurst(['z', 'Z'], ['#9aa4b8', '#b8c0d1'], 1);
      } else if (idlePoseRef.current === 'groom') {
        spawnBurst(['·', '⋆'], ['#e6dcd0'], 1);
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, vibe, size]);

  // Animate pixel-art kitten sprite on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = GRID;
    canvas.height = GRID;

    const pal = COAT_PALETTES[coat];
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const px = (x: number, y: number, color: string, w = 1, h = 1) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };

    const drawKittenFrame = (tick: number) => {
      ctx.clearRect(0, 0, GRID, GRID);
      const reaction = reactionRef.current;
      const idlePose = idlePoseRef.current;

      // Vibe-specific bounce, tilt, and ear posture
      let bob = 0;
      let swayX = 0;
      let earDroop = 0;
      let headY = 6;
      const bodyY = 13;

      if (isPlaying && !prefersReduced) {
        if (vibe === 'hype') {
          bob = tick % 2 === 0 ? -1 : 1;
        } else if (vibe === 'groovy') {
          bob = tick % 4 < 2 ? 1 : 0;
          swayX = tick % 4 === 0 ? -1 : tick % 4 === 2 ? 1 : 0;
        } else if (vibe === 'sad') {
          bob = tick % 8 < 4 ? 1 : 0;
          earDroop = 1;
        } else if (vibe === 'chill' || vibe === 'night') {
          bob = tick % 6 < 3 ? 1 : 0;
        } else {
          bob = tick % 4 === 1 || tick % 4 === 2 ? 1 : 0;
        }
        headY = 6 + bob;
      } else {
        headY = idlePose === 'loaf' ? 8 : 7;
      }

      if (reaction === 'stretch') headY -= 1;

      const tailPhase = prefersReduced
        ? 0
        : isPlaying
          ? vibe === 'hype' || vibe === 'groovy'
            ? tick % 4
            : Math.floor(tick / 2) % 4
          : Math.floor(tick / 4) % 2;

      const blinking =
        !prefersReduced &&
        (reaction === 'purr' ||
          (!isPlaying && idlePose === 'loaf') ||
          tick % 19 === 0 ||
          (vibe === 'sad' && tick % 9 < 3));

      // Ground contact shadow
      px(6, 22, 'rgba(0,0,0,0.34)', 12, 1);
      px(8, 23, 'rgba(0,0,0,0.2)', 8, 1);

      // Animated tail
      const tx = 16;
      const ty = 19;
      if (tailPhase === 0) {
        px(tx, ty, pal.outline, 3, 2);
        px(tx + 2, ty - 2, pal.outline, 2, 3);
        px(tx + 3, ty - 4, pal.outline, 2, 3);
        px(tx, ty, pal.patch, 2, 1);
        px(tx + 2, ty - 1, pal.body, 1, 2);
        px(tx + 3, ty - 3, pal.patch, 1, 2);
      } else if (tailPhase === 1) {
        px(tx, ty, pal.outline, 4, 2);
        px(tx + 3, ty - 2, pal.outline, 2, 3);
        px(tx + 4, ty - 3, pal.outline, 2, 2);
        px(tx, ty, pal.body, 3, 1);
        px(tx + 3, ty - 1, pal.patch, 1, 2);
        px(tx + 4, ty - 2, pal.patch, 1, 1);
      } else if (tailPhase === 2) {
        px(tx, ty, pal.outline, 3, 2);
        px(tx + 2, ty - 3, pal.outline, 2, 4);
        px(tx + 1, ty - 5, pal.outline, 2, 3);
        px(tx, ty, pal.body, 2, 1);
        px(tx + 2, ty - 2, pal.body, 1, 3);
        px(tx + 1, ty - 4, pal.patch, 1, 2);
      } else {
        px(tx, ty, pal.outline, 4, 2);
        px(tx + 3, ty - 1, pal.outline, 2, 2);
        px(tx + 4, ty - 4, pal.outline, 2, 4);
        px(tx, ty, pal.patch, 3, 1);
        px(tx + 3, ty, pal.body, 1, 1);
        px(tx + 4, ty - 3, pal.patch, 1, 2);
      }

      // Seated / loaf body silhouette
      const bodyTop = !isPlaying && idlePose === 'loaf' ? bodyY + 1 : bodyY;
      px(7, bodyTop, pal.outline, 10, 21 - bodyTop);
      px(6, bodyTop + 2, pal.outline, 12, 19 - bodyTop);
      px(7, 21, pal.outline, 10, 1);
      px(8, bodyTop, pal.body, 8, 21 - bodyTop);
      px(7, bodyTop + 2, pal.body, 10, 18 - bodyTop);
      px(13, bodyTop + 2, pal.shade, 4, 5);
      px(13, bodyTop + 1, pal.patch, 3, 3);
      px(7, bodyTop + 3, pal.patch, 2, 2);
      px(9, bodyTop + 1, pal.belly, 4, 5);

      // Paws (waving, grooming, or neatly tucked)
      if (reaction === 'wave' || (!isPlaying && idlePose === 'groom' && tick % 4 < 2)) {
        const pawLiftY = tick % 2 === 0 ? headY + 4 : headY + 5;
        px(4, pawLiftY, pal.outline, 3, 3);
        px(5, pawLiftY + 1, pal.belly, 1, 1);
        px(12, 20, pal.outline, 3, 2);
        px(12, 20, pal.belly, 2, 1);
      } else if (isPlaying && vibe === 'groovy') {
        const tapL = tick % 2 === 0 ? 19 : 20;
        const tapR = tick % 2 === 0 ? 20 : 19;
        px(8, tapL, pal.outline, 3, 2);
        px(12, tapR, pal.outline, 3, 2);
        px(8, tapL, pal.belly, 2, 1);
        px(12, tapR, pal.belly, 2, 1);
      } else {
        px(8, 20, pal.outline, 3, 2);
        px(12, 20, pal.outline, 3, 2);
        px(8, 20, pal.belly, 2, 1);
        px(12, 20, pal.belly, 2, 1);
      }

      // Collar + gold bell
      px(8, bodyTop, '#b64a44', 8, 1);
      px(10, bodyTop, '#f0b84d', 2, 1);

      // Ears (drooped on sad vibe, occasional flick when active)
      const hx = 6 + swayX;
      const earFlick = isPlaying && !prefersReduced && tick % 13 === 3 ? 1 : 0;
      px(hx + 1, headY - 3 + earDroop + earFlick, pal.outline, 3, 4 - earDroop - earFlick);
      px(hx + 2, headY - 2 + earDroop + earFlick, pal.patch, 1, Math.max(1, 2 - earDroop - earFlick));
      px(hx + 2, headY - 1, pal.earInner, 1, 1);

      px(hx + 8, headY - 3 + earDroop, pal.outline, 3, 4 - earDroop);
      px(hx + 9, headY - 2 + earDroop, pal.body, 1, Math.max(1, 2 - earDroop));
      px(hx + 9, headY - 1, pal.earInner, 1, 1);

      // Head outline & fill
      px(hx, headY, pal.outline, 12, 7);
      px(hx + 1, headY - 1, pal.outline, 10, 9);
      px(hx + 1, headY, pal.body, 10, 7);
      px(hx + 2, headY + 7, pal.body, 8, 1);
      px(hx + 1, headY, pal.patch, 4, 2);
      px(hx + 5, headY, pal.shade, 2, 1);
      px(hx + 9, headY + 1, pal.shade, 2, 2);

      // Extra rosy blush on love/purr
      const blushColor = reaction === 'purr' || vibe === 'love' ? '#eb7f84' : pal.cheek;
      px(hx + 1, headY + 4, blushColor, reaction === 'purr' || vibe === 'love' ? 2 : 1, 1);
      px(hx + (reaction === 'purr' || vibe === 'love' ? 9 : 10), headY + 4, blushColor, reaction === 'purr' || vibe === 'love' ? 2 : 1, 1);

      // Eyes (glancing when looking around idle, happy ^ ^ when purring, glowing on hype)
      const lookOffset = !isPlaying && idlePose === 'lookaround' ? (tick % 8 < 4 ? -1 : 1) : 0;
      if (reaction === 'purr') {
        px(hx + 2, headY + 3, pal.outline, 1, 1);
        px(hx + 3, headY + 2, pal.outline, 1, 1);
        px(hx + 8, headY + 2, pal.outline, 1, 1);
        px(hx + 9, headY + 3, pal.outline, 1, 1);
      } else if (blinking) {
        px(hx + 2, headY + 3, pal.outline, 2, 1);
        px(hx + 7, headY + 3, pal.outline, 2, 1);
      } else {
        const eyeCol = vibe === 'hype' ? '#f5b841' : pal.eye;
        px(hx + 2 + lookOffset, headY + 2, eyeCol, 2, 2);
        px(hx + 7 + lookOffset, headY + 2, eyeCol, 2, 2);
        px(hx + 2 + lookOffset, headY + 2, '#ffffff', 1, 1);
        px(hx + 7 + lookOffset, headY + 2, '#ffffff', 1, 1);
      }

      // Cute nose & tiny whiskers
      px(hx + 5, headY + 4, pal.nose, 1, 1);
      px(hx - 1, headY + 3, pal.shade, 1, 1);
      px(hx - 1, headY + 5, pal.shade, 1, 1);
      px(hx + 12, headY + 3, pal.shade, 1, 1);
      px(hx + 12, headY + 5, pal.shade, 1, 1);

      // Tiny sad rain tear pixel on sad vibe
      if (isPlaying && vibe === 'sad' && tick % 6 < 3) {
        px(hx + 3, headY + 4 + (tick % 2), '#88b4e8', 1, 1);
      }
    };

    drawKittenFrame(frameRef.current);

    if (prefersReduced) return;
    const speedMs = isPlaying
      ? vibe === 'hype'
        ? 125
        : vibe === 'groovy'
          ? 145
          : vibe === 'sad'
            ? 270
            : 185
      : 290;

    const timer = window.setInterval(() => {
      frameRef.current += 1;
      drawKittenFrame(frameRef.current);
    }, speedMs);

    return () => window.clearInterval(timer);
  }, [coat, isPlaying, vibe]);

  const handlePet = () => {
    const kind = CLICK_REACTIONS[reactionIdxRef.current % CLICK_REACTIONS.length];
    reactionIdxRef.current += 1;
    const burstMap: Record<ClickReaction, { glyphs: string[]; colors: string[]; count: number }> = {
      purr: { glyphs: ['♥', '♡'], colors: ['#eb7a7a', '#f5b0b6'], count: 2 },
      hop: { glyphs: ['✦', '♪'], colors: ['#f5b841', '#f2ead8'], count: 2 },
      wave: { glyphs: ['♪', '♫'], colors: ['#eae5d9', '#f0b84d'], count: 1 },
      stretch: { glyphs: ['~', '⋆'], colors: ['#c8d8d0', '#f0e6d2'], count: 2 },
      spin: { glyphs: ['★', '✦'], colors: ['#f5b841', '#f2ead8'], count: 3 },
    };
    triggerReaction(kind, burstMap[kind]);
  };

  useEffect(() => {
    return () => {
      if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    };
  }, []);

  return (
    <div
      className="relative flex items-end justify-center shrink-0 select-none widget-no-drag"
      style={{ width: size, height: size }}
    >
      {/* Floating retro pixel particles (vibe notes, hearts, stars, sleepy Zs) */}
      <div className="pointer-events-none absolute -top-5 left-0 right-0 flex justify-center overflow-visible">
        {particles.map((p) => (
          <span
            key={p.id}
            aria-hidden="true"
            className="pixel-particle font-pixel text-[11px] leading-none absolute drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]"
            style={{
              left: `calc(50% + ${Math.round(p.x)}px)`,
              color: p.color,
            }}
          >
            {p.glyph}
          </span>
        ))}
      </div>

      <button
        type="button"
        onClick={handlePet}
        title={`Click to interact (${vibe} vibe)`}
        aria-label="Interact with the sitting pixel kitten"
        className={`relative p-0 m-0 border-0 bg-transparent cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/80 ${animClass}`}
        style={{ width: size, height: size }}
      >
        <canvas
          ref={canvasRef}
          className="pixelated-canvas block w-full h-full drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)]"
          style={{
            transform: facing === 'right' ? 'scaleX(-1)' : 'none',
          }}
        />
      </button>
    </div>
  );
}
