import {
  getHomeFeed,
  getCategoryVideos,
  searchYouTube,
  getSuggestions,
  getVideoDetails,
  getChannelDetails,
  getPlaylistDetails,
  getChannelPlaylistsByHandle,
} from '../../server/youtube';

interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

interface EventContext {
  request: Request;
  params: { path?: string | string[] };
  env: { YTUBE_SYNC?: KVNamespace };
}

function jsonResponse(data: unknown, status = 200, cacheSeconds = 180): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control':
        status === 200 && cacheSeconds > 0
          ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}`
          : 'no-store',
    },
  });
}

function getLocale(url: URL) {
  const region = (url.searchParams.get('region') || 'VN').toUpperCase();
  if (region === 'US') return { gl: 'US', hl: 'en' };
  return { gl: 'VN', hl: 'vi' };
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomHex(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function handleAccountRoutes(
  subRoute: string,
  request: Request,
  kv?: KVNamespace
): Promise<Response> {
  if (!kv) {
    return jsonResponse({ error: 'Dịch vụ đồng bộ đám mây chưa được cấu hình KV' }, 503, 0);
  }

  // POST /api/account/auth -> Login or Auto-Create Account with Email + Password
  if (subRoute === 'auth' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
      displayName?: string;
    };
    const email = (body.email || '').trim().toLowerCase();
    const password = (body.password || '').trim();
    if (!email || !email.includes('@')) {
      return jsonResponse({ error: 'Vui lòng nhập email hợp lệ' }, 400, 0);
    }
    if (password.length < 4) {
      return jsonResponse({ error: 'Mật khẩu tối thiểu 4 ký tự' }, 400, 0);
    }

    const userKey = `user:${email}`;
    const existingRaw = await kv.get(userKey);
    let isNew = false;
    let displayName = (body.displayName || '').trim() || email.split('@')[0];

    if (!existingRaw) {
      const salt = randomHex(12);
      const passwordHash = await sha256Hex(`${salt}:${password}`);
      await kv.put(
        userKey,
        JSON.stringify({
          email,
          displayName,
          salt,
          passwordHash,
          createdAt: Date.now(),
        })
      );
      isNew = true;
    } else {
      const stored = JSON.parse(existingRaw);
      const attemptHash = await sha256Hex(`${stored.salt}:${password}`);
      if (attemptHash !== stored.passwordHash) {
        return jsonResponse({ error: 'Mật khẩu không đúng cho email này' }, 401, 0);
      }
      displayName = stored.displayName || displayName;
    }

    const token = randomHex(28);
    // 30-day session token
    await kv.put(`sess:${token}`, email, { expirationTtl: 60 * 60 * 24 * 30 });

    const dataRaw = await kv.get(`data:${email}`);
    const cloudData = dataRaw ? JSON.parse(dataRaw) : null;

    return jsonResponse(
      {
        token,
        isNew,
        account: { email, displayName },
        data: cloudData,
      },
      200,
      0
    );
  }

  // Resolve authenticated user from Bearer token
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return jsonResponse({ error: 'Thiếu mã phiên đăng nhập' }, 401, 0);
  }
  const email = await kv.get(`sess:${token}`);
  if (!email) {
    return jsonResponse({ error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại' }, 401, 0);
  }

  if (subRoute === 'sync' && request.method === 'GET') {
    const dataRaw = await kv.get(`data:${email}`);
    return jsonResponse({ email, data: dataRaw ? JSON.parse(dataRaw) : null }, 200, 0);
  }

  if (subRoute === 'sync' && request.method === 'POST') {
    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!payload) {
      return jsonResponse({ error: 'Dữ liệu đồng bộ không hợp lệ' }, 400, 0);
    }
    const record = {
      ...payload,
      updatedAt: Date.now(),
    };
    await kv.put(`data:${email}`, JSON.stringify(record));
    return jsonResponse({ ok: true, updatedAt: record.updatedAt }, 200, 0);
  }

  if (subRoute === 'logout' && request.method === 'POST') {
    await kv.delete(`sess:${token}`);
    return jsonResponse({ ok: true }, 200, 0);
  }

  return jsonResponse({ error: 'Not found' }, 404, 0);
}

export async function onRequest(context: EventContext): Promise<Response> {
  const { request, params, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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
    if (route === 'account') {
      return handleAccountRoutes(param, request, env?.YTUBE_SYNC);
    }

    if (route === 'health') {
      return jsonResponse({ ok: true, service: 'YTube Cloudflare Pages API' }, 200, 60);
    }

    if (route === 'home') {
      const refresh = url.searchParams.get('refresh') === '1';
      const seed = parseInt(url.searchParams.get('t') || '0', 10) || Date.now();
      const data = await getHomeFeed(gl, hl, { refresh, seed });
      return jsonResponse(data, 200, refresh ? 0 : 300);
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

    if (route === 'channel-playlists') {
      const input = (url.searchParams.get('input') || param || '').trim();
      if (!input) return jsonResponse({ error: 'Thiếu @handle hoặc link kênh' }, 400, 0);
      const data = await getChannelPlaylistsByHandle(input, gl, hl);
      return jsonResponse(data, 200, 180);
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
