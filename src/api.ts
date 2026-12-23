import type {
  ChannelDetail,
  HomeFeedResponse,
  PlaylistDetail,
  PlaylistItem,
  ChannelItem,
  VideoDetail,
  VideoItem,
} from './types';

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '').split('/')[0];
      if (id && id.length === 11) return id;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && v.length === 11) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]?.length === 11) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export const api = {
  getHome(region: 'VN' | 'US' = 'VN', refresh = true) {
    const qs = refresh ? `&refresh=1&t=${Date.now()}` : `&t=${Date.now()}`;
    return fetchJson<HomeFeedResponse>(`/api/home?region=${region}${qs}`);
  },
  getCategory(slug: string, region: 'VN' | 'US' = 'VN') {
    return fetchJson<{ slug: string; videos: VideoItem[] }>(
      `/api/category/${encodeURIComponent(slug)}?region=${region}`
    );
  },
  search(query: string, type = 'all', region: 'VN' | 'US' = 'VN') {
    return fetchJson<{ videos: VideoItem[]; playlists: PlaylistItem[]; channels: ChannelItem[] }>(
      `/api/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}&region=${region}`
    );
  },
  async suggest(query: string, region: 'VN' | 'US' = 'VN') {
    const res = await fetchJson<{ suggestions: string[] }>(
      `/api/suggest?q=${encodeURIComponent(query)}&region=${region}`
    ).catch(() => ({ suggestions: [] as string[] }));
    if (res.suggestions.length > 0 || typeof document === 'undefined') {
      return res;
    }
    // Browser JSONP fallback if edge worker suggestion endpoint is rate-limited
    const hl = region === 'US' ? 'en' : 'vi';
    const gl = region === 'US' ? 'US' : 'VN';
    return new Promise<{ suggestions: string[] }>((resolve) => {
      const cbName = `__ytSuggestCb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const script = document.createElement('script');
      const cleanup = () => {
        delete (window as any)[cbName];
        script.remove();
      };
      const timer = window.setTimeout(() => {
        cleanup();
        resolve({ suggestions: [] });
      }, 2500);
      (window as any)[cbName] = (payload: any) => {
        window.clearTimeout(timer);
        cleanup();
        const items = Array.isArray(payload?.[1])
          ? payload[1].map((item: any) => (Array.isArray(item) ? String(item[0] || '') : String(item || ''))).filter(Boolean).slice(0, 8)
          : [];
        resolve({ suggestions: items });
      };
      script.src = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=${hl}&gl=${gl}&q=${encodeURIComponent(
        query
      )}&callback=${cbName}`;
      script.onerror = () => {
        window.clearTimeout(timer);
        cleanup();
        resolve({ suggestions: [] });
      };
      document.head.appendChild(script);
    });
  },
  getVideo(id: string, region: 'VN' | 'US' = 'VN') {
    return fetchJson<VideoDetail>(`/api/video/${encodeURIComponent(id)}?region=${region}`);
  },
  getChannel(id: string, region: 'VN' | 'US' = 'VN', refresh = false) {
    const qs = refresh ? `&refresh=1&t=${Date.now()}` : '';
    return fetchJson<ChannelDetail>(`/api/channel/${encodeURIComponent(id)}?region=${region}${qs}`);
  },
  async getSubscriptionsFeed(channelIds: string[], region: 'VN' | 'US' = 'VN', refresh = false) {
    const res = await fetch(
      `/api/subscriptions-feed?region=${region}${refresh ? `&refresh=1&t=${Date.now()}` : ''}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelIds, refresh }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return (data.videos || []) as VideoItem[];
  },
  getPlaylist(id: string, region: 'VN' | 'US' = 'VN') {
    return fetchJson<PlaylistDetail>(`/api/playlist/${encodeURIComponent(id)}?region=${region}`);
  },
  getChannelPlaylistsByHandle(input: string, region: 'VN' | 'US' = 'VN') {
    return fetchJson<{
      channel: { id: string; name: string; handle: string; avatar: string; subscribersText: string };
      playlists: PlaylistItem[];
    }>(`/api/channel-playlists?input=${encodeURIComponent(input)}&region=${region}`);
  },
  async cloudAuth(email: string, password: string, displayName?: string) {
    const res = await fetch('/api/account/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, displayName }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data as {
      token: string;
      isNew: boolean;
      account: { email: string; displayName: string };
      data: any;
    };
  },
  async cloudGetSync(token: string) {
    const res = await fetch('/api/account/sync', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data as { email: string; data: any };
  },
  async cloudSaveSync(token: string, payload: Record<string, unknown>) {
    const res = await fetch('/api/account/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data as { ok: boolean; updatedAt: number };
  },
  async cloudLogout(token: string) {
    await fetch('/api/account/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  },
  async registerGoogleSession(payload: {
    accessToken: string;
    expiresAt?: number;
    googlePlaylists?: unknown[];
    lastSyncedAt?: number | null;
    clientBridgeToken?: string;
    library?: Record<string, unknown>;
  }) {
    const res = await fetch('/api/google-session/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data as {
      ok: boolean;
      bridgeToken: string;
      email: string;
      user: { sub: string; name: string; email: string; picture: string };
      expiresAt: number;
    };
  },
  async pullGoogleSession(bridgeToken: string) {
    const res = await fetch('/api/google-session/pull', {
      headers: { Authorization: `Bearer ${bridgeToken}` },
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data as {
      email: string;
      user: { sub: string; name: string; email: string; picture: string } | null;
      accessToken: string;
      expiresAt: number;
      googlePlaylists: any[];
      lastSyncedAt: number | null;
      updatedAt: number;
      library: any;
    };
  },
  async updateGoogleSessionPlaylists(
    bridgeToken: string,
    payload: {
      googlePlaylists?: unknown[];
      lastSyncedAt?: number | null;
      library?: Record<string, unknown>;
    }
  ) {
    await fetch('/api/google-session/playlists', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bridgeToken}`,
      },
      body: JSON.stringify(payload),
    }).catch(() => {});
  },
  async logoutGoogleSession(bridgeToken: string) {
    await fetch('/api/google-session/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bridgeToken}` },
    }).catch(() => {});
  },
};
