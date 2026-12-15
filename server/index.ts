import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getHomeFeed,
  getCategoryVideos,
  searchYouTube,
  getSuggestions,
  getVideoDetails,
  getChannelDetails,
  getPlaylistDetails,
  getChannelPlaylistsByHandle,
  getSubscriptionsLatestFeed,
} from './youtube.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json());

function getLocale(req: express.Request) {
  const region = String(req.query.region || 'VN').toUpperCase();
  if (region === 'US') return { gl: 'US', hl: 'en' };
  return { gl: 'VN', hl: 'vi' };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'YTube API' });
});

app.get('/api/home', async (req, res) => {
  try {
    const { gl, hl } = getLocale(req);
    const refresh = req.query.refresh !== '0';
    const seed = parseInt(String(req.query.t || '0'), 10) || Date.now();
    const data = await getHomeFeed(gl, hl, { refresh, seed });
    res.setHeader('Cache-Control', 'no-store');
    res.json(data);
  } catch (err: any) {
    console.error('[API /home]', err?.message);
    res.status(500).json({ error: err?.message || 'Không thể tải trang chủ YouTube' });
  }
});

app.get('/api/category/:slug', async (req, res) => {
  try {
    const { gl, hl } = getLocale(req);
    const videos = await getCategoryVideos(req.params.slug, gl, hl);
    res.json({ slug: req.params.slug, videos });
  } catch (err: any) {
    console.error('[API /category]', err?.message);
    res.status(500).json({ error: err?.message || 'Không thể tải danh mục' });
  }
});

app.get('/api/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const type = String(req.query.type || 'all');
    if (!q) {
      res.json({ videos: [], playlists: [], channels: [] });
      return;
    }
    const { gl, hl } = getLocale(req);
    const result = await searchYouTube(q, { type, gl, hl, limit: 24 });
    res.json(result);
  } catch (err: any) {
    console.error('[API /search]', err?.message);
    res.status(500).json({ error: err?.message || 'Lỗi tìm kiếm YouTube' });
  }
});

app.get('/api/suggest', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const { gl, hl } = getLocale(req);
    const suggestions = await getSuggestions(q, gl, hl);
    res.json({ suggestions });
  } catch {
    res.json({ suggestions: [] });
  }
});

app.get('/api/video/:id', async (req, res) => {
  try {
    const { gl, hl } = getLocale(req);
    const video = await getVideoDetails(req.params.id, gl, hl);
    res.json(video);
  } catch (err: any) {
    console.error('[API /video]', err?.message);
    res.status(500).json({ error: err?.message || 'Không thể tải thông tin video' });
  }
});

app.get('/api/channel/:id', async (req, res) => {
  try {
    const { gl, hl } = getLocale(req);
    const refresh = req.query.refresh === '1';
    const channel = await getChannelDetails(req.params.id, gl, hl, { refresh });
    if (refresh) res.setHeader('Cache-Control', 'no-store');
    res.json(channel);
  } catch (err: any) {
    console.error('[API /channel]', err?.message);
    res.status(500).json({ error: err?.message || 'Không thể tải thông tin kênh' });
  }
});

app.post('/api/subscriptions-feed', async (req, res) => {
  try {
    const { gl, hl } = getLocale(req);
    const channelIds = Array.isArray(req.body?.channelIds) ? req.body.channelIds : [];
    const refresh = Boolean(req.body?.refresh || req.query.refresh === '1');
    const videos = await getSubscriptionsLatestFeed(channelIds, gl, hl, { refresh });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ videos });
  } catch (err: any) {
    console.error('[API /subscriptions-feed]', err?.message);
    res.status(500).json({ error: err?.message || 'Không thể tải video mới từ kênh đăng ký' });
  }
});

app.get('/api/channel-playlists', async (req, res) => {
  try {
    const input = String(req.query.input || '').trim();
    const { gl, hl } = getLocale(req);
    const data = await getChannelPlaylistsByHandle(input, gl, hl);
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Không thể tải playlist của kênh' });
  }
});

app.get('/api/playlist/:id', async (req, res) => {
  try {
    const { gl, hl } = getLocale(req);
    const playlist = await getPlaylistDetails(req.params.id, gl, hl);
    res.json(playlist);
  } catch (err: any) {
    console.error('[API /playlist]', err?.message);
    res.status(500).json({ error: err?.message || 'Không thể tải danh sách phát' });
  }
});

if (process.env.NODE_ENV === 'production') {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distDir = path.resolve(__dirname, '../dist');
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`YTube API server listening on http://localhost:${PORT}`);
});
