/**
 * Generates a 100% self-contained, zero-network-required widget.html for the
 * Linux native Electron app with:
 * - Pointer-driven dragging & smooth corner glide
 * - Vibe-reactive pixel kitten (hype, sad, chill, night, love, groovy)
 * - 5 click reactions (purr, hop, wave, stretch, spin) + song-change surprise
 * - 3 custom idle poses when paused (loaf, groom, look around)
 * - Always-visible song name in compact corner mode
 */
export function buildStandaloneWidgetHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SpinPix</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: transparent !important;
      font-family: ui-monospace, "IBM Plex Mono", "DejaVu Sans Mono", monospace;
      color: #eae5d9;
      user-select: none;
    }
    body.solid-bg { background: #0d0f12 !important; }
    #stage {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      position: relative;
      padding: 6px 8px 8px;
      cursor: grab;
    }
    #stage.dragging { cursor: grabbing; }
    #pair {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 10px;
      transition: gap 0.25s ease, transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #pair.flip { flex-direction: row-reverse; }
    #disk-wrap {
      position: relative;
      width: 136px;
      height: 136px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1), height 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #disk-wrap.floating { animation: disk-float 3.6s ease-in-out infinite; }
    #disk-btn, #kitten-btn {
      border: 0;
      background: transparent;
      padding: 0;
      cursor: grab;
      outline: none;
      width: 100%;
      height: 100%;
    }
    #stage.dragging #disk-btn, #stage.dragging #kitten-btn { cursor: grabbing; }
    #disk-btn:active { transform: scale(0.96); }
    canvas {
      display: block;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      pointer-events: none;
    }
    #disk-canvas {
      width: 100%;
      height: 100%;
      filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.6));
    }
    #kitten-wrap {
      position: relative;
      width: 56px;
      height: 56px;
      flex-shrink: 0;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1), height 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #kitten-canvas {
      width: 100%;
      height: 100%;
      filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.55));
    }
    #kitten-canvas.facing-right { transform: scaleX(-1); }
    #kitten-btn.hop { animation: kitten-hop 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }
    #kitten-btn.purr { animation: kitten-purr 180ms ease-in-out 4; }
    #kitten-btn.spin { animation: kitten-spin 520ms cubic-bezier(0.22, 1, 0.36, 1) both; }
    #kitten-btn.stretch { animation: kitten-stretch 650ms ease-in-out both; }
    #kitten-btn.wave { animation: kitten-wave 380ms ease-in-out 2; }
    #particles {
      position: absolute;
      top: -18px;
      left: 0;
      right: 0;
      pointer-events: none;
      overflow: visible;
    }
    .particle {
      position: absolute;
      font-size: 13px;
      font-weight: bold;
      line-height: 1;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
      animation: rise 1.95s ease-out forwards;
    }
    #info {
      margin-top: 6px;
      max-width: 96%;
      text-align: center;
      pointer-events: none;
    }
    #track-title {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.03em;
      color: #f2ead8;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.95), 0 0 2px rgba(0, 0, 0, 0.95);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #track-sub {
      margin-top: 2px;
      font-size: 10px;
      color: #c5bdb0;
      text-shadow: 0 1px 5px rgba(0, 0, 0, 0.95);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #lyrics {
      margin-top: 4px;
      width: 96%;
      text-align: center;
      font-size: 11px;
      color: #f0b84d;
      text-shadow: 0 1px 5px rgba(0, 0, 0, 0.98);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-height: 14px;
      pointer-events: none;
    }
    #controls {
      margin-top: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      opacity: 0;
      transform: translateY(4px);
      transition: opacity 0.16s ease, transform 0.16s ease;
    }
    body:hover #controls,
    body.show-controls #controls {
      opacity: 1;
      transform: translateY(0);
    }
    .ctl {
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(16, 18, 24, 0.9);
      color: #eae5d9;
      font-family: inherit;
      font-size: 11px;
      height: 24px;
      min-width: 24px;
      padding: 0 7px;
      cursor: pointer;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 3px;
    }
    .ctl:hover { color: #f0b84d; border-color: rgba(240, 184, 77, 0.7); }
    .ctl:active { transform: scale(0.94); }
    .ctl-play { color: #f0b84d; min-width: 28px; }

    /* Compact corner mode: disk + kitten + song name ALWAYS visible! */
    body.corner #track-sub,
    body.corner #lyrics { display: none; }
    body.corner #info { margin-top: 4px; max-width: 96%; }
    body.corner #track-title { font-size: 11px; }
    body.corner #pair { gap: 4px; }
    body.corner #disk-wrap { width: 108px; height: 108px; }
    body.corner #kitten-wrap { width: 46px; height: 46px; }
    body.corner #controls {
      position: fixed;
      bottom: 4px;
      left: 50%;
      transform: translateX(-50%) translateY(4px);
      margin-top: 0;
    }
    body.corner:hover #controls,
    body.corner.show-controls #controls {
      transform: translateX(-50%) translateY(0);
    }
    @keyframes disk-float {
      0%, 100% { transform: translate3d(0, 0, 0); }
      50% { transform: translate3d(0, -5px, 0); }
    }
    @keyframes kitten-hop {
      0% { transform: translate3d(0, 0, 0) scale(1); }
      35% { transform: translate3d(0, -8px, 0) scale(1.05, 0.96); }
      65% { transform: translate3d(0, 0, 0) scale(0.97, 1.03); }
      100% { transform: translate3d(0, 0, 0) scale(1); }
    }
    @keyframes kitten-purr {
      0%, 100% { transform: translate3d(0, 0, 0); }
      25% { transform: translate3d(-1.5px, 0, 0) scale(1.03, 0.98); }
      75% { transform: translate3d(1.5px, 0, 0) scale(1.03, 0.98); }
    }
    @keyframes kitten-spin {
      0% { transform: rotate(0deg) scale(1); }
      40% { transform: rotate(180deg) translate3d(0, -6px, 0) scale(1.06); }
      100% { transform: rotate(360deg) scale(1); }
    }
    @keyframes kitten-stretch {
      0%, 100% { transform: scale(1, 1); }
      45% { transform: scale(1.12, 0.88) translate3d(0, 2px, 0); }
      75% { transform: scale(0.95, 1.1) translate3d(0, -2px, 0); }
    }
    @keyframes kitten-wave {
      0%, 100% { transform: rotate(0deg); }
      30% { transform: rotate(-7deg); }
      70% { transform: rotate(7deg); }
    }
    @keyframes rise {
      0% { transform: translate3d(0, 4px, 0) scale(0.8); opacity: 0; }
      20% { opacity: 1; }
      100% { transform: translate3d(4px, -34px, 0) scale(0.9); opacity: 0; }
    }
  </style>
