export interface VideoItem {
  id: string;
  title: string;
  thumbnail: string;
  duration: string;
  durationSeconds: number;
  viewsText: string;
  publishedText: string;
  channelName: string;
  channelId: string;
  channelAvatar: string;
  isLive?: boolean;
  description?: string;
}

export interface PlaylistItem {
  id: string;
  title: string;
  thumbnail: string;
  videoCountText: string;
  channelName: string;
  channelId: string;
}

export interface ChannelItem {
  id: string;
  name: string;
  avatar: string;
  subscribersText: string;
  description: string;
  banner?: string;
}

const YT_BASE = 'https://www.youtube.com/youtubei/v1';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache<T>(key: string, data: T, ttl = CACHE_TTL_MS): void {
  cache.set(key, { data, expiresAt: Date.now() + ttl });
}

const YT_CLIENT_VERSION = '2.20261222.00.00';

function makeContext(gl = 'VN', hl = 'vi') {
  return {
    client: {
      clientName: 'WEB',
      clientVersion: YT_CLIENT_VERSION,
      hl,
      gl,
      utcOffsetMinutes: 420,
    },
  };
}

async function innertubePost(endpoint: string, body: Record<string, unknown>) {
  const res = await fetch(`${YT_BASE}/${endpoint}?prettyPrint=false`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
      'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      'Origin': 'https://www.youtube.com',
      'Referer': 'https://www.youtube.com/',
      'X-YouTube-Client-Name': '1',
      'X-YouTube-Client-Version': YT_CLIENT_VERSION,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`YouTube InnerTube ${endpoint} HTTP ${res.status}`);
  }
  return res.json();
}

function extractYtInitialData(html: string): any | null {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx === -1) continue;
    const jsonStart = html.indexOf('{', idx + marker.length);
    if (jsonStart === -1) continue;
    const scriptEnd = html.indexOf('</script>', jsonStart);
    if (scriptEnd !== -1) {
      let end = scriptEnd;
      while (end > jsonStart && /\s|;/.test(html[end - 1])) end--;
      try {
        return JSON.parse(html.slice(jsonStart, end));
      } catch {
        // Fall through to balanced-brace scanner if script boundary parse fails
      }
    }
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = jsonStart; i < html.length; i++) {
      const ch = html[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (inString) {
        if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          return JSON.parse(html.slice(jsonStart, i + 1));
        }
      }
    }
  }
  return null;
}

async function fetchSearchHtml(
  query: string,
  sp: string | undefined,
  gl: string,
  hl: string
): Promise<any> {
  const spPart = sp ? `&sp=${sp}` : '';
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    query
  )}&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(gl)}${spPart}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': hl === 'vi' ? 'vi-VN,vi;q=0.9,en;q=0.8' : 'en-US,en;q=0.9',
      'Cookie': `CONSENT=YES+cb; PREF=f4=4000000&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(gl)}`,
    },
  });
  if (!res.ok) {
    throw new Error(`YouTube search HTML HTTP ${res.status}`);
  }
  const html = await res.text();
  const data = extractYtInitialData(html);
  if (!data) {
    throw new Error('Không phân tích được dữ liệu tìm kiếm YouTube');
  }
  return data;
}

function textFrom(obj: any): string {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  if (obj.simpleText) return obj.simpleText;
  if (obj.content) return obj.content;
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r: any) => r.text || '').join('');
  }
  return '';
}

function bestThumbnail(thumbnails: any, fallbackVideoId?: string): string {
  const arr = Array.isArray(thumbnails)
    ? thumbnails
    : thumbnails?.thumbnails || thumbnails?.sources || [];
  if (arr.length > 0) {
    const sorted = [...arr].sort((a, b) => (b.width || 0) - (a.width || 0));
    const url: string = sorted[0]?.url || '';
    if (url.startsWith('//')) return `https:${url}`;
    if (url) return url;
  }
  if (fallbackVideoId) {
    return `https://i.ytimg.com/vi/${fallbackVideoId}/hqdefault.jpg`;
  }
  return '';
}

