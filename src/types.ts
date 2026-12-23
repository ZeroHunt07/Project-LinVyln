export interface TrackInfo {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArtUrl: string | null;
  proxiedArtUrl: string | null;
  progressMs: number;
  durationMs: number;
  trackUrl: string | null;
  /** True when the track comes from a user-loaded local audio file */
  isLocal?: boolean;
  /** Crop inset fraction (0-0.25) used for the bundled default cover art */
  cropBox?: { sx: number; sy: number; sw: number; sh: number };
}

export interface LyricLine {
  timeMs: number;
  text: string;
}

export interface LyricsPayload {
  synced: boolean;
  lines: LyricLine[];
  plain: string | null;
  source: 'lrclib' | 'none';
}

export interface SpotifyProfile {
  id: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface AuthStatus {
  connected: boolean;
  configured: boolean;
  redirectUri: string;
  profile: SpotifyProfile | null;
}

export interface MprisSnapshot {
  available: boolean;
  playerName: string | null;
  isPlaying: boolean;
  track: TrackInfo | null;
}

export type BackgroundMode = 'matte' | 'checker' | 'transparent';
export type DiskRpm = 33 | 45 | 78;
export type PlaybackSource = 'spotify' | 'mpris' | 'local' | 'idle';
export type DockPosition = 'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type KittenCoat = 'calico' | 'tuxedo' | 'ginger' | 'void';

export interface PlayerPrefs {
  diskSize: number;
  pixelGrid: number;
  rpm: DiskRpm;
  showTrackInfo: boolean;
  showLyrics: boolean;
  backgroundMode: BackgroundMode;
  crtScanlines: boolean;
  showKitten: boolean;
  kittenCoat: KittenCoat;
  dockPosition: DockPosition;
  floatAnimation: boolean;
}
