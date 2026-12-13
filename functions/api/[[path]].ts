import {
  getHomeFeed,
  getCategoryVideos,
  searchYouTube,
  getSuggestions,
  getVideoDetails,
  getChannelDetails,
  getPlaylistDetails,
} from '../../server/youtube';

interface EventContext {
  request: Request;
  params: { path?: string | string[] };
}

function jsonResponse(data: unknown, status = 200, cacheSeconds = 180): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': status === 200 ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}` : 'no-store',
    },
  });
}

function getLocale(url: URL) {
  const region = (url.searchParams.get('region') || 'VN').toUpperCase();
  if (region === 'US') return { gl: 'US', hl: 'en' };
  return { gl: 'VN', hl: 'vi' };
}

export async function onRequest(context: EventContext): Promise<Response> {
  const { request, params } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  const url = new URL(request.url);
  const rawPath = params.path;
  const segments = Array.isArray(rawPath)
    ? rawPath
    : typeof rawPath === 'string' && rawPath
    ? rawPath.split('/')
    : [];

  const route = segments[0] || '';
  const param = segments[1] ? decodeURIComponent(segments[1]) : '';
  const { gl, hl } = getLocale(url);

  try {
    if (route === 'health') {
      return jsonResponse({ ok: true, service: 'YTube Cloudflare Pages API' }, 200, 60);
    }

    if (route === 'home') {
      const data = await getHomeFeed(gl, hl);
      return jsonResponse(data, 200, 300);
    }

    if (route === 'category' && param) {
      const videos = await getCategoryVideos(param, gl, hl);
      return jsonResponse({ slug: param, videos }, 200, 300);
    }

    if (route === 'search') {
      const q = (url.searchParams.get('q') || '').trim();
      const type = url.searchParams.get('type') || 'all';
      if (!q) return jsonResponse({ videos: [], playlists: [], channels: [] }, 200, 60);
      const data = await searchYouTube(q, { type, gl, hl, limit: 24 });
      return jsonResponse(data, 200, 180);
    }

    if (route === 'suggest') {
      const q = (url.searchParams.get('q') || '').trim();
      const suggestions = await getSuggestions(q, gl, hl);
      return jsonResponse({ suggestions }, 200, 300);
    }

    if (route === 'video' && param) {
      const data = await getVideoDetails(param, gl, hl);
      return jsonResponse(data, 200, 300);
    }

    if (route === 'channel' && param) {
      const data = await getChannelDetails(param, gl, hl);
      return jsonResponse(data, 200, 300);
    }

    if (route === 'playlist' && param) {
      const data = await getPlaylistDetails(param, gl, hl);
      return jsonResponse(data, 200, 300);
    }

    return jsonResponse({ error: 'Not found' }, 404, 0);
  } catch (err: any) {
    return jsonResponse(
      { error: err?.message || 'Lỗi truy xuất dữ liệu YouTube' },
      500,
      0
    );
  }
}