export function parseDurationToSeconds(duration: string): number {
  if (!duration) return 0;
  const parts = duration.split(':').map((n) => parseInt(n, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

export function formatSecondsToDuration(totalSeconds: number): string {
  const secs = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatViewsShort(viewsNum: number): string {
  if (!viewsNum || Number.isNaN(viewsNum)) return '';
  if (viewsNum >= 1_000_000_000) return `${(viewsNum / 1_000_000_000).toFixed(1).replace('.', ',')} T lượt xem`;
  if (viewsNum >= 1_000_000) return `${(viewsNum / 1_000_000).toFixed(1).replace('.', ',')} Tr lượt xem`;
  if (viewsNum >= 1_000) return `${Math.round(viewsNum / 1_000)} N lượt xem`;
  return `${viewsNum} lượt xem`;
}

function cleanViewsText(raw: string): string {
  return raw.replace(/\u00a0/g, ' ').replace(/\s*lượt xem/i, '').trim();
}

function parseVideoRenderer(r: any): VideoItem | null {
  if (!r || !r.videoId) return null;
  const id = r.videoId;
  const title = textFrom(r.title);
  if (!title) return null;

  const duration = textFrom(r.lengthText);
  const badges = (r.badges || []).map((b: any) =>
    textFrom(b?.metadataBadgeRenderer?.label) || b?.metadataBadgeRenderer?.style || ''
  );
  const overlayStyle = (r.thumbnailOverlays || []).some(
    (o: any) => o?.thumbnailOverlayTimeStatusRenderer?.style === 'LIVE'
  );
  const isLive =
    !duration &&
    (overlayStyle ||
      badges.some((b: string) => /LIVE|TRỰC TIẾP/i.test(b)) ||
      /đang xem/i.test(textFrom(r.viewCountText)));

  const channelRun = r.ownerText?.runs?.[0] || r.shortBylineText?.runs?.[0] || r.longBylineText?.runs?.[0];
  const channelName = textFrom(r.ownerText) || textFrom(r.shortBylineText) || textFrom(r.longBylineText) || 'YouTube';
  const channelId =
    channelRun?.navigationEndpoint?.browseEndpoint?.browseId ||
    r.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.navigationEndpoint?.browseEndpoint?.browseId ||
    '';
  const channelAvatar = bestThumbnail(
    r.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail ||
      r.channelThumbnail
  );

  const viewsRaw = textFrom(r.shortViewCountText) || textFrom(r.viewCountText);
  const publishedText = textFrom(r.publishedTimeText);
  const thumb = bestThumbnail(r.thumbnail, id);

  return {
    id,
    title,
    thumbnail: thumb,
    duration: isLive ? 'TRỰC TIẾP' : duration || '',
    durationSeconds: parseDurationToSeconds(duration),
    viewsText: isLive ? viewsRaw.replace(/\u00a0/g, ' ') : cleanViewsText(viewsRaw),
    publishedText: publishedText.replace(/\u00a0/g, ' '),
    channelName,
    channelId,
    channelAvatar,
    isLive,
  };
}

function parseLockupVideo(l: any): VideoItem | null {
  if (!l || !l.contentId) return null;
  if (l.contentType && l.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO') return null;

  const id = l.contentId;
  const meta = l.metadata?.lockupMetadataViewModel;
  const title = textFrom(meta?.title);
  if (!title) return null;

  const thumbVM = l.contentImage?.thumbnailViewModel;
  const thumbnail = bestThumbnail(thumbVM?.image, id);

  let duration = '';
  let isLive = false;
  for (const ov of thumbVM?.overlays || []) {
    const badges =
      ov?.thumbnailBottomOverlayViewModel?.badges ||
      ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges ||
      [];
    for (const b of badges) {
      const bvm = b?.thumbnailBadgeViewModel;
      if (bvm?.badgeStyle === 'THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE') {
        isLive = true;
      }
      if (bvm?.text) {
        duration = bvm.text;
      }
    }
  }

  const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
  let channelName = 'YouTube';
  let viewsText = '';
  let publishedText = '';

  if (rows[0]?.metadataParts?.[0]?.text?.content) {
    channelName = rows[0].metadataParts[0].text.content;
  }
  const secondRowParts = rows[1]?.metadataParts || [];
  if (secondRowParts[0]?.text?.content) {
    viewsText = cleanViewsText(secondRowParts[0].text.content);
  }
  if (secondRowParts[1]?.text?.content) {
    publishedText = secondRowParts[1].text.content.replace(/\u00a0/g, ' ');
  }

  const avatarVM = meta?.image?.decoratedAvatarViewModel;
  const channelAvatar = bestThumbnail(avatarVM?.avatar?.avatarViewModel?.image);
  const channelId =
    avatarVM?.rendererContext?.commandContext?.onTap?.innertubeCommand?.browseEndpoint?.browseId || '';

  return {
    id,
    title,
    thumbnail,
    duration: isLive ? 'TRỰC TIẾP' : duration,
    durationSeconds: parseDurationToSeconds(duration),
    viewsText,
    publishedText,
    channelName,
    channelId,
    channelAvatar,
    isLive,
  };
}

function parseLockupPlaylist(l: any): PlaylistItem | null {
  if (!l || !l.contentId) return null;
  if (l.contentType && l.contentType !== 'LOCKUP_CONTENT_TYPE_PLAYLIST') return null;

  const id = l.contentId;
  const meta = l.metadata?.lockupMetadataViewModel;
  const title = textFrom(meta?.title);
  if (!title) return null;

  const primaryThumb =
    l.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel ||
    l.contentImage?.thumbnailViewModel;
  const thumbnail = bestThumbnail(primaryThumb?.image);

  let videoCountText = '';
  for (const ov of primaryThumb?.overlays || []) {
    const badges =
      ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges ||
      ov?.thumbnailBottomOverlayViewModel?.badges ||
      [];
    for (const b of badges) {
      if (b?.thumbnailBadgeViewModel?.text) {
        videoCountText = b.thumbnailBadgeViewModel.text;
      }
    }
  }

  const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
  const channelName = rows[0]?.metadataParts?.[0]?.text?.content || 'YouTube Playlist';
  const channelId =
    rows[0]?.metadataParts?.[0]?.text?.commandRuns?.[0]?.onTap?.innertubeCommand?.browseEndpoint
      ?.browseId || '';

  return {
    id,
    title,
    thumbnail,
    videoCountText: videoCountText || 'Danh sách phát',
    channelName,
    channelId,
  };
}

function parsePlaylistRenderer(p: any): PlaylistItem | null {
  if (!p || !p.playlistId) return null;
  const title = textFrom(p.title);
  if (!title) return null;
  const thumbnail = bestThumbnail(p.thumbnails?.[0] || p.thumbnail);
  const channelRun = p.shortBylineText?.runs?.[0] || p.longBylineText?.runs?.[0];
  return {
    id: p.playlistId,
    title,
    thumbnail,
    videoCountText: p.videoCount ? `${p.videoCount} video` : 'Danh sách phát',
    channelName: textFrom(p.shortBylineText) || textFrom(p.longBylineText) || 'YouTube',
    channelId: channelRun?.navigationEndpoint?.browseEndpoint?.browseId || '',
  };
}

function parseChannelRenderer(c: any): ChannelItem | null {
  if (!c || !c.channelId) return null;
  return {
    id: c.channelId,
    name: textFrom(c.title),
    avatar: bestThumbnail(c.thumbnail),
    subscribersText: textFrom(c.videoCountText) || textFrom(c.subscriberCountText),
    description: textFrom(c.descriptionSnippet),
  };
}

export async function searchYouTube(
  query: string,
  options: { type?: string; gl?: string; hl?: string; limit?: number } = {}
): Promise<{ videos: VideoItem[]; playlists: PlaylistItem[]; channels: ChannelItem[] }> {
  const { type = 'all', gl = 'VN', hl = 'vi', limit = 20 } = options;
  const cacheKey = `search:${gl}:${hl}:${type}:${query}:${limit}`;
  const cached = getCached<{ videos: VideoItem[]; playlists: PlaylistItem[]; channels: ChannelItem[] }>(cacheKey);
  if (cached) return cached;

  const paramsMap: Record<string, string> = {
    video: 'EgIQAQ%3D%3D',
    channel: 'EgIQAg%3D%3D',
    playlist: 'EgIQAw%3D%3D',
    live: 'EgJAAQ%3D%3D',
  };

  const payload: Record<string, unknown> = {
    context: makeContext(gl, hl),
    query,
  };
  if (paramsMap[type]) {
    payload.params = decodeURIComponent(paramsMap[type]);
  }

  let data: any;
  try {
    // Primary: YouTube HTML search results page (works reliably from Cloudflare edge IPs where youtubei/v1/search returns 403)
    data = await fetchSearchHtml(query, paramsMap[type], gl, hl);
  } catch (htmlErr) {
    try {
      data = await innertubePost('search', payload);
    } catch {
      throw htmlErr;
    }
  }
  const sections =
    data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

  const videos: VideoItem[] = [];
  const playlists: PlaylistItem[] = [];
  const channels: ChannelItem[] = [];
  const seenVideos = new Set<string>();
  const seenPlaylists = new Set<string>();

  for (const sec of sections) {
    const items = sec.itemSectionRenderer?.contents || [];
    for (const item of items) {
      if (item.videoRenderer) {
        const v = parseVideoRenderer(item.videoRenderer);
        if (v && !seenVideos.has(v.id)) {
          seenVideos.add(v.id);
          videos.push(v);
        }
      } else if (item.lockupViewModel) {
        const ct = item.lockupViewModel.contentType;
        if (ct === 'LOCKUP_CONTENT_TYPE_PLAYLIST') {
          const p = parseLockupPlaylist(item.lockupViewModel);
          if (p && !seenPlaylists.has(p.id)) {
            seenPlaylists.add(p.id);
            playlists.push(p);
          }
        } else {
          const v = parseLockupVideo(item.lockupViewModel);
          if (v && !seenVideos.has(v.id)) {
            seenVideos.add(v.id);
            videos.push(v);
          }
        }
      } else if (item.playlistRenderer) {
        const p = parsePlaylistRenderer(item.playlistRenderer);
        if (p && !seenPlaylists.has(p.id)) {
          seenPlaylists.add(p.id);
          playlists.push(p);
        }
      } else if (item.channelRenderer) {
        const ch = parseChannelRenderer(item.channelRenderer);
        if (ch) channels.push(ch);
      } else if (item.shelfRenderer?.content?.verticalListRenderer?.items) {
        for (const sub of item.shelfRenderer.content.verticalListRenderer.items) {
          if (sub.videoRenderer) {
            const v = parseVideoRenderer(sub.videoRenderer);
            if (v && !seenVideos.has(v.id)) {
              seenVideos.add(v.id);
              videos.push(v);
            }
          }
        }
      }
    }
  }

  const result = {
    videos: videos.slice(0, limit),
    playlists: playlists.slice(0, limit),
    channels: channels.slice(0, 8),
  };
  setCache(cacheKey, result);
  return result;
}

export async function getSuggestions(query: string, gl = 'VN', hl = 'vi'): Promise<string[]> {
  if (!query.trim()) return [];
  const endpoints = [
    `https://suggestqueries-clients6.youtube.com/complete/search?client=firefox&ds=yt&hl=${encodeURIComponent(
      hl
    )}&gl=${encodeURIComponent(gl)}&q=${encodeURIComponent(query)}`,
    `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=${encodeURIComponent(
      hl
    )}&gl=${encodeURIComponent(gl)}&q=${encodeURIComponent(query)}`,
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data?.[1]) && data[1].length > 0) {
        return data[1].slice(0, 8);
      }
    } catch {
      // try next suggest endpoint
    }
  }
  return [];
}

export async function getVideoDetails(videoId: string, gl = 'VN', hl = 'vi') {
  const cacheKey = `video:${gl}:${hl}:${videoId}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const ctx = makeContext(gl, hl);
  const [nextRes, playerRes] = await Promise.all([
    innertubePost('next', { context: ctx, videoId }).catch(() => null),
    innertubePost('player', { context: ctx, videoId }).catch(() => null),
  ]);

  const vd = playerRes?.videoDetails || {};
  const micro = playerRes?.microformat?.playerMicroformatRenderer || {};

  const primaryContents =
    nextRes?.contents?.twoColumnWatchNextResults?.results?.results?.contents || [];
  const primaryInfo = primaryContents.find((c: any) => c.videoPrimaryInfoRenderer)?.videoPrimaryInfoRenderer;
  const secondaryInfo = primaryContents.find((c: any) => c.videoSecondaryInfoRenderer)
    ?.videoSecondaryInfoRenderer;

  const owner = secondaryInfo?.owner?.videoOwnerRenderer || {};
  const title = textFrom(primaryInfo?.title) || vd.title || 'YouTube Video';
  const viewsNum = parseInt(vd.viewCount || '0', 10);
  const viewsText =
    cleanViewsText(textFrom(primaryInfo?.viewCount?.videoViewCountRenderer?.shortViewCount)) ||
    cleanViewsText(textFrom(primaryInfo?.viewCount?.videoViewCountRenderer?.viewCount)) ||
    cleanViewsText(formatViewsShort(viewsNum));
  const publishedText =
    textFrom(primaryInfo?.relativeDateText) ||
    textFrom(primaryInfo?.dateText) ||
    micro.publishDate ||
    '';

  const durationSeconds = parseInt(vd.lengthSeconds || '0', 10) || 0;
  const isLive = Boolean(vd.isLiveContent && durationSeconds === 0);

  const description =
    textFrom(secondaryInfo?.attributedDescription) ||
    textFrom(secondaryInfo?.description) ||
    vd.shortDescription ||
    '';

  let likesText = '';
  const topButtons =
    primaryInfo?.videoActions?.menuRenderer?.topLevelButtons || [];
  for (const btn of topButtons) {
    const seg = btn?.segmentedLikeDislikeButtonViewModel?.likeButtonViewModel?.likeButtonViewModel
      ?.toggleButtonViewModel?.toggleButtonViewModel?.defaultButtonViewModel?.buttonViewModel;
    if (seg?.title) {
      likesText = seg.title;
      break;
    }
  }

  const channelName = textFrom(owner.title) || vd.author || 'YouTube';
  const channelId =
    owner.navigationEndpoint?.browseEndpoint?.browseId || vd.channelId || '';
  const channelAvatar = bestThumbnail(owner.thumbnail);
  const subscribersText = textFrom(owner.subscriberCountText);

  const secondaryResults =
    nextRes?.contents?.twoColumnWatchNextResults?.secondaryResults?.secondaryResults?.results || [];
  const related: VideoItem[] = [];
  const seen = new Set<string>([videoId]);

  for (const r of secondaryResults) {
    let item: VideoItem | null = null;
    if (r.lockupViewModel) {
      item = parseLockupVideo(r.lockupViewModel);
    } else if (r.compactVideoRenderer) {
      item = parseVideoRenderer(r.compactVideoRenderer);
    }
    if (item && !seen.has(item.id)) {
      seen.add(item.id);
      related.push(item);
    }
  }

  const video: VideoItem & {
    likesText: string;
    subscribersText: string;
    related: VideoItem[];
    keywords: string[];
  } = {
    id: videoId,
    title,
    thumbnail: bestThumbnail(vd.thumbnail, videoId),
    duration: isLive ? 'TRỰC TIẾP' : formatSecondsToDuration(durationSeconds),
    durationSeconds,
    viewsText,
    publishedText,
    channelName,
    channelId,
    channelAvatar,
    isLive,
    description,
    likesText,
    subscribersText,
    related: related.slice(0, 18),
    keywords: vd.keywords || [],
  };

  setCache(cacheKey, video);
  return video;
}

export async function getChannelDetails(
  channelId: string,
  gl = 'VN',
  hl = 'vi',
  options: { refresh?: boolean } = {}
) {
  const cacheKey = `channel:${gl}:${hl}:${channelId}`;
  if (!options.refresh) {
    const cached = getCached<any>(cacheKey);
    if (cached) return cached;
  }

  const data = await innertubePost('browse', {
    context: makeContext(gl, hl),
    browseId: channelId,
    params: 'EgZ2aWRlb3PyBgQKAjoA',
  });

  const meta = data.metadata?.channelMetadataRenderer || {};
  const header = data.header?.pageHeaderRenderer?.content?.pageHeaderViewModel || {};
  const c4 = data.header?.c4TabbedHeaderRenderer || {};

  const avatar =
    bestThumbnail(meta.avatar) ||
    bestThumbnail(header?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image) ||
    bestThumbnail(c4.avatar);
  const banner =
    bestThumbnail(header?.banner?.imageBannerViewModel?.image) ||
    bestThumbnail(c4.banner);

  let subscribersText = textFrom(c4.subscriberCountText);
  if (!subscribersText) {
    const metaRows = header?.metadata?.contentMetadataViewModel?.metadataRows || [];
    for (const row of metaRows) {
      for (const part of row?.metadataParts || []) {
        const txt = part?.text?.content || '';
        if (/đăng ký|subscriber/i.test(txt)) {
          subscribersText = txt;
        }
      }
    }
  }

  const videos: VideoItem[] = [];
  const seen = new Set<string>();

  function collectChannelVideos(node: any) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) collectChannelVideos(child);
      return;
    }
    if (node.videoRenderer) {
      const v = parseVideoRenderer(node.videoRenderer);
      if (v && !seen.has(v.id)) {
        seen.add(v.id);
        v.channelName = meta.title || v.channelName;
        v.channelId = channelId;
        v.channelAvatar = avatar;
        videos.push(v);
      }
      return;
    }
    if (node.lockupViewModel) {
      const v = parseLockupVideo(node.lockupViewModel);
      if (v && !seen.has(v.id)) {
        seen.add(v.id);
        v.channelName = meta.title || v.channelName;
        v.channelId = channelId;
        v.channelAvatar = avatar || v.channelAvatar;
        videos.push(v);
      }
      return;
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') collectChannelVideos(val);
    }
  }

  collectChannelVideos(data.contents);

  const result = {
    id: channelId,
    name: meta.title || 'YouTube Channel',
    description: meta.description || '',
    avatar,
    banner,
    subscribersText,
    videos: videos.slice(0, 24),
  };

  setCache(cacheKey, result);
  return result;
}

export async function getPlaylistDetails(playlistId: string, gl = 'VN', hl = 'vi') {
  const cacheKey = `playlist:${gl}:${hl}:${playlistId}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const browseId = playlistId.startsWith('VL') ? playlistId : `VL${playlistId}`;
  const data = await innertubePost('browse', {
    context: makeContext(gl, hl),
    browseId,
  });

  const header =
    data.header?.playlistHeaderRenderer ||
    data.header?.pageHeaderRenderer?.content?.pageHeaderViewModel ||
    {};

  const title =
    textFrom(header.title) ||
    data.metadata?.playlistMetadataRenderer?.title ||
    'Danh sách phát';
  const channelName =
    textFrom(header.ownerText) ||
    header?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text
      ?.content ||
    'YouTube';

  const videos: VideoItem[] = [];
  const seen = new Set<string>();

  function collectPlaylistVideos(node: any) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) collectPlaylistVideos(child);
      return;
    }
    if (node.playlistVideoRenderer) {
      const pvr = node.playlistVideoRenderer;
      if (pvr.videoId && !seen.has(pvr.videoId)) {
        seen.add(pvr.videoId);
        const duration = textFrom(pvr.lengthText);
        const chRun = pvr.shortBylineText?.runs?.[0];
        videos.push({
          id: pvr.videoId,
          title: textFrom(pvr.title) || 'Video',
          thumbnail: bestThumbnail(pvr.thumbnail, pvr.videoId),
          duration,
          durationSeconds: parseDurationToSeconds(duration),
          viewsText: cleanViewsText(textFrom(pvr.videoInfo)),
          publishedText: '',
          channelName: textFrom(pvr.shortBylineText) || channelName,
          channelId: chRun?.navigationEndpoint?.browseEndpoint?.browseId || '',
          channelAvatar: '',
        });
      }
      return;
    }
    if (node.lockupViewModel) {
      const v = parseLockupVideo(node.lockupViewModel);
      if (v && !seen.has(v.id)) {
        seen.add(v.id);
        videos.push(v);
      }
      return;
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') collectPlaylistVideos(val);
    }
  }

  collectPlaylistVideos(data.contents);

  const result = {
    id: playlistId,
    title,
    channelName,
    thumbnail: videos[0]?.thumbnail || '',
    videoCountText: `${videos.length} video`,
    videos,
  };

  setCache(cacheKey, result);
  return result;
}

