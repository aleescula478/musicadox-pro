import express from 'express';
import cors from 'cors';
import ytSearch from 'yt-search';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const execFileAsync = promisify(execFile);
const app = express();
app.use(cors());

const searchCache = new Map();
const pendingDownloads = new Map();

const BIN_DIR = path.resolve('./bin');
const LOCAL_YTDLP = path.join(BIN_DIR, 'yt-dlp');
const AUDIO_TMP_DIR = path.join(os.tmpdir(), 'musicadox_cache');

if (!fs.existsSync(AUDIO_TMP_DIR)) {
  fs.mkdirSync(AUDIO_TMP_DIR, { recursive: true });
}

async function ensureYtDlpBinary() {
  try {
    if (fs.existsSync(LOCAL_YTDLP)) {
      const stats = fs.statSync(LOCAL_YTDLP);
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
      '/' +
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
    console.error('No se pudo descargar yt-dlp_linux:', err.message);
    return 'yt-dlp';
  }
}

let ytdlpReadyPromise = ensureYtDlpBinary();

setInterval(() => {
  try {
    const now = Date.now();
    for (const file of fs.readdirSync(AUDIO_TMP_DIR)) {
      const fullPath = path.join(AUDIO_TMP_DIR, file);
      const stat = fs.statSync(fullPath);
      if (now - stat.mtimeMs > 20 * 60 * 1000) {
        fs.unlinkSync(fullPath);
      }
    }
  } catch {}
}, 5 * 60 * 1000);

function findCachedAudio(safeId) {
  try {
    const files = fs.readdirSync(AUDIO_TMP_DIR);
    const match = files.find(
      (f) => f.startsWith(safeId + '.') && !f.endsWith('.part') && !f.endsWith('.ytdl')
    );
    if (!match) return null;
    const fullPath = path.join(AUDIO_TMP_DIR, match);
    if (fs.statSync(fullPath).size > 10000) {
      return fullPath;
    }
  } catch {}
  return null;
}

async function prepareAudioFile(videoId) {
  const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) throw new Error('ID inválido');

  const existing = findCachedAudio(safeId);
  if (existing) return existing;

  if (pendingDownloads.has(safeId)) {
    return pendingDownloads.get(safeId);
  }

  const downloadPromise = (async () => {
    try {
      const binPath = await ytdlpReadyPromise;
      const videoUrl = 'https://www.' + 'youtube.com' + '/watch' + '?v=' + safeId;
      const outTemplate = path.join(AUDIO_TMP_DIR, `${safeId}.%(ext)s`);

      const baseArgs = [
        '--no-warnings',
        '--no-check-certificates',
        '--no-playlist',
        '--js-runtimes', 'node',
        '-f', 'bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio',
        '-o', outTemplate,
        videoUrl
      ];

      try {
        await execFileAsync(
          binPath,
          ['--extractor-args', 'youtube:player_client=web_creator,mediaconnect', ...baseArgs],
          { timeout: 35000 }
        );
      } catch {
        await execFileAsync(binPath, baseArgs, { timeout: 35000 });
      }

      const finalFile = findCachedAudio(safeId);
      if (!finalFile) {
        throw new Error('Archivo de audio vacío o no generado');
      }

      return finalFile;
    } catch (err) {
      try {
        for (const f of fs.readdirSync(AUDIO_TMP_DIR)) {
          if (f.startsWith(safeId + '.')) {
            fs.unlinkSync(path.join(AUDIO_TMP_DIR, f));
          }
        }
      } catch {}
      throw err;
    } finally {
      pendingDownloads.delete(safeId);
    }
  })();

  pendingDownloads.set(safeId, downloadPromise);
  return downloadPromise;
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
  const videoId = req.query.id;
  if (!videoId) return res.status(400).send('Falta ID');

  console.log('Preparando audio para:', videoId);

  try {
    const filePath = await prepareAudioFile(videoId);
    const mime = filePath.endsWith('.webm') ? 'audio/webm' : 'audio/mp4';
    res.setHeader('Content-Type', mime);
    res.sendFile(filePath);
  } catch (err) {
    console.error('Error preparando audio:', videoId, err?.stderr || err?.message || err);
    if (!res.headersSent) {
      res.status(502).send('Audio temporalmente no disponible');
    }
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('Servidor Musicadox listo en puerto ' + PORT);
});
