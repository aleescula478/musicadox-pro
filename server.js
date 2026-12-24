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

const PUBLIC_AUDIO_NODES = [
  'https://kavin.rocks',
  'https://adminforge.de',
  'https://projectsegfau.lt',
  'https://projectsegfau.lt',
  'https://privacy.com.de'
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

async function fetchFromPublicNodes(videoId) {
  for (const node of PUBLIC_AUDIO_NODES) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(node + '/streams/' + videoId, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) continue;
      const data = await res.json();
      const audioStreams = (data.audioStreams || []).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      if (audioStreams.length > 0 && audioStreams[0].url) {
        console.log('Audio obtenido vía nodo:', node);
        return audioStreams[0].url;
      }
    } catch {}
  }
  return null;
}

async function downloadWithFallback(url, outputTemplate) {
  const strategies = [
    { format: 'bestaudio/best', extractorArgs: 'youtube:player_client=tv_embedded,web' },
    { format: 'bestaudio/best', extractorArgs: 'youtube:player_client=ios,mweb' },
    { format: 'bestaudio/best' }
  ];

  for (const opts of strategies) {
    try {
      await youtubedl(url, {
        ...opts,
        output: outputTemplate,
        noPlaylist: true,
        noWarnings: true,
        noCheckCertificates: true
      });
      return true;
    } catch {}
  }
  return false;
}

app.get('/api/stream', async (req, res) => {
  const videoId = req.query.id;
  if (!videoId) return res.status(400).send('Falta ID');

  console.log('Solicitando audio ID:', videoId);

  try {
    // 1. Intentar primero mediante nodos federados de audio (sin bloqueo de IP)
    const directAudioUrl = await fetchFromPublicNodes(videoId);
    if (directAudioUrl) {
      const audioResponse = await fetch(directAudioUrl);
      if (audioResponse.ok && audioResponse.body) {
        res.setHeader('Content-Type', audioResponse.headers.get('content-type') || 'audio/mp4');
        const contentLength = audioResponse.headers.get('content-length');
        if (contentLength) res.setHeader('Content-Length', contentLength);

        const reader = audioResponse.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
        return res.end();
      }
    }

    // 2. Respaldo con yt-dlp local
    const url = 'https://www.' + 'youtube.com' + '/watch?v=' + videoId;
    const outputTemplate = path.join(tempDir, videoId + '.%(ext)s');
    let filePath = findDownloadedFile(videoId);

    if (!filePath) {
      await downloadWithFallback(url, outputTemplate);
      filePath = findDownloadedFile(videoId);
    }

    if (!filePath) {
      return res.status(500).send('No se pudo obtener el audio desde ningún nodo');
    }

    res.sendFile(filePath, () => {
      setTimeout(() => {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }, 15 * 60 * 1000);
    });
  } catch (err) {
    console.error('Error en stream:', err);
    res.status(500).send('Error procesando el audio');
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('Servidor Musicadox Híbrido listo en puerto ' + PORT);
});
