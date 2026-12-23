import { useRef } from 'react';
import {
  Download,
  ExternalLink,
  ImagePlus,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Unplug,
  X,
} from 'lucide-react';
import type {
  AuthStatus,
  BackgroundMode,
  DiskRpm,
  DockPosition,
  KittenCoat,
  PlayerPrefs,
  PlaybackSource,
} from '../types';

interface ControlsDrawerProps {
  open: boolean;
  onClose: () => void;
  auth: AuthStatus;
  connecting: boolean;
  authError: string | null;
  mprisAvailable: boolean;
  mprisPlayer: string | null;
  onConnectSpotify: () => void;
  onDisconnectSpotify: () => void;
  isPlaying: boolean;
  source: PlaybackSource;
  playbackError: string | null;
  onControl: (action: 'play' | 'pause' | 'next' | 'previous') => void;
  onSelectLocalAudio: (file: File) => void;
  onSelectLocalCover: (file: File) => void;
  onClearLocal: () => void;
  prefs: PlayerPrefs;
  onUpdatePrefs: (patch: Partial<PlayerPrefs>) => void;
  onOpenLinuxModal: () => void;
}

const DISK_SIZES = [180, 240, 300, 360];
const PIXEL_GRIDS = [48, 64, 80, 112];
const RPM_OPTIONS: DiskRpm[] = [33, 45, 78];
const BG_MODES: Array<{ value: BackgroundMode; label: string }> = [
  { value: 'matte', label: 'Matte' },
  { value: 'checker', label: 'Grid' },
  { value: 'transparent', label: 'Clear' },
];
const DOCK_OPTIONS: Array<{ value: DockPosition; label: string }> = [
  { value: 'top-left', label: 'TL' },
  { value: 'top-right', label: 'TR' },
  { value: 'center', label: 'Mid' },
  { value: 'bottom-left', label: 'BL' },
  { value: 'bottom-right', label: 'BR' },
];
const KITTEN_COATS: Array<{ value: KittenCoat; label: string; swatch: string }> = [
  { value: 'calico', label: 'Calico', swatch: '#d97a38' },
  { value: 'ginger', label: 'Ginger', swatch: '#df8c46' },
  { value: 'tuxedo', label: 'Tuxedo', swatch: '#353a46' },
  { value: 'void', label: 'Void', swatch: '#14171c' },
];