</head>
<body>
  <div id="stage">
    <div id="pair" class="flip">
      <div id="disk-wrap" class="floating">
        <button id="disk-btn" title="Drag to move · Click to Play/Pause · Scroll to Skip">
          <canvas id="disk-canvas"></canvas>
        </button>
      </div>
      <div id="kitten-wrap">
        <div id="particles"></div>
        <button id="kitten-btn" title="Click to interact · Drag to move">
          <canvas id="kitten-canvas" class="facing-right"></canvas>
        </button>
      </div>
    </div>

    <div id="info">
      <div id="track-title">SpinPix</div>
      <div id="track-sub">Waiting for Spotify…</div>
    </div>
    <div id="lyrics"></div>

    <div id="controls">
      <button class="ctl" id="btn-prev" title="Previous track (Left Arrow)">◀</button>
      <button class="ctl ctl-play" id="btn-play" title="Play / Pause (Space)">⏯</button>
      <button class="ctl" id="btn-next" title="Next track (Right Arrow)">▶</button>
      <button class="ctl" id="btn-corner" title="Snap to bottom-right corner (D)">↘</button>
      <button class="ctl" id="btn-coat" title="Switch kitten coat">Cat</button>
      <button class="ctl" id="btn-close" title="Quit SpinPix">×</button>
    </div>
  </div>

  <script>
    (function () {
      const api = window.spinpixNative || null;
      const stage = document.getElementById('stage');
      const diskCanvas = document.getElementById('disk-canvas');
      const dctx = diskCanvas.getContext('2d');
      const kittenCanvas = document.getElementById('kitten-canvas');
      const kctx = kittenCanvas.getContext('2d');
      const diskWrap = document.getElementById('disk-wrap');
      const diskBtn = document.getElementById('disk-btn');
      const kittenBtn = document.getElementById('kitten-btn');
      const particlesEl = document.getElementById('particles');
      const titleEl = document.getElementById('track-title');
      const subEl = document.getElementById('track-sub');
      const lyricsEl = document.getElementById('lyrics');
      const cornerBtn = document.getElementById('btn-corner');

      if (new URLSearchParams(location.search).get('solid') === '1') {
        document.body.classList.add('solid-bg');
      }

      const COATS = ['calico', 'ginger', 'tuxedo', 'void'];
      const PALETTES = {
        calico: { body:'#f2ead8', shade:'#d5cbb5', patch:'#d97a38', belly:'#fbf6ea', ear:'#d98a82', eye:'#1c1f24', nose:'#d67874', out:'#14161a', cheek:'#e6a095' },
        ginger: { body:'#df8c46', shade:'#b9692d', patch:'#c26d2c', belly:'#f5dfc0', ear:'#e09386', eye:'#1b1d20', nose:'#cb6d66', out:'#1c130e', cheek:'#eb9d86' },
        tuxedo: { body:'#22262e', shade:'#16191f', patch:'#2d323d', belly:'#ece8df', ear:'#c87c78', eye:'#e8b954', nose:'#d4807b', out:'#0d0e11', cheek:'#9c6360' },
        void:   { body:'#181b21', shade:'#101216', patch:'#242933', belly:'#222730', ear:'#6b4d52', eye:'#f0b84d', nose:'#5e5563', out:'#090a0d', cheek:'#453542' },
      };

      const VIBE_PARTICLES = {
        hype:    { glyphs: ['!', '✦', '♪', '⚡'], colors: ['#f5b841', '#f07167', '#fff2cc'], ms: 900 },
        sad:     { glyphs: ['·', '˙', '~', '♪'], colors: ['#88b4e8', '#a9c7ea', '#c7d3e3'], ms: 1850 },
        chill:   { glyphs: ['~', '♪', '·', '⋆'], colors: ['#d8e2dc', '#e8d8b9', '#b8cfc8'], ms: 1800 },
        night:   { glyphs: ['✦', '⋆', '·', '☾'], colors: ['#e8d49b', '#c6cef0', '#f4ebd0'], ms: 1650 },
        love:    { glyphs: ['♥', '♡', '♪'],      colors: ['#eb7a7a', '#f2a2a8', '#ffd1d6'], ms: 1300 },
        groovy:  { glyphs: ['♫', '♪', '✦', '♩'], colors: ['#f0b84d', '#e59a6a', '#f2ead8'], ms: 1050 },
        default: { glyphs: ['♪', '♫'],           colors: ['#eae5d9', '#f0b84d'],            ms: 1500 },
      };

      function detectVibe(title, artist, album) {
        const s = (title + ' ' + artist + ' ' + album).toLowerCase();
        if (/\\b(sad|cry|crying|lonely|alone|rain|heartbreak|broken|tears?|miss you|gone|hurt|blue|sorrow|goodbye|empty|faded|pain)\\b/.test(s)) return 'sad';
        if (/\\b(love|heart|kiss|darling|sweet|forever|romance|romantic|crush|baby|honey|adore|lover|angel)\\b/.test(s)) return 'love';
        if (/\\b(phonk|rock|metal|rave|punk|edm|bass|hype|fire|beast|rage|power|party|banger|lit|wild|fast|hard|speed|burn|thunder|remix)\\b/.test(s)) return 'hype';
        if (/\\b(night|midnight|moon|stars?|dreams?|dreaming|neon|3am|2am|insomnia|dark|shadow|galaxy|space|cosmic|twilight|after hours)\\b/.test(s)) return 'night';
        if (/\\b(funk|disco|groove|groovy|dance|dancing|pop|retro|city|synth|soul|boogie|rhythm|beat|vibe|electric|summer|drive)\\b/.test(s)) return 'groovy';
        if (/\\b(lofi|lo-fi|ambient|jazz|piano|acoustic|calm|study|chill|breeze|coffee|soft|slow|gentle|peace|sunset|ocean|waves?|morning|tea)\\b/.test(s)) return 'chill';
        return 'default';
      }

      const REACTIONS = ['purr', 'hop', 'wave', 'stretch', 'spin'];
      const IDLE_POSES = ['loaf', 'groom', 'lookaround'];

      const state = {
        isPlaying: true,
        hasRealTrack: false,
        title: 'SpinPix',
        artist: 'Waiting for Spotify…',
        album: '',
        vibe: 'default',
        progressMs: 0,
        durationMs: 180000,
        artUrl: '',
        cornerMode: false,
        coatIdx: 0,
        lyrics: [],
        synced: false,
        lastLyricsId: '',
        lastTrackId: '',
        reactionIdx: 0,
        activeReaction: null,
        idlePoseIdx: 0,
      };

      // ---- Pointer-driven Window Dragging ----
      let dragging = false, dragMoved = false, startSX = 0, startSY = 0;
      stage.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || (e.target && e.target.closest && e.target.closest('#controls'))) return;
        dragging = true; dragMoved = false; startSX = e.screenX; startSY = e.screenY;
        if (api && api.dragStart) api.dragStart(e.screenX, e.screenY);
      });
      window.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        if (Math.hypot(e.screenX - startSX, e.screenY - startSY) >= 5) {
          dragMoved = true; stage.classList.add('dragging');
        }
        if (dragMoved && api && api.dragMove) api.dragMove(e.screenX, e.screenY);
      });
      function endDrag() {
        if (!dragging) return;
        dragging = false; stage.classList.remove('dragging');
        if (api && api.dragEnd) api.dragEnd();
      }
      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);

      window.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (api && api.openContextMenu) api.openContextMenu();
      });

      let lastWheelAt = 0;
      window.addEventListener('wheel', (e) => {
        const now = Date.now();
        if (now - lastWheelAt < 350 || Math.abs(e.deltaY) < 4) return;
        lastWheelAt = now;
        sendControl(e.deltaY > 0 ? 'next' : 'previous');
      }, { passive: true });

      document.body.classList.add('show-controls');
      setTimeout(() => document.body.classList.remove('show-controls'), 3500);

      // ---- Pixel Vinyl Disk Renderer ----
      const GRID = 72;
      const off = document.createElement('canvas'); off.width = GRID; off.height = GRID;
      const octx = off.getContext('2d');
      const coverCanvas = document.createElement('canvas'); coverCanvas.width = 128; coverCanvas.height = 128;
      const cctx = coverCanvas.getContext('2d');

      function drawDefaultCover() {
        cctx.clearRect(0, 0, 128, 128);
        cctx.fillStyle = '#1b2438'; cctx.fillRect(0, 0, 128, 128);
        cctx.fillStyle = '#df9a4f'; cctx.beginPath(); cctx.arc(64, 72, 32, 0, Math.PI * 2); cctx.fill();
        cctx.fillStyle = '#131a29'; cctx.fillRect(0, 74, 128, 54);
        cctx.fillStyle = '#d17854'; cctx.fillRect(0, 72, 128, 5);
        cctx.fillStyle = '#f2cc89'; cctx.fillRect(36, 86, 56, 4); cctx.fillRect(46, 96, 36, 3);
      }
      drawDefaultCover();

      function loadCover(url) {
        if (!url || url === state.artUrl) return;
        state.artUrl = url;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = function () {
          const s = Math.min(img.naturalWidth, img.naturalHeight);
          cctx.clearRect(0, 0, 128, 128);
          cctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 128, 128);
        };
        img.onerror = drawDefaultCover;
        img.src = url;
      }

      const half = GRID / 2, outerR = half - 1, grooveInnerR = outerR * 0.455, labelOuterR = outerR * 0.445, spindleR = Math.max(1.8, outerR * 0.068);
      const ringPixels = [];
      for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID; x++) {
          const dx = x + 0.5 - half, dy = y + 0.5 - half, r = Math.hypot(dx, dy);
          if (r > outerR || r < grooveInnerR) continue;
          ringPixels.push({ idx: (y * GRID + x) * 4, rNorm: (r - grooveInnerR) / (outerR - grooveInnerR), theta: Math.atan2(dy, dx), band: Math.floor(r * 1.15) % 3, isRim: r >= outerR - 1.25, isInner: r <= grooveInnerR + 1.0, isRunout: r < grooveInnerR + outerR * 0.065 });
        }
      }

      let angle = 0, vel = 1, lastTs = null;
      function renderDisk(ts) {
        if (lastTs === null) lastTs = ts;
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;
        vel += ((state.isPlaying ? 1 : 0) - vel) * Math.min(1, dt * 4.5);
        const speed = state.vibe === 'hype' ? 1.85 : state.vibe === 'sad' ? 0.9 : 1.25;
        angle = (angle + dt * speed * vel) % (Math.PI * 2);

        octx.clearRect(0, 0, GRID, GRID);
        octx.save(); octx.beginPath(); octx.arc(half, half, labelOuterR + 0.5, 0, Math.PI * 2); octx.clip();
        octx.translate(half, half); octx.rotate(angle);
        const ds = labelOuterR * 2.08;
        octx.drawImage(coverCanvas, -ds / 2, -ds / 2, ds, ds);
        octx.restore();

        const imgData = octx.getImageData(0, 0, GRID, GRID), px = imgData.data;
        for (let y = 0; y < GRID; y++) {
          for (let x = 0; x < GRID; x++) {
            const dx = x + 0.5 - half, dy = y + 0.5 - half, r = Math.hypot(dx, dy), idx = (y * GRID + x) * 4;
            if (r > outerR || r < spindleR) px[idx + 3] = 0;
            else if (r < spindleR + 1.0) { px[idx] = 20; px[idx + 1] = 22; px[idx + 2] = 27; px[idx + 3] = 255; }
            else if (r <= labelOuterR) { px[idx] = Math.round(px[idx] / 12) * 12; px[idx + 1] = Math.round(px[idx + 1] / 12) * 12; px[idx + 2] = Math.round(px[idx + 2] / 12) * 12; px[idx + 3] = 255; }
            else px[idx + 3] = 0;
          }
        }
        const sheenA = -0.78, sheenB = 2.36;
        for (let i = 0; i < ringPixels.length; i++) {
          const p = ringPixels[i], idx = p.idx;
          if (p.isRim) { const v = Math.round(12 + (Math.cos(p.theta - sheenA) * 0.5 + 0.5) * 38); px[idx] = v; px[idx + 1] = v + 2; px[idx + 2] = v + 5; px[idx + 3] = 255; continue; }
          if (p.isInner) { px[idx] = 52; px[idx + 1] = 48; px[idx + 2] = 44; px[idx + 3] = 255; continue; }
          const base = p.isRunout ? 14 : p.band === 0 ? 18 : p.band === 1 ? 26 : 34;
          const dA = Math.abs(Math.atan2(Math.sin(p.theta - sheenA), Math.cos(p.theta - sheenA)));
          const dB = Math.abs(Math.atan2(Math.sin(p.theta - sheenB), Math.cos(p.theta - sheenB)));
          const arc = Math.max(Math.max(0, 1 - dA / 0.52), Math.max(0, 1 - dB / 0.44));
          const sheen = Math.pow(arc, 1.8) * (p.isRunout ? 22 : 52);
          const rot = p.theta - angle;
          const spark = Math.sin(rot * 3 + p.rNorm * 14) > 0.94 && !p.isRunout ? 18 : 0;
          const notch = p.isRunout && Math.abs(Math.atan2(Math.sin(rot), Math.cos(rot))) < 0.14 ? 72 : 0;
          px[idx] = Math.min(255, Math.round(base + sheen + spark + notch * 1.15));
          px[idx + 1] = Math.min(255, Math.round(base + 1 + sheen * 0.96 + spark + notch * 0.8));
          px[idx + 2] = Math.min(255, Math.round(base + 4 + sheen * 0.9 + spark * 1.05 + notch * 0.35));
          px[idx + 3] = 255;
        }
        octx.putImageData(imgData, 0, 0);

        const size = state.cornerMode ? 108 : 136;
        const dpr = Math.min(2, window.devicePixelRatio || 1), tw = Math.round(size * dpr);
        if (diskCanvas.width !== tw || diskCanvas.height !== tw) { diskCanvas.width = tw; diskCanvas.height = tw; }
        dctx.clearRect(0, 0, tw, tw); dctx.imageSmoothingEnabled = false; dctx.drawImage(off, 0, 0, tw, tw);
        diskWrap.classList.toggle('floating', state.isPlaying);
        requestAnimationFrame(renderDisk);
      }
      requestAnimationFrame(renderDisk);

      // ---- Vibe-Reactive Interactive Pixel Kitten ----
      kittenCanvas.width = 24; kittenCanvas.height = 24;
      let kTick = 0, reactionTimer = null;
      function kp(x, y, c, w = 1, h = 1) { kctx.fillStyle = c; kctx.fillRect(Math.round(x), Math.round(y), w, h); }

      function spawnBurst(glyphs, colors, count) {
        for (let i = 0; i < count; i++) {
          const el = document.createElement('span');
          el.className = 'particle';
          el.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
          el.style.color = colors[Math.floor(Math.random() * colors.length)];
          el.style.left = (18 + Math.round((Math.random() - 0.5) * 26) + (i - (count - 1) / 2) * 8) + 'px';
          particlesEl.appendChild(el);
          setTimeout(() => el.remove(), 1950);
        }
      }

      function triggerReaction(kind, glyphs, colors, count) {
        state.activeReaction = kind;
        kittenBtn.className = '';
        void kittenBtn.offsetWidth;
        kittenBtn.className = kind;
        if (reactionTimer) clearTimeout(reactionTimer);
        reactionTimer = setTimeout(() => { state.activeReaction = null; kittenBtn.className = ''; }, 1100);
        if (glyphs) spawnBurst(glyphs, colors, count || 2);
      }

      setInterval(() => {
        if (!state.isPlaying) state.idlePoseIdx = (state.idlePoseIdx + 1) % IDLE_POSES.length;
      }, 5200);

      function drawKitten() {
        const pal = PALETTES[COATS[state.coatIdx]];
        const v = state.vibe, r = state.activeReaction, idle = IDLE_POSES[state.idlePoseIdx];
        kctx.clearRect(0, 0, 24, 24);

        let bob = 0, swayX = 0, earDroop = 0, hy = 6;
        if (state.isPlaying) {
          if (v === 'hype') bob = kTick % 2 === 0 ? -1 : 1;
          else if (v === 'groovy') { bob = kTick % 4 < 2 ? 1 : 0; swayX = kTick % 4 === 0 ? -1 : kTick % 4 === 2 ? 1 : 0; }
          else if (v === 'sad') { bob = kTick % 8 < 4 ? 1 : 0; earDroop = 1; }
          else if (v === 'chill' || v === 'night') bob = kTick % 6 < 3 ? 1 : 0;
          else bob = (kTick % 4 === 1 || kTick % 4 === 2) ? 1 : 0;
          hy = 6 + bob;
        } else {
          hy = idle === 'loaf' ? 8 : 7;
        }
        if (r === 'stretch') hy -= 1;

        const tp = state.isPlaying ? (v === 'hype' || v === 'groovy' ? kTick % 4 : Math.floor(kTick / 2) % 4) : Math.floor(kTick / 4) % 2;
        const blink = r === 'purr' || (!state.isPlaying && idle === 'loaf') || kTick % 19 === 0 || (v === 'sad' && kTick % 9 < 3);

        kp(6, 22, 'rgba(0,0,0,0.34)', 12, 1);
        kp(16, 19, pal.out, 3, 2); kp(18, 17 - (tp % 2), pal.out, 2, 3); kp(19, 15 - (tp > 1 ? 1 : 0), pal.out, 2, 2);
        kp(16, 19, pal.patch, 2, 1); kp(18, 18 - (tp % 2), pal.body, 1, 2); kp(19, 15 - (tp > 1 ? 1 : 0), pal.patch, 1, 1);

        const bodyTop = (!state.isPlaying && idle === 'loaf') ? 14 : 13;
        kp(7, bodyTop, pal.out, 10, 21 - bodyTop); kp(6, bodyTop + 2, pal.out, 12, 19 - bodyTop); kp(7, 21, pal.out, 10, 1);
        kp(8, bodyTop, pal.body, 8, 21 - bodyTop); kp(7, bodyTop + 2, pal.body, 10, 18 - bodyTop);
        kp(13, bodyTop + 1, pal.patch, 3, 3); kp(7, bodyTop + 3, pal.patch, 2, 2); kp(9, bodyTop + 1, pal.belly, 4, 5);

        if (r === 'wave' || (!state.isPlaying && idle === 'groom' && kTick % 4 < 2)) {
          kp(4, hy + (kTick % 2 === 0 ? 4 : 5), pal.out, 3, 3);
          kp(5, hy + (kTick % 2 === 0 ? 5 : 6), pal.belly, 1, 1);
          kp(12, 20, pal.outline, 3, 2); kp(12, 20, pal.belly, 2, 1);
        } else if (state.isPlaying && v === 'groovy') {
          kp(8, kTick % 2 === 0 ? 19 : 20, pal.out, 3, 2); kp(12, kTick % 2 === 0 ? 20 : 19, pal.out, 3, 2);
          kp(8, kTick % 2 === 0 ? 19 : 20, pal.belly, 2, 1); kp(12, kTick % 2 === 0 ? 20 : 19, pal.belly, 2, 1);
        } else {
          kp(8, 20, pal.out, 3, 2); kp(12, 20, pal.out, 3, 2); kp(8, 20, pal.belly, 2, 1); kp(12, 20, pal.belly, 2, 1);
        }

        kp(8, bodyTop, '#b64a44', 8, 1); kp(10, bodyTop, '#f0b84d', 2, 1);

        const hx = 6 + swayX;
        kp(hx + 1, hy - 3 + earDroop, pal.out, 3, 4 - earDroop); kp(hx + 2, hy - 2 + earDroop, pal.patch, 1, Math.max(1, 2 - earDroop)); kp(hx + 2, hy - 1, pal.ear, 1, 1);
        kp(hx + 8, hy - 3 + earDroop, pal.out, 3, 4 - earDroop); kp(hx + 9, hy - 2 + earDroop, pal.body, 1, Math.max(1, 2 - earDroop)); kp(hx + 9, hy - 1, pal.ear, 1, 1);
        kp(hx, hy, pal.out, 12, 7); kp(hx + 1, hy - 1, pal.outline || pal.out, 10, 9);
        kp(hx + 1, hy, pal.body, 10, 7); kp(hx + 2, hy + 7, pal.body, 8, 1); kp(hx + 1, hy, pal.patch, 4, 2);
        const bc = (r === 'purr' || v === 'love') ? '#eb7f84' : pal.cheek;
        kp(hx + 1, hy + 4, bc, (r === 'purr' || v === 'love') ? 2 : 1, 1);
        kp(hx + ((r === 'purr' || v === 'love') ? 9 : 10), hy + 4, bc, (r === 'purr' || v === 'love') ? 2 : 1, 1);

        const look = (!state.isPlaying && idle === 'lookaround') ? (kTick % 8 < 4 ? -1 : 1) : 0;
        if (r === 'purr') {
          kp(hx + 2, hy + 3, pal.out, 1, 1); kp(hx + 3, hy + 2, pal.out, 1, 1);
          kp(hx + 8, hy + 2, pal.out, 1, 1); kp(hx + 9, hy + 3, pal.out, 1, 1);
        } else if (blink) {
          kp(hx + 2, hy + 3, pal.out, 2, 1); kp(hx + 7, hy + 3, pal.out, 2, 1);
        } else {
          const ec = v === 'hype' ? '#f5b841' : pal.eye;
          kp(hx + 2 + look, hy + 2, ec, 2, 2); kp(hx + 7 + look, hy + 2, ec, 2, 2);
          kp(hx + 2 + look, hy + 2, '#fff', 1, 1); kp(hx + 7 + look, hy + 2, '#fff', 1, 1);
        }
        kp(hx + 5, hy + 4, pal.nose, 1, 1);
        if (state.isPlaying && v === 'sad' && kTick % 6 < 3) kp(hx + 3, hy + 4 + (kTick % 2), '#88b4e8', 1, 1);
        kTick++;
      }
      drawKitten();
      let kittenTimer = setInterval(drawKitten, 185);

      let particleTimer = null;
      function restartParticles() {
        if (particleTimer) clearInterval(particleTimer);
        const cfg = VIBE_PARTICLES[state.vibe] || VIBE_PARTICLES.default;
        particleTimer = setInterval(() => {
          if (state.isPlaying) spawnBurst(cfg.glyphs, cfg.colors, 1);
          else if (IDLE_POSES[state.idlePoseIdx] === 'loaf') spawnBurst(['z', 'Z'], ['#9aa4b8', '#b8c0d1'], 1);
          else if (IDLE_POSES[state.idlePoseIdx] === 'groom') spawnBurst(['·', '⋆'], ['#e6dcd0'], 1);
        }, state.isPlaying ? cfg.ms : 2500);
      }
      restartParticles();

      kittenBtn.addEventListener('click', () => {
        if (dragMoved) return;
        const kind = REACTIONS[state.reactionIdx % REACTIONS.length];
        state.reactionIdx++;
        const map = {
          purr:    [['♥', '♡'], ['#eb7a7a', '#f5b0b6'], 2],
          hop:     [['✦', '♪'], ['#f5b841', '#f2ead8'], 2],
          wave:    [['♪', '♫'], ['#eae5d9', '#f0b84d'], 1],
          stretch: [['~', '⋆'], ['#c8d8d0', '#f0e6d2'], 2],
          spin:    [['★', '✦'], ['#f5b841', '#f2ead8'], 3],
        };
        const cfg = map[kind];
        triggerReaction(kind, cfg[0], cfg[1], cfg[2]);
      });

      function fmt(ms) {
        const t = Math.max(0, Math.floor(ms / 1000));
        return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
      }

      function updateLyricsLine() {
        if (!state.lyrics.length) { lyricsEl.textContent = ''; return; }
        if (state.synced) {
          let active = state.lyrics[0].text;
          for (let i = 0; i < state.lyrics.length; i++) {
            if (state.lyrics[i].timeMs <= state.progressMs + 300) active = state.lyrics[i].text;
            else break;
          }
          lyricsEl.textContent = active;
        } else {
          lyricsEl.textContent = state.lyrics[Math.floor(state.progressMs / 3500) % state.lyrics.length].text;
        }
      }

      function renderMeta() {
        titleEl.textContent = state.title;
        subEl.textContent = state.hasRealTrack
          ? state.artist + ' · ' + fmt(state.progressMs) + ' / ' + fmt(state.durationMs)
          : state.artist;
        updateLyricsLine();
      }

      function applyCornerMode(enabled, notifyMain) {
        state.cornerMode = Boolean(enabled);
        document.body.classList.toggle('corner', state.cornerMode);
        cornerBtn.textContent = state.cornerMode ? '↖' : '↘';
        cornerBtn.title = state.cornerMode ? 'Expand to center (D)' : 'Glide to bottom-right corner (D)';
        if (notifyMain && api && api.dockCorner) api.dockCorner(state.cornerMode ? 'bottom-right' : 'center');
      }

      if (api && api.onMprisUpdate) {
        api.onMprisUpdate((snap) => {
          if (snap && snap.available && snap.track) {
            const newId = snap.track.id || '';
            const wasPlaying = state.isPlaying;
            state.hasRealTrack = true;
            state.isPlaying = Boolean(snap.isPlaying);
            state.title = snap.track.title || 'Untitled';
            state.artist = snap.track.artist || 'Unknown';
            state.album = snap.track.album || '';
            state.progressMs = Number(snap.track.progressMs || 0);
            state.durationMs = Number(snap.track.durationMs || 180000);
            const nextVibe = detectVibe(state.title, state.artist, state.album);
            const vibeChanged = nextVibe !== state.vibe || wasPlaying !== state.isPlaying;
            state.vibe = nextVibe;
            if (vibeChanged) {
              clearInterval(kittenTimer);
              kittenTimer = setInterval(drawKitten, state.isPlaying ? (nextVibe === 'hype' ? 125 : nextVibe === 'groovy' ? 145 : nextVibe === 'sad' ? 270 : 185) : 290);
              restartParticles();
            }
            if (snap.track.albumArtUrl) loadCover(snap.track.albumArtUrl);

            // Surprise kitten reaction when a new song starts!
            if (newId && newId !== state.lastTrackId) {
              state.lastTrackId = newId;
              const cfg = VIBE_PARTICLES[nextVibe] || VIBE_PARTICLES.default;
              triggerReaction(nextVibe === 'hype' || nextVibe === 'groovy' ? 'hop' : nextVibe === 'love' ? 'purr' : 'wave', cfg.glyphs, cfg.colors, 2);
            }

            if (newId !== state.lastLyricsId) {
              state.lastLyricsId = newId;
              state.lyrics = [];
              if (api.fetchLyrics) {
                api.fetchLyrics({ artist: state.artist, title: state.title, album: state.album, duration: Math.round(state.durationMs / 1000) }).then((res) => {
                  if (res && Array.isArray(res.lines)) { state.lyrics = res.lines; state.synced = Boolean(res.synced); updateLyricsLine(); }
                });
              }
            }
          } else {
            state.hasRealTrack = false;
            state.title = 'SpinPix';
            state.artist = snap && snap.available ? 'Play a song in Spotify' : 'Open Spotify in Chrome';
            state.vibe = 'default';
            state.lyrics = [];
          }
          renderMeta();
        });
      }

      if (api && api.onUiCommand) {
        api.onUiCommand((cmd) => {
          if (cmd === 'corner-on') applyCornerMode(true, false);
          else if (cmd === 'corner-off') applyCornerMode(false, false);
          else if (cmd === 'next-coat') { state.coatIdx = (state.coatIdx + 1) % COATS.length; drawKitten(); }
        });
      }

      function sendControl(action) {
        if (api && api.mprisControl) api.mprisControl(action);
        else if (action === 'playpause') state.isPlaying = !state.isPlaying;
      }

      diskBtn.addEventListener('click', () => {
        if (dragMoved) return;
        if (state.hasRealTrack) sendControl('playpause');
        else state.isPlaying = !state.isPlaying;
      });
      document.getElementById('btn-prev').addEventListener('click', () => sendControl('previous'));
      document.getElementById('btn-play').addEventListener('click', () => sendControl('playpause'));
      document.getElementById('btn-next').addEventListener('click', () => sendControl('next'));
      document.getElementById('btn-coat').addEventListener('click', () => { state.coatIdx = (state.coatIdx + 1) % COATS.length; drawKitten(); });
      cornerBtn.addEventListener('click', () => applyCornerMode(!state.cornerMode, true));
      document.getElementById('btn-close').addEventListener('click', () => { if (api && api.quitApp) api.quitApp(); else window.close(); });

      window.addEventListener('keydown', (e) => {
        if (e.code === 'Space') { e.preventDefault(); sendControl('playpause'); }
        else if (e.code === 'ArrowRight') sendControl('next');
        else if (e.code === 'ArrowLeft') sendControl('previous');
        else if (e.key === 'd' || e.key === 'D') applyCornerMode(!state.cornerMode, true);
      });

      renderMeta();
    })();
  </script>
</body>
</html>
`;
}
