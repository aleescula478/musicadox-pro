import { searchOnlineTracks, downloadAudioWithProgress, resolveNativeAudioUrl } from './api/musicApi';

import React, { useState, useEffect, useRef } from 'react';
import {
  Home, Search, Library, Play, Pause, Heart, Plus, Settings, Shuffle,
  Wifi, WifiOff, Music, Palette, Sliders, ListPlus, Loader2, ArrowDownCircle
} from 'lucide-react';
import { db, saveTrackOffline } from './db/database';
import TrackRow from './components/TrackRow';
import BottomSheets from './components/BottomSheets';
import FullPlayer from './components/FullPlayer';
import SearchTab from './components/SearchTab';
import DownloadsTab from './components/DownloadsTab';

const THEMES = {
  nebulosa: { name: 'Nebulosa (Por defecto)', gradient: 'from-purple-900/50 via-[#09090b] to-[#09090b]', accent: 'bg-purple-600', accentText: 'text-purple-400', barColor: '#a855f7' },
  esmeralda: { name: 'Esmeralda', gradient: 'from-emerald-900/50 via-[#09090b] to-[#09090b]', accent: 'bg-emerald-500', accentText: 'text-emerald-400', barColor: '#10b981' },
  carmesi: { name: 'Carmesí', gradient: 'from-rose-900/50 via-[#09090b] to-[#09090b]', accent: 'bg-rose-600', accentText: 'text-rose-400', barColor: '#f43f5e' },
  oceano: { name: 'Océano Profundo', gradient: 'from-sky-900/50 via-[#09090b] to-[#09090b]', accent: 'bg-sky-500', accentText: 'text-sky-400', barColor: '#0ea5e9' }
};

const EQ_PRESETS = {
  normal: { name: 'Normal', bass: 0, mid: 0, treble: 0 },
  bass: { name: 'Bajos Extra', bass: 8, mid: -1, treble: 2 },
  vocal: { name: 'Vocal / Acústico', bass: -2, mid: 5, treble: 3 },
  electronic: { name: 'Electrónica', bass: 6, mid: 0, treble: 6 }
};

