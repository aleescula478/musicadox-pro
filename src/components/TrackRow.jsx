import React from 'react';
import { Volume2, Music, CheckCircle2, Heart, MoreVertical } from 'lucide-react';

export default function TrackRow({ track, isActive, isPlaying, theme, onPlay, onFavorite, onMenu }) {
  return (
    <div
      onClick={onPlay}
      className={'p-2.5 rounded-2xl flex items-center justify-between gap-3 cursor-pointer transition ' + (isActive ? 'bg-white/15' : 'hover:bg-white/5')}
    >
      <div className="flex items-center gap-3 overflow-hidden">
        {track.coverUrl ? (
          <img src={track.coverUrl} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
        ) : (
          <div className={'w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ' + (isActive ? theme.accent : 'bg-zinc-800')}>
            {isActive && isPlaying ? <Volume2 className="w-5 h-5 text-white animate-pulse" /> : <Music className="w-5 h-5 text-zinc-400" />}
          </div>
        )}
        <div className="overflow-hidden">
          <p className={'text-sm font-semibold truncate ' + (isActive ? theme.accentText : 'text-white')}>{track.title}</p>
          <p className="text-xs text-zinc-400 truncate flex items-center gap-1 mt-0.5">
            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
            <span>{track.artist}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button onClick={onFavorite} className="p-2 text-zinc-400 hover:text-white">
          <Heart className={'w-4 h-4 ' + (track.isFavorite ? 'fill-rose-500 text-rose-500' : '')} />
        </button>
        <button onClick={onMenu} className="p-2 text-zinc-400 hover:text-white">
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
