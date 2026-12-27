import express from 'express';
import cors from 'cors';
import ytSearch from 'yt-search';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const app = express();
app.use(cors());

const searchCache = new Map();
const streamUrlCache = new Map();

const BIN_DIR = path.resolve('./bin');
const LOCAL_YTDLP = path.join(BIN_DIR, 'yt-dlp');

async function ensureYtDlpBinary() {
  try {
    if (fs.existsSync(LOCAL_YTDLP)) {
      const stats = fs.statSync(LOCAL_YTDLP);
      // El binario real pesa más de 10 MB; si pesa menos, es el HTML dañado
      if (stats.size > 10_000_000) {
        return LOCAL_YTDLP;
      }
      fs.unlinkSync(LOCAL_YTDLP);
    }

    if (!fs.existsSync(BIN_DIR)) {
      fs.mkdirSync(BIN_DIR, { recursive: true });
    }

    const releaseUrl =
      'https://github.com' +
      'yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux';

    console.log('Descargando binario oficial yt-dlp_linux...');
    const res = await fetch(releaseUrl);
    if (!res.ok) throw new Error('Error descargando yt-dlp: ' + res.status);

    const buffer = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(LOCAL_YTDLP, buffer);
    fs.chmodSync(LOCAL_YTDLP, 0o755);
    console.log('Binario yt-dlp listo (' + Math.round(buffer.length / 1048576) + ' MB)');
    return LOCAL_YTDLP;
  } catch (err) {
    console.error('No se pudo descargar yt-dlp_linux, usando global:', err.message);
    return 'yt-dlp';
  }
}

let ytdlpReadyPromise = ensureYtDlpBinary();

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

async function resolveAudioStream(videoId, forceRefresh = false) {
  if (!forceRefresh) {
    const cached = streamUrlCache.get(videoId);
    if (cached && cached.expires > Date.now()) {
      return cached.data;
    }
  }

  const binPath = await ytdlpReadyPromise;
  const videoUrl = 'https://www.' + 'youtube.com' + '/watch' + '?v=' + videoId;
  const args = [
    '--no-warnings',
    '--no-check-certificates',
    '--js-runtimes', 'node',
    '--extractor-args', 'youtube:player_client=tv,mweb,android_vr',
    '-f', 'bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio',
    '-g',
    videoUrl
  ];

  const { stdout } = await execFileAsync(binPath, args, { timeout: 25000 });
  const audioUrl = stdout.trim().split('\n')[0]?.trim();

  if (!audioUrl || !audioUrl.startsWith('http')) {
    throw new Error('yt-dlp no devolvió una URL válida');
  }

  const resolved = {
    url: audioUrl,
    mime: audioUrl.includes('mime=audio%2Fwebm') ? 'audio/webm' : 'audio/mp4'
  };

  streamUrlCache.set(videoId, {
    data: resolved,
    expires: Date.now() + 1000 * 60 * 25
  });

  return resolved;
}

app.get('/api/stream', async (req, res) => {
  const videoId = req.query.id;
  if (!videoId) return res.status(400).send('Falta ID');

  console.log('Extrayendo audio para:', videoId);

  try {
    let streamData = await resolveAudioStream(videoId, false);

    const buildHeaders = () => {
      const h = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      };
      if (req.headers.range) h['Range'] = req.headers.range;
      return h;
    };

    let upstream = await fetch(streamData.url, { headers: buildHeaders() });

    if (!upstream.ok || !upstream.body) {
      streamUrlCache.delete(videoId);
      streamData = await resolveAudioStream(videoId, true);
      upstream = await fetch(streamData.url, { headers: buildHeaders() });
    }

    if (!upstream.ok || !upstream.body) {
      return res.status(502).send('No se pudo leer el flujo de audio: ' + upstream.status);
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || streamData.mime || 'audio/mp4');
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
    console.error('Error streaming en:', videoId, err?.stderr || err?.message || err);
    res.status(502).send('Audio temporalmente no disponible');
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('Servidor Musicadox listo en puerto ' + PORT);
});
