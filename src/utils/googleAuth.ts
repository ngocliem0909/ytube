import type { GoogleUserProfile, PlaylistItem, SubscribedChannel, VideoItem } from '../types';

const OAUTH_STATE_KEY = 'ytube_google_oauth_state';
const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

export const GOOGLE_OAUTH_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/youtube',
].join(' ');

const BUILTIN_GOOGLE_CLIENT_ID =
  '1005270572984-5v6icato6m19qu3fs8ur7umh9a3mfp6e.apps.googleusercontent.com';

export function getDefaultGoogleClientId(): string {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID || BUILTIN_GOOGLE_CLIENT_ID).trim();
}

export function getOAuthRedirectUri(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/`;
}

export function startGoogleOAuthRedirect(
  clientId: string,
  options?: { loginHint?: string; forceAccountSelect?: boolean }
): void {
  const cleanId = clientId.trim();
  if (!cleanId) throw new Error('Chưa nhập Google OAuth Client ID');

  const state = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  try {
    sessionStorage.setItem(OAUTH_STATE_KEY, state);
  } catch {
    // ignore
  }

  const params = new URLSearchParams({
    client_id: cleanId,
    redirect_uri: getOAuthRedirectUri(),
    response_type: 'token',
    scope: GOOGLE_OAUTH_SCOPES,
    include_granted_scopes: 'true',
    state,
  });

  const hint = (options?.loginHint || '').trim();
  if (hint && !options?.forceAccountSelect) {
    params.set('login_hint', hint);
  } else {
    params.set('prompt', 'select_account');
  }

  window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function trySilentGoogleRefresh(
  clientId: string,
  loginHint?: string
): Promise<{ accessToken: string; expiresIn: number } | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const cleanId = clientId.trim();
  if (!cleanId) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    const iframe = document.createElement('iframe');
    iframe.style.cssText =
      'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:0;';
    iframe.setAttribute('aria-hidden', 'true');

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      try {
        iframe.remove();
      } catch {
        // ignore
      }
    };

    const finish = (res: { accessToken: string; expiresIn: number } | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve(res);
    };

    const parseHash = (hashStr: string) => {
      if (!hashStr || (!hashStr.includes('access_token=') && !hashStr.includes('error='))) {
        return false;
      }
      const params = new URLSearchParams(hashStr.replace(/^#/, ''));
      const accessToken = params.get('access_token') || '';
      const expiresIn = parseInt(params.get('expires_in') || '3600', 10) || 3600;
      if (accessToken) {
        finish({ accessToken, expiresIn });
      } else {
        finish(null);
      }
      return true;
    };

    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      if (ev.data?.type === 'ytube_silent_oauth' && typeof ev.data.hash === 'string') {
        parseHash(ev.data.hash);
      }
    };

    window.addEventListener('message', onMessage);

    const timer = window.setTimeout(() => finish(null), 4500);

    iframe.onload = () => {
      try {
        const childHash = iframe.contentWindow?.location?.hash || '';
        if (childHash && parseHash(childHash)) return;
      } catch {
        // Still on Google origin (e.g. X-Frame-Options or interactive login needed)
      }
    };

    const params = new URLSearchParams({
      client_id: cleanId,
      redirect_uri: getOAuthRedirectUri(),
      response_type: 'token',
      scope: GOOGLE_OAUTH_SCOPES,
      include_granted_scopes: 'true',
      prompt: 'none',
      state: `silent_${Date.now()}`,
    });
    if (loginHint?.trim()) {
      params.set('login_hint', loginHint.trim());
    }

    iframe.src = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    document.body.appendChild(iframe);
  });
}

export interface ParsedOAuthResult {
  accessToken: string;
  expiresIn: number;
  error?: string;
}

let cachedOAuthResult: ParsedOAuthResult | null | undefined = undefined;

export function consumeGoogleOAuthHash(): ParsedOAuthResult | null {
  if (typeof window === 'undefined') return null;
  if (cachedOAuthResult !== undefined) {
    const out = cachedOAuthResult;
    cachedOAuthResult = null;
    return out;
  }
  const hash = window.location.hash;
  if (!hash || (!hash.includes('access_token=') && !hash.includes('error='))) {
    return null;
  }

  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token') || '';
  const expiresIn = parseInt(params.get('expires_in') || '3600', 10) || 3600;
  const error = params.get('error') || undefined;

  // Clean hash from address bar immediately
  window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);

  try {
    sessionStorage.removeItem(OAUTH_STATE_KEY);
  } catch {
    // ignore storage errors
  }

  if (error || !accessToken) {
    const res = { accessToken: '', expiresIn: 0, error: error || 'missing_token' };
    cachedOAuthResult = res;
    return res;
  }

  const res = { accessToken, expiresIn };
  cachedOAuthResult = res;
  return res;
}

async function googleApiFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new Error('TOKEN_EXPIRED');
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const reason = errBody?.error?.errors?.[0]?.reason || '';
    const msg = errBody?.error?.message || `Google API HTTP ${res.status}`;
    throw new Error(reason ? `[${reason}] ${msg}` : msg);
  }
  if (res.status === 204) return {} as T;
  return res.json();
}

export function parseIso8601Duration(iso?: string): { formatted: string; seconds: number } {
  if (!iso) return { formatted: '', seconds: 0 };
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return { formatted: '', seconds: 0 };
  const h = parseInt(match[1] || '0', 10);
  const m = parseInt(match[2] || '0', 10);
  const s = parseInt(match[3] || '0', 10);
  const seconds = h * 3600 + m * 60 + s;
  if (h > 0) {
    return {
      formatted: `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
      seconds,
    };
  }
  return {
    formatted: `${m}:${String(s).padStart(2, '0')}`,
    seconds,
  };
}

