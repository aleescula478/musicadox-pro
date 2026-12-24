import React from 'react';
import { ArrowDownCircle, Music, X, CheckCircle2 } from 'lucide-react';

export default function DownloadsTab({ downloadQueue, setDownloadQueue, activeDownloadsCount, cancelDownload, theme }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">Gestor de Descargas</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            {activeDownloadsCount > 0 ? 'Descargando ' + activeDownloadsCount + ' archivo(s)...' : 'Todas tus descargas están al día'}
          </p>
        </div>
        {downloadQueue.some((d) => d.status !== 'downloading') && (
          <button
            onClick={() => setDownloadQueue((prev) => prev.filter((d) => d.status === 'downloading'))}
            className="glass-panel px-3 py-1.5 rounded-full text-xs text-zinc-300 hover:bg-white/10"
          >
            Limpiar historial
          </button>
        )}
      </div>

      {downloadQueue.length === 0 ? (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-2">
          <ArrowDownCircle className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-sm font-medium text-zinc-300">No hay descargas recientes</p>
          <p className="text-xs text-zinc-500">Cuando descargues canciones o mixes largos desde "Buscar", aparecerán aquí con su progreso.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {downloadQueue.map((item) => (
            <div key={item.id} className="glass-panel p-3.5 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 overflow-hidden">
                  {item.coverUrl ? (
                    <img src={item.coverUrl} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-zinc-800 flex items-center justify-center shrink-0">
                      <Music className="w-5 h-5 text-zinc-400" />
                    </div>
                  )}
                  <div className="overflow-hidden">
                    <p className="text-sm font-semibold truncate">{item.title}</p>
                    <p className="text-xs text-zinc-400 truncate">
                      {item.status === 'downloading'
                        ? 'Descargando: ' + item.loadedMB + ' MB' + (item.totalMB ? ' / ' + item.totalMB + ' MB' : '')
                        : item.status === 'completed'
                        ? 'Completada • Guardada sin internet'
                        : 'Error al descargar'}
                    </p>
                  </div>
                </div>

                {item.status === 'downloading' ? (
                  <button onClick={() => cancelDownload(item.id)} className="p-2 rounded-full bg-rose-500/15 text-rose-400 shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                ) : item.status === 'completed' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : null}
              </div>

              {item.status === 'downloading' && (
                <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                  <div className={'h-full transition-all duration-300 ' + theme.accent} style={{ width: (item.percent ?? 45) + '%' }} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