export function ControlsDrawer({
  open,
  onClose,
  auth,
  connecting,
  authError,
  mprisAvailable,
  mprisPlayer,
  onConnectSpotify,
  onDisconnectSpotify,
  isPlaying,
  source,
  playbackError,
  onControl,
  onSelectLocalAudio,
  onSelectLocalCover,
  onClearLocal,
  prefs,
  onUpdatePrefs,
  onOpenLinuxModal,
}: ControlsDrawerProps) {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const callbackDisplay = `${window.location.origin}/auth/callback`;

  return (
    <aside
      aria-label="Disk settings and controls"
      className="fixed top-14 right-4 z-40 w-[308px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5rem)] overflow-y-auto bg-[#14171c]/95 backdrop-blur-md border border-[#2d323b] text-[#eae5d9] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.65)] widget-no-drag"
    >
      <div className="flex items-center justify-between pb-3 border-b border-[#252a32]">
        <span className="font-pixel text-xs tracking-wide text-[#f2ead8]">SpinPix Controls</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close controls"
          className="p-1.5 text-[#9aa0ac] hover:text-[#f2ead8] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Spotify / Linux Desktop Connection */}
      <div className="py-3 border-b border-[#252a32] space-y-2.5">
        <div className="flex items-center justify-between text-xs text-[#9aa0ac]">
          <span>{mprisAvailable ? 'Linux Audio' : 'Spotify'}</span>
          <span className={mprisAvailable || auth.connected ? 'text-amber-400' : 'text-[#7e8592]'}>
            {mprisAvailable
              ? `Live (${mprisPlayer || 'player'})`
              : auth.connected
                ? 'Connected'
                : auth.configured
                  ? 'Ready'
                  : 'Setup needed'}
          </span>
        </div>

        {mprisAvailable && (
          <p className="text-[11px] leading-relaxed text-[#b7b0a2]">
            Synced straight from your already-logged-in Linux player via MPRIS — no extra login needed.
          </p>
        )}

        {auth.connected ? (
          <div className="space-y-2">
            {auth.profile && (
              <div className="flex items-center gap-2.5 px-2.5 py-2 bg-[#1a1e24] border border-[#2d323b]">
                {auth.profile.avatarUrl ? (
                  <img
                    src={auth.profile.avatarUrl}
                    alt={auth.profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0 border border-[#3a404c]"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center font-pixel text-[11px] shrink-0"
                  >
                    {auth.profile.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-[#f2ead8] truncate">{auth.profile.displayName}</div>
                  <div className="text-[10px] text-[#8a909d] truncate">{auth.profile.id}</div>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={onDisconnectSpotify}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs bg-[#1e222a] hover:bg-[#272c36] border border-[#323844] text-[#e8e3d6] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>Disconnect Spotify</span>
            </button>
          </div>
        ) : !mprisAvailable ? (
          <button
            type="button"
            onClick={onConnectSpotify}
            disabled={connecting}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#121316] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{connecting ? 'Connecting…' : 'Connect Spotify'}</span>
          </button>
        ) : null}

        {!auth.configured && !auth.connected && !mprisAvailable && (
          <div className="text-[11px] leading-relaxed text-[#9aa0ac] space-y-1">
            <p>Add <span className="text-[#e8e3d6]">SPOTIFY_CLIENT_ID</span> and <span className="text-[#e8e3d6]">SPOTIFY_CLIENT_SECRET</span> in Settings → Secrets.</p>
            <p className="break-all text-[#7e8592]">Callback: {callbackDisplay}</p>
          </div>
        )}

        {authError && (
          <p role="alert" className="text-[11px] text-rose-300 leading-snug">
            {authError}
          </p>
        )}
      </div>

      {/* Playback Controls */}
      <div className="py-3 border-b border-[#252a32] space-y-2.5">
        <div className="flex items-center justify-between text-xs text-[#9aa0ac]">
          <span>Playback</span>
          <span className="text-[#7e8592]">
            {source === 'mpris'
              ? mprisPlayer || 'Linux'
              : source === 'spotify'
                ? 'Spotify'
                : source === 'local'
                  ? 'Local file'
                  : 'Idle'}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onControl('previous')}
            aria-label="Previous track"
            className="flex items-center justify-center py-2 bg-[#1c2027] hover:bg-[#262b35] border border-[#2d323b] text-[#e8e3d6] cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onControl(isPlaying ? 'pause' : 'play')}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex items-center justify-center py-2 bg-[#2a2f39] hover:bg-[#353c48] border border-[#3c4352] text-amber-400 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onControl('next')}
            aria-label="Next track"
            className="flex items-center justify-center py-2 bg-[#1c2027] hover:bg-[#262b35] border border-[#2d323b] text-[#e8e3d6] cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {playbackError && (
          <p role="alert" className="text-[11px] text-amber-200/90 leading-snug">
            {playbackError}
          </p>
        )}

        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] bg-[#1a1e24] hover:bg-[#242932] border border-[#2d323b] text-[#cdd2dc] cursor-pointer whitespace-nowrap"
          >
            <Music className="w-3.5 h-3.5" />
            <span>Load Audio</span>
          </button>
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] bg-[#1a1e24] hover:bg-[#242932] border border-[#2d323b] text-[#cdd2dc] cursor-pointer whitespace-nowrap"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Load Cover</span>
          </button>
        </div>

        {source === 'local' && (
          <button
            type="button"
            onClick={onClearLocal}
            className="w-full py-1 text-[11px] text-[#9aa0ac] hover:text-[#e8e3d6] cursor-pointer text-center"
          >
            Clear local track
          </button>
        )}

        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onSelectLocalAudio(file);
            e.target.value = '';
          }}
        />
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onSelectLocalCover(file);
            e.target.value = '';
          }}
        />
      </div>

      {/* Corner Docking */}
      <div className="py-3 border-b border-[#252a32] space-y-2 text-xs">
        <div className="flex items-center justify-between text-[#9aa0ac]">
          <span>Corner Dock</span>
          <span className="text-[#7e8592]">Key: D</span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {DOCK_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onUpdatePrefs({ dockPosition: opt.value })}
              className={`py-1.5 text-[11px] border cursor-pointer ${
                prefs.dockPosition === opt.value
                  ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                  : 'bg-[#1a1e24] border-[#2d323b] text-[#9aa0ac] hover:text-[#e8e3d6]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Disk Appearance & Kitten */}
      <div className="py-3 border-b border-[#252a32] space-y-3 text-xs">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[#9aa0ac]">
            <span>Disk Size</span>
            <span className="tabular-nums text-[#d6d1c6]">{prefs.diskSize}px</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {DISK_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onUpdatePrefs({ diskSize: sz })}
                className={`py-1 text-[11px] tabular-nums border cursor-pointer ${
                  prefs.diskSize === sz
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                    : 'bg-[#1a1e24] border-[#2d323b] text-[#9aa0ac] hover:text-[#e8e3d6]'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[#9aa0ac]">
            <span>Pixel Grid</span>
            <span className="tabular-nums text-[#d6d1c6]">{prefs.pixelGrid}px</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {PIXEL_GRIDS.map((px) => (
              <button
                key={px}
                type="button"
                onClick={() => onUpdatePrefs({ pixelGrid: px })}
                className={`py-1 text-[11px] tabular-nums border cursor-pointer ${
                  prefs.pixelGrid === px
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                    : 'bg-[#1a1e24] border-[#2d323b] text-[#9aa0ac] hover:text-[#e8e3d6]'
                }`}
              >
                {px}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[#9aa0ac]">
            <span>Speed</span>
            <span className="tabular-nums text-[#d6d1c6]">{prefs.rpm} RPM</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {RPM_OPTIONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onUpdatePrefs({ rpm: r })}
                className={`py-1 text-[11px] tabular-nums border cursor-pointer ${
                  prefs.rpm === r
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                    : 'bg-[#1a1e24] border-[#2d323b] text-[#9aa0ac] hover:text-[#e8e3d6]'
                }`}
              >
                {r} RPM
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[#9aa0ac]">Canvas Backdrop</div>
          <div className="grid grid-cols-3 gap-1">
            {BG_MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                onClick={() => onUpdatePrefs({ backgroundMode: mode.value })}
                className={`py-1 text-[11px] border cursor-pointer ${
                  prefs.backgroundMode === mode.value
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                    : 'bg-[#1a1e24] border-[#2d323b] text-[#9aa0ac] hover:text-[#e8e3d6]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[#9aa0ac]">
            <span>Kitten Coat</span>
            <span className="text-[#7e8592] capitalize">{prefs.kittenCoat}</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {KITTEN_COATS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => onUpdatePrefs({ kittenCoat: c.value, showKitten: true })}
                title={c.label}
                aria-label={`${c.label} kitten`}
                className={`flex items-center justify-center gap-1 py-1.5 text-[10px] border cursor-pointer ${
                  prefs.kittenCoat === c.value
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                    : 'bg-[#1a1e24] border-[#2d323b] text-[#9aa0ac] hover:text-[#e8e3d6]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 border border-black/40 shrink-0"
                  style={{ backgroundColor: c.swatch }}
                />
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <label className="flex items-center justify-between cursor-pointer text-[#d6d1c6]">
            <span>Show Kitten</span>
            <input
              type="checkbox"
              checked={prefs.showKitten}
              onChange={(e) => onUpdatePrefs({ showKitten: e.target.checked })}
              className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer text-[#d6d1c6]">
            <span>Float Animation</span>
            <input
              type="checkbox"
              checked={prefs.floatAnimation}
              onChange={(e) => onUpdatePrefs({ floatAnimation: e.target.checked })}
              className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer text-[#d6d1c6]">
            <span>Show Track Info</span>
            <input
              type="checkbox"
              checked={prefs.showTrackInfo}
              onChange={(e) => onUpdatePrefs({ showTrackInfo: e.target.checked })}
              className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer text-[#d6d1c6]">
            <span>Show Lyrics</span>
            <input
              type="checkbox"
              checked={prefs.showLyrics}
              onChange={(e) => onUpdatePrefs({ showLyrics: e.target.checked })}
              className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer text-[#d6d1c6]">
            <span>Scanlines</span>
            <input
              type="checkbox"
              checked={prefs.crtScanlines}
              onChange={(e) => onUpdatePrefs({ crtScanlines: e.target.checked })}
              className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Linux Native Export */}
      <div className="pt-3 space-y-2">
        <button
          type="button"
          onClick={onOpenLinuxModal}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs bg-[#1e222a] hover:bg-[#2a303b] border border-[#353c48] text-[#eae5d9] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Linux Native Launcher</span>
        </button>
        <p className="text-[11px] text-[#7e8592] leading-snug text-center">
          Space: Play · D: Corner · Arrows: Skip
        </p>
      </div>
    </aside>
  );
}