const CATEGORY_QUERIES_VN: Record<string, { q: string; type?: string }> = {
  trending: { q: 'MV nhạc Việt mới nhất thịnh hành 2025 2026', type: 'video' },
  live: { q: 'lofi music live 24/7 radio', type: 'live' },
  movies: { q: 'phim điện ảnh trailer review phim hay 2025 2026', type: 'video' },
  music: { q: 'Vpop live stage nhạc trẻ chill hay nhất', type: 'video' },
  gaming: { q: 'gaming highlight liên quân valorant minecraft việt nam', type: 'video' },
  sports: { q: 'highlight bóng đá ngoại hạng anh c1 mới nhất', type: 'video' },
  tech: { q: 'review công nghệ AI smartphone laptop 2025 2026', type: 'video' },
  podcast: { q: 'podcast chữa lành phát triển bản thân việt nam', type: 'video' },
};

const CATEGORY_QUERIES_US: Record<string, { q: string; type?: string }> = {
  trending: { q: 'trending music videos 4k official 2025 2026', type: 'video' },
  live: { q: 'lofi hip hop radio ambient live stream', type: 'live' },
  movies: { q: 'official movie trailer 4k 2025 2026', type: 'video' },
  music: { q: 'official music video live session 4k', type: 'video' },
  gaming: { q: 'gaming highlights esports gameplay 4k', type: 'video' },
  sports: { q: 'sports highlights champions league nba', type: 'video' },
  tech: { q: 'tech review AI hardware smartphone 2025 2026', type: 'video' },
  podcast: { q: 'deep focus tech science podcast full episode', type: 'video' },
};

