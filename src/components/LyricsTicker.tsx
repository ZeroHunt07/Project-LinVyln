import { useMemo } from 'react';
import type { LyricsPayload } from '../types';

interface LyricsTickerProps {
  lyrics: LyricsPayload | null;
  progressMs: number;
  isPlaying: boolean;
  trackTitle?: string;
  trackArtist?: string;
  isConnected?: boolean;
  compact?: boolean;
}

export function LyricsTicker({
  lyrics,
  progressMs,
  isPlaying,
  trackTitle,
  trackArtist,
  isConnected,
  compact = false,
}: LyricsTickerProps) {
  const activeSyncedIndex = useMemo(() => {
    if (!lyrics?.synced || lyrics.lines.length === 0) return -1;
    let idx = 0;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].timeMs <= progressMs + 250) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, progressMs]);

  const marqueeText = useMemo(() => {
    if (lyrics && lyrics.lines.length > 0 && !lyrics.synced) {
      return lyrics.lines.slice(0, 24).map((l) => l.text).join('   ·   ');
    }
    if (lyrics && lyrics.synced && lyrics.lines.length > 0 && activeSyncedIndex >= 0) {
      const current = lyrics.lines[activeSyncedIndex]?.text || '';
      const next = lyrics.lines[activeSyncedIndex + 1]?.text || '';
      return next ? `${current}   ·   ${next}` : current;
    }
    if (trackTitle) {
      return trackArtist ? `${trackTitle} — ${trackArtist}` : trackTitle;
    }
    return isConnected
      ? 'Start playing a track on Spotify to see synced lyrics'
      : 'Connect Spotify or drop an audio file to spin';
  }, [lyrics, activeSyncedIndex, trackTitle, trackArtist, isConnected]);

  // If synced lyrics exist, show active line + quiet upcoming preview with crisp retro styling
  if (lyrics?.synced && lyrics.lines.length > 0 && activeSyncedIndex >= 0) {
    const currentLine = lyrics.lines[activeSyncedIndex]?.text || '';
    const nextLine = lyrics.lines[activeSyncedIndex + 1]?.text || '';
    return (
      <div
        className={`w-full overflow-hidden text-center select-none pointer-events-none ${
          compact ? 'px-3 pb-2' : 'px-6 pb-5'
        }`}
        aria-live="polite"
      >
        <div
          className={`font-lyric tracking-wide text-[#f2ead8] drop-shadow-[0_2px_8px_rgba(0,0,0,0.92)] truncate ${
            compact ? 'text-xl leading-tight' : 'text-[26px] md:text-[30px] leading-tight'
          }`}
        >
          {currentLine}
        </div>
        {nextLine && !compact && (
          <div className="font-lyric text-lg text-[#b7b0a2]/75 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)] truncate mt-0.5">
            {nextLine}
          </div>
        )}
      </div>
    );
  }

  // Otherwise render a smooth continuous retro scrolling marquee across the bottom
  const durationSec = Math.max(18, Math.min(90, Math.round(marqueeText.length * 0.28)));

  return (
    <div
      className={`w-full overflow-hidden select-none pointer-events-none ${
        compact ? 'pb-2' : 'pb-5'
      }`}
      aria-live="polite"
    >
      <div className="w-full overflow-hidden mask-[linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
        <div
          className={`lyrics-marquee-track font-lyric tracking-wide text-[#e8e1d1] drop-shadow-[0_2px_8px_rgba(0,0,0,0.92)] ${
            compact ? 'text-xl' : 'text-[26px]'
          } ${isPlaying ? '' : 'paused'}`}
          style={{ ['--marquee-duration' as string]: `${durationSec}s` }}
        >
          <span className="pr-16">{marqueeText}</span>
          <span className="pr-16" aria-hidden="true">
            {marqueeText}
          </span>
        </div>
      </div>
    </div>
  );
}