function parseLrcLyrics(rawText) {
  if (!rawText) return [];
  const parsed = [];
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/;
  for (const line of rawText.split('\n')) {
    const match = line.match(timeRegex);
    if (match) {
      const ms = match[3] ? parseInt(match[3].padEnd(3, '0'), 10) / 1000 : 0;
      parsed.push({ time: parseInt(match[1], 10) * 60 + parseInt(match[2], 10) + ms, text: line.replace(timeRegex, '').trim() || '♪' });
    } else if (line.trim()) {
      parsed.push({ time: null, text: line.trim() });
    }
  }
  return parsed;
}

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [libFilter, setLibFilter] = useState('all');
  const [tracks, setTracks] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const [playlistTrackIds, setPlaylistTrackIds] = useState([]);

  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('none');
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const [visualizerBars, setVisualizerBars] = useState(new Array(24).fill(12));
  const [showLyricsView, setShowLyricsView] = useState(false);
  const [lyricsDraft, setLyricsDraft] = useState('');
  const [isPocketLocked, setIsPocketLocked] = useState(false);
  const [unlockHoldProgress, setUnlockHoldProgress] = useState(0);
  const holdTimerRef = useRef(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [onlineResults, setOnlineResults] = useState([]);
  const [isSearchingOnline, setIsSearchingOnline] = useState(false);
  const [searchError, setSearchError] = useState(null);

  const [downloadQueue, setDownloadQueue] = useState([]);
  const abortControllersRef = useRef({});

  const [isFullPlayer, setIsFullPlayer] = useState(false);
  const [activeSheet, setActiveSheet] = useState(null);
  const [selectedTrackMenu, setSelectedTrackMenu] = useState(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');

  const [themeKey, setThemeKey] = useState('nebulosa');
  const [customBg, setCustomBg] = useState(null);
  const [sleepMinutes, setSleepMinutes] = useState(null);
  const [eqPreset, setEqPreset] = useState('normal');

  const audioRef = useRef(new Audio());
  const loadingTrackIdRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const filtersRef = useRef(null);
  const animFrameRef = useRef(null);

  const fileInputRef = useRef(null);
  const bgInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const theme = THEMES[themeKey] || THEMES.nebulosa;
useEffect(() => {
    loadLibrary();
    loadPlaylists();
    loadSettings();
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isPlaying || !isFullPlayer) {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      setVisualizerBars(new Array(24).fill(10));
      return;
    }
    initAudioEngine();
    const renderBars = () => {
      if (analyserRef.current) {
        const data = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(data);
        const step = Math.floor(data.length / 28);
        setVisualizerBars(Array.from({ length: 24 }, (_, i) => Math.max(10, Math.round(((data[i * step] || 0) / 255) * 100))));
      } else {
        setVisualizerBars((prev) => prev.map(() => Math.floor(15 + Math.random() * 65)));
      }
      animFrameRef.current = requestAnimationFrame(renderBars);
    };
    animFrameRef.current = requestAnimationFrame(renderBars);
    return () => { if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
  }, [isPlaying, isFullPlayer]);

  useEffect(() => {
    if (!searchQuery.trim() || !isOnline) {
      setOnlineResults([]);
      setSearchError(null);
      return;
    }
    let cancelled = false;
    const delay = setTimeout(async () => {
      setIsSearchingOnline(true);
      setSearchError(null);
      try {
        const { tracks: res } = await searchOnlineTracks(searchQuery.trim());
        if (!cancelled) {
          setOnlineResults(res);
        }
      } catch {
        if (!cancelled) {
          setSearchError('No se pudo conectar al catálogo en línea. Verifica tu internet.');
          setOnlineResults([]);
        }
      } finally {
        if (!cancelled) {
          setIsSearchingOnline(false);
        }
      }
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(delay);
    };
  }, [searchQuery, isOnline]);

  useEffect(() => {
    if (!sleepMinutes) return;
    const t = setTimeout(() => { audioRef.current.pause(); setIsPlaying(false); setSleepMinutes(null); }, sleepMinutes * 60000);
    return () => clearTimeout(t);
  }, [sleepMinutes]);

  const startUnlockHold = () => {
    let pct = 0;
    setUnlockHoldProgress(5);
    holdTimerRef.current = setInterval(() => {
      pct += 10;
      setUnlockHoldProgress(pct);
      if (pct >= 100) { clearInterval(holdTimerRef.current); setIsPocketLocked(false); setUnlockHoldProgress(0); }
    }, 120);
  };

  const cancelUnlockHold = () => { if (holdTimerRef.current) clearInterval(holdTimerRef.current); setUnlockHoldProgress(0); };

  const initAudioEngine = () => {
    if (audioCtxRef.current) { if (audioCtxRef.current.state === 'suspended') audioCtxRef.current.resume(); return; }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const src = ctx.createMediaElementSource(audioRef.current);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      const bass = ctx.createBiquadFilter(); bass.type = 'lowshelf'; bass.frequency.value = 200;
      const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1000;
      const treble = ctx.createBiquadFilter(); treble.type = 'highshelf'; treble.frequency.value = 3000;
      src.connect(bass); bass.connect(mid); mid.connect(treble); treble.connect(analyser); analyser.connect(ctx.destination);
      audioCtxRef.current = ctx; analyserRef.current = analyser; filtersRef.current = { bass, mid, treble };
    } catch {}
  };


  const applyEqPreset = (key) => {
    initAudioEngine();
    setEqPreset(key);
    const p = EQ_PRESETS[key];
    if (filtersRef.current && p) {
      filtersRef.current.bass.gain.value = p.bass;
      filtersRef.current.mid.gain.value = p.mid;
      filtersRef.current.treble.gain.value = p.treble;
    }
  };

  const cyclePlaybackRate = () => {
    const rates = [1, 1.25, 1.5, 0.85];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    audioRef.current.playbackRate = next;
  };

  const loadLibrary = async () => setTracks(await db.tracks.toArray());
  const loadPlaylists = async () => setPlaylists(await db.playlists.toArray());
  const loadSettings = async () => {
    const t = await db.settings.get('themeKey');
    const b = await db.settings.get('customBg');
    if (t) setThemeKey(t.value);
    if (b) setCustomBg(b.value);
  };

  const changeTheme = async (key) => { setThemeKey(key); await db.settings.put({ key: 'themeKey', value: key }); };

  const handleBgUpload = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => { setCustomBg(reader.result); await db.settings.put({ key: 'customBg', value: reader.result }); };
    reader.readAsDataURL(file);
  };
const handleCoverUpload = async (e) => {
    const file = e.target.files[0]; if (!file || !currentTrack) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setCurrentTrack((prev) => ({ ...prev, coverUrl: reader.result }));
      if (currentTrack.isOffline) { await db.tracks.update(currentTrack.id, { coverUrl: reader.result }); loadLibrary(); }
    };
    reader.readAsDataURL(file);
  };

  const saveTrackLyrics = async () => {
    if (!currentTrack) return;
    setCurrentTrack((prev) => ({ ...prev, lyrics: lyricsDraft }));
    if (currentTrack.isOffline) { await db.tracks.update(currentTrack.id, { lyrics: lyricsDraft }); loadLibrary(); }
    setActiveSheet(null);
  };

  const stampCurrentLineWithTime = (idx) => {
    const lines = lyricsDraft.split('\n');
    const sec = audioRef.current.currentTime || 0;
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(2).padStart(5, '0');
    lines[idx] = '[' + (m < 10 ? '0' : '') + m + ':' + s + '] ' + lines[idx].replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/g, '');
    setLyricsDraft(lines.join('\n'));
  };

  const handleImportFiles = async (e) => {
    for (const file of Array.from(e.target.files)) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
      await saveTrackOffline({ title: cleanName, artist: 'Archivo Local', album: 'Dispositivo', coverUrl: null, lyrics: '', duration: 0 }, file);
    }
    loadLibrary();
  };

  const startBackgroundDownload = async (item, e) => {
    if (e) e.stopPropagation();
    if (!item.streamUrl || downloadQueue.some((d) => d.id === item.id && d.status === 'downloading')) return;
    const ctrl = new AbortController();
    abortControllersRef.current[item.id] = ctrl;
    setDownloadQueue((prev) => [
      { id: item.id, title: item.title, artist: item.user?.name || 'Artista Online', coverUrl: item.artwork?.['480x480'] || item.artwork?.['150x150'] || null, duration: item.duration || 0, status: 'downloading', percent: 0, loadedMB: '0.0', totalMB: null },
      ...prev.filter((d) => d.id !== item.id)
    ]);
    try {
      const blob = await downloadAudioWithProgress(item.streamUrl, ({ percent, loadedMB, totalMB }) => {
        setDownloadQueue((prev) => prev.map((d) => (d.id === item.id ? { ...d, percent, loadedMB, totalMB } : d)));
      }, ctrl.signal, item.id);
      await saveTrackOffline({ title: item.title, artist: item.user?.name || 'Artista Online', album: 'Descargas Musicadox', coverUrl: item.artwork?.['480x480'] || item.artwork?.['150x150'] || null, lyrics: '', duration: item.duration || 0 }, blob);
      setDownloadQueue((prev) => prev.map((d) => (d.id === item.id ? { ...d, status: 'completed', percent: 100 } : d)));
      await loadLibrary();
    } catch (err) {
      if (err.name === 'AbortError') setDownloadQueue((prev) => prev.filter((d) => d.id !== item.id));
      else setDownloadQueue((prev) => prev.map((d) => (d.id === item.id ? { ...d, status: 'error' } : d)));
    } finally { delete abortControllersRef.current[item.id]; }
  };

  const cancelDownload = (id) => {
    if (abortControllersRef.current[id]) abortControllersRef.current[id].abort();
    setDownloadQueue((prev) => prev.filter((d) => d.id !== id));
  };

  const playTrack = async (track, isOnlineStream = false) => {
    if (!track) return;
    const audio = audioRef.current;
    if (currentTrack?.id === track.id && loadingTrackIdRef.current !== track.id && audio.getAttribute('src')) {
      if (isPlaying) { audio.pause(); setIsPlaying(false); }
      else { initAudioEngine(); audio.play().catch(() => {}); setIsPlaying(true); }
      return;
    }
    audio.pause();
    if (audio.src && audio.src.startsWith('blob:')) URL.revokeObjectURL(audio.src);
    audio.removeAttribute('src'); audio.load();
    setProgress(0); setDuration(0); loadingTrackIdRef.current = track.id;

    if (isOnlineStream || !track.audioBlob) {
      const rawTarget = track.streamUrl || track.playUrl;
      if (!rawTarget) return;

      setCurrentTrack({
        id: track.id,
        title: track.title,
        artist: track.user?.name || track.artist || 'Artista Online',
        coverUrl: track.artwork?.['480x480'] || track.artwork?.['150x150'] || track.coverUrl || null,
        streamUrl: rawTarget,
        lyrics: track.lyrics || '',
        isOffline: false,
        isFavorite: false
      });

      setIsBuffering(true);
      try {
        const streamTarget = await resolveNativeAudioUrl(track.id, rawTarget);
        if (loadingTrackIdRef.current !== track.id) return;

        loadingTrackIdRef.current = null;
        setIsBuffering(false);
        audio.crossOrigin = 'anonymous';
        audio.src = streamTarget;
        audio.playbackRate = playbackRate;
        audio.play().catch(() => {
          setIsPlaying(false);
          alert('No se pudo reproducir en vivo. Intenta descargarlo con el botón ↓.');
        });
        setIsPlaying(true);
      } catch (err) {
        loadingTrackIdRef.current = null;
        setIsBuffering(false);
        setIsPlaying(false);
        alert('Error al obtener audio: ' + (err?.message || 'Intenta descargarlo con ↓'));
      }
      return;
    }

    loadingTrackIdRef.current = null; setIsBuffering(false);
    audio.src = URL.createObjectURL(track.audioBlob); audio.playbackRate = playbackRate;
    setCurrentTrack(track);
    await db.tracks.update(track.id, { playCount: (track.playCount || 0) + 1 });
    loadLibrary(); initAudioEngine(); audio.play().catch(() => {}); setIsPlaying(true);
  };

  const playNext = () => {
    if (!tracks.length) return;
    if (isShuffle) return playTrack(tracks[Math.floor(Math.random() * tracks.length)]);
    const idx = tracks.findIndex((t) => t.id === currentTrack?.id);
    playTrack(tracks[idx === -1 ? 0 : (idx + 1) % tracks.length]);
  };

  const playPrev = () => {
    if (!tracks.length) return;
    if (audioRef.current.currentTime > 3) { audioRef.current.currentTime = 0; return; }

    const idx = tracks.findIndex((t) => t.id === currentTrack?.id);
    playTrack(tracks[idx === -1 ? 0 : (idx - 1 + tracks.length) % tracks.length]);
  };

  useEffect(() => {
    const audio = audioRef.current;
    const t = () => setProgress(audio.currentTime);
    const d = () => setDuration(audio.duration || 0);
    const e = () => { if (repeatMode === 'one') { audio.currentTime = 0; audio.play(); } else playNext(); };
    audio.addEventListener('timeupdate', t); audio.addEventListener('loadedmetadata', d); audio.addEventListener('ended', e);
    return () => { audio.removeEventListener('timeupdate', t); audio.removeEventListener('loadedmetadata', d); audio.removeEventListener('ended', e); };
  }, [currentTrack, tracks, isShuffle, repeatMode]);

  const toggleFavorite = async (track, e) => {
    if (e) e.stopPropagation();
    if (!track.isOffline) return;
    await db.tracks.update(track.id, { isFavorite: !track.isFavorite });
    if (currentTrack?.id === track.id) setCurrentTrack({ ...currentTrack, isFavorite: !track.isFavorite });
    loadLibrary();
  };

  const deleteTrack = async (id) => {
    await db.tracks.delete(id); await db.playlistTracks.where('trackId').equals(id).delete();
    if (currentTrack?.id === id) { audioRef.current.pause(); setCurrentTrack(null); setIsPlaying(false); }
    setActiveSheet(null); loadLibrary();
  };

  const createPlaylist = async () => { if (!newPlaylistName.trim()) return; await db.playlists.add({ name: newPlaylistName.trim(), createdAt: Date.now() }); setNewPlaylistName(''); loadPlaylists(); };
  const addTrackToPlaylist = async (playlistId, trackId) => { if (!(await db.playlistTracks.where({ playlistId, trackId }).first())) await db.playlistTracks.add({ playlistId, trackId }); setActiveSheet(null); };
  const openPlaylist = async (plId) => { setSelectedPlaylistId(plId); setPlaylistTrackIds((await db.playlistTracks.where('playlistId').equals(plId).toArray()).map((l) => l.trackId)); };
  const saveTrackEdit = async () => {
    if (!selectedTrackMenu || !editTitle.trim()) return;
    await db.tracks.update(selectedTrackMenu.id, { title: editTitle.trim(), artist: editArtist.trim() || 'Artista Desconocido' });
    if (currentTrack?.id === selectedTrackMenu.id) setCurrentTrack({ ...currentTrack, title: editTitle.trim(), artist: editArtist.trim() });
    setActiveSheet(null); loadLibrary();
  };

  const formatTime = (sec) => {
    if (!sec || isNaN(sec)) return '0:00';
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
    return h > 0 ? h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s : m + ':' + (s < 10 ? '0' : '') + s;
  };

  const localSearchMatches = tracks.filter((t) => t.title.toLowerCase().includes(searchQuery.toLowerCase()) || t.artist.toLowerCase().includes(searchQuery.toLowerCase()));
  const displayedLibraryTracks = tracks.filter((t) => libFilter === 'favorites' ? t.isFavorite : libFilter === 'playlist' && selectedPlaylistId ? playlistTrackIds.includes(t.id) : true).sort((a, b) => (libFilter === 'recent' ? b.addedAt - a.addedAt : 0));
  const activeDownloadsCount = downloadQueue.filter((d) => d.status === 'downloading').length;
  const parsedLyrics = parseLrcLyrics(currentTrack?.lyrics || '');
  const activeLyricIndex = parsedLyrics.reduce((acc, line, idx) => (line.time !== null && progress >= line.time ? idx : acc), -1);

  return (
    <div className="relative min-h-screen w-full bg-[#09090b] text-white flex flex-col justify-between select-none">
      {customBg ? <div className="fixed inset-0 z-0 bg-cover bg-center" style={{ backgroundImage: 'url(' + customBg + ')' }}><div className="absolute inset-0 bg-black/75 backdrop-blur-md" /></div> : <div className={'fixed inset-0 z-0 transition-colors duration-700 bg-gradient-to-b ' + theme.gradient} />}
      <input ref={fileInputRef} type="file" accept="audio/*" multiple onChange={handleImportFiles} className="hidden" />
      <input ref={bgInputRef} type="file" accept="image/*" onChange={handleBgUpload} className="hidden" />
      <input ref={coverInputRef} type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />

      <main className="relative z-10 flex-1 pb-36 px-5 pt-6 max-w-lg mx-auto w-full">
        <header className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className={'w-9 h-9 rounded-xl flex items-center justify-center shadow-lg ' + theme.accent}><Music className="w-5 h-5 text-white" /></div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-none">Musicadox</h1>
              <span className="text-[11px] text-zinc-400 flex items-center gap-1 mt-0.5">{isOnline ? <><Wifi className="w-3 h-3 text-emerald-400" /> En línea</> : <><WifiOff className="w-3 h-3 text-amber-400" /> Sin internet</>}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setActiveSheet('eq')} className="p-2.5 rounded-full glass-panel hover:bg-white/10"><Sliders className="w-4 h-4 text-zinc-200" /></button>
            <button onClick={() => setActiveSheet('themes')} className="p-2.5 rounded-full glass-panel hover:bg-white/10"><Palette className="w-4 h-4 text-zinc-200" /></button>
            <button onClick={() => setActiveSheet('settings')} className="p-2.5 rounded-full glass-panel hover:bg-white/10"><Settings className="w-4 h-4 text-zinc-200" /></button>
          </div>
        </header>

        {activeTab === 'home' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => { setActiveTab('library'); setLibFilter('favorites'); }} className="glass-panel p-3.5 rounded-2xl flex items-center gap-3 hover:bg-white/10 transition text-left">
                <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0"><Heart className="w-5 h-5 fill-current" /></div>
                <div className="overflow-hidden"><p className="font-semibold text-sm truncate">Me Gusta</p><p className="text-xs text-zinc-400">{tracks.filter(t => t.isFavorite).length} pistas</p></div>
              </button>
              <button onClick={() => { setIsShuffle(true); if (tracks.length > 0) playTrack(tracks[Math.floor(Math.random() * tracks.length)]); }} className="glass-panel p-3.5 rounded-2xl flex items-center gap-3 hover:bg-white/10 transition text-left">
                <div className={'w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0 ' + theme.accentText}><Shuffle className="w-5 h-5" /></div>
                <div className="overflow-hidden"><p className="font-semibold text-sm truncate">Mix Aleatorio</p><p className="text-xs text-zinc-400">Reproducir ya</p></div>
              </button>
            </div>
            <div className="glass-panel p-4 rounded-2xl flex items-center justify-between">
              <div><h2 className="font-semibold text-sm">Tu música sin internet</h2><p className="text-xs text-zinc-400 mt-0.5">Descarga en Buscar o importa MP3</p></div>
              <button onClick={() => fileInputRef.current?.click()} className={'px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-lg active:scale-95 transition ' + theme.accent}><Plus className="w-4 h-4" /> Cargar MP3</button>
            </div>
            <div>
              <div className="flex items-center justify-between mb-3"><h2 className="font-bold text-base">Descargadas y locales</h2><button onClick={() => setActiveTab('library')} className={'text-xs font-medium ' + theme.accentText}>Ver todo ({tracks.length})</button></div>
              {tracks.length === 0 ? (
                <div className="glass-panel rounded-2xl p-8 text-center"><Music className="w-10 h-10 text-zinc-600 mx-auto mb-2" /><p className="text-sm text-zinc-300 font-medium">Aún no tienes canciones</p><p className="text-xs text-zinc-500 mt-1">Ve a "Buscar" para descargar música o carga MP3 locales.</p></div>
              ) : (
                <div className="space-y-2">{tracks.slice(0, 6).map((track) => <TrackRow key={track.id} track={track} isActive={currentTrack?.id === track.id} isPlaying={isPlaying} theme={theme} onPlay={() => playTrack(track)} onFavorite={(e) => toggleFavorite(track, e)} onMenu={(e) => { e.stopPropagation(); setSelectedTrackMenu(track); setEditTitle(track.title); setEditArtist(track.artist); setActiveSheet('trackOptions'); }} />)}</div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'search' && <SearchTab searchQuery={searchQuery} setSearchQuery={setSearchQuery} isOnline={isOnline} localSearchMatches={localSearchMatches} currentTrack={currentTrack} isPlaying={isPlaying} theme={theme} playTrack={playTrack} toggleFavorite={toggleFavorite} openTrackMenu={(track, e) => { e.stopPropagation(); setSelectedTrackMenu(track); setEditTitle(track.title); setEditArtist(track.artist); setActiveSheet('trackOptions'); }} isSearchingOnline={isSearchingOnline} searchError={searchError} onlineResults={onlineResults} downloadQueue={downloadQueue} tracks={tracks} startBackgroundDownload={startBackgroundDownload} formatTime={formatTime} />}
        {activeTab === 'downloads' && <DownloadsTab downloadQueue={downloadQueue} setDownloadQueue={setDownloadQueue} activeDownloadsCount={activeDownloadsCount} cancelDownload={cancelDownload} theme={theme} />}

        {activeTab === 'library' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Tu Biblioteca</h2><button onClick={() => setActiveSheet('createPlaylist')} className="glass-panel px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1 hover:bg-white/10"><ListPlus className="w-3.5 h-3.5" /> Nueva Playlist</button></div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {[{ id: 'all', label: 'Todas (' + tracks.length + ')' }, { id: 'favorites', label: 'Favoritas' }, { id: 'recent', label: 'Recientes' }].map((tab) => <button key={tab.id} onClick={() => { setLibFilter(tab.id); setSelectedPlaylistId(null); }} className={'px-4 py-1.5 rounded-full text-xs font-medium transition shrink-0 ' + (libFilter === tab.id ? theme.accent + ' text-white' : 'glass-panel text-zinc-300')}>{tab.label}</button>)}
              {playlists.map((pl) => <button key={pl.id} onClick={() => { setLibFilter('playlist'); openPlaylist(pl.id); }} className={'px-4 py-1.5 rounded-full text-xs font-medium transition shrink-0 ' + (libFilter === 'playlist' && selectedPlaylistId === pl.id ? theme.accent + ' text-white' : 'glass-panel text-zinc-300')}>{pl.name}</button>)}
            </div>
            <div className="space-y-2">{displayedLibraryTracks.map((track) => <TrackRow key={track.id} track={track} isActive={currentTrack?.id === track.id} isPlaying={isPlaying} theme={theme} onPlay={() => playTrack(track)} onFavorite={(e) => toggleFavorite(track, e)} onMenu={(e) => { e.stopPropagation(); setSelectedTrackMenu(track); setEditTitle(track.title); setEditArtist(track.artist); setActiveSheet('trackOptions'); }} />)}</div>
          </div>
        )}
      </main>

      {currentTrack && !isFullPlayer && (
        <div className="fixed bottom-20 left-3 right-3 z-30 max-w-lg mx-auto">
          <div onClick={() => setIsFullPlayer(true)} className="glass-panel rounded-2xl p-2.5 shadow-2xl flex items-center justify-between cursor-pointer relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-white/10"><div className={'h-full transition-all duration-150 ' + theme.accent} style={{ width: (duration ? (progress / duration) * 100 : 0) + '%' }} /></div>
            <div className="flex items-center gap-3 overflow-hidden">
              {currentTrack.coverUrl ? <img src={currentTrack.coverUrl} alt="" className="w-10 h-10 rounded-xl object-cover shrink-0" /> : <div className={'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ' + theme.accent}><Music className="w-5 h-5 text-white" /></div>}
              <div className="overflow-hidden"><p className="text-sm font-semibold truncate">{currentTrack.title}</p><p className="text-xs text-zinc-400 truncate">{isBuffering ? 'Preparando reproducción...' : currentTrack.artist}</p></div>
            </div>
            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
              {currentTrack.isOffline && <button onClick={(e) => toggleFavorite(currentTrack, e)} className="p-2 text-zinc-300"><Heart className={'w-5 h-5 ' + (currentTrack.isFavorite ? 'fill-rose-500 text-rose-500' : '')} /></button>}
              <button onClick={() => !isBuffering && playTrack(currentTrack)} className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center active:scale-90 transition">{isBuffering ? <Loader2 className="w-4 h-4 animate-spin" /> : isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}</button>
            </div>
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-20 glass-panel border-t border-white/10">
        <div className="max-w-lg mx-auto flex justify-around py-2.5">
          {[{ id: 'home', icon: Home, label: 'Inicio' }, { id: 'search', icon: Search, label: 'Buscar' }, { id: 'downloads', icon: ArrowDownCircle, label: 'Descargas', badge: activeDownloadsCount }, { id: 'library', icon: Library, label: 'Biblioteca' }].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button key={item.id} onClick={() => setActiveTab(item.id)} className={'relative flex flex-col items-center gap-1 px-4 py-1 transition ' + (active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300')}>
                <div className="relative"><Icon className={'w-5 h-5 ' + (active ? theme.accentText : '')} />{item.badge > 0 && <span className={'absolute -top-1.5 -right-2 w-4 h-4 rounded-full text-white text-[10px] font-bold flex items-center justify-center ' + theme.accent}>{item.badge}</span>}</div>
                <span className="text-[11px] font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <FullPlayer currentTrack={currentTrack} isFullPlayer={isFullPlayer} setIsFullPlayer={setIsFullPlayer} theme={theme} isPocketLocked={isPocketLocked} setIsPocketLocked={setIsPocketLocked} unlockHoldProgress={unlockHoldProgress} startUnlockHold={startUnlockHold} cancelUnlockHold={cancelUnlockHold} progress={progress} duration={duration} formatTime={formatTime} sleepMinutes={sleepMinutes} setActiveSheet={setActiveSheet} showLyricsView={showLyricsView} setShowLyricsView={setShowLyricsView} coverInputRef={coverInputRef} setLyricsDraft={setLyricsDraft} parsedLyrics={parsedLyrics} activeLyricIndex={activeLyricIndex} audioRef={audioRef} setProgress={setProgress} visualizerBars={visualizerBars} isPlaying={isPlaying} isBuffering={isBuffering} toggleFavorite={toggleFavorite} playTrack={playTrack} playPrev={playPrev} playNext={playNext} isShuffle={isShuffle} setIsShuffle={setIsShuffle} repeatMode={repeatMode} setRepeatMode={setRepeatMode} EQ_PRESETS={EQ_PRESETS} eqPreset={eqPreset} cyclePlaybackRate={cyclePlaybackRate} playbackRate={playbackRate} />
      <BottomSheets activeSheet={activeSheet} setActiveSheet={setActiveSheet} theme={theme} lyricsDraft={lyricsDraft} setLyricsDraft={setLyricsDraft} stampCurrentLineWithTime={stampCurrentLineWithTime} saveTrackLyrics={saveTrackLyrics} progress={progress} formatTime={formatTime} EQ_PRESETS={EQ_PRESETS} eqPreset={eqPreset} applyEqPreset={applyEqPreset} THEMES={THEMES} themeKey={themeKey} changeTheme={changeTheme} bgInputRef={bgInputRef} customBg={customBg} removeCustomBg={async () => { setCustomBg(null); await db.settings.delete('customBg'); }} newPlaylistName={newPlaylistName} setNewPlaylistName={setNewPlaylistName} createPlaylist={createPlaylist} selectedTrackMenu={selectedTrackMenu} editTitle={editTitle} setEditTitle={setEditTitle} editArtist={editArtist} setEditArtist={setEditArtist} saveTrackEdit={saveTrackEdit} playlists={playlists} addTrackToPlaylist={addTrackToPlaylist} deleteTrack={deleteTrack} tracksCount={tracks.length} clearAllTracks={async () => { await db.tracks.clear(); setTracks([]); setActiveSheet(null); }} setSleepMinutes={setSleepMinutes} />
    </div>
  );
}