function formatViewsShortVi(countStr?: string): string {
  const n = parseInt(countStr || '0', 10);
  if (!n || Number.isNaN(n)) return '';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace('.', ',')} T`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} Tr`;
  if (n >= 1_000) return `${Math.round(n / 1_000)} N`;
  return `${n}`;
}

function pickBestThumb(thumbs: any, fallbackVideoId?: string): string {
  const url =
    thumbs?.maxres?.url ||
    thumbs?.standard?.url ||
    thumbs?.high?.url ||
    thumbs?.medium?.url ||
    thumbs?.default?.url;
  if (url) return url;
  if (fallbackVideoId) return `https://i.ytimg.com/vi/${fallbackVideoId}/hqdefault.jpg`;
  return '';
}

export async function fetchGoogleUserProfile(accessToken: string): Promise<GoogleUserProfile> {
  return googleApiFetch<GoogleUserProfile>(
    'https://www.googleapis.com/oauth2/v3/userinfo',
    accessToken
  );
}

function extractPlayablePlaylistItems(rawItems: any[]): {
  items: { id: string; raw: any }[];
  unavailableCount: number;
  duplicateCount: number;
} {
  const items: { id: string; raw: any }[] = [];
  const seen = new Set<string>();
  let unavailableCount = 0;
  let duplicateCount = 0;

  for (const it of rawItems) {
    const id = it.contentDetails?.videoId || it.snippet?.resourceId?.videoId;
    if (!id) {
      unavailableCount += 1;
      continue;
    }
    const title = (it.snippet?.title || '').trim();
    const priv = it.status?.privacyStatus;
    const hasThumbs = Object.keys(it.snippet?.thumbnails || {}).length > 0;

    if (
      title === 'Deleted video' ||
      title === 'Private video' ||
      priv === 'privacyStatusUnspecified' ||
      priv === 'private' ||
      !hasThumbs
    ) {
      unavailableCount += 1;
      continue;
    }

    if (seen.has(id)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(id);
    items.push({ id, raw: it });
  }

  return { items, unavailableCount, duplicateCount };
}

export async function fetchMyYouTubePlaylists(accessToken: string): Promise<PlaylistItem[]> {
  const playlists: PlaylistItem[] = [];
  let pageToken = '';

  for (let page = 0; page < 2; page++) {
    const qs = new URLSearchParams({
      part: 'snippet,contentDetails,status',
      mine: 'true',
      maxResults: '50',
    });
    if (pageToken) qs.set('pageToken', pageToken);

    const data = await googleApiFetch<any>(`${YT_API_BASE}/playlists?${qs.toString()}`, accessToken);
    for (const item of data.items || []) {
      const count = item.contentDetails?.itemCount ?? 0;
      const privacy = item.status?.privacyStatus as 'public' | 'private' | 'unlisted' | undefined;
      playlists.push({
        id: item.id,
        title: item.snippet?.title || 'Danh sách phát',
        thumbnail: pickBestThumb(item.snippet?.thumbnails),
        videoCountText: `${count} video`,
        channelName: item.snippet?.channelTitle || 'YouTube của tôi',
        channelId: item.snippet?.channelId || '',
        privacyStatus: privacy,
        fromGoogleAccount: true,
      });
    }
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }

  // Refine playable counts in controlled batches (5 at a time) to avoid burst rate limits,
  // using the EXACT same playable + dedupe logic as PlaylistDetailView!
  const enriched: PlaylistItem[] = [...playlists];
  const CONCURRENCY = 5;

  for (let start = 0; start < playlists.length; start += CONCURRENCY) {
    const batch = playlists.slice(start, start + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (pl) => {
        const rawCount = parseInt(pl.videoCountText, 10) || 0;
        if (rawCount === 0 || rawCount > 50) return pl;
        const qs = new URLSearchParams({
          part: 'snippet,contentDetails,status',
          playlistId: pl.id,
          maxResults: '50',
        });
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const itemsRes = await googleApiFetch<any>(
              `${YT_API_BASE}/playlistItems?${qs.toString()}`,
              accessToken
            );
            const { items } = extractPlayablePlaylistItems(itemsRes.items || []);
            const firstThumb =
              items[0]
                ? pickBestThumb(items[0].raw.snippet?.thumbnails, items[0].id)
                : pl.thumbnail;
            return {
              ...pl,
              thumbnail: firstThumb || pl.thumbnail,
              videoCountText: `${items.length} video`,
            };
          } catch {
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 250));
            }
          }
        }
        return pl;
      })
    );
    results.forEach((res, idx) => {
      enriched[start + idx] = res;
    });
  }

  return enriched;
}