export async function getCategoryVideos(slug: string, gl = 'VN', hl = 'vi'): Promise<VideoItem[]> {
  const cacheKey = `cat:${gl}:${hl}:${slug}`;
  const cached = getCached<VideoItem[]>(cacheKey);
  if (cached) return cached;

  const map = gl === 'US' ? CATEGORY_QUERIES_US : CATEGORY_QUERIES_VN;
  const conf = map[slug] || { q: slug, type: 'video' };
  const res = await searchYouTube(conf.q, { type: conf.type || 'video', gl, hl, limit: 24 });
  setCache(cacheKey, res.videos);
  return res.videos;
}

const DISCOVER_POOLS_VN = [
  'nhạc acoustic chill việt nam live session',
  'nhạc indie việt hay nhất chill thư giãn',
  'lofi remix nhạc trẻ việt nam 2026',
  'sách nói phát triển bản thân tóm tắt sách hay',
  'ca sĩ mặt nạ anh trai say hi live stage',
  'nhạc không lời piano deep focus study 4K',
  'podcast tâm sự chữa lành việt nam hay nhất',
  'khám phá du lịch ẩm thực việt nam 4K',
];

const DISCOVER_POOLS_US = [
  'indie folk acoustic live session 4K',
  'synthwave dark ambient space music 4K',
  'deep focus jazz coffee shop ambience',
  'tiny desk concert live performance',
  'cinematic orchestral soundtrack epic mix',
  'tech documentary science 4K full',
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function getHomeFeed(
  gl = 'VN',
  hl = 'vi',
  options: { refresh?: boolean; seed?: number } = {}
) {
  const refresh = options.refresh !== false;
  const seed = options.seed || Date.now();

  const pool = gl === 'US' ? DISCOVER_POOLS_US : DISCOVER_POOLS_VN;
  const idxA = Math.abs(seed) % pool.length;
  const idxB = (idxA + 3) % pool.length;
  const discoverQueryA = refresh
    ? pool[idxA]
    : gl === 'US'
    ? 'epic cinematic live performance 4K music'
    : 'Vie Channel live stage Vpop MV official 4K';
  const discoverQueryB = refresh
    ? pool[idxB]
    : gl === 'US'
    ? '4K cozy autumn rain ambience jazz'
    : 'nhạc chill nhẹ nhàng thư giãn Huỳnh Công Hiếu';

  const [
    heroAmbient,
    heroMasked,
    historyPkl,
    historyChill,
    recommendedRes,
    musicPlaylistsRes,
  ] = await Promise.all([
    searchYouTube('INTERSTELLAR INCEPTION Fusion Dark Ambient Allan Ariza', {
      type: 'video',
      gl,
      hl,
      limit: 3,
    }).catch(() => ({ videos: [], playlists: [], channels: [] })),
    searchYouTube(
      refresh ? pool[(idxA + 1) % pool.length] : 'Võ Hạ Trâm Ca Sĩ Mặt Nạ Live Stage Vie Channel',
      {
        type: 'video',
        gl,
        hl,
        limit: refresh ? 8 : 4,
      }
    ).catch(() => ({ videos: [], playlists: [], channels: [] })),
    searchYouTube('Cảm Ơn Người Đã Thức Cùng Tôi Phùng Khánh Linh', {
      type: 'video',
      gl,
      hl,
      limit: 2,
    }).catch(() => ({ videos: [], playlists: [], channels: [] })),
    searchYouTube(discoverQueryB, { type: 'video', gl, hl, limit: refresh ? 10 : 4 }).catch(() => ({
      videos: [],
      playlists: [],
      channels: [],
    })),
    searchYouTube(discoverQueryA, { type: 'video', gl, hl, limit: 16 }).catch(() => ({
      videos: [],
      playlists: [],
      channels: [],
    })),
    searchYouTube(
      refresh
        ? `${pool[(idxA + 2) % pool.length]} playlist`
        : gl === 'US'
        ? 'ambient deep focus chill music playlist'
        : 'nhạc việt hay nhất chill playlist',
      { type: 'playlist', gl, hl, limit: 10 }
    ).catch(() => ({ videos: [], playlists: [], channels: [] })),
  ]);

  const seen = new Set<string>();
  const pickUnique = (list: VideoItem[], count: number): VideoItem[] => {
    const out: VideoItem[] = [];
    for (const v of list) {
      if (!seen.has(v.id)) {
        seen.add(v.id);
        out.push(v);
        if (out.length >= count) break;
      }
    }
    return out;
  };

  // Hero carousel: 4 compelling featured videos starting with the iconic Interstellar & Inception 4K fusion
  const hero: VideoItem[] = [
    ...pickUnique(heroAmbient.videos, 1),
    ...pickUnique(recommendedRes.videos.slice(0, 4), 1),
    ...pickUnique(heroAmbient.videos.slice(1), 1),
    ...pickUnique(historyChill.videos, 1),
  ].slice(0, 4);

  // Seeded watch history items (matching the visual layout from reference if user has no history yet)
  const seedHistory: VideoItem[] = [];
  if (hero[0]) seedHistory.push(hero[0]);
  if (historyPkl.videos[0]) seedHistory.push(historyPkl.videos[0]);
  for (const v of historyChill.videos) {
    if (seedHistory.length >= 5) break;
    if (!seedHistory.some((x) => x.id === v.id)) seedHistory.push(v);
  }

  // Recommended feed: live stage / V-Pop featured first, then rich mix (shuffled on refresh)
  const combinedRec = refresh
    ? shuffleArray([...recommendedRes.videos, ...historyChill.videos, ...heroMasked.videos])
    : [...heroMasked.videos, ...recommendedRes.videos, ...historyChill.videos];

  const recommended: VideoItem[] = [];
  const recSeen = new Set<string>(hero.map((h) => h.id));
  for (const v of combinedRec) {
    if (!recSeen.has(v.id)) {
      recSeen.add(v.id);
      recommended.push(v);
    }
  }

  const featuredPlaylists = refresh
    ? shuffleArray(musicPlaylistsRes.playlists).slice(0, 10)
    : musicPlaylistsRes.playlists.slice(0, 10);

  const result = {
    hero,
    seedHistory,
    recommended: recommended.slice(0, 18),
    featuredPlaylists,
  };
  return result;
}

export async function getChannelPlaylistsByHandle(
  rawInput: string,
  gl = 'VN',
  hl = 'vi'
): Promise<{
  channel: { id: string; name: string; handle: string; avatar: string; subscribersText: string };
  playlists: PlaylistItem[];
}> {
  const input = rawInput.trim();
  if (!input) throw new Error('Vui lòng nhập @handle hoặc đường dẫn kênh YouTube');

  const cacheKey = `chpl:${gl}:${hl}:${input.toLowerCase()}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const ctx = makeContext(gl, hl);
  let browseId = '';
  let handleLabel = input;

  if (/^UC[a-zA-Z0-9_-]{20,}$/.test(input)) {
    browseId = input;
  } else {
    let targetUrl = input;
    if (!/^https?:\/\//i.test(targetUrl)) {
      const clean = targetUrl.replace(/^@/, '');
      handleLabel = `@${clean}`;
      targetUrl = `https://www.youtube.com/@${encodeURIComponent(clean)}`;
    }
    const resolved = await innertubePost('navigation/resolve_url', {
      context: ctx,
      url: targetUrl,
    }).catch(() => null);
    browseId = resolved?.endpoint?.browseEndpoint?.browseId || '';

    // Fallback: search channel by keyword if @handle didn't resolve directly
    if (!browseId) {
      const searchRes = await searchYouTube(input.replace(/^@/, ''), {
        type: 'channel',
        gl,
        hl,
        limit: 3,
      });
      browseId = searchRes.channels[0]?.id || '';
    }
  }

  if (!browseId) {
    throw new Error('Không tìm thấy kênh YouTube này. Kiểm tra lại @handle hoặc link kênh.');
  }

  const data = await innertubePost('browse', {
    context: ctx,
    browseId,
    params: 'EglwbGF5bGlzdHPyBgQKAkIA',
  });

  const meta = data.metadata?.channelMetadataRenderer || {};
  const header = data.header?.pageHeaderRenderer?.content?.pageHeaderViewModel || {};
  const c4 = data.header?.c4TabbedHeaderRenderer || {};

  const avatar =
    bestThumbnail(meta.avatar) ||
    bestThumbnail(header?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image) ||
    bestThumbnail(c4.avatar);

  let subscribersText = textFrom(c4.subscriberCountText);
  if (!subscribersText) {
    const metaRows = header?.metadata?.contentMetadataViewModel?.metadataRows || [];
    for (const row of metaRows) {
      for (const part of row?.metadataParts || []) {
        const txt = part?.text?.content || '';
        if (/đăng ký|subscriber/i.test(txt)) subscribersText = txt;
      }
    }
  }

  const playlists: PlaylistItem[] = [];
  const seen = new Set<string>();

  function collectPlaylists(node: any) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) collectPlaylists(child);
      return;
    }
    if (node.lockupViewModel) {
      const p = parseLockupPlaylist(node.lockupViewModel);
      if (p && !seen.has(p.id)) {
        seen.add(p.id);
        p.channelName = meta.title || p.channelName;
        p.channelId = browseId;
        playlists.push(p);
      }
      return;
    }
    if (node.gridPlaylistRenderer || node.playlistRenderer) {
      const p = parsePlaylistRenderer(node.gridPlaylistRenderer || node.playlistRenderer);
      if (p && !seen.has(p.id)) {
        seen.add(p.id);
        p.channelName = meta.title || p.channelName;
        p.channelId = browseId;
        playlists.push(p);
      }
      return;
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') collectPlaylists(val);
    }
  }

  collectPlaylists(data.contents);

  const result = {
    channel: {
      id: browseId,
      name: meta.title || handleLabel,
      handle: handleLabel,
      avatar,
      subscribersText,
    },
    playlists,
  };

  setCache(cacheKey, result, 180_000);
  return result;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCharCode(parseInt(h, 16)));
}

