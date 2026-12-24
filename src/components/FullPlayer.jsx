import React from 'react';
import {
  ChevronDown, Lock, Unlock, Moon, Music, Image as ImageIcon,
  Edit3, Heart, Loader2, Play, Pause, SkipBack, SkipForward,
  Shuffle, Repeat, FileText, Sliders, Gauge
} from 'lucide-react';

export default function FullPlayer({
  currentTrack, isFullPlayer, setIsFullPlayer, theme,
  isPocketLocked, setIsPocketLocked, unlockHoldProgress, startUnlockHold, cancelUnlockHold,
  progress, duration, formatTime, sleepMinutes, setActiveSheet,
  showLyricsView, setShowLyricsView, coverInputRef, setLyricsDraft, parsedLyrics, activeLyricIndex,
  audioRef, setProgress, visualizerBars, isPlaying, isBuffering,
  toggleFavorite, playTrack, playPrev, playNext, isShuffle, setIsShuffle, repeatMode, setRepeatMode,
  EQ_PRESETS, eqPreset, cyclePlaybackRate, playbackRate
}) {
  if (!isFullPlayer || !currentTrack) return null;

  return (
    <div className={'fixed inset-0 z-50 bg-[#09090b] flex flex-col justify-between p-6 max-w-lg mx-auto bg-gradient-to-b ' + theme.gradient}>
      {isPocketLocked && (
        <div className="fixed inset-0 z-60 bg-black/90 backdrop-blur-lg flex flex-col items-center justify-between p-8 text-center">
          <div className="mt-8 space-y-1">
            <span className="text-xs uppercase tracking-widest text-zinc-400">Modo Bolsillo Activo</span>
            <h3 className="text-lg font-bold truncate max-w-xs">{currentTrack.title}</h3>
            <p className="text-xs text-zinc-400">{formatTime(progress)} / {formatTime(duration)}</p>
          </div>
          <div className="flex flex-col items-center gap-4">
            <button onMouseDown={startUnlockHold} onMouseUp={cancelUnlockHold} onMouseLeave={cancelUnlockHold} onTouchStart={startUnlockHold} onTouchEnd={cancelUnlockHold} className="relative w-24 h-24 rounded-full glass-panel flex items-center justify-center active:scale-95 transition">
              <Lock className={'w-9 h-9 ' + theme.accentText} />
              {unlockHoldProgress > 0 && <div className="absolute inset-0 rounded-full border-4 border-white transition-all" style={{ opacity: unlockHoldProgress / 100 }} />}
            </button>
            <p className="text-xs text-zinc-300 font-medium">{unlockHoldProgress > 0 ? 'Desbloqueando... ' + unlockHoldProgress + '%' : 'Mantén presionado el candado para desbloquear'}</p>
          </div>
          <p className="text-[11px] text-zinc-500">Pantalla protegida contra toques accidentales</p>
        </div>
      )}

      <div className="flex items-center justify-between">
        <button onClick={() => setIsFullPlayer(false)} className="p-2 rounded-full glass-panel"><ChevronDown className="w-6 h-6" /></button>
        <span className="text-xs font-semibold uppercase tracking-widest text-zinc-400">{currentTrack.isOffline ? 'Reproduciendo Offline' : 'Streaming en Línea'}</span>
        <div className="flex items-center gap-2">
          <button onClick={() => setIsPocketLocked(true)} className="p-2 rounded-full glass-panel hover:bg-white/10"><Unlock className="w-4 h-4 text-zinc-200" /></button>
          <button onClick={() => setActiveSheet('sleepTimer')} className="p-2 rounded-full glass-panel"><Moon className={'w-4 h-4 ' + (sleepMinutes ? theme.accentText : 'text-zinc-200')} /></button>
        </div>
      </div>

      <div className="my-auto flex flex-col items-center w-full">
        {!showLyricsView ? (
          <div className="relative group mb-5">
            {currentTrack.coverUrl ? <img src={currentTrack.coverUrl} alt="" className="w-56 h-56 rounded-3xl object-cover shadow-2xl" /> : <div className={'w-56 h-56 rounded-3xl shadow-2xl flex items-center justify-center ' + theme.accent}><Music className="w-24 h-24 text-white/80" /></div>}
            <button onClick={() => coverInputRef.current?.click()} className="absolute bottom-3 right-3 p-2.5 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-white hover:bg-black transition shadow-lg"><ImageIcon className="w-4 h-4" /></button>
          </div>
        ) : (
          <div className="w-full h-56 glass-panel rounded-3xl p-4 mb-5 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-xs font-semibold text-zinc-300">Letra de la canción</span>
              <button onClick={() => { setLyricsDraft(currentTrack.lyrics || ''); setActiveSheet('editLyrics'); }} className={'text-xs font-semibold flex items-center gap-1 ' + theme.accentText}><Edit3 className="w-3.5 h-3.5" /> Editar / Sincronizar</button>
            </div>
            <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-2.5 text-center">
              {parsedLyrics.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-zinc-500 text-xs gap-2">
                  <p>No hay letra guardada para esta pista.</p>
                  <button onClick={() => { setLyricsDraft(''); setActiveSheet('editLyrics'); }} className="glass-panel px-3 py-1.5 rounded-full text-white">+ Pegar o sincronizar letra</button>
                </div>
              ) : parsedLyrics.map((line, idx) => (
                <p key={idx} onClick={() => { if (line.time !== null) { audioRef.current.currentTime = line.time; setProgress(line.time); } }} className={'text-sm transition-all duration-300 cursor-pointer ' + (idx === activeLyricIndex ? 'text-white font-bold scale-105' : 'text-zinc-400 hover:text-zinc-200')}>{line.text}</p>
              ))}
            </div>
          </div>
        )}

        <div className="w-full h-8 flex items-end justify-center gap-1 mb-4 px-4">
          {visualizerBars.map((h, i) => <div key={i} className="w-1.5 rounded-full transition-all duration-75" style={{ height: h + '%', backgroundColor: theme.barColor, opacity: isPlaying ? 0.85 : 0.25 }} />)}
        </div>

        <div className="w-full flex items-center justify-between gap-4">
          <div className="overflow-hidden">
            <h2 className="text-xl font-bold truncate">{currentTrack.title}</h2>
            <p className="text-sm text-zinc-400 truncate mt-0.5">{isBuffering ? 'Cargando audio en línea...' : currentTrack.artist}</p>
          </div>
          {currentTrack.isOffline && <button onClick={(e) => toggleFavorite(currentTrack, e)}><Heart className={'w-6 h-6 ' + (currentTrack.isFavorite ? 'fill-rose-500 text-rose-500' : 'text-zinc-400')} /></button>}
        </div>

        <div className="w-full mt-5">
          <input type="range" min={0} max={duration || 100} value={progress} onChange={(e) => { const v = Number(e.target.value); audioRef.current.currentTime = v; setProgress(v); }} className="w-full accent-white h-1.5 bg-white/20 rounded-lg cursor-pointer" />
          <div className="flex justify-between text-xs text-zinc-400 mt-1.5"><span>{formatTime(progress)}</span><span>{formatTime(duration)}</span></div>
        </div>

        <div className="w-full flex items-center justify-between mt-5 px-2">
          <button onClick={() => setIsShuffle(!isShuffle)} className={isShuffle ? theme.accentText : 'text-zinc-500'}><Shuffle className="w-5 h-5" /></button>
          <button onClick={playPrev} className="p-3 text-white active:scale-90 transition"><SkipBack className="w-7 h-7 fill-current" /></button>
          <button onClick={() => !isBuffering && playTrack(currentTrack)} className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-xl active:scale-95 transition">
            {isBuffering ? <Loader2 className="w-7 h-7 animate-spin" /> : isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ml-1" />}
          </button>
          <button onClick={playNext} className="p-3 text-white active:scale-90 transition"><SkipForward className="w-7 h-7 fill-current" /></button>
          <button onClick={() => setRepeatMode(repeatMode === 'none' ? 'all' : repeatMode === 'all' ? 'one' : 'none')} className={repeatMode !== 'none' ? theme.accentText : 'text-zinc-500'}><Repeat className="w-5 h-5" /></button>
        </div>
      </div>

      <div className="flex items-center justify-around pt-3 border-t border-white/10">
        <button onClick={() => setShowLyricsView(!showLyricsView)} className={'flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full transition ' + (showLyricsView ? theme.accent + ' text-white' : 'text-zinc-400 hover:text-white')}><FileText className="w-4 h-4" /> Letra</button>
        <button onClick={() => setActiveSheet('eq')} className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white px-3 py-1.5 rounded-full"><Sliders className="w-4 h-4" /> EQ: {EQ_PRESETS[eqPreset].name}</button>
        <button onClick={cyclePlaybackRate} className="flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white px-3 py-1.5 rounded-full"><Gauge className="w-4 h-4" /> {playbackRate}x</button>
      </div>
    </div>
  );
}