export async function fetchYouTubePlaylistVideosAuthed(
  accessToken: string,
  playlistId: string
): Promise<{
  title: string;
  channelName: string;
  videos: VideoItem[];
  unavailableCount: number;
  privacyStatus?: string;
}> {
  // 1. Fetch playlist metadata
  const metaData = await googleApiFetch<any>(
    `${YT_API_BASE}/playlists?part=snippet,status&id=${encodeURIComponent(playlistId)}`,
    accessToken
  ).catch(() => ({ items: [] }));
  const plMeta = metaData.items?.[0];

  // 2. Fetch up to 100 items in playlist
  const rawItems: any[] = [];
  let pageToken = '';
  for (let page = 0; page < 2; page++) {
    const qs = new URLSearchParams({
      part: 'snippet,contentDetails,status',
      playlistId,
      maxResults: '50',
    });
    if (pageToken) qs.set('pageToken', pageToken);
    const data = await googleApiFetch<any>(
      `${YT_API_BASE}/playlistItems?${qs.toString()}`,
      accessToken
    );
    rawItems.push(...(data.items || []));
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }

  const { items: playableItems, unavailableCount } = extractPlayablePlaylistItems(rawItems);
  const videoIds = playableItems.map((x) => x.id);

  // 3. Batch-fetch durations & view counts for those video IDs
  const statsMap = new Map<string, { duration: string; seconds: number; views: string }>();
  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    if (chunk.length === 0) continue;
    const vData = await googleApiFetch<any>(
      `${YT_API_BASE}/videos?part=contentDetails,statistics&id=${chunk.join(',')}`,
      accessToken
    ).catch(() => ({ items: [] }));
    for (const v of vData.items || []) {
      const dur = parseIso8601Duration(v.contentDetails?.duration);
      statsMap.set(v.id, {
        duration: dur.formatted,
        seconds: dur.seconds,
        views: formatViewsShortVi(v.statistics?.viewCount),
      });
    }
  }

  const videos: VideoItem[] = playableItems.map(({ id, raw: it }) => {
    const st = statsMap.get(id);
    return {
      id,
      title: it.snippet?.title || 'YouTube Video',
      thumbnail: pickBestThumb(it.snippet?.thumbnails, id),
      duration: st?.duration || '',
      durationSeconds: st?.seconds || 0,
      viewsText: st?.views || '',
      publishedText: '',
      channelName:
        it.snippet?.videoOwnerChannelTitle || it.snippet?.channelTitle || 'YouTube',
      channelId: it.snippet?.videoOwnerChannelId || '',
      channelAvatar: '',
      playlistItemId: it.id || undefined,
    };
  });

  return {
    title: plMeta?.snippet?.title || 'Danh sách phát YouTube',
    channelName: plMeta?.snippet?.channelTitle || 'YouTube của tôi',
    privacyStatus: plMeta?.status?.privacyStatus,
    videos,
    unavailableCount,
  };
}

