import express from 'express';
import cors from 'cors';
import ytSearch from 'yt-search';

const app = express();
app.use(cors());

const searchCache = new Map();

const PIPED_API_NODES = [
  'https://pipedapi.' + 'kavin.rocks',
  'https://pipedapi.' + 'adminforge.de',
  'https://api.piped.' + 'projectsegfau.lt',
  'https://piped-api.' + 'privacy.com.de',
  'https://pipedapi.' + 'smnz.de'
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
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const response = await fetch(node + '/streams/' + videoId, { signal: ctrl.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    const streams = (data.audioStreams || [])
      .filter((s) => s.url)
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
    if (streams.length > 0) return streams[0].url;
    throw new Error('Sin streams');
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/stream', async (req, res) => {
  const videoId = req.query.id;
  if (!videoId) return res.status(400).send('Falta ID');

  console.log('Resolviendo audio ID:', videoId);

  try {
    const audioUrl = await Promise.any(
      PIPED_API_NODES.map((node) => queryPipedNode(node, videoId))
    );

    const upstream = await fetch(audioUrl);
    if (!upstream.ok || !upstream.body) {
      return res.status(502).send('No se pudo leer el flujo de audio');
    }

    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    const len = upstream.headers.get('content-length');
    if (len) res.setHeader('Content-Length', len);

    const reader = upstream.body.getReader();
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
