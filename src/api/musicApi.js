export const SERVER_URL = 'https://musicadox-pro' + '.onrender.com';

const FALLBACK_NODES = [
  'https://discoveryprovider.' + 'audius.co',
  'https://discoveryprovider2.' + 'audius.co'
];

export async function searchOnlineTracks(query) {
  try {
    const res = await fetch(SERVER_URL + '/api/search?q=' + encodeURIComponent(query));
    if (res.ok) {
      const json = await res.json();
      if (json.tracks && json.tracks.length > 0) {
        const tracks = json.tracks.map((item) => ({
          ...item,
          playUrl: SERVER_URL + '/api/stream?id=' + item.id,
          streamUrl: SERVER_URL + '/api/stream?id=' + item.id
        }));
        return { tracks, host: 'server' };
      }
    }
  } catch {}

  for (const node of FALLBACK_NODES) {
    try {
      const url = node + '/v1/tracks/search?query=' + encodeURIComponent(query) + '&app_name=Musicadox';
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = await res.json();
      const tracks = (json.data || []).map((item) => {
        const directStream = node + '/v1/tracks/' + item.id + '/stream?app_name=Musicadox';
        return {
          id: String(item.id),
          title: item.title,
          user: { name: item.user?.name || 'Artista' },
          artwork: {
            '150x150': item.artwork?.['150x150'] || null,
            '480x480': item.artwork?.['480x480'] || item.artwork?.['150x150'] || null
          },
          playUrl: directStream,
          streamUrl: directStream,
          duration: item.duration || 0
        };
      });
      return { tracks, host: node };
    } catch {}
  }

  throw new Error('No se pudo conectar');
}

export async function downloadAudioWithProgress(streamUrl, onProgress, signal) {
  const response = await fetch(streamUrl, { signal });
  if (!response.ok) throw new Error('Error al descargar el audio');

  const contentLength = response.headers.get('content-length');
  const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;

  if (!response.body) {
    const blob = await response.blob();
    if (!blob || blob.size === 0) throw new Error('Archivo vacío');
    if (onProgress) onProgress({ percent: 100, loadedMB: (blob.size / 1048576).toFixed(1), totalMB: (blob.size / 1048576).toFixed(1) });
    return blob;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let receivedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    receivedBytes += value.length;

    if (onProgress) {
      const loadedMB = (receivedBytes / 1048576).toFixed(1);
      const totalMB = totalBytes ? (totalBytes / 1048576).toFixed(1) : null;
      const percent = totalBytes ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : null;
      onProgress({ percent, loadedMB, totalMB });
    }
  }

  const blob = new Blob(chunks, { type: response.headers.get('content-type') || 'audio/mp4' });
  if (blob.size === 0) throw new Error('Archivo vacío');
  if (onProgress) onProgress({ percent: 100, loadedMB: (blob.size / 1048576).toFixed(1), totalMB: (blob.size / 1048576).toFixed(1) });
  return blob;
}
