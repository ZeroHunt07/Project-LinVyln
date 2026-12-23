const { app, BrowserWindow, globalShortcut, Tray, Menu, nativeImage, ipcMain, screen } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { fileURLToPath } = require('url');

let win = null;
let tray = null;
let mprisTimer = null;
let glideTimer = null;
let dragAnchor = null;
let lastTrackLogKey = '';
let lastArtRaw = '';
let lastArtDataUrl = null;

const SOLID_BG = process.env.SPINPIX_SOLID_BG === '1';
const ALLOWED_ART_HOSTS = new Set([
  'i.scdn.co',
  'mosaic.scdn.co',
  'image-cdn-ak.spotifycdn.com',
  'image-cdn-fa.spotifycdn.com',
]);

if (!SOLID_BG) {
  app.commandLine.appendSwitch('enable-transparent-visuals');
}
if (process.env.SPINPIX_DISABLE_GPU === '1') {
  app.disableHardwareAcceleration();
}

function createTrayIcon() {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - 8, y + 0.5 - 8);
      const i = (y * size + x) * 4;
      if (r > 7.5 || r < 1.7) {
        buf[i + 3] = 0;
      } else if (r < 3.6) {
        buf[i] = 240; buf[i + 1] = 184; buf[i + 2] = 77; buf[i + 3] = 255;
      } else {
        const ring = Math.floor(r) % 2 === 0 ? 34 : 18;
        buf[i] = ring; buf[i + 1] = ring + 2; buf[i + 2] = ring + 6; buf[i + 3] = 255;
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function sendMediaAction(action) {
  runMprisControl(action);
  if (win && !win.isDestroyed()) {
    win.webContents.send('spinpix-media-key', action);
  }
}

function runPlayerctl(args, timeoutMs = 2000) {
  return new Promise((resolve) => {
    execFile('playerctl', args, { timeout: timeoutMs, maxBuffer: 256 * 1024 }, (err, stdout) => {
      if (err) {
        resolve(null);
        return;
      }
      resolve(String(stdout || '').trim());
    });
  });
}

async function resolveArtDataUrl(rawUrl) {
  if (!rawUrl) return null;
  if (rawUrl === lastArtRaw && lastArtDataUrl) return lastArtDataUrl;

  if (rawUrl.startsWith('file://')) {
    try {
      const localPath = fileURLToPath(rawUrl);
      if (fs.existsSync(localPath)) {
        const img = nativeImage.createFromPath(localPath);
        if (!img.isEmpty()) {
          lastArtRaw = rawUrl;
          lastArtDataUrl = img.resize({ width: 160, height: 160 }).toDataURL();
          return lastArtDataUrl;
        }
      }
    } catch {
      return null;
    }
  }

  if (rawUrl.startsWith('https://')) {
    try {
      const parsed = new URL(rawUrl);
      if (!ALLOWED_ART_HOSTS.has(parsed.hostname)) return null;
      const resp = await fetch(parsed.toString(), { signal: AbortSignal.timeout(5000) });
      if (!resp.ok) return null;
      const ct = resp.headers.get('content-type') || '';
      if (!ct.startsWith('image/')) return null;
      const ab = await resp.arrayBuffer();
      if (ab.byteLength > 4 * 1024 * 1024) return null;
      const dataUrl = 'data:' + ct.split(';')[0] + ';base64,' + Buffer.from(ab).toString('base64');
      lastArtRaw = rawUrl;
      lastArtDataUrl = dataUrl;
      return dataUrl;
    } catch {
      return null;
    }
  }

  return null;
}

function parseLrc(lrc) {
  const lines = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  for (const rawLine of String(lrc).split(/\r?\n/)) {
    regex.lastIndex = 0;
    const times = [];
    let m;
    while ((m = regex.exec(rawLine)) !== null) {
      const frac = m[3] || '0';
      const fracMs = frac.length === 1 ? Number(frac) * 100 : frac.length === 2 ? Number(frac) * 10 : Number(frac);
      times.push(Number(m[1]) * 60000 + Number(m[2]) * 1000 + fracMs);
    }
    const text = rawLine.replace(regex, '').trim();
    if (!text || !times.length) continue;
    for (const timeMs of times) lines.push({ timeMs, text });
  }
  lines.sort((a, b) => a.timeMs - b.timeMs);
  return lines;
}

async function fetchLyrics(params) {
  try {
    const artist = String(params?.artist || '').split(',')[0].trim().slice(0, 120);
    const title = String(params?.title || '').trim().slice(0, 160);
    if (!artist || !title) return { synced: false, lines: [] };
    const q = new URLSearchParams({ artist_name: artist, track_name: title });
    if (params?.album) q.set('album_name', String(params.album).slice(0, 160));
    if (params?.duration && Number.isFinite(Number(params.duration))) {
      q.set('duration', String(Math.round(Number(params.duration))));
    }
    const resp = await fetch('https://lrclib.net/api/get?' + q.toString(), {
      headers: { 'User-Agent': 'SpinPix/1.3 (Linux desktop widget)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return { synced: false, lines: [] };
    const data = await resp.json();
    if (data.syncedLyrics) {
      const parsed = parseLrc(data.syncedLyrics);
      if (parsed.length) return { synced: true, lines: parsed };
    }
    if (data.plainLyrics) {
      const lines = String(data.plainLyrics).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      return { synced: false, lines: lines.map((text, idx) => ({ timeMs: idx * 3500, text })) };
    }
    return { synced: false, lines: [] };
  } catch {
    return { synced: false, lines: [] };
  }
}

async function findPreferredPlayerArgs() {
  const listed = await runPlayerctl(['-l']);
  if (!listed) return [];
  const players = listed.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  // 1. Prefer Spotify Web Player in Chrome/Chromium/Brave (via xesam:url)
  for (const p of players) {
    if (/^(chrom|brave|google)/i.test(p)) {
      const url = await runPlayerctl(['-p', p, 'metadata', 'xesam:url']);
      if (url && url.includes('open.spotify.com')) return ['-p', p];
    }
  }
  // 2. Prefer Spotify desktop client
  const spotifyDesktop = players.find((p) => p.toLowerCase().includes('spotify'));
  if (spotifyDesktop) return ['-p', spotifyDesktop];
  // 3. Fall back to any active Chromium/Firefox player
  return [];
}

async function pollMpris() {
  if (!win || win.isDestroyed()) return;
  const playerArg = await findPreferredPlayerArgs();
  const status = await runPlayerctl([...playerArg, 'status']);

  if (!status) {
    win.webContents.send('spinpix-mpris-update', {
      available: false,
      playerName: null,
      isPlaying: false,
      track: null,
    });
    return;
  }

  const fmt = '{{playerName}}\t{{title}}\t{{artist}}\t{{album}}\t{{mpris:artUrl}}\t{{position}}\t{{mpris:length}}';
  const raw = await runPlayerctl([...playerArg, 'metadata', '--format', fmt]);
  if (!raw) return;

  const [playerName, title, artist, album, artUrlRaw, posUsRaw, lenUsRaw] = raw.split('\t');
  if (!title) {
    win.webContents.send('spinpix-mpris-update', {
      available: true,
      playerName: playerName || 'spotify',
      isPlaying: status === 'Playing',
      track: null,
    });
    return;
  }

  const logKey = playerName + ':' + artist + ':' + title + ':' + status;
  if (logKey !== lastTrackLogKey) {
    lastTrackLogKey = logKey;
    console.log('[SpinPix] ' + status + ' (' + (playerName || 'player') + '): ' + (artist || '') + ' - ' + title);
  }

  const artDataUrl = await resolveArtDataUrl((artUrlRaw || '').trim());
  const posMs = Math.max(0, Math.round(Number(posUsRaw || 0) / 1000));
  const durMs = Math.max(1000, Math.round(Number(lenUsRaw || 180000000) / 1000));
  const id = 'mpris:' + (playerName || 'player') + ':' + (artist || '') + ':' + title;

  win.webContents.send('spinpix-mpris-update', {
    available: true,
    playerName: playerName || 'spotify',
    isPlaying: status === 'Playing',
    track: {
      id,
      title: title.trim(),
      artist: (artist || 'Unknown Artist').trim(),
      album: (album || '').trim(),
      albumArtUrl: artDataUrl,
      progressMs: posMs,
      durationMs: durMs,
    },
  });
}

async function runMprisControl(action) {
  const map = {
    play: 'play',
    pause: 'pause',
    playpause: 'play-pause',
    next: 'next',
    previous: 'previous',
  };
  const cmd = map[action];
  if (!cmd) return;
  const playerArg = await findPreferredPlayerArgs();
  execFile('playerctl', [...playerArg, cmd], { timeout: 2000 }, (err) => {
    if (err) execFile('playerctl', [cmd], { timeout: 2000 }, () => {});
    setTimeout(pollMpris, 250);
  });
}

// Smooth 60fps window glide animation (works on Linux X11 / XWayland where setPosition(..., true) is ignored)
function stopGlide() {
  if (glideTimer) {
    clearInterval(glideTimer);
    glideTimer = null;
  }
}

function dockToCorner(corner) {
  if (!win || win.isDestroyed()) return;
  stopGlide();

  const currentBounds = win.getBounds();
  const display = screen.getDisplayMatching(currentBounds);
  const { workArea } = display;
  const isCorner = corner !== 'center';
  const targetW = isCorner ? 196 : 292;
  const targetH = isCorner ? 186 : 264;
  const pad = 16;

  const positions = {
    'top-left': [workArea.x + pad, workArea.y + pad],
    'top-right': [workArea.x + workArea.width - targetW - pad, workArea.y + pad],
    'bottom-left': [workArea.x + pad, workArea.y + workArea.height - targetH - pad],
    'bottom-right': [workArea.x + workArea.width - targetW - pad, workArea.y + workArea.height - targetH - pad],
    center: [
      Math.round(workArea.x + (workArea.width - targetW) / 2),
      Math.round(workArea.y + (workArea.height - targetH) / 2),
    ],
  };
  const [targetX, targetY] = positions[corner] || positions['bottom-right'];

  win.webContents.send('spinpix-ui-command', isCorner ? 'corner-on' : 'corner-off');

  const startX = currentBounds.x;
  const startY = currentBounds.y;
  const startW = currentBounds.width;
  const startH = currentBounds.height;
  const durationMs = 340;
  const startedAt = Date.now();

  glideTimer = setInterval(() => {
    if (!win || win.isDestroyed()) {
      stopGlide();
      return;
    }
    const t = Math.min(1, (Date.now() - startedAt) / durationMs);
    // easeOutCubic
    const ease = 1 - Math.pow(1 - t, 3);
    const x = Math.round(startX + (targetX - startX) * ease);
    const y = Math.round(startY + (targetY - startY) * ease);
    const w = Math.round(startW + (targetW - startW) * ease);
    const h = Math.round(startH + (targetH - startH) * ease);
    win.setBounds({ x, y, width: w, height: h });
    if (t >= 1) {
      stopGlide();
      win.setBounds({ x: targetX, y: targetY, width: targetW, height: targetH });
    }
  }, 16);
}

function buildAppMenu() {
  return Menu.buildFromTemplate([
    { label: 'Play / Pause', click: () => sendMediaAction('playpause') },
    { label: 'Next Track', click: () => sendMediaAction('next') },
    { label: 'Previous Track', click: () => sendMediaAction('previous') },
    { type: 'separator' },
    {
      label: 'Snap to Corner',
      submenu: [
        { label: 'Bottom Right', click: () => dockToCorner('bottom-right') },
        { label: 'Bottom Left', click: () => dockToCorner('bottom-left') },
        { label: 'Top Right', click: () => dockToCorner('top-right') },
        { label: 'Top Left', click: () => dockToCorner('top-left') },
        { label: 'Center (Full)', click: () => dockToCorner('center') },
      ],
    },
    { label: 'Switch Kitten Coat', click: () => win && win.webContents.send('spinpix-ui-command', 'next-coat') },
    { label: 'Always on Top', type: 'checkbox', checked: win ? win.isAlwaysOnTop() : true, click: (item) => win && win.setAlwaysOnTop(item.checked) },
    { type: 'separator' },
    { label: 'Show / Hide Disk', click: () => win && (win.isVisible() ? win.hide() : win.show()) },
    { label: 'Quit SpinPix', click: () => app.quit() },
  ]);
}

function createWidgetWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  const w = 292;
  const h = 264;

  win = new BrowserWindow({
    width: w,
    height: h,
    x: workArea.x + workArea.width - w - 20,
    y: workArea.y + workArea.height - h - 20,
    show: false,
    frame: false,
    transparent: !SOLID_BG,
    hasShadow: false,
    alwaysOnTop: true,
    resizable: true,
    skipTaskbar: false,
    backgroundColor: SOLID_BG ? '#0d0f12' : '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  win.once('ready-to-show', () => {
    win.show();
    console.log('[SpinPix] Ready — drag disk to move, scroll to skip, right-click for menu.');
  });

  win.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error('[SpinPix] Load failed:', code, desc);
  });

  win.webContents.on('did-finish-load', () => {
    pollMpris();
    if (mprisTimer) clearInterval(mprisTimer);
    mprisTimer = setInterval(pollMpris, 1200);
  });

  win.loadFile(path.join(__dirname, 'widget.html'), {
    query: SOLID_BG ? { solid: '1' } : {},
  });
}

function registerGlobalMediaKeys() {
  const bindings = [
    ['MediaPlayPause', 'playpause'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'previous'],
    ['CommandOrControl+Alt+Space', 'playpause'],
    ['CommandOrControl+Alt+Right', 'next'],
    ['CommandOrControl+Alt+Left', 'previous'],
  ];
  for (const [accelerator, action] of bindings) {
    try {
      globalShortcut.register(accelerator, () => sendMediaAction(action));
    } catch (err) {
      console.warn('[SpinPix] Could not bind shortcut:', accelerator, err.message);
    }
  }
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('SpinPix');
  tray.setContextMenu(buildAppMenu());
}

// Pointer-driven window drag IPC
ipcMain.on('spinpix-drag-start', (_e, sx, sy) => {
  if (!win || win.isDestroyed()) return;
  stopGlide();
  const [wx, wy] = win.getPosition();
  dragAnchor = { sx: Number(sx), sy: Number(sy), wx, wy };
});
ipcMain.on('spinpix-drag-move', (_e, sx, sy) => {
  if (!win || win.isDestroyed() || !dragAnchor) return;
  const nx = Math.round(dragAnchor.wx + (Number(sx) - dragAnchor.sx));
  const ny = Math.round(dragAnchor.wy + (Number(sy) - dragAnchor.sy));
  win.setPosition(nx, ny);
});
ipcMain.on('spinpix-drag-end', () => {
  dragAnchor = null;
});

ipcMain.on('spinpix-open-menu', () => {
  if (!win || win.isDestroyed()) return;
  buildAppMenu().popup({ window: win });
});

ipcMain.on('spinpix-dock-corner', (_e, corner) => {
  if (typeof corner === 'string') dockToCorner(corner);
});
ipcMain.on('spinpix-mpris-control', (_e, action) => {
  if (typeof action === 'string') runMprisControl(action);
});
ipcMain.on('spinpix-quit', () => app.quit());
ipcMain.handle('spinpix-fetch-lyrics', (_e, params) => fetchLyrics(params));

app.whenReady().then(() => {
  setTimeout(() => {
    createWidgetWindow();
    registerGlobalMediaKeys();
    createTray();
  }, 300);
});

app.on('will-quit', () => {
  stopGlide();
  if (mprisTimer) clearInterval(mprisTimer);
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => app.quit());