export async function fetchMyLikedVideos(accessToken: string): Promise<VideoItem[]> {
  const data = await googleApiFetch<any>(
    `${YT_API_BASE}/videos?part=snippet,contentDetails,statistics&myRating=like&maxResults=50`,
    accessToken
  );

  return (data.items || []).map((v: any): VideoItem => {
    const dur = parseIso8601Duration(v.contentDetails?.duration);
    return {
      id: v.id,
      title: v.snippet?.title || 'YouTube Video',
      thumbnail: pickBestThumb(v.snippet?.thumbnails, v.id),
      duration: dur.formatted,
      durationSeconds: dur.seconds,
      viewsText: formatViewsShortVi(v.statistics?.viewCount),
      publishedText: '',
      channelName: v.snippet?.channelTitle || 'YouTube',
      channelId: v.snippet?.channelId || '',
      channelAvatar: '',
    };
  });
}

export async function fetchMySubscriptions(accessToken: string): Promise<SubscribedChannel[]> {
  const data = await googleApiFetch<any>(
    `${YT_API_BASE}/subscriptions?part=snippet&mine=true&maxResults=50&order=alphabetical`,
    accessToken
  );

  return (data.items || []).map((s: any): SubscribedChannel => ({
    id: s.snippet?.resourceId?.channelId || '',
    name: s.snippet?.title || 'Kênh YouTube',
    avatar: pickBestThumb(s.snippet?.thumbnails),
    subscribedAt: Date.now(),
  })).filter((c: SubscribedChannel) => Boolean(c.id));
}

export async function createYouTubeAccountPlaylist(
  accessToken: string,
  title: string,
  description = '',
  privacyStatus: 'private' | 'unlisted' | 'public' = 'private'
): Promise<PlaylistItem> {
  const item = await googleApiFetch<any>(`${YT_API_BASE}/playlists?part=snippet,status`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      snippet: { title: title.trim(), description: description.trim() },
      status: { privacyStatus },
    }),
  });

  return {
    id: item.id,
    title: item.snippet?.title || title,
    thumbnail: pickBestThumb(item.snippet?.thumbnails),
    videoCountText: '0 video',
    channelName: item.snippet?.channelTitle || 'YouTube của tôi',
    channelId: item.snippet?.channelId || '',
    privacyStatus,
    fromGoogleAccount: true,
  };
}

export async function addVideoToYouTubeAccountPlaylist(
  accessToken: string,
  playlistId: string,
  videoId: string
): Promise<string | undefined> {
  const created = await googleApiFetch<any>(`${YT_API_BASE}/playlistItems?part=snippet`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      snippet: {
        playlistId,
        resourceId: {
          kind: 'youtube#video',
          videoId,
        },
      },
    }),
  });
  return created?.id || undefined;
}

export async function deleteYouTubeAccountPlaylist(
  accessToken: string,
  playlistId: string
): Promise<void> {
  await googleApiFetch<unknown>(
    `${YT_API_BASE}/playlists?id=${encodeURIComponent(playlistId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}

export async function removeVideoFromYouTubeAccountPlaylist(
  accessToken: string,
  playlistId: string,
  videoId: string,
  playlistItemId?: string
): Promise<void> {
  let targetItemIds: string[] = playlistItemId ? [playlistItemId] : [];

  if (targetItemIds.length === 0) {
    const qs = new URLSearchParams({
      part: 'id,snippet,contentDetails',
      playlistId,
      videoId,
      maxResults: '10',
    });
    const data = await googleApiFetch<any>(`${YT_API_BASE}/playlistItems?${qs.toString()}`, accessToken);
    targetItemIds = (data.items || [])
      .map((it: any) => it.id)
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0);
  }

  if (targetItemIds.length === 0) {
    throw new Error('Không tìm thấy video này trong playlist YouTube');
  }

  for (const itemId of targetItemIds) {
    await googleApiFetch<unknown>(
      `${YT_API_BASE}/playlistItems?id=${encodeURIComponent(itemId)}`,
      accessToken,
      { method: 'DELETE' }
    );
  }
}

export function extractYouTubePlaylistId(input: string): string | null {
  const trimmed = input.trim();
  if (/^(PL|OLAK5uy_|RD|UU|LL)[a-zA-Z0-9_-]{8,}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    const list = u.searchParams.get('list');
    if (list && list.length >= 10) return list;
  } catch {
    return null;
  }
  return null;
}
