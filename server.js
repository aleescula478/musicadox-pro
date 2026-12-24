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

async function downloadWithFallback(url, outputTemplate) {
  const strategies = [
    { format: 'bestaudio/best', extractorArgs: 'youtube:player_client=tv_embedded,web' },
    { format: 'bestaudio/best', extractorArgs: 'youtube:player_client=mweb,ios' },
    { format: 'bestaudio/best', extractorArgs: 'youtube:player_client=android_vr' },
    { format: 'bestaudio/best' }
  ];

  for (const opts of strategies) {
    try {
      await youtubedl(url, {
        ...opts,
        output: outputTemplate,
        noPlaylist: true,
        noWarnings: true,
        noCheckCertificates: true,
        geoBypass: true
      });
      return true;
    } catch (e) {
      console.warn('Estrategia fallida:', opts.extractorArgs || 'default', e.stderr || e.message);
    }
  }
  return false;
}

app.get('/api/stream', async (req, res) => {
  const videoId = req.query.id;
  if (!videoId) return res.status(400).send('Falta ID');

  const url = 'https://www.' + 'youtube.com' + '/watch?v=' + videoId;
  const outputTemplate = path.join(tempDir, videoId + '.%(ext)s');

  console.log('Procesando audio ID:', videoId);

  try {
    let filePath = findDownloadedFile(videoId);

    if (!filePath) {
      await downloadWithFallback(url, outputTemplate);
      filePath = findDownloadedFile(videoId);
    }

    if (!filePath) {
      return res.status(500).send('No se generó el archivo de audio');
    }

    console.log('Enviando audio listo:', path.basename(filePath));
    res.sendFile(filePath, () => {
      setTimeout(() => {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }, 15 * 60 * 1000);
    });
  } catch (err) {
    console.error('Error en stream:', err);
    res.status(500).send('No se pudo procesar el audio');
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log('Servidor Musicadox listo en puerto ' + PORT);
});
