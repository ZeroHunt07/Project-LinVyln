import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Pause, Play, SkipForward, SlidersHorizontal } from 'lucide-react';
import { PixelVinylDisk } from './components/PixelVinylDisk';
import { PixelKitten } from './components/PixelKitten';
import { LyricsTicker } from './components/LyricsTicker';
import { ControlsDrawer } from './components/ControlsDrawer';
import { LinuxExportModal } from './components/LinuxExportModal';
import { isTrustedOAuthOrigin } from './lib/oauthOrigin';
import { detectSongVibe } from './lib/vibe';
import type {
  AuthStatus,
  DockPosition,
  LyricsPayload,
  MprisSnapshot,
  PlaybackSource,
  PlayerPrefs,
  TrackInfo,
} from './types';

declare global {
  interface Window {
    spinpixNative?: {
      onMediaKey: (callback: (action: 'playpause' | 'next' | 'previous') => void) => () => void;
      onMprisUpdate?: (callback: (snapshot: MprisSnapshot) => void) => () => void;
      mprisControl?: (action: 'play' | 'pause' | 'playpause' | 'next' | 'previous') => void;
      dockCorner?: (corner: DockPosition) => void;
    };
  }
}

const DEFAULT_COVER_PATH = '/src/assets/images/default_vinyl_cover_1797962335413.jpg';
const DEFAULT_CROP_BOX = { sx: 0.085, sy: 0.145, sw: 0.70, sh: 0.70 };
const PREFS_STORAGE_KEY = 'spinpix_prefs_v1';

const DEFAULT_PREFS: PlayerPrefs = {
  diskSize: 260,
  pixelGrid: 80,
  rpm: 33,
  showTrackInfo: true,
  showLyrics: true,
  backgroundMode: 'matte',
  crtScanlines: false,
  showKitten: true,
  kittenCoat: 'calico',
  dockPosition: 'center',
  floatAnimation: true,
};

function loadInitialPrefs(isWidget: boolean): PlayerPrefs {
  let stored: Partial<PlayerPrefs> = {};
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) stored = JSON.parse(raw) as Partial<PlayerPrefs>;
  } catch {
    stored = {};
  }
  const merged: PlayerPrefs = {
    ...DEFAULT_PREFS,
    ...stored,
  };
  if (isWidget) {
    merged.backgroundMode = 'transparent';
  }
  return merged;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function parseFilenameMetadata(filename: string): { artist: string; title: string } {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  const dashSplit = base.split(/\s+-\s+/);
  if (dashSplit.length >= 2) {
    return {
      artist: dashSplit[0].trim(),
      title: dashSplit.slice(1).join(' - ').trim(),
    };
  }
  return { artist: 'Local File', title: base || 'Untitled Track' };
}

