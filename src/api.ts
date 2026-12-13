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
  getHome(region: 'VN' | 'US' = 'VN') {
    return fetchJson<HomeFeedResponse>(`/api/home?region=${region}`);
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
  suggest(query: string, region: 'VN' | 'US' = 'VN') {
    return fetchJson<{ suggestions: string[] }>(
      `/api/suggest?q=${encodeURIComponent(query)}&region=${region}`
    );
  },
  getVideo(id: string, region: 'VN' | 'US' = 'VN') {
    return fetchJson<VideoDetail>(`/api/video/${encodeURIComponent(id)}?region=${region}`);
  },
  getChannel(id: string, region: 'VN' | 'US' = 'VN') {
    return fetchJson<ChannelDetail>(`/api/channel/${encodeURIComponent(id)}?region=${region}`);
  },
  getPlaylist(id: string, region: 'VN' | 'US' = 'VN') {
    return fetchJson<PlaylistDetail>(`/api/playlist/${encodeURIComponent(id)}?region=${region}`);
  },
};
