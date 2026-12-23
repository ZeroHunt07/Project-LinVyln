import { useEffect, useRef } from 'react';
import type { DiskRpm } from '../types';

interface PixelVinylDiskProps {
  artUrl: string | null;
  isPlaying: boolean;
  diskSize: number;
  pixelGrid: number;
  rpm: DiskRpm;
  crtScanlines?: boolean;
  floatAnimation?: boolean;
  trackKey?: string;
  cropBox?: { sx: number; sy: number; sw: number; sh: number };
  onTogglePlay: () => void;
  title?: string;
}

/**
 * Renders a crisp pixel-art rotating vinyl record onto a low-res offscreen grid
 * and upscales with nearest-neighbor sampling so every pixel stays razor-sharp
 * while the grooves and center album cover spin smoothly inside the circle.
 */
export function PixelVinylDisk({
  artUrl,
  isPlaying,
  diskSize,
  pixelGrid,
  rpm,
  crtScanlines = false,
  floatAnimation = true,
  trackKey,
  cropBox,
  onTogglePlay,
  title = 'Vinyl Disk',
}: PixelVinylDiskProps) {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const coverCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef(0);
  const velocityRef = useRef(isPlaying ? 1 : 0);
  const lastTimeRef = useRef<number | null>(null);
  const imageLoadedRef = useRef(false);

  // Pre-render the album artwork into a square working canvas whenever artUrl or cropBox changes
  useEffect(() => {
    imageLoadedRef.current = false;
    const coverCanvas = document.createElement('canvas');
    coverCanvas.width = 160;
    coverCanvas.height = 160;
    const cctx = coverCanvas.getContext('2d');
    if (!cctx) return;

    // Fallback retro concentric amber-indigo pattern if no image loads
    const drawFallbackArt = () => {
      cctx.clearRect(0, 0, 160, 160);
      cctx.fillStyle = '#1f283d';
      cctx.fillRect(0, 0, 160, 160);
      cctx.fillStyle = '#e09a4e';
      cctx.beginPath();
      cctx.arc(80, 92, 42, 0, Math.PI * 2);
      cctx.fill();
      cctx.fillStyle = '#151c2d';
      cctx.fillRect(0, 96, 160, 64);
      cctx.fillStyle = '#d47c55';
      cctx.fillRect(0, 94, 160, 6);
      cctx.fillStyle = '#f1cb88';
      cctx.fillRect(46, 108, 68, 4);
      cctx.fillRect(58, 120, 44, 4);
      coverCanvasRef.current = coverCanvas;
      imageLoadedRef.current = true;
    };

    if (!artUrl) {
      drawFallbackArt();
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      if (cancelled) return;
      cctx.clearRect(0, 0, 160, 160);
      cctx.imageSmoothingEnabled = true;

      if (cropBox) {
        const sx = cropBox.sx * img.naturalWidth;
        const sy = cropBox.sy * img.naturalHeight;
        const sw = cropBox.sw * img.naturalWidth;
        const sh = cropBox.sh * img.naturalHeight;
        cctx.drawImage(img, sx, sy, sw, sh, 0, 0, 160, 160);
      } else {
        // Center-crop square cover
        const size = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - size) / 2;
        const sy = (img.naturalHeight - size) / 2;
        cctx.drawImage(img, sx, sy, size, size, 0, 0, 160, 160);
      }

      // Slight retro warmth/contrast punch so pixelated cover pops inside the dark vinyl
      try {
        const imgData = cctx.getImageData(0, 0, 160, 160);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          d[i] = Math.min(255, Math.max(0, Math.round((d[i] - 128) * 1.12 + 132)));
          d[i + 1] = Math.min(255, Math.max(0, Math.round((d[i + 1] - 128) * 1.1 + 130)));
          d[i + 2] = Math.min(255, Math.max(0, Math.round((d[i + 2] - 128) * 1.08 + 128)));
        }
        cctx.putImageData(imgData, 0, 0);
      } catch {
        // Ignore if tainted
      }

      coverCanvasRef.current = coverCanvas;
      imageLoadedRef.current = true;
    };

    img.onerror = () => {
      if (!cancelled) drawFallbackArt();
    };

    img.src = artUrl;

    return () => {
      cancelled = true;
    };
  }, [artUrl, cropBox]);

  useEffect(() => {
    const display = displayCanvasRef.current;
    if (!display) return;
    const dctx = display.getContext('2d');
    if (!dctx) return;

    const offscreen = offscreenCanvasRef.current ?? document.createElement('canvas');
    offscreenCanvasRef.current = offscreen;

    const g = Math.max(32, Math.min(160, Math.round(pixelGrid)));
    offscreen.width = g;
    offscreen.height = g;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;

    // Precompute static vinyl base geometry for fast pixel-crisp rendering
    const half = g / 2;
    const outerR = half - 1;
    const grooveInnerR = outerR * 0.455;
    const labelOuterR = outerR * 0.445;
    const spindleR = Math.max(1.8, outerR * 0.068);

    // Precompute per-pixel polar info for the vinyl ring so rotation stays silky smooth
    const ringPixels: Array<{
      idx: number;
      rNorm: number;
      theta: number;
      ringTone: number;
      isRim: boolean;
      isInnerEdge: boolean;
      isRunout: boolean;
    }> = [];

    for (let y = 0; y < g; y++) {
      for (let x = 0; x < g; x++) {
        const dx = x + 0.5 - half;
        const dy = y + 0.5 - half;
        const r = Math.hypot(dx, dy);
        if (r > outerR || r < grooveInnerR) continue;
        const theta = Math.atan2(dy, dx);
        const rNorm = (r - grooveInnerR) / (outerR - grooveInnerR);
        const ringBand = Math.floor(r * 1.15) % 3;
        const isRim = r >= outerR - 1.25;
        const isInnerEdge = r <= grooveInnerR + 1.0;
        const isRunout = r < grooveInnerR + outerR * 0.065;
        ringPixels.push({
          idx: (y * g + x) * 4,
          rNorm,
          theta,
          ringTone: ringBand,
          isRim,
          isInnerEdge,
          isRunout,
        });
      }
    }

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    // Scale physical RPM to a pleasant visual spin speed on screen
    const targetAngularSpeed = rpm === 33 ? 1.15 : rpm === 45 ? 1.6 : 2.35;

    let rafId = 0;

    const renderFrame = (now: number) => {
      if (lastTimeRef.current === null) lastTimeRef.current = now;
      const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;

      // Smooth turntable inertia spin-up / spin-down
      const targetVel = isPlaying ? 1 : 0;
      velocityRef.current += (targetVel - velocityRef.current) * Math.min(1, dt * 4.5);
      if (Math.abs(targetVel - velocityRef.current) < 0.002) velocityRef.current = targetVel;

      if (!prefersReduced) {
        angleRef.current = (angleRef.current + dt * targetAngularSpeed * velocityRef.current) % (Math.PI * 2);
      }
      const angle = angleRef.current;

      // 1. Clear low-res grid completely (true alpha transparency outside the disk)
      ctx.clearRect(0, 0, g, g);

      // 2. Draw rotating center album cover first (clipped tightly to labelOuterR circle)
      if (imageLoadedRef.current && coverCanvasRef.current) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(half, half, labelOuterR + 0.5, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(half, half);
        ctx.rotate(angle);
        ctx.imageSmoothingEnabled = true;
        const drawSize = labelOuterR * 2.08;
        ctx.drawImage(coverCanvasRef.current, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.restore();
      }

      // Snap label pixels directly into our ImageData buffer and composite crisp vinyl ring around it
      const frameImg = ctx.getImageData(0, 0, g, g);
      const px = frameImg.data;

      // Punch clean circular mask for spindle hole + hard alpha quantization for crisp pixel edges
      for (let y = 0; y < g; y++) {
        for (let x = 0; x < g; x++) {
          const dx = x + 0.5 - half;
          const dy = y + 0.5 - half;
          const r = Math.hypot(dx, dy);
          const idx = (y * g + x) * 4;

          if (r > outerR || r < spindleR) {
            px[idx + 3] = 0;
          } else if (r < spindleR + 1.0) {
            // Crisp dark rim around transparent center spindle hole
            px[idx] = 20;
            px[idx + 1] = 22;
            px[idx + 2] = 27;
            px[idx + 3] = 255;
          } else if (r <= labelOuterR) {
            // Quantize slightly for crisp retro pixel art palette feel
            px[idx] = Math.round(px[idx] / 12) * 12;
            px[idx + 1] = Math.round(px[idx + 1] / 12) * 12;
            px[idx + 2] = Math.round(px[idx + 2] / 12) * 12;
            px[idx + 3] = 255;
          } else {
            px[idx + 3] = 0;
          }
        }
      }

      // 3. Draw concentric vinyl grooves with rotating micro-texture & specular light bands
      const sheenA = -0.78; // Top-left light source
      const sheenB = 2.36; // Opposite specular arc

      for (let i = 0; i < ringPixels.length; i++) {
        const p = ringPixels[i];
        const idx = p.idx;

        if (p.isRim) {
          // Outer edge border with subtle upper-left highlight
          const rimLight = Math.cos(p.theta - sheenA) * 0.5 + 0.5;
          const v = Math.round(12 + rimLight * 36);
          px[idx] = v;
          px[idx + 1] = v + 2;
          px[idx + 2] = v + 5;
          px[idx + 3] = 255;
          continue;
        }

        if (p.isInnerEdge) {
          // Thin warm bezel ring separating vinyl from center album art
          px[idx] = 52;
          px[idx + 1] = 48;
          px[idx + 2] = 44;
          px[idx + 3] = 255;
          continue;
        }

        // Base deep obsidian vinyl tone per groove band
        let base = p.isRunout ? 13 : p.ringTone === 0 ? 18 : p.ringTone === 1 ? 26 : 34;

        // Dual directional specular sheen arcs (authentic vinyl sheen)
        const dA = Math.abs(Math.atan2(Math.sin(p.theta - sheenA), Math.cos(p.theta - sheenA)));
        const dB = Math.abs(Math.atan2(Math.sin(p.theta - sheenB), Math.cos(p.theta - sheenB)));
        const arc = Math.max(
          Math.max(0, 1 - dA / 0.52),
          Math.max(0, 1 - dB / 0.44),
        );
        const sheenBoost = Math.pow(arc, 1.8) * (p.isRunout ? 22 : 52);

        // Subtle rotating groove notch / dust grain so the spin velocity reads immediately
        const rotTheta = p.theta - angle;
        const sparkle =
          Math.sin(rotTheta * 3 + p.rNorm * 14) > 0.94 && !p.isRunout ? 18 : 0;
        const labelNotch =
          p.isRunout && Math.abs(Math.atan2(Math.sin(rotTheta), Math.cos(rotTheta))) < 0.14 ? 72 : 0;

        // Track-divider subtle darker rings
        const trackBreak =
          Math.abs(p.rNorm - 0.34) < 0.035 || Math.abs(p.rNorm - 0.68) < 0.035 ? -8 : 0;

        const rCol = Math.min(255, Math.max(8, Math.round(base + sheenBoost + sparkle + labelNotch * 1.15 + trackBreak)));
        const gCol = Math.min(255, Math.max(8, Math.round(base + 1 + sheenBoost * 0.96 + sparkle + labelNotch * 0.8 + trackBreak)));
        const bCol = Math.min(255, Math.max(10, Math.round(base + 4 + sheenBoost * 0.9 + sparkle * 1.05 + labelNotch * 0.35 + trackBreak)));

        px[idx] = rCol;
        px[idx + 1] = gCol;
        px[idx + 2] = bCol;
        px[idx + 3] = 255;
      }

      ctx.putImageData(frameImg, 0, 0);

      // 4. Nearest-neighbor upscale onto display canvas
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(diskSize * dpr);
      if (display.width !== targetW || display.height !== targetW) {
        display.width = targetW;
        display.height = targetW;
      }
      dctx.clearRect(0, 0, display.width, display.height);
      dctx.imageSmoothingEnabled = false;
      dctx.drawImage(offscreen, 0, 0, display.width, display.height);

      rafId = window.requestAnimationFrame(renderFrame);
    };

    lastTimeRef.current = null;
    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [diskSize, pixelGrid, rpm, isPlaying]);

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${
        floatAnimation && isPlaying ? 'disk-float-active' : ''
      }`}
      style={{ width: diskSize, height: diskSize }}
    >
      <button
        key={trackKey || 'default-disk'}
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
        title={isPlaying ? 'Click to pause (Space)' : 'Click to play (Space)'}
        className={`group relative flex items-center justify-center rounded-full bg-transparent p-0 border-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 focus-visible:ring-offset-4 focus-visible:ring-offset-transparent transition-transform duration-150 active:scale-95 widget-no-drag ${
          trackKey ? 'track-swap-pop' : ''
        }`}
        style={{ width: diskSize, height: diskSize }}
      >
        <canvas
          ref={displayCanvasRef}
          className="pixelated-canvas block w-full h-full drop-shadow-[0_18px_36px_rgba(0,0,0,0.58)]"
        />
        {crtScanlines && (
          <span
            aria-hidden="true"
            className="crt-scanlines pointer-events-none absolute inset-0 rounded-full opacity-60"
          />
        )}
      </button>
    </div>
  );
}
