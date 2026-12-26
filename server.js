import express from 'express';
import cors from 'cors';
import ytSearch from 'yt-search';

const app = express();
app.use(cors());

const searchCache = new Map();
const streamUrlCache = new Map();

const PIPED_API_NODES = [
  'https://kavin.rocks',
  'https://adminforge.de',
  'https://projectsegfau.lt',
  'https://smnz.de',
  'https://leptons.xyz'
];

const INVIDIOUS_NODES = [
  'https://nadeko.net',
  'https://nerdvpn.de',
  'https://privacyredirect.com',
  'https://artemislena.eu'
];

app.get('/', (req, res) => {
  res.send('Servidor Musicadox Activo');
});

app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ tracks: [] });

  if (searchCache.has(q)) {
    return res.json({ tracks: searchCache.get(q) });
  }

  try {
    const result = await ytSearch(q);
    const videos = (result.videos || [])
      .filter((v) => v.seconds > 0 && v.seconds <= 10800)
      .slice(0, 15)
      .map((v) => ({
        id: v.videoId,
        title: v.title,
        user: { name: v.author?.name || 'Artista' },
        artwork: {
          '150x150': v.thumbnail,
          '480x480': v.thumbnail
        },
        duration: v.seconds || 0
      }));

    searchCache.set(q, videos);
    res.json({ tracks: videos });
  } catch (err) {
    console.error('Error en búsqueda:', err);
    res.status(500).json({ error: 'Error buscando música' });
  }
});

async function queryPipedNode(node, videoId) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const response = await fetch(`${node}/streams/${videoId}`, { signal: ctrl.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    const streams = (data.audioStreams || [])
      .filter((s) => s.url && (s.mimeType?.includes('mp4') || s.mimeType?.includes('m4a') || s.mimeType?.includes('webm')))
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
    if (streams.length > 0) return { url: streams[0].url, mime: streams[0].mimeType || 'audio/mp4' };
    throw new Error('Sin streams');
  } finally {
    clearTimeout(timer);
  }
}

async function queryInvidiousNode(node, videoId) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const response = await fetch(`${node}/api/v1/videos/${videoId}`, { signal: ctrl.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    const formats = (data.adaptiveFormats || [])
      .filter((f) => f.url && f.type?.startsWith('audio/'))
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
    if (formats.length > 0) {
      return { url: formats[0].url, mime: formats[0].type.split(';')[0] };
    }
    throw new Error('Sin formatos de audio');
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAudioStream(videoId) {
  const cached = streamUrlCache.get(videoId);
  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const tasks = [
    ...PIPED_API_NODES.map((node) => queryPipedNode(node, videoId)),
    ...INVIDIOUS_NODES.map((node) => queryInvidiousNode(node, videoId))
  ];

  const resolved = await Promise.any(tasks);
  streamUrlCache.set(videoId, {
    data: resolved,
    expires: Date.now() + 1000 * 60 * 30 // 30 minutos de caché
  });
  return resolved;
}

app.get('/api/stream', async (req, res) => {
  const videoId = req.query.id;
  if (!videoId) return res.status(400).send('Falta ID');

  try {
    const { url: audioUrl, mime } = await resolveAudioStream(videoId);

    const fetchHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    };
    if (req.headers.range) {
      fetchHeaders['Range'] = req.headers.range;
    }

    const upstream = await fetch(audioUrl, { headers: fetchHeaders });
    if (!upstream.ok || !upstream.body) {
      streamUrlCache.delete(videoId);
      return res.status(502).send('No se pudo leer el flujo de audio');
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || mime || 'audio/mp4');
    res.setHeader('Accept-Ranges', 'bytes');

    const len = upstream.headers.get('content-length');
    if (len) res.setHeader('Content-Length', len);

    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

    const reader = upstream.body.getReader();
    req.on('close', () => reader.cancel().catch(() => {}));

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) {
    console.error('Todos los nodos fallaron para:', videoId, err);
    res.status(502).send('Audio temporalmente no disponible');
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('Servidor Musicadox listo en puerto ' + PORT);
});
