import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSpotifySession,
  getRedirectUri,
  getSpotifySession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSpotifySession,
  updateSpotifySessionProfile,
  updateSpotifySessionTokens,
  type SpotifyProfile,
} from './server/oauthHelpers.ts';
import { fetchLyrics } from './server/lyricsService.ts';

const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';
const SPOTIFY_SCOPE = [
  'user-read-currently-playing',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-private',
].join(' ');

const ALLOWED_IMAGE_HOSTS = new Set([
  'i.scdn.co',
  'mosaic.scdn.co',
  'image-cdn-ak.spotifycdn.com',
  'image-cdn-fa.spotifycdn.com',
]);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '32kb' }));
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function getSpotifyCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env['SPOTIFY_CLIENT_ID']?.trim();
  const clientSecret = process.env['SPOTIFY_CLIENT_SECRET']?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

function getBasicAuthHeader(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')}`;
}

async function ensureValidAccessToken(sessionId: string): Promise<string | null> {
  const session = getSpotifySession(sessionId);
  if (!session) return null;

  const bufferMs = 60_000;
  if (Date.now() + bufferMs < session.tokenExpiresAt) {
    return session.accessToken;
  }

  if (!session.refreshToken) {
    deleteSpotifySession(sessionId);
    return null;
  }

  const creds = getSpotifyCredentials();
  if (!creds) return null;

  try {
    const resp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: getBasicAuthHeader(creds.clientId, creds.clientSecret),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
      }),
      signal: AbortSignal.timeout(8000),
    });

    const data = (await resp.json()) as {
      access_token?: string;
      expires_in?: number;
      refresh_token?: string;
    };

    if (!resp.ok || !data.access_token) {
      deleteSpotifySession(sessionId);
      return null;
    }

    updateSpotifySessionTokens(
      sessionId,
      data.access_token,
      data.expires_in ?? 3600,
      data.refresh_token ?? null,
    );
    return data.access_token;
  } catch {
    return null;
  }
}

function isSafeHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function fetchSpotifyProfile(accessToken: string): Promise<SpotifyProfile | null> {
  try {
    const resp = await fetch(`${SPOTIFY_API_BASE}/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      id?: string;
      display_name?: string | null;
      images?: Array<{ url?: string }>;
    };
    if (!data.id) return null;
    const avatarUrl = data.images?.find((img) => isSafeHttpsUrl(img.url))?.url ?? null;
    return {
      id: String(data.id),
      displayName: String(data.display_name || data.id),
      avatarUrl,
    };
  } catch {
    return null;
  }
}

// 1. OAuth Authorization URL endpoint
app.get('/api/auth/url', (_req, res) => {
  const creds = getSpotifyCredentials();
  const redirectUri = getRedirectUri('/auth/callback');
  if (!creds) {
    res.status(503).json({
      error: 'Spotify credentials are not configured yet. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Settings > Secrets.',
      configured: false,
      redirectUri,
    });
    return;
  }

  const { state, nonce, codeChallenge } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: creds.clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: SPOTIFY_SCOPE,
    state,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    show_dialog: 'false',
  });

  res.json({
    url: `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}`,
    configured: true,
    redirectUri,
  });
});

// 2. OAuth Callback handler (both with and without trailing slash)
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, error || 'Missing authorization code'));
    return;
  }

  const stateResult = consumeOAuthState(state, stateNonce);
  if (!stateResult.valid) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, 'Invalid or expired OAuth state'));
    return;
  }

  const creds = getSpotifyCredentials();
  if (!creds) {
    res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Spotify credentials missing on server'));
    return;
  }

  try {
    const tokenResp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: getBasicAuthHeader(creds.clientId, creds.clientSecret),
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
        code_verifier: stateResult.codeVerifier,
      }),
      signal: AbortSignal.timeout(10000),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    const profile = await fetchSpotifyProfile(tokenData.access_token);
    saveSpotifySession(
      sessionId,
      tokenData.access_token,
      tokenData.refresh_token ?? null,
      tokenData.expires_in ?? 3600,
      profile,
    );

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Spotify OAuth callback error:', err);
    // Avoid 502/503/504: AI Studio Nginx intercepts those with warmup.html
    res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Could not complete Spotify token exchange'));
  }
});

// 3. Auth status (includes cached Spotify profile so the user clearly sees their logged-in ID)
app.get('/api/auth/status', async (req, res) => {
  const configured = Boolean(getSpotifyCredentials());
  const redirectUri = getRedirectUri('/auth/callback');
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;

  if (!sid) {
    res.json({ connected: false, configured, redirectUri, profile: null });
    return;
  }

  const token = await ensureValidAccessToken(sid);
  if (!token) {
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ connected: false, configured, redirectUri, profile: null });
    return;
  }

  const session = getSpotifySession(sid);
  let profile = session?.profile ?? null;
  if (!profile) {
    profile = await fetchSpotifyProfile(token);
    if (profile) updateSpotifySessionProfile(sid, profile);
  }

  res.json({ connected: true, configured, redirectUri, profile });
});

// 4. Logout (Origin-checked CSRF guard)
app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSpotifySession(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// 5. Fetch currently playing Spotify track
app.get('/api/spotify/current', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!sid) {
    res.status(401).json({ error: 'Not connected to Spotify' });
    return;
  }

  const token = await ensureValidAccessToken(sid);
  if (!token) {
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.status(401).json({ error: 'Spotify session expired' });
    return;
  }

  try {
    const resp = await fetch(`${SPOTIFY_API_BASE}/me/player/currently-playing?additional_types=track,episode`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(7000),
    });

    if (resp.status === 204) {
      res.json({ isPlaying: false, track: null });
      return;
    }

    if (resp.status === 401) {
      deleteSpotifySession(sid);
      res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
      res.status(401).json({ error: 'Spotify authorization revoked' });
      return;
    }

    if (resp.status === 429) {
      const retryAfter = Number(resp.headers.get('retry-after') || '5');
      res.status(429).json({ error: 'Rate limited by Spotify', retryAfterSec: Number.isFinite(retryAfter) ? retryAfter : 5 });
      return;
    }

    if (!resp.ok) {
      res.status(resp.status).json({ error: 'Spotify API error' });
      return;
    }

    const payload = (await resp.json()) as {
      is_playing?: boolean;
      progress_ms?: number;
      currently_playing_type?: string;
      item?: {
        id?: string;
        name?: string;
        duration_ms?: number;
        artists?: Array<{ name?: string }>;
        album?: {
          name?: string;
          images?: Array<{ url?: string; width?: number; height?: number }>;
        };
        images?: Array<{ url?: string; width?: number; height?: number }>;
        show?: { name?: string };
        external_urls?: { spotify?: string };
      } | null;
    };

    if (!payload.item) {
      res.json({ isPlaying: Boolean(payload.is_playing), track: null });
      return;
    }

    const item = payload.item;
    const rawImages = item.album?.images ?? item.images ?? [];
    const sortedImages = [...rawImages].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
    const preferredImage = sortedImages.find((img) => isSafeHttpsUrl(img.url))?.url ?? null;
    const artistNames =
      Array.isArray(item.artists) && item.artists.length > 0
        ? item.artists.map((a) => a.name).filter(Boolean).join(', ')
        : item.show?.name || 'Unknown Artist';

    res.json({
      isPlaying: Boolean(payload.is_playing),
      fetchedAt: Date.now(),
      track: {
        id: String(item.id || 'unknown'),
        title: String(item.name || 'Untitled'),
        artist: artistNames,
        album: String(item.album?.name || item.show?.name || ''),
        albumArtUrl: preferredImage,
        proxiedArtUrl: preferredImage
          ? `/api/spotify/image?url=${encodeURIComponent(preferredImage)}`
          : null,
        progressMs: Math.max(0, Number(payload.progress_ms || 0)),
        durationMs: Math.max(1000, Number(item.duration_ms || 180000)),
        trackUrl: isSafeHttpsUrl(item.external_urls?.spotify) ? item.external_urls.spotify : null,
      },
    });
  } catch (err) {
    console.error('Spotify current track fetch error:', err);
    res.status(500).json({ error: 'Failed to reach Spotify API' });
  }
});

// 6. Spotify Playback Controls (Origin-checked CSRF guard)
app.post('/api/spotify/control', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!sid) {
    res.status(401).json({ error: 'Not connected to Spotify' });
    return;
  }

  const rawAction = req.body?.action;
  if (rawAction !== 'play' && rawAction !== 'pause' && rawAction !== 'next' && rawAction !== 'previous') {
    res.status(400).json({ error: 'Invalid playback action' });
    return;
  }
  const action: 'play' | 'pause' | 'next' | 'previous' = rawAction;

  const token = await ensureValidAccessToken(sid);
  if (!token) {
    res.status(401).json({ error: 'Spotify session expired' });
    return;
  }

  const endpointMap: Record<'play' | 'pause' | 'next' | 'previous', { method: string; path: string }> = {
    play: { method: 'PUT', path: '/me/player/play' },
    pause: { method: 'PUT', path: '/me/player/pause' },
    next: { method: 'POST', path: '/me/player/next' },
    previous: { method: 'POST', path: '/me/player/previous' },
  };

  const target = endpointMap[action];

  try {
    const resp = await fetch(`${SPOTIFY_API_BASE}${target.path}`, {
      method: target.method,
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(7000),
    });

    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true });
      return;
    }

    if (resp.status === 403) {
      res.status(403).json({ error: 'Spotify Premium is required for remote playback control.' });
      return;
    }
    if (resp.status === 404) {
      res.status(404).json({ error: 'No active Spotify device found. Start playback on a device first.' });
      return;
    }

    res.status(resp.status).json({ error: 'Playback command failed' });
  } catch {
    res.status(500).json({ error: 'Failed to reach Spotify API' });
  }
});

// 7. Strict allowlisted image proxy for CORS-clean canvas pixelation
app.get('/api/spotify/image', async (req, res) => {
  const rawUrl = typeof req.query['url'] === 'string' ? req.query['url'] : '';
  if (!rawUrl || rawUrl.length > 512) {
    res.status(400).send('Invalid image URL');
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    res.status(400).send('Malformed URL');
    return;
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
    res.status(403).send('Disallowed image host');
    return;
  }

  try {
    const imgResp = await fetch(parsed.toString(), {
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
    });

    if (!imgResp.ok) {
      res.status(404).send('Image unavailable');
      return;
    }

    const contentType = imgResp.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      res.status(415).send('Not an image');
      return;
    }

    const arrayBuf = await imgResp.arrayBuffer();
    if (arrayBuf.byteLength > 5 * 1024 * 1024) {
      res.status(413).send('Image too large');
      return;
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.send(Buffer.from(arrayBuf));
  } catch {
    res.status(500).send('Failed to fetch album art');
  }
});

// 8. Synced lyrics lookup via LRCLIB
app.get('/api/lyrics', async (req, res) => {
  const artist = typeof req.query['artist'] === 'string' ? req.query['artist'] : '';
  const title = typeof req.query['title'] === 'string' ? req.query['title'] : '';
  const album = typeof req.query['album'] === 'string' ? req.query['album'] : '';
  const durationRaw = typeof req.query['duration'] === 'string' ? Number(req.query['duration']) : undefined;

  if (!artist.trim() || !title.trim()) {
    res.status(400).json({ error: 'artist and title are required' });
    return;
  }

  const result = await fetchLyrics({
    artist,
    title,
    album,
    durationSec: durationRaw && Number.isFinite(durationRaw) ? durationRaw : undefined,
  });

  res.json(result);
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SpinPix server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
