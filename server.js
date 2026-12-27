import express from 'express';
import cors from 'cors';
import ytSearch from 'yt-search';

const app = express();
app.use(cors());

const searchCache = new Map();
const streamCache = new Map();

const AUDIUS_NODES = [
  'https://audius.co',
  'https://audius.co',
  'https://cultur3stake.com'
];

function cleanTrackTitle(rawTitle, rawArtist) {
  let clean = (rawTitle || '')
    .replace(/【[^】]*】/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/official\s*(music)?\s*video|lyric\s*video|audio|mv|hd|4k|歌ってみた|live\s*performance/gi, ' ')
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean && rawArtist) clean = rawArtist;
  return clean || rawTitle || '';
}

async function resolveFromSaavn(query) {
  const endpoints = [
    `https://saavn.dev{encodeURIComponent(query)}&limit=5`,
    `https://vercel.app{encodeURIComponent(query)}`
  ];

  for (const url of endpoints) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) continue;

      const json = await res.json();
      const results = json?.data?.results || json?.results || [];
      for (const song of results) {
        const downloads = song.downloadUrl || [];
        const best = downloads[downloads.length - 1];
        const audioUrl = best?.url || best?.link;
        if (audioUrl && audioUrl.startsWith('http')) {
          return { url: audioUrl, mime: 'audio/mp4' };
        }
      }
    } catch {}
  }
  return null;
}

async function resolveFromAudius(query) {
  for (const node of AUDIUS_NODES) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const url = `${node}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=Musicadox`;
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) continue;

      const json = await res.json();
      const track = (json?.data || [])[0];
      if (track?.id) {
        return {
          url: `${node}/v1/tracks/${track.id}/stream?app_name=Musicadox`,
          mime: 'audio/mpeg'
        };
      }
    } catch {}
  }
  return null;
}

async function resolveAudioByMetadata(videoId, title, artist) {
  const cacheKey = `${videoId}_${title}`;
  const cached = streamCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const cleanedTitle = cleanTrackTitle(title, artist);
  const queries = [
    `${cleanedTitle} ${artist || ''}`.trim(),
    cleanedTitle,
    title
  ].filter(Boolean);

  for (const q of queries) {
    const saavn = await resolveFromSaavn(q);
    if (saavn) {
      streamCache.set(cacheKey, { data: saavn, expires: Date.now() + 1000 * 60 * 60 });
      return saavn;
    }

    const audius = await resolveFromAudius(q);
    if (audius) {
      streamCache.set(cacheKey, { data: audius, expires: Date.now() + 1000 * 60 * 60 });
      return audius;
    }
  }

  throw new Error('No se encontró fuente de audio abierta para: ' + cleanedTitle);
}

app.get('/', (req, res) => {
  res.send('Servidor Musicadox Activo');
});

app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ tracks: [] });

  const cacheKey = q.toLowerCase();
  if (searchCache.has(cacheKey)) {
    return res.json({ tracks: searchCache.get(cacheKey) });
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

    searchCache.set(cacheKey, videos);
    res.json({ tracks: videos });
  } catch (err) {
    console.error('Error en búsqueda:', err);
    res.status(500).json({ error: 'Error buscando música' });
  }
});

app.get('/api/stream', async (req, res) => {
  const videoId = req.query.id || '';
  const title = req.query.title || '';
  const artist = req.query.artist || '';

  if (!videoId && !title) return res.status(400).send('Falta ID o título');

  console.log('Resolviendo audio abierto para:', title || videoId);

  try {
    const { url: audioUrl, mime } = await resolveAudioByMetadata(videoId, title, artist);

    const fetchHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    };
    if (req.headers.range) {
      fetchHeaders['Range'] = req.headers.range;
    }

    const upstream = await fetch(audioUrl, { headers: fetchHeaders });
    if (!upstream.ok || !upstream.body) {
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
    console.error('Error resolviendo audio:', title || videoId, err.message);
    if (!res.headersSent) {
      res.status(502).send('Audio temporalmente no disponible');
    }
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('Servidor Musicadox listo en puerto ' + PORT);
});