export default function App() {
  const isWidget = new URLSearchParams(window.location.search).get('widget') === '1';

  const [prefs, setPrefs] = useState<PlayerPrefs>(() => loadInitialPrefs(isWidget));
  const [controlsOpen, setControlsOpen] = useState(false);
  const [linuxModalOpen, setLinuxModalOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [auth, setAuth] = useState<AuthStatus>({
    connected: false,
    configured: false,
    redirectUri: `${window.location.origin}/auth/callback`,
    profile: null,
  });
  const [connecting, setConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const [mprisState, setMprisState] = useState<MprisSnapshot>({
    available: false,
    playerName: null,
    isPlaying: false,
    track: null,
  });

  const [spotifyTrack, setSpotifyTrack] = useState<TrackInfo | null>(null);
  const [spotifyPlaying, setSpotifyPlaying] = useState(false);
  const [spotifySyncedAt, setSpotifySyncedAt] = useState<number>(Date.now());

  const [localTrack, setLocalTrack] = useState<TrackInfo | null>(null);
  const [localPlaying, setLocalPlaying] = useState(false);
  const [localCoverUrl, setLocalCoverUrl] = useState<string | null>(null);
  const [localProgressMs, setLocalProgressMs] = useState(0);

  const [idleSpinning, setIdleSpinning] = useState(true);
  const [progressMs, setProgressMs] = useState(0);
  const [lyrics, setLyrics] = useState<LyricsPayload | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const localAudioObjectUrlRef = useRef<string | null>(null);
  const localCoverObjectUrlRef = useRef<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const lastLyricsTrackIdRef = useRef<string | null>(null);

  const source: PlaybackSource = localTrack
    ? 'local'
    : mprisState.available && mprisState.track
      ? 'mpris'
      : auth.connected && spotifyTrack
        ? 'spotify'
        : 'idle';

  const activeTrack: TrackInfo | null =
    source === 'local'
      ? localTrack
      : source === 'mpris'
        ? mprisState.track
        : source === 'spotify'
          ? spotifyTrack
          : null;

  const isPlaying =
    source === 'local'
      ? localPlaying
      : source === 'mpris'
        ? mprisState.isPlaying
        : source === 'spotify'
          ? spotifyPlaying
          : idleSpinning;

  const mprisRawArt = mprisState.track?.albumArtUrl || null;
  const mprisDisplayArt = mprisRawArt
    ? mprisRawArt.startsWith('data:image/')
      ? mprisRawArt
      : /^https:\/\/(i\.scdn\.co|mosaic\.scdn\.co|image-cdn-ak\.spotifycdn\.com|image-cdn-fa\.spotifycdn\.com)\//.test(mprisRawArt)
        ? `/api/spotify/image?url=${encodeURIComponent(mprisRawArt)}`
        : mprisRawArt
    : null;

  const displayArtUrl =
    source === 'local'
      ? localCoverUrl || DEFAULT_COVER_PATH
      : source === 'mpris'
        ? mprisDisplayArt || DEFAULT_COVER_PATH
        : source === 'spotify'
          ? spotifyTrack?.proxiedArtUrl || DEFAULT_COVER_PATH
          : localCoverUrl || DEFAULT_COVER_PATH;

  const displayCropBox =
    displayArtUrl === DEFAULT_COVER_PATH ? DEFAULT_CROP_BOX : undefined;

  const songVibe = detectSongVibe(activeTrack?.title, activeTrack?.artist, activeTrack?.album, prefs.rpm);

  // Persist user preferences (skip overwriting background when launched in ?widget=1 mode)
  const updatePrefs = useCallback((patch: Partial<PlayerPrefs>) => {
    if (patch.dockPosition && window.spinpixNative?.dockCorner) {
      window.spinpixNative.dockCorner(patch.dockPosition);
    }
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const isDocked = prefs.dockPosition !== 'center';
  const toggleCornerDock = useCallback(() => {
    updatePrefs({
      dockPosition: isDocked ? 'center' : 'bottom-right',
    });
  }, [isDocked, updatePrefs]);

  // Ensure document body reflects transparent mode cleanly for Electron / OBS overlays
  useEffect(() => {
    if (prefs.backgroundMode === 'transparent') {
      document.documentElement.style.background = 'transparent';
      document.body.style.background = 'transparent';
    } else if (prefs.backgroundMode === 'matte') {
      document.documentElement.style.background = '#0d0f12';
      document.body.style.background = '#0d0f12';
    } else {
      document.documentElement.style.background = '#16181c';
      document.body.style.background = '#16181c';
    }
  }, [prefs.backgroundMode]);

  const stopOAuthPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const checkAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as AuthStatus;
      setAuth(data);
    } catch {
      // Transient offline state
    }
  }, []);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  // Listen for Spotify OAuth popup postMessage (strict same-origin + popup source check)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopOAuthPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(null);
        checkAuthStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopOAuthPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(typeof event.data.error === 'string' ? event.data.error : 'Authentication failed');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopOAuthPolling();
    };
  }, [checkAuthStatus, stopOAuthPolling]);

  const handleConnectSpotify = useCallback(async () => {
    setAuthError(null);
    setConnecting(true);
    try {
      const res = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setConnecting(false);
        setAuthError(data.error || 'Spotify credentials are not configured yet.');
        return;
      }

      const popup = window.open(data.url, 'spinpix_spotify_oauth', 'width=520,height=720');
      if (!popup) {
        setConnecting(false);
        setAuthError('Please allow popups to connect your Spotify account.');
        return;
      }

      popupRef.current = popup;
      stopOAuthPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopOAuthPolling();
        popupRef.current = null;
        setConnecting(false);
        await checkAuthStatus();
      }, 500);
    } catch {
      setConnecting(false);
      setAuthError('Could not start Spotify connection.');
    }
  }, [checkAuthStatus, stopOAuthPolling]);

  const handleDisconnectSpotify = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setSpotifyTrack(null);
      setSpotifyPlaying(false);
      setLyrics(null);
      lastLyricsTrackIdRef.current = null;
      await checkAuthStatus();
    }
  }, [checkAuthStatus]);

  // Poll Spotify currently playing track while connected
  const fetchCurrentSpotify = useCallback(async () => {
    if (!auth.connected) return;
    try {
      const res = await fetch('/api/spotify/current', { credentials: 'include' });
      if (res.status === 401) {
        setSpotifyTrack(null);
        setSpotifyPlaying(false);
        await checkAuthStatus();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        isPlaying: boolean;
        fetchedAt?: number;
        track: TrackInfo | null;
      };
      setSpotifyPlaying(Boolean(data.isPlaying));
      setSpotifyTrack(data.track);
      setSpotifySyncedAt(Date.now());
      if (data.track) {
        setProgressMs(data.track.progressMs);
      }
      setPlaybackError(null);
    } catch {
      // Ignore transient network errors
    }
  }, [auth.connected, checkAuthStatus]);

  useEffect(() => {
    if (!auth.connected) return;
    fetchCurrentSpotify();
    const timer = window.setInterval(fetchCurrentSpotify, 3500);
    return () => window.clearInterval(timer);
  }, [auth.connected, fetchCurrentSpotify]);

  // Interpolate smooth progress timer between polls (for accurate synced lyrics)
  useEffect(() => {
    if (source === 'local') {
      setProgressMs(localProgressMs);
      return;
    }
    if (source === 'mpris' && mprisState.track) {
      setProgressMs(mprisState.track.progressMs);
      return;
    }
    if (source !== 'spotify' || !spotifyTrack || !spotifyPlaying) return;

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - spotifySyncedAt;
      setProgressMs(Math.min(spotifyTrack.durationMs, spotifyTrack.progressMs + elapsed));
    }, 250);
    return () => window.clearInterval(timer);
  }, [source, mprisState.track, spotifyTrack, spotifyPlaying, spotifySyncedAt, localProgressMs]);

  // Fetch synced lyrics whenever active track changes
  useEffect(() => {
    if (!activeTrack) {
      setLyrics(null);
      lastLyricsTrackIdRef.current = null;
      return;
    }
    if (lastLyricsTrackIdRef.current === activeTrack.id) return;
    lastLyricsTrackIdRef.current = activeTrack.id;

    let cancelled = false;
    const loadLyrics = async () => {
      if (!activeTrack.artist || activeTrack.artist === 'Local File') {
        setLyrics(null);
        return;
      }
      try {
        const params = new URLSearchParams({
          artist: activeTrack.artist.split(',')[0].trim(),
          title: activeTrack.title,
        });
        if (activeTrack.album) params.set('album', activeTrack.album);
        if (activeTrack.durationMs > 0) params.set('duration', String(Math.round(activeTrack.durationMs / 1000)));
        const res = await fetch(`/api/lyrics?${params.toString()}`);
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as LyricsPayload;
        if (!cancelled) setLyrics(data);
      } catch {
        if (!cancelled) setLyrics(null);
      }
    };

    loadLyrics();
    return () => {
      cancelled = true;
    };
  }, [activeTrack]);

  // Playback control dispatcher (works across Spotify, local audio, and idle spin)
  const handleControl = useCallback(
    async (action: 'play' | 'pause' | 'next' | 'previous') => {
      setPlaybackError(null);

      if (source === 'local' && audioRef.current) {
        const el = audioRef.current;
        if (action === 'play') {
          try {
            await el.play();
            setLocalPlaying(true);
          } catch {
            setLocalPlaying(false);
          }
        } else if (action === 'pause') {
          el.pause();
          setLocalPlaying(false);
        } else if (action === 'previous') {
          el.currentTime = 0;
          setLocalProgressMs(0);
        } else if (action === 'next') {
          el.currentTime = 0;
          setLocalProgressMs(0);
        }
        return;
      }

      if (source === 'mpris' && window.spinpixNative?.mprisControl) {
        window.spinpixNative.mprisControl(action);
        return;
      }

      if (auth.connected && spotifyTrack) {
        try {
          if (action === 'play') setSpotifyPlaying(true);
          if (action === 'pause') setSpotifyPlaying(false);
          const res = await fetch('/api/spotify/control', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action }),
          });
          if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            setPlaybackError(errData.error || 'Could not control Spotify playback.');
          }
          window.setTimeout(fetchCurrentSpotify, 450);
        } catch {
          setPlaybackError('Could not reach Spotify playback controls.');
        }
        return;
      }

      // Idle visual preview mode: click toggles disk spin
      if (action === 'play') setIdleSpinning(true);
      else if (action === 'pause') setIdleSpinning(false);
      else setIdleSpinning((prev) => !prev);
    },
    [source, auth.connected, spotifyTrack, fetchCurrentSpotify],
  );

  const handleTogglePlay = useCallback(() => {
    handleControl(isPlaying ? 'pause' : 'play');
  }, [handleControl, isPlaying]);

  // Local audio file handler
  const handleSelectLocalAudio = useCallback((file: File) => {
    if (localAudioObjectUrlRef.current) {
      URL.revokeObjectURL(localAudioObjectUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    localAudioObjectUrlRef.current = objectUrl;
    const meta = parseFilenameMetadata(file.name);
    const id = `local:${file.name}:${file.size}`;

    setLocalTrack({
      id,
      title: meta.title,
      artist: meta.artist,
      album: '',
      albumArtUrl: null,
      proxiedArtUrl: null,
      progressMs: 0,
      durationMs: 180000,
      trackUrl: null,
      isLocal: true,
    });
    setLocalProgressMs(0);

    const audio = audioRef.current;
    if (audio) {
      audio.src = objectUrl;
      audio.play().then(() => setLocalPlaying(true)).catch(() => setLocalPlaying(false));
    }
  }, []);

  const handleSelectLocalCover = useCallback((file: File) => {
    if (localCoverObjectUrlRef.current) {
      URL.revokeObjectURL(localCoverObjectUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    localCoverObjectUrlRef.current = objectUrl;
    setLocalCoverUrl(objectUrl);
  }, []);

  const handleClearLocal = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    if (localAudioObjectUrlRef.current) {
      URL.revokeObjectURL(localAudioObjectUrlRef.current);
      localAudioObjectUrlRef.current = null;
    }
    setLocalTrack(null);
    setLocalPlaying(false);
    setLocalProgressMs(0);
    lastLyricsTrackIdRef.current = null;
  }, []);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (localAudioObjectUrlRef.current) URL.revokeObjectURL(localAudioObjectUrlRef.current);
      if (localCoverObjectUrlRef.current) URL.revokeObjectURL(localCoverObjectUrlRef.current);
    };
  }, []);

  // Browser Media Session API (connects to Linux MPRIS / hardware media keys)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (activeTrack && 'MediaMetadata' in window) {
      const artworkUrl = displayArtUrl.startsWith('/')
        ? `${window.location.origin}${displayArtUrl}`
        : displayArtUrl;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: activeTrack.title,
        artist: activeTrack.artist,
        album: activeTrack.album,
        artwork: [{ src: artworkUrl, sizes: '512x512', type: 'image/jpeg' }],
      });
    }

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', () => handleControl('play')],
      ['pause', () => handleControl('pause')],
      ['previoustrack', () => handleControl('previous')],
      ['nexttrack', () => handleControl('next')],
    ];

    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Action unsupported in this browser
      }
    }
  }, [activeTrack, displayArtUrl, isPlaying, handleControl]);

  // Electron Linux Native global media key + zero-login MPRIS listener
  useEffect(() => {
    if (!window.spinpixNative) return;
    const unsubKeys = window.spinpixNative.onMediaKey((action) => {
      // When MPRIS is active, Electron main.js already forwarded the command directly to Spotify/playerctl
      if (mprisState.available) return;
      if (action === 'playpause') handleTogglePlay();
      else if (action === 'next') handleControl('next');
      else if (action === 'previous') handleControl('previous');
    });
    const unsubMpris = window.spinpixNative.onMprisUpdate?.((snapshot) => {
      setMprisState(snapshot);
    });
    return () => {
      unsubKeys();
      unsubMpris?.();
    };
  }, [handleControl, handleTogglePlay, mprisState.available]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowRight') {
        handleControl('next');
      } else if (e.code === 'ArrowLeft') {
        handleControl('previous');
      } else if (e.key === 'd' || e.key === 'D') {
        toggleCornerDock();
      } else if (e.key === 'l' || e.key === 'L') {
        updatePrefs({ showLyrics: !prefs.showLyrics });
      } else if (e.key === 'i' || e.key === 'I') {
        updatePrefs({ showTrackInfo: !prefs.showTrackInfo });
      } else if (e.key === 'c' || e.key === 'C') {
        setControlsOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setControlsOpen(false);
        setLinuxModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleControl, handleTogglePlay, toggleCornerDock, prefs.showLyrics, prefs.showTrackInfo, updatePrefs]);

  // Drag-and-drop local audio or cover image onto the disk window
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      if (file.type.startsWith('audio/')) {
        handleSelectLocalAudio(file);
      } else if (file.type.startsWith('image/')) {
        handleSelectLocalCover(file);
      }
    }
  };

  const backdropClass =
    prefs.backgroundMode === 'matte'
      ? 'bg-[#0d0f12]'
      : prefs.backgroundMode === 'checker'
        ? 'checker-bg'
        : 'bg-transparent';

  // Dock sizing & alignment so the disk floats cleanly in the chosen corner with zero background
  const effectiveDiskSize = isDocked ? Math.min(prefs.diskSize, 132) : prefs.diskSize;
  const effectiveKittenSize = isDocked
    ? Math.max(46, Math.round(effectiveDiskSize * 0.44))
    : Math.max(66, Math.round(effectiveDiskSize * 0.32));
  const kittenOnLeft = prefs.dockPosition === 'bottom-right' || prefs.dockPosition === 'top-right';

  const dockContainerPositionClass =
    prefs.dockPosition === 'bottom-right'
      ? 'fixed bottom-5 right-5 z-20'
      : prefs.dockPosition === 'bottom-left'
        ? 'fixed bottom-5 left-5 z-20'
        : prefs.dockPosition === 'top-right'
          ? 'fixed top-14 right-5 z-20'
          : prefs.dockPosition === 'top-left'
            ? 'fixed top-5 left-5 z-20'
            : 'relative';

  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingFile) setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
      className={`relative w-screen min-h-screen flex flex-col items-center justify-center overflow-hidden select-none widget-drag-region transition-colors duration-200 ${backdropClass}`}
    >
      {/* Hidden HTML5 audio element for local file playback */}
      <audio
        ref={audioRef}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setLocalTrack((prev) => (prev ? { ...prev, durationMs: el.duration * 1000 } : prev));
          }
        }}
        onTimeUpdate={(e) => setLocalProgressMs(e.currentTarget.currentTime * 1000)}
        onEnded={() => setLocalPlaying(false)}
        onPlay={() => setLocalPlaying(true)}
        onPause={() => setLocalPlaying(false)}
      />

      {/* Quiet corner action buttons (fade back so the disk & kitten stay pure) */}
      <div className="fixed top-3.5 right-3.5 z-30 flex items-center gap-1.5 widget-no-drag">
        <button
          type="button"
          onClick={toggleCornerDock}
          aria-label={isDocked ? 'Expand to center' : 'Dock to corner'}
          title={isDocked ? 'Return to center (D)' : 'Float in corner while working (D)'}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-pixel tracking-wide text-[#c8c3b8] hover:text-[#f2ead8] bg-[#14171c]/55 hover:bg-[#14171c]/90 border border-transparent hover:border-[#343a46] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 ${
            isDocked ? 'opacity-75 hover:opacity-100 text-amber-300' : 'opacity-45 hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          {isDocked ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isDocked ? 'Expand' : 'Corner'}</span>
        </button>

        <button
          type="button"
          onClick={() => setControlsOpen((prev) => !prev)}
          aria-label={controlsOpen ? 'Close controls' : 'Open controls'}
          title="Controls (C)"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-pixel tracking-wide text-[#c8c3b8] hover:text-[#f2ead8] bg-[#14171c]/55 hover:bg-[#14171c]/90 border border-transparent hover:border-[#343a46] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 ${
            controlsOpen ? 'opacity-100 bg-[#14171c]/90 border-[#343a46]' : 'opacity-45 hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Menu</span>
        </button>
      </div>

      {/* Drop target feedback overlay */}
      {isDraggingFile && (
        <div
          aria-hidden="true"
          className="fixed inset-4 z-40 flex items-center justify-center border border-dashed border-amber-400/70 bg-black/50 pointer-events-none"
        >
          <span className="font-pixel text-xs text-amber-300">Drop audio or cover image</span>
        </div>
      )}

      {/* Subtle working-mode hint when docked in a corner (hidden on transparent overlays) */}
      {isDocked && !isWidget && prefs.backgroundMode !== 'transparent' && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none px-6 text-center">
          <span className="text-xs text-[#6f7582]/70">
            Corner mode active — press D or click Expand to return
          </span>
        </div>
      )}

      {/* Floating disk + sitting pixel kitten companion */}
      <div
        className={`group/dock dock-transition flex flex-col items-center justify-center ${dockContainerPositionClass} ${
          !isDocked && prefs.showLyrics ? 'pb-16 px-4' : 'px-0 pb-0'
        }`}
      >
        <div
          className={`flex items-end justify-center ${
            isDocked ? 'gap-1.5' : 'gap-3'
          } ${kittenOnLeft ? 'flex-row-reverse' : 'flex-row'}`}
        >
          <PixelVinylDisk
            artUrl={displayArtUrl}
            isPlaying={isPlaying}
            diskSize={effectiveDiskSize}
            pixelGrid={prefs.pixelGrid}
            rpm={prefs.rpm}
            crtScanlines={prefs.crtScanlines}
            floatAnimation={prefs.floatAnimation}
            trackKey={activeTrack?.id}
            cropBox={displayCropBox}
            onTogglePlay={handleTogglePlay}
            title={activeTrack?.title || 'SpinPix Vinyl'}
          />

          {prefs.showKitten && (
            <PixelKitten
              isPlaying={isPlaying}
              coat={prefs.kittenCoat}
              size={effectiveKittenSize}
              facing={kittenOnLeft ? 'right' : 'left'}
              vibe={songVibe}
              trackKey={activeTrack?.id}
            />
          )}
        </div>

        {/* Always show the song name cleanly in compact corner mode */}
        {isDocked && activeTrack && (
          <div className="mt-1.5 max-w-[186px] px-1 text-center pointer-events-none">
            <div className="font-pixel text-[11px] leading-tight text-[#f2ead8] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] truncate">
              {activeTrack.title}
            </div>
          </div>
        )}

        {/* Hover-only ultra-quiet micro controls when floating in corner mode (zero box background otherwise) */}
        {isDocked && (
          <div className="mt-1.5 flex items-center justify-center gap-2 opacity-0 group-hover/dock:opacity-100 focus-within:opacity-100 transition-opacity duration-150 widget-no-drag">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="p-1 text-[#eae5d9] hover:text-amber-400 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => handleControl('next')}
              aria-label="Next track"
              className="p-1 text-[#eae5d9] hover:text-amber-400 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleCornerDock}
              aria-label="Expand back to center"
              className="p-1 text-[#eae5d9] hover:text-amber-400 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Minimal unboxed retro track info beneath the disk (only in center mode so corner stays pure disk + kitten) */}
        {!isDocked && prefs.showTrackInfo && (
          <div className="mt-5 max-w-[360px] text-center space-y-1 widget-no-drag">
            {activeTrack ? (
              <>
                <div
                  className="font-pixel text-[13px] md:text-sm leading-snug text-[#f2ead8] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] truncate"
                  style={{ textWrap: 'balance' }}
                >
                  {activeTrack.title}
                </div>
                <div className="flex items-center justify-center gap-2 text-xs text-[#b7b0a2] drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)]">
                  <span className="truncate max-w-[220px]">{activeTrack.artist}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums whitespace-nowrap shrink-0">
                    {formatTime(progressMs)} / {formatTime(activeTrack.durationMs)}
                  </span>
                </div>
              </>
            ) : (
              <div className="space-y-1">
                <div className="font-pixel text-xs text-[#d9d2c3] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                  SpinPix
                </div>
                {!mprisState.available && (
                  <button
                    type="button"
                    onClick={() => (auth.connected ? setControlsOpen(true) : handleConnectSpotify())}
                    className="text-xs text-amber-400/90 hover:text-amber-300 underline underline-offset-4 cursor-pointer whitespace-nowrap drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)]"
                  >
                    {auth.connected
                      ? auth.profile
                        ? `${auth.profile.displayName} · Waiting for playback`
                        : 'Waiting for Spotify playback'
                      : 'Connect Spotify'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom scrolling retro lyrics ticker (hidden in corner work mode to keep only disk + kitten) */}
      {!isDocked && prefs.showLyrics && (
        <div className="fixed bottom-0 left-0 right-0 z-20 widget-no-drag">
          <LyricsTicker
            lyrics={lyrics}
            progressMs={progressMs}
            isPlaying={isPlaying}
            trackTitle={activeTrack?.title}
            trackArtist={activeTrack?.artist}
            isConnected={auth.connected || mprisState.available}
            compact={isWidget}
          />
        </div>
      )}

      {/* Collapsible Controls Drawer */}
      <ControlsDrawer
        open={controlsOpen}
        onClose={() => setControlsOpen(false)}
        auth={auth}
        connecting={connecting}
        authError={authError}
        mprisAvailable={mprisState.available}
        mprisPlayer={mprisState.playerName}
        onConnectSpotify={handleConnectSpotify}
        onDisconnectSpotify={handleDisconnectSpotify}
        isPlaying={isPlaying}
        source={source}
        playbackError={playbackError}
        onControl={handleControl}
        onSelectLocalAudio={handleSelectLocalAudio}
        onSelectLocalCover={handleSelectLocalCover}
        onClearLocal={handleClearLocal}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        onOpenLinuxModal={() => {
          setControlsOpen(false);
          setLinuxModalOpen(true);
        }}
      />

      {/* Linux Native Electron Widget Launcher Modal */}
      <LinuxExportModal
        open={linuxModalOpen}
        onClose={() => setLinuxModalOpen(false)}
      />
    </main>
  );
}
