export interface LyricLine {
  timeMs: number;
  text: string;
}

export interface LyricsResult {
  synced: boolean;
  lines: LyricLine[];
  plain: string | null;
  source: 'lrclib' | 'none';
}

interface CacheEntry {
  data: LyricsResult;
  expiresAt: number;
}

const MAX_LYRICS_CACHE = 200;
const LYRICS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const lyricsCache = new Map<string, CacheEntry>();

const LRC_TIME_REGEX = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const rawLines = lrc.split(/\r?\n/);

  for (const rawLine of rawLines) {
    LRC_TIME_REGEX.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = LRC_TIME_REGEX.exec(rawLine)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracRaw = match[3] || '0';
      const fracMs = fracRaw.length === 1 ? Number(fracRaw) * 100 : fracRaw.length === 2 ? Number(fracRaw) * 10 : Number(fracRaw);
      timestamps.push(minutes * 60_000 + seconds * 1000 + fracMs);
    }

    const text = rawLine.replace(LRC_TIME_REGEX, '').trim();
    if (!text || timestamps.length === 0) continue;

    for (const timeMs of timestamps) {
      lines.push({ timeMs, text });
    }
  }

  lines.sort((a, b) => a.timeMs - b.timeMs);
  return lines;
}

function makeCacheKey(artist: string, title: string): string {
  return `${artist.trim().toLowerCase()}::${title.trim().toLowerCase()}`;
}

export async function fetchLyrics(params: {
  artist: string;
  title: string;
  album?: string;
  durationSec?: number;
}): Promise<LyricsResult> {
  const artist = params.artist.trim().slice(0, 120);
  const title = params.title.trim().slice(0, 160);
  const album = (params.album || '').trim().slice(0, 160);

  if (!artist || !title) {
    return { synced: false, lines: [], plain: null, source: 'none' };
  }

  const key = makeCacheKey(artist, title);
  const now = Date.now();
  const cached = lyricsCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const query = new URLSearchParams({
    artist_name: artist,
    track_name: title,
  });
  if (album) query.set('album_name', album);
  if (params.durationSec && Number.isFinite(params.durationSec) && params.durationSec > 0 && params.durationSec < 3600) {
    query.set('duration', String(Math.round(params.durationSec)));
  }

  const empty: LyricsResult = { synced: false, lines: [], plain: null, source: 'none' };

  try {
    const resp = await fetch(`https://lrclib.net/api/get?${query.toString()}`, {
      headers: {
        'User-Agent': 'SpinPix/1.0 (Linux retro vinyl disk player)',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!resp.ok) {
      // Fallback to search endpoint if exact match misses
      const searchResp = await fetch(
        `https://lrclib.net/api/search?${new URLSearchParams({ track_name: title, artist_name: artist }).toString()}`,
        {
          headers: { 'User-Agent': 'SpinPix/1.0 (Linux retro vinyl disk player)' },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!searchResp.ok) {
        saveCache(key, empty, now);
        return empty;
      }
      const list = (await searchResp.json()) as Array<{ syncedLyrics?: string | null; plainLyrics?: string | null }>;
      const first = Array.isArray(list) ? list.find((item) => item.syncedLyrics || item.plainLyrics) : undefined;
      if (!first) {
        saveCache(key, empty, now);
        return empty;
      }
      const result = buildLyricsResult(first.syncedLyrics, first.plainLyrics);
      saveCache(key, result, now);
      return result;
    }

    const payload = (await resp.json()) as { syncedLyrics?: string | null; plainLyrics?: string | null };
    const result = buildLyricsResult(payload.syncedLyrics, payload.plainLyrics);
    saveCache(key, result, now);
    return result;
  } catch {
    saveCache(key, empty, now);
    return empty;
  }
}

function buildLyricsResult(syncedLyrics?: string | null, plainLyrics?: string | null): LyricsResult {
  if (typeof syncedLyrics === 'string' && syncedLyrics.trim().length > 0) {
    const parsed = parseLrc(syncedLyrics);
    if (parsed.length > 0) {
      return { synced: true, lines: parsed, plain: plainLyrics || null, source: 'lrclib' };
    }
  }
  if (typeof plainLyrics === 'string' && plainLyrics.trim().length > 0) {
    const plainLines = plainLyrics
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      synced: false,
      lines: plainLines.map((text, idx) => ({ timeMs: idx * 3500, text })),
      plain: plainLyrics,
      source: 'lrclib',
    };
  }
  return { synced: false, lines: [], plain: null, source: 'none' };
}

function saveCache(key: string, data: LyricsResult, now: number): void {
  for (const [k, v] of lyricsCache.entries()) {
    if (v.expiresAt <= now) lyricsCache.delete(k);
  }
  while (lyricsCache.size >= MAX_LYRICS_CACHE) {
    const oldest = lyricsCache.keys().next().value;
    if (!oldest) break;
    lyricsCache.delete(oldest);
  }
  lyricsCache.set(key, { data, expiresAt: now + LYRICS_CACHE_TTL_MS });
}
