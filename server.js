import express from 'express';
import cors from 'cors';
import ytSearch from 'yt-search';
import youtubedl from 'yt-dlp-exec';
import fs from 'fs';
import path from 'path';

const app = express();
app.use(cors());

const tempDir = path.join(process.cwd(), 'temp_audio');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir);
}

const searchCache = new Map();
const streamUrlCache = new Map();

const PIPED_NODES = [
  'https://kavin.rocks',
  'https://adminforge.de',
  'https://projectsegfau.lt',
  'https://projectsegfau.lt',
  'https://privacy.com.de',
  'https://smnz.de'
];

const INVIDIOUS_NODES = [
  'https://nadeko.net',
  'https://nerdvpn.de',
  'https://ggtyler.dev',
  'https://privacyredirect.com'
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

async function queryPiped(node, videoId) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(node + '/streams/' + videoId, { signal: ctrl.signal });
    if (!r.ok) throw new Error('bad');
    const data = await r.json();
    const list = (data.audioStreams || []).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
    if (list[0]?.url) return list[0].url;
    throw new Error('empty');
  } finally {
    clearTimeout(t);
  }
}

async function queryInvidious(node, videoId) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(node + '/api/v1/videos/' + videoId, { signal: ctrl.signal });
    if (!r.ok) throw new Error('bad');
    const data = await r.json();
    const formats = (data.adaptiveFormats || [])
      .filter((f) => f.type && f.type.startsWith('audio/'))
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
    if (formats[0]?.url) return formats[0].url;
    throw new Error('empty');
  } finally {
    clearTimeout(t);
  }
}

async function resolveFastAudioUrl(videoId) {
  if (streamUrlCache.has(videoId)) {
    const cached = streamUrlCache.get(videoId);
    if (Date.now() - cached.time < 20 * 60 * 1000) return cached.url;
  }

  const tasks = [
    ...PIPED_NODES.map((n) => queryPiped(n, videoId)),
    ...INVIDIOUS_NODES.map((n) => queryInvidious(n, videoId))
  ];

  try {
    const winnerUrl = await Promise.any(tasks);
    streamUrlCache.set(videoId, { url: winnerUrl, time: Date.now() });
    return winnerUrl;
  } catch {
    return null;
  }
}

function findDownloadedFile(videoId) {
  const files = fs.readdirSync(tempDir);
  const match = files.find((f) => f.startsWith(videoId + '.') && !f.endsWith('.part'));
  if (!match) return null;
  const fullPath = path.join(tempDir, match);
  if (fs.statSync(fullPath).size < 5000) {
    fs.unlinkSync(fullPath);
    return null;
  }
  return fullPath;
}

app.get('/api/stream', async (req, res) => {
  const videoId = req.query.id;
  if (!videoId) return res.status(400).send('Falta ID');

  try {
    const directUrl = await resolveFastAudioUrl(videoId);
    if (directUrl) {
      const upstream = await fetch(directUrl);
      if (upstream.ok && upstream.body) {
        res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mp4');
        const len = upstream.headers.get('content-length');
        if (len) res.setHeader('Content-Length', len);

        const reader = upstream.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
        return res.end();
      }
    }

    const url = 'https://www.' + 'youtube.com' + '/watch?v=' + videoId;
    const outputTemplate = path.join(tempDir, videoId + '.%(ext)s');
    let filePath = findDownloadedFile(videoId);

    if (!filePath) {
      await youtubedl(url, {
        format: 'bestaudio/best',
        extractorArgs: 'youtube:player_client=tv_embedded,web',
        output: outputTemplate,
        noPlaylist: true,
        noWarnings: true,
        noCheckCertificates: true
      });
      filePath = findDownloadedFile(videoId);
    }

    if (!filePath) {
      return res.status(500).send('No se pudo obtener el audio');
    }

    res.sendFile(filePath, () => {
      setTimeout(() => {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }, 15 * 60 * 1000);
    });
  } catch (err) {
    console.error('Error en stream:', err);
    res.status(500).send('Error procesando audio');
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('Servidor Musicadox Turbo listo en puerto ' + PORT);
});
