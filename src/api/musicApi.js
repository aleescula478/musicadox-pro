export const SERVER_URL = 'https://musicadox-pro' + '.onrender.com';

export async function searchOnlineTracks(query) {
  const cleanQuery = (query || '').trim();
  if (!cleanQuery) return { tracks: [], host: 'server' };

  const searchUrl = SERVER_URL + '/api/search?q=' + encodeURIComponent(cleanQuery);

  // Hasta 2 intentos por si Render estaba despertando (cold start)
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(searchUrl);
      if (res.ok) {
        const json = await res.json();
        const tracks = (json.tracks || []).map((item) => ({
          ...item,
          playUrl: SERVER_URL + '/api/stream?id=' + item.id,
          streamUrl: SERVER_URL + '/api/stream?id=' + item.id
        }));
        return { tracks, host: 'server' };
      }
    } catch (err) {
      if (attempt === 2) throw new Error('No se pudo conectar con el servidor');
      await new Promise((r) => setTimeout(r, 2000));
    }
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
