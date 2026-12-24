import Dexie from 'dexie';

export const db = new Dexie('MusicadoxOfflineDB');

db.version(1).stores({
  tracks: '++id, title, artist, album, isOffline, isFavorite, addedAt, playCount',
  playlists: '++id, name, createdAt',
  playlistTracks: '++id, playlistId, trackId',
  settings: 'key'
});

export async function saveTrackOffline(metadata, audioBlob) {
  return await db.tracks.add({
    title: metadata.title || 'Pista Desconocida',
    artist: metadata.artist || 'Artista Desconocido',
    album: metadata.album || 'Descargas Musicadox',
    coverUrl: metadata.coverUrl || null,
    lyrics: metadata.lyrics || '',
    duration: metadata.duration || 0,
    audioBlob: audioBlob,
    isOffline: true,
    isFavorite: false,
    addedAt: Date.now(),
    playCount: 0
  });
}
