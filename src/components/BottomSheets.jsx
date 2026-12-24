import React from 'react';
import { FileText, Sliders, Sparkles, Image as ImageIcon, Edit3, Trash2, CheckCircle2, Moon } from 'lucide-react';

export default function BottomSheets({
  activeSheet, setActiveSheet, theme,
  lyricsDraft, setLyricsDraft, stampCurrentLineWithTime, saveTrackLyrics, progress, formatTime,
  EQ_PRESETS, eqPreset, applyEqPreset,
  THEMES, themeKey, changeTheme, bgInputRef, customBg, removeCustomBg,
  newPlaylistName, setNewPlaylistName, createPlaylist,
  selectedTrackMenu, editTitle, setEditTitle, editArtist, setEditArtist, saveTrackEdit,
  playlists, addTrackToPlaylist, deleteTrack, tracksCount, clearAllTracks, setSleepMinutes
}) {
  if (!activeSheet) return null;

  return (
    <div onClick={() => setActiveSheet(null)} className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end justify-center">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg bg-[#141417] border-t border-white/10 rounded-t-3xl p-6 space-y-5">
        <div className="w-10 h-1 bg-zinc-700 rounded-full mx-auto -mt-2" />

        {activeSheet === 'editLyrics' && (
          <>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2"><FileText className={'w-5 h-5 ' + theme.accentText} /> Letra y Sincronizador</h3>
              <span className="text-[11px] text-zinc-400">Soporta .LRC</span>
            </div>
            <textarea rows={5} value={lyricsDraft} onChange={(e) => setLyricsDraft(e.target.value)} placeholder="Pega aquí la letra de la canción..." className="w-full glass-panel rounded-2xl p-3 text-xs text-white focus:outline-none leading-relaxed" />
            {lyricsDraft.trim() && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-zinc-400">Toca una línea mientras suena para marcar su segundo:</p>
                <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                  {lyricsDraft.split('\n').map((l, i) => l.trim() ? (
                    <button key={i} onClick={() => stampCurrentLineWithTime(i)} className="w-full text-left text-xs px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 truncate flex items-center justify-between">
                      <span className="truncate">{l}</span>
                      <span className={'text-[10px] shrink-0 ml-2 ' + theme.accentText}>Marcar {formatTime(progress)}</span>
                    </button>
                  ) : null)}
                </div>
              </div>
            )}
            <button onClick={saveTrackLyrics} className={'w-full py-3 rounded-xl text-sm font-semibold ' + theme.accent}>Guardar Letra</button>
          </>
        )}

        {activeSheet === 'eq' && (
          <>
            <h3 className="text-lg font-bold flex items-center gap-2"><Sliders className={'w-5 h-5 ' + theme.accentText} /> Ecualizador de Audio</h3>
            <div className="grid grid-cols-2 gap-2.5">
              {Object.entries(EQ_PRESETS).map(([key, p]) => (
                <button key={key} onClick={() => applyEqPreset(key)} className={'p-3.5 rounded-xl border text-left text-xs font-semibold ' + (eqPreset === key ? 'border-white bg-white/15' : 'border-white/10 bg-white/5 text-zinc-300')}>{p.name}</button>
              ))}
            </div>
          </>
        )}

        {activeSheet === 'themes' && (
          <>
            <h3 className="text-lg font-bold flex items-center gap-2"><Sparkles className={'w-5 h-5 ' + theme.accentText} /> Estilos y Fondo</h3>
            <div className="grid grid-cols-2 gap-2.5">
              {Object.entries(THEMES).map(([key, t]) => (
                <button key={key} onClick={() => changeTheme(key)} className={'p-3 rounded-xl border text-left text-xs font-medium flex items-center justify-between ' + (themeKey === key ? 'border-white bg-white/10' : 'border-white/10 bg-white/5')}>
                  <span>{t.name}</span><span className={'w-3.5 h-3.5 rounded-full ' + t.accent} />
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={() => bgInputRef.current?.click()} className="flex-1 glass-panel py-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-2"><ImageIcon className="w-4 h-4" /> Elegir fondo</button>
              {customBg && <button onClick={removeCustomBg} className="px-4 py-2.5 rounded-xl bg-rose-500/20 text-rose-400 text-xs">Quitar</button>}
            </div>
          </>
        )}

        {activeSheet === 'createPlaylist' && (
          <>
            <h3 className="text-lg font-bold">Nueva Playlist</h3>
            <input type="text" value={newPlaylistName} onChange={(e) => setNewPlaylistName(e.target.value)} placeholder="Ej. Para entrenar, Favoritas..." className="w-full glass-panel rounded-xl p-3 text-sm text-white focus:outline-none" />
            <button onClick={() => { createPlaylist(); setActiveSheet(null); }} className={'w-full py-3 rounded-xl text-sm font-semibold ' + theme.accent}>Crear Playlist</button>
          </>
        )}

        {activeSheet === 'trackOptions' && selectedTrackMenu && (
          <>
            <div className="space-y-2 border-b border-white/10 pb-4">
              <p className="text-xs text-zinc-400 flex items-center gap-1"><Edit3 className="w-3.5 h-3.5" /> Editar información</p>
              <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full glass-panel rounded-xl px-3 py-2 text-sm text-white" />
              <input type="text" value={editArtist} onChange={(e) => setEditArtist(e.target.value)} className="w-full glass-panel rounded-xl px-3 py-2 text-xs text-zinc-300" />
              <button onClick={saveTrackEdit} className={'w-full py-2 rounded-xl text-xs font-semibold ' + theme.accent}>Guardar cambios</button>
            </div>
            {playlists.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-zinc-400">Agregar a playlist:</p>
                <div className="flex flex-wrap gap-2">
                  {playlists.map((pl) => <button key={pl.id} onClick={() => addTrackToPlaylist(pl.id, selectedTrackMenu.id)} className="glass-panel px-3 py-1.5 rounded-full text-xs hover:bg-white/15">+ {pl.name}</button>)}
                </div>
              </div>
            )}
            <button onClick={() => deleteTrack(selectedTrackMenu.id)} className="w-full p-3 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center gap-2 text-sm font-medium"><Trash2 className="w-4 h-4" /> Eliminar del dispositivo</button>
          </>
        )}

        {activeSheet === 'settings' && (
          <>
            <h3 className="text-lg font-bold">Ajustes de Musicadox</h3>
            <div className="glass-panel p-4 rounded-2xl flex items-center justify-between">
              <div><p className="text-sm font-medium">Almacenamiento Offline</p><p className="text-xs text-zinc-400">{tracksCount} canciones guardadas</p></div>
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            </div>
            <button onClick={clearAllTracks} className="w-full py-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-sm font-semibold flex items-center justify-center gap-2"><Trash2 className="w-4 h-4" /> Borrar toda la biblioteca</button>
          </>
        )}

        {activeSheet === 'sleepTimer' && (
          <>
            <h3 className="text-lg font-bold flex items-center gap-2"><Moon className="w-5 h-5" /> Temporizador</h3>
            <div className="grid grid-cols-3 gap-2">
              {[15, 30, 60].map((min) => <button key={min} onClick={() => { setSleepMinutes(min); setActiveSheet(null); }} className="glass-panel py-3 rounded-xl text-sm font-semibold">{min} min</button>)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
