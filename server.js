import express from 'express';
import cors from 'cors';
import ytSearch from 'yt-search';
import { Innertube, UniversalCache } from 'youtubei.js';

const app = express();
app.use(cors());

const searchCache = new Map();
const streamUrlCache = new Map();

let ytClient = null;
async function getYouTubeClient() {
  if (!ytClient) {
    ytClient = await Innertube.create({
      cache: new UniversalCache(false),
      generate_session_locally: true
    });
  }
  return ytClient;
}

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

async function resolveAudioStream(videoId) {
  const cached = streamUrlCache.get(videoId);
  if (cached && cached.expires > Date.now()) {
    return cached.data;
  }

  const yt = await getYouTubeClient();
  const clientsToTry = ['TV_EMBEDDED', 'ANDROID', 'IOS', 'WEB'];

  for (const client of clientsToTry) {
    try {
      const info = await yt.getBasicInfo(videoId, client);
      const format = info.chooseFormat({ type: 'audio', quality: 'best' });
      const url = format?.decipher(yt.session.player);
      if (url) {
        const resolved = {
          url,
          mime: format.mime_type?.split(';')[0] || 'audio/mp4'
        };
        streamUrlCache.set(videoId, {
          data: resolved,
          expires: Date.now() + 1000 * 60 * 30
        });
        return resolved;
      }
    } catch (e) {
      console.warn(`Cliente ${client} falló para ${videoId}:`, e.message);
    }
  }

  throw new Error('No se pudo obtener formato de audio con ningún cliente');
}

app.get('/api/stream', async (req, res) => {
  const videoId = req.query.id;
  if (!videoId) return res.status(400).send('Falta ID');

  console.log('Extrayendo audio con youtubei.js para:', videoId);

  try {
    const { url: audioUrl, mime } = await resolveAudioStream(videoId);

    const fetchHeaders = {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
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
    console.error('Error streaming en:', videoId, err?.message || err);
    res.status(502).send('Audio temporalmente no disponible');
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('Servidor Musicadox listo en puerto ' + PORT);
});