function formatRelativeTimeFromIso(isoDate: string, hl = 'vi'): string {
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  const min = Math.floor(diffSec / 60);
  const hr = Math.floor(diffSec / 3600);
  const day = Math.floor(diffSec / 86400);
  const week = Math.floor(day / 7);
  const month = Math.floor(day / 30);
  const year = Math.floor(day / 365);

  if (hl === 'en') {
    if (hr < 1) return `${Math.max(1, min)}m ago`;
    if (day < 1) return `${hr}h ago`;
    if (day < 7) return `${day}d ago`;
    if (day < 30) return `${week}w ago`;
    if (day < 365) return `${month}mo ago`;
    return `${year}y ago`;
  }
  if (hr < 1) return `${Math.max(1, min)} phút trước`;
  if (day < 1) return `${hr} giờ trước`;
  if (day < 7) return `${day} ngày trước`;
  if (day < 30) return `${week} tuần trước`;
  if (day < 365) return `${month} tháng trước`;
  return `${year} năm trước`;
}

export async function getSubscriptionsLatestFeed(
  channelIds: string[],
  _gl = 'VN',
  hl = 'vi',
  options: { refresh?: boolean } = {}
): Promise<Array<VideoItem & { publishedAt: number }>> {
  const uniqueIds = Array.from(
    new Set(channelIds.map((id) => id.trim()).filter((id) => /^UC[a-zA-Z0-9_-]{10,}$/.test(id)))
  ).slice(0, 30);

  if (uniqueIds.length === 0) return [];

  const cacheKey = `subsfeed:${hl}:${uniqueIds.join(',')}`;
  if (!options.refresh) {
    const cached = getCached<Array<VideoItem & { publishedAt: number }>>(cacheKey);
    if (cached) return cached;
  }

  const perChannelResults = await Promise.all(
    uniqueIds.map(async (cid) => {
      try {
        const res = await fetch(
          `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cid)}`,
          {
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; YTubeFeed/1.0)',
              Accept: 'application/atom+xml, application/xml, text/xml',
            },
          }
        );
        if (!res.ok) return [] as Array<VideoItem & { publishedAt: number }>;
        const xml = await res.text();
        const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
        const items: Array<VideoItem & { publishedAt: number }> = [];

        for (const entry of entries.slice(0, 6)) {
          const vid = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
          if (!vid) continue;
          const rawTitle = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || 'YouTube Video';
          const rawAuthor = entry.match(/<author>\s*<name>([\s\S]*?)<\/name>/)?.[1] || 'YouTube';
          const publishedIso = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() || '';
          const publishedAt = Date.parse(publishedIso) || 0;
          const viewsRaw = entry.match(/<media:statistics\s+views="(\d+)"/)?.[1];

          items.push({
            id: vid,
            title: decodeXmlEntities(rawTitle.trim()),
            thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            duration: '',
            durationSeconds: 0,
            viewsText: viewsRaw ? cleanViewsText(formatViewsShort(parseInt(viewsRaw, 10))) : '',
            publishedText: formatRelativeTimeFromIso(publishedIso, hl),
            publishedAt,
            channelName: decodeXmlEntities(rawAuthor.trim()),
            channelId: cid,
            channelAvatar: '',
          });
        }
        return items;
      } catch {
        return [] as Array<VideoItem & { publishedAt: number }>;
      }
    })
  );

  const seen = new Set<string>();
  const merged: Array<VideoItem & { publishedAt: number }> = [];
  for (const list of perChannelResults) {
    for (const v of list) {
      if (!seen.has(v.id)) {
        seen.add(v.id);
        merged.push(v);
      }
    }
  }

  merged.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
  const out = merged.slice(0, 48);
  setCache(cacheKey, out, 120_000);
  return out;
}
