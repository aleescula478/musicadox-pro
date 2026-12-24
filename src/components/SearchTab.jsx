import React from 'react';
import { Search, X, WifiOff, Globe, Loader2, Music, CheckCircle2, Download } from 'lucide-react';
import TrackRow from './TrackRow';

export default function SearchTab({
  searchQuery, setSearchQuery, isOnline, localSearchMatches, currentTrack, isPlaying, theme,
  playTrack, toggleFavorite, openTrackMenu, isSearchingOnline, searchError, onlineResults,
  downloadQueue, tracks, startBackgroundDownload, formatTime
}) {
  return (
    <div className="space-y-5">
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={isOnline ? 'Buscar canciones, sets largos o artistas...' : 'Buscar en tu música sin internet...'}
          className="w-full glass-panel rounded-full py-3 pl-11 pr-10 text-sm text-white placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-white/20"
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery('')} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {!isOnline && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 flex items-center gap-2.5 text-xs text-amber-200">
          <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
          <span>Sin internet. Mostrando únicamente tus canciones guardadas en el dispositivo.</span>
        </div>
      )}

      {searchQuery && localSearchMatches.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">En tu dispositivo ({localSearchMatches.length})</h3>
          <div className="space-y-2">
            {localSearchMatches.map((track) => (
              <TrackRow
                key={track.id} track={track} isActive={currentTrack?.id === track.id} isPlaying={isPlaying} theme={theme}
                onPlay={() => playTrack(track)} onFavorite={(e) => toggleFavorite(track, e)} onMenu={(e) => openTrackMenu(track, e)}
              />
            ))}
          </div>
        </div>
      )}

      {isOnline && searchQuery && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" /> Resultados en línea
          </h3>

          {isSearchingOnline ? (
            <div className="py-10 flex flex-col items-center text-zinc-400 text-xs gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
              <span>Buscando música en la red...</span>
            </div>
          ) : searchError ? (
            <p className="text-xs text-rose-400 text-center py-6">{searchError}</p>
          ) : onlineResults.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-6">No se encontraron pistas con ese nombre.</p>
          ) : (
            <div className="space-y-2">
              {onlineResults.map((item) => {
                const qItem = downloadQueue.find((d) => d.id === item.id);
                const isDownloading = qItem?.status === 'downloading';
                const saved = tracks.some((t) => t.title === item.title) || qItem?.status === 'completed';

                return (
                  <div key={item.id} onClick={() => playTrack(item, true)} className="p-2.5 rounded-2xl glass-panel flex items-center justify-between gap-3 cursor-pointer hover:bg-white/10 transition">
                    <div className="flex items-center gap-3 overflow-hidden">
                      {item.artwork?.['150x150'] ? (
                        <img src={item.artwork['150x150']} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-zinc-800 flex items-center justify-center shrink-0"><Music className="w-5 h-5 text-zinc-400" /></div>
                      )}
                      <div className="overflow-hidden">
                        <p className="text-sm font-semibold truncate">{item.title}</p>
                        <p className="text-xs text-zinc-400 truncate">{(item.user?.name || 'Artista') + ' • ' + formatTime(item.duration)}</p>
                      </div>
                    </div>

                    <button
                      onClick={(e) => startBackgroundDownload(item, e)}
                      disabled={isDownloading || saved}
                      className={'px-3 py-2 rounded-full shrink-0 transition flex items-center gap-1.5 text-xs font-medium ' + (saved ? 'bg-emerald-500/20 text-emerald-400' : isDownloading ? 'bg-purple-500/20 text-purple-300' : 'bg-white/10 hover:bg-white/20 text-white')}
                    >
                      {isDownloading ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /><span>{qItem?.percent != null ? qItem.percent + '%' : '...'}</span></> : saved ? <CheckCircle2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
