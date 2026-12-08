import {
  CheckCircle2,
  Heart,
  Home,
  ListMusic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchArtist,
  fetchCollection,
  fetchExplore,
  fetchHome,
  fetchLyrics,
  fetchRadioQueue,
  resolveStream,
  searchMusic,
  searchSuggestions,
} from './api/opentune';
import { DspAudioEngine, EQ_PRESETS, REMIX_CONFIGS } from './audio/dspEngine';
import { cacheTrackAudio, getCachedTrackBlobUrl, removeCachedTrack } from './audio/offlineCache';
import { ArtistView } from './components/ArtistView';
import { CollectionView } from './components/CollectionView';
import { FullScreenPlayer } from './components/FullScreenPlayer';
import { PlayerBar, type SidePanelTab } from './components/PlayerBar';
import { RadioView } from './components/RadioView';
import { SettingsView } from './components/SettingsView';
import { SidePanel } from './components/SidePanel';
import { Sidebar } from './components/Sidebar';
import { TogetherView } from './components/TogetherView';
import { TrackRow } from './components/TrackRow';
import { useLocalStorage } from './hooks/useLocalStorage';
import type {
  ArtistPage,
  CollectionPage,
  HomeShelf,
  LocalPlaylist,
  LyricsResult,
  NavView,
  RemixPreset,
  RepeatMode,
  SavedCollection,
  SearchResponse,
  ShelfItem,
  Song,
} from './types/music';

const BROWSE_CATEGORIES = [
  { label: 'Bollywood Hits', query: 'Bollywood Top Songs', color: '#E8115B' },
  { label: 'Global Pop', query: 'Global Pop Hits', color: '#148A08' },
  { label: 'Indie & Acoustic', query: 'Indie Acoustic Chill', color: '#8D67AB' },
  { label: 'Hip-Hop Central', query: 'Hip Hop Rap Hits', color: '#BA5D07' },
  { label: 'Punjabi Beats', query: 'Punjabi Top Hits', color: '#E13300' },
  { label: 'Lo-Fi Study', query: 'Lofi Beats Study', color: '#1E3264' },
  { label: 'Workout Energy', query: 'Workout Gym Music', color: '#503750' },
  { label: 'Late Night R&B', query: 'Late Night R&B Chill', color: '#27856B' },
];

type LibraryFilter = 'playlists' | 'liked' | 'saved' | 'offline' | 'history';

export default function App() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const dspRef = useRef<DspAudioEngine>(new DspAudioEngine());
  const objectUrlRef = useRef<string | null>(null);
  // Opening Search puts the cursor in the box so keyboard users can type at once. Only with a
  // mouse/trackpad: on a touch screen it would throw the on-screen keyboard over the page.
  const focusSearchInput = useCallback((el: HTMLInputElement | null) => {
    if (el && window.matchMedia('(pointer: fine)').matches) el.focus();
  }, []);
  const bcRef = useRef<BroadcastChannel | null>(null);

  const [navView, setNavView] = useState<NavView>('home');
  const [homeFilter, setHomeFilter] = useState<'all' | 'music' | 'explore'>('all');
  const [sideTab, setSideTab] = useState<SidePanelTab | null>('lyrics');
  const [fullscreen, setFullscreen] = useState(false);

  // Catalog & subpages
  const [shelves, setShelves] = useState<HomeShelf[]>([]);
  const [homeCont, setHomeCont] = useState<string | null>(null);
  const [exploreShelves, setExploreShelves] = useState<HomeShelf[]>([]);
  const [homeLoading, setHomeLoading] = useState(true);
  const [homeError, setHomeError] = useState<string | null>(null);

  const [activeCollection, setActiveCollection] = useState<CollectionPage | null>(null);
  const [activeArtist, setActiveArtist] = useState<ArtistPage | null>(null);
  const [activeLocalPlaylistId, setActiveLocalPlaylistId] = useState<string | null>(null);

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchData, setSearchData] = useState<SearchResponse | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Persisted user library
  const [likedSongs, setLikedSongs] = useLocalStorage<Song[]>('niklisten:liked', []);
  const [recentHistory, setRecentHistory] = useLocalStorage<Song[]>('niklisten:history', []);
  const [playlists, setPlaylists] = useLocalStorage<LocalPlaylist[]>('niklisten:playlists', []);
  const [savedCollections, setSavedCollections] = useLocalStorage<SavedCollection[]>('niklisten:saved', []);
  const [offlineIds, setOfflineIds] = useLocalStorage<string[]>('niklisten:offline', []);
  const [offlineSongs, setOfflineSongs] = useLocalStorage<Song[]>('niklisten:offline-songs', []);
  const [recentSearches, setRecentSearches] = useLocalStorage<string[]>('niklisten:searches', []);
  const [useSaavnAddon, setUseSaavnAddon] = useLocalStorage<boolean>('niklisten:saavn-addon', true);

  // Audio DSP & Player Settings
  const [queue, setQueue] = useState<Song[]>([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [positionSec, setPositionSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [volume, setVolume] = useLocalStorage<number>('niklisten:vol', 0.88);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useLocalStorage<RepeatMode>('niklisten:repeat', 'off');
  const [autoplay, setAutoplay] = useLocalStorage<boolean>('niklisten:autoplay', true);
  const [streamLabel, setStreamLabel] = useState('');
  const [playerError, setPlayerError] = useState<string | null>(null);

  const [remix, setRemix] = useLocalStorage<RemixPreset>('niklisten:remix', 'normal');
  const [eqPreset, setEqPreset] = useLocalStorage<string>('niklisten:eq-preset', 'Flat');
  const [eqGains, setEqGains] = useLocalStorage<number[]>('niklisten:eq-gains', EQ_PRESETS.Flat);
  const [crossfadeSec, setCrossfadeSec] = useLocalStorage<number>('niklisten:crossfade', 3);
  const [normalizeAudio, setNormalizeAudio] = useLocalStorage<boolean>('niklisten:normalize', true);
  const [speed, setSpeed] = useState(1);
  const [keepPitch, setKeepPitch] = useState(true);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  // Lyrics & Modals & Listen Together
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('playlists');
  const [playlistModalSong, setPlaylistModalSong] = useState<Song | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const playSeqRef = useRef(0);

  const [roomCode, setRoomCode] = useState('');
  const [inRoom, setInRoom] = useState(false);
  const [roomEvents, setRoomEvents] = useState<string[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2800);
  }, []);

  const likedSet = useMemo(() => new Set(likedSongs.map((s) => s.videoId)), [likedSongs]);
  const offlineSet = useMemo(() => new Set(offlineIds), [offlineIds]);
  const savedSet = useMemo(() => new Set(savedCollections.map((c) => c.browseId)), [savedCollections]);
  const currentSong = queue[queueIndex] ?? null;

  // Initial Home + Explore fetch
  const loadHomeData = useCallback(async () => {
    setHomeLoading(true);
    setHomeError(null);
    try {
      const [h, ex] = await Promise.all([fetchHome(), fetchExplore().catch(() => ({ shelves: [], moods: [] }))]);
      setShelves(h.shelves);
      setHomeCont(h.continuation);
      setExploreShelves(ex.shelves);
    } catch (e) {
      setHomeError(e instanceof Error ? e.message : 'Unable to reach InnerTube API');
    } finally {
      setHomeLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHomeData();
  }, [loadHomeData]);

  // Suggestions debounce
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      void searchSuggestions(searchQuery).then(setSuggestions).catch(() => setSuggestions([]));
    }, 240);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // DSP parameter sync
  useEffect(() => {
    const dsp = dspRef.current;
    const cfg = REMIX_CONFIGS[remix];
    dsp.applyEq(eqGains);
    dsp.applyBassBoost(cfg.bassBoostDb);
    dsp.applyReverb(cfg.reverbWet);
    dsp.set8DPanning(cfg.panner8D);
    dsp.setVolume(muted ? 0 : volume);

    if (audioRef.current) {
      const targetRate = remix === 'normal' ? speed : cfg.rate;
      const targetPitch = remix === 'normal' ? keepPitch : cfg.preservesPitch;
      audioRef.current.playbackRate = targetRate;
      (audioRef.current as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = targetPitch;
    }
  }, [remix, eqGains, volume, muted, speed, keepPitch]);

  // Sleep Timer Countdown & Fade
  useEffect(() => {
    if (!sleepEndAt) {
      setSleepRemainingSec(null);
      dspRef.current.setFade(1);
      return;
    }
    const id = setInterval(() => {
      const rem = Math.max(0, Math.round((sleepEndAt - Date.now()) / 1000));
      setSleepRemainingSec(rem);
      if (rem <= 10) {
        dspRef.current.setFade(rem / 10);
      } else {
        dspRef.current.setFade(1);
      }
      if (rem === 0) {
        audioRef.current?.pause();
        setPlaying(false);
        setSleepEndAt(null);
        setSleepRemainingSec(null);
        dspRef.current.setFade(1);
      }
    }, 500);
    return () => clearInterval(id);
  }, [sleepEndAt]);

  // Load & Play Track
  const loadTrack = useCallback(
    async (song: Song) => {
      const audio = audioRef.current;
      if (!audio) return;

      const seq = ++playSeqRef.current;
      audio.pause();
      setPlayerError(null);
      setBuffering(true);
      setPositionSec(0);
      setDurationSec(0);
      setLyrics(null);

      // Update recent history
      setRecentHistory((prev) => [song, ...prev.filter((x) => x.videoId !== song.videoId)].slice(0, 40));

      // MediaSession metadata (for lock screen & iOS Control Center)
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: song.title,
          artist: song.artist,
          album: song.albumName ?? 'Nik Listen',
          artwork: song.thumbnailUrl ? [{ src: song.thumbnailUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
        });
      }

      // Fetch synced lyrics in parallel
      if (!song.radioStreamUrl) {
        setLyricsLoading(true);
        void fetchLyrics(song)
          .then(setLyrics)
          .catch(() => setLyrics(null))
          .finally(() => setLyricsLoading(false));
      }

      try {
        dspRef.current.attach(audio);
        await dspRef.current.resume();

        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }

        let srcUrl = '';
        if (song.radioStreamUrl) {
          srcUrl = song.radioStreamUrl;
          setStreamLabel('Live Radio');
          dspRef.current.setLoudnessDb(null, false);
        } else {
          const cachedUrl = await getCachedTrackBlobUrl(song.videoId);
          if (cachedUrl) {
            objectUrlRef.current = cachedUrl;
            srcUrl = cachedUrl;
            setStreamLabel('Offline Cache');
            dspRef.current.setLoudnessDb(null, false);
          } else {
            // Every song plays from JioSaavn; YouTube audio isn't used on the web.
            const info = await resolveStream(song, useSaavnAddon);
            srcUrl = info.playUrl;
            setStreamLabel('JioSaavn 320kbps AAC');
            dspRef.current.setLoudnessDb(null, false);
          }
        }

        if (seq !== playSeqRef.current) return;
        audio.src = srcUrl;
        const cfg = REMIX_CONFIGS[remix];
        audio.playbackRate = remix === 'normal' ? speed : cfg.rate;
        (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch =
          remix === 'normal' ? keepPitch : cfg.preservesPitch;

        await audio.play();
        if (seq !== playSeqRef.current) return;
        setPlaying(true);

        if (inRoom && bcRef.current) {
          bcRef.current.postMessage({ type: 'track', song, at: Date.now() });
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Playback failed';
        const isAbort =
          (e instanceof DOMException && e.name === 'AbortError') ||
          msg.toLowerCase().includes('aborted') ||
          seq !== playSeqRef.current;
        if (isAbort) return;
        setPlaying(false);
        setPlayerError(msg);
        showToast(msg);
      } finally {
        if (seq === playSeqRef.current) {
          setBuffering(false);
        }
      }
    },
    [inRoom, keepPitch, normalizeAudio, remix, setRecentHistory, showToast, speed, useSaavnAddon],
  );

  const playSongs = useCallback(
    (songs: Song[], startIndex = 0) => {
      if (!songs.length) return;
      const clamped = Math.max(0, Math.min(startIndex, songs.length - 1));
      setQueue(songs);
      setQueueIndex(clamped);
      void loadTrack(songs[clamped]);

      // If starting a single song, append YouTube Music Radio automatically (OpenTune behavior)
      if (songs.length === 1 && autoplay && !songs[0].radioStreamUrl) {
        void fetchRadioQueue(songs[0].videoId)
          .then((radioTracks) => {
            const extra = radioTracks.filter((r) => r.videoId !== songs[0].videoId);
            if (extra.length) {
              setQueue((prev) => (prev.length === 1 && prev[0].videoId === songs[0].videoId ? [songs[0], ...extra] : prev));
            }
          })
          .catch(() => {});
      }
    },
    [autoplay, loadTrack],
  );

  const playNext = useCallback(async (fromEnded = false) => {
    if (!queue.length) return;
    if (repeatMode === 'one' && fromEnded) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        await audioRef.current.play().catch(() => {});
      }
      return;
    }
    if (shuffle && queue.length > 1) {
      let rand = queueIndex;
      while (rand === queueIndex) {
        rand = Math.floor(Math.random() * queue.length);
      }
      setQueueIndex(rand);
      void loadTrack(queue[rand]);
      return;
    }
    if (queueIndex + 1 < queue.length) {
      const nxt = queueIndex + 1;
      setQueueIndex(nxt);
      void loadTrack(queue[nxt]);
      return;
    }
    if (repeatMode === 'all') {
      setQueueIndex(0);
      void loadTrack(queue[0]);
      return;
    }
    if (autoplay && currentSong && !currentSong.radioStreamUrl) {
      try {
        const more = await fetchRadioQueue(currentSong.videoId);
        const fresh = more.filter((m) => !queue.some((q) => q.videoId === m.videoId));
        if (fresh.length) {
          const nextIdx = queue.length;
          const updated = [...queue, ...fresh];
          setQueue(updated);
          setQueueIndex(nextIdx);
          void loadTrack(updated[nextIdx]);
          return;
        }
      } catch {
        // stop cleanly
      }
    }
    setPlaying(false);
  }, [autoplay, currentSong, loadTrack, queue, queueIndex, repeatMode, shuffle]);

  const playPrev = useCallback(() => {
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    if (queueIndex > 0) {
      const prevIdx = queueIndex - 1;
      setQueueIndex(prevIdx);
      void loadTrack(queue[prevIdx]);
    }
  }, [loadTrack, queue, queueIndex]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void dspRef.current.resume();
      void audio.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      audio.pause();
      setPlaying(false);
    }
  }, []);

  // Crossfade ramp + audio event listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      const pos = audio.currentTime || 0;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      setPositionSec(pos);
      setDurationSec(dur);
      if (crossfadeSec > 0 && dur > crossfadeSec + 2) {
        const remaining = dur - pos;
        if (remaining < crossfadeSec) {
          dspRef.current.setFade(Math.max(0.1, remaining / crossfadeSec));
        } else if (!sleepEndAt) {
          dspRef.current.setFade(1);
        }
      }
    };
    const onEnded = () => {
      dspRef.current.setFade(1);
      void playNext(true);
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
    };
  }, [crossfadeSec, playNext, sleepEndAt]);

  // Listen Together BroadcastChannel
  useEffect(() => {
    if (!inRoom || !roomCode) {
      bcRef.current?.close();
      bcRef.current = null;
      return;
    }
    const ch = new BroadcastChannel(`nik-listen-room:${roomCode}`);
    bcRef.current = ch;
    ch.postMessage({ type: 'join', at: Date.now() });
    ch.onmessage = (ev) => {
      const msg = ev.data as { type?: string; song?: Song };
      if (msg.type === 'join') {
        setRoomEvents((prev) => [`Peer joined room at ${new Date().toLocaleTimeString()}`, ...prev].slice(0, 12));
      } else if (msg.type === 'track' && msg.song) {
        setRoomEvents((prev) => [`Synced: ${msg.song?.title} (${msg.song?.artist})`, ...prev].slice(0, 12));
        playSongs([msg.song], 0);
      }
    };
    return () => {
      ch.close();
    };
  }, [inRoom, playSongs, roomCode]);

  const toggleLike = useCallback(
    (song: Song) => {
      setLikedSongs((prev) =>
        prev.some((s) => s.videoId === song.videoId)
          ? prev.filter((s) => s.videoId !== song.videoId)
          : [song, ...prev],
      );
    },
    [setLikedSongs],
  );

  const addToQueue = useCallback(
    (song: Song) => {
      setQueue((prev) => (prev.length ? [...prev, song] : [song]));
      showToast(`Added "${song.title}" to queue`);
    },
    [showToast],
  );

  const downloadOffline = useCallback(
    async (song: Song) => {
      if (offlineSet.has(song.videoId)) {
        await removeCachedTrack(song.videoId);
        setOfflineIds((prev) => prev.filter((id) => id !== song.videoId));
        setOfflineSongs((prev) => prev.filter((s) => s.videoId !== song.videoId));
        showToast(`Removed "${song.title}" from offline vault`);
        return;
      }
      try {
        showToast(`Caching "${song.title}" for offline playback...`);
        const info = await resolveStream(song, useSaavnAddon);
        await cacheTrackAudio(song.videoId, info.playUrl);
        setOfflineIds((prev) => [song.videoId, ...prev.filter((id) => id !== song.videoId)]);
        setOfflineSongs((prev) => [song, ...prev.filter((s) => s.videoId !== song.videoId)]);
        showToast(`Saved "${song.title}" offline`);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Offline cache failed');
      }
    },
    [offlineSet, setOfflineIds, setOfflineSongs, showToast, useSaavnAddon],
  );

  const openCollection = useCallback(async (browseId: string) => {
    try {
      const col = await fetchCollection(browseId);
      setActiveArtist(null);
      setActiveLocalPlaylistId(null);
      setActiveCollection(col);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not open album/playlist');
    }
  }, [showToast]);

  const openArtist = useCallback(async (browseId: string) => {
    try {
      const art = await fetchArtist(browseId);
      setActiveCollection(null);
      setActiveLocalPlaylistId(null);
      setActiveArtist(art);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not open artist');
    }
  }, [showToast]);

  const handleOpenItem = useCallback(
    (item: ShelfItem) => {
      if (item.browseId) {
        if (item.browseId.startsWith('UC') || item.browseId.startsWith('FEmusic_library_privately_owned_artist')) {
          void openArtist(item.browseId);
        } else {
          void openCollection(item.browseId);
        }
      } else if (item.song) {
        playSongs([item.song], 0);
      } else if (item.videoId) {
        playSongs(
          [
            {
              videoId: item.videoId,
              title: item.title,
              artist: item.subtitle,
              thumbnailUrl: item.thumbnailUrl,
              isExplicit: item.explicit,
            },
          ],
          0,
        );
      }
    },
    [openArtist, openCollection, playSongs],
  );

  const runSearch = useCallback(
    async (q: string) => {
      const cleaned = q.trim();
      if (!cleaned) return;
      setSearchQuery(cleaned);
      setNavView('search');
      setActiveCollection(null);
      setActiveArtist(null);
      setActiveLocalPlaylistId(null);
      setSearchLoading(true);
      setRecentSearches((prev) => [cleaned, ...prev.filter((x) => x !== cleaned)].slice(0, 12));
      try {
        const res = await searchMusic(cleaned);
        setSearchData(res);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Search failed');
      } finally {
        setSearchLoading(false);
      }
    },
    [setRecentSearches, showToast],
  );

  const createNewPlaylist = useCallback(
    (nameInput?: string, initialSong?: Song) => {
      const name = (nameInput ?? window.prompt('Playlist name:', 'Nik Mix') ?? '').trim();
      if (!name) return;
      const newPl: LocalPlaylist = {
        id: `pl-${Date.now()}`,
        name,
        createdAt: Date.now(),
        songs: initialSong ? [initialSong] : [],
      };
      setPlaylists((prev) => [newPl, ...prev]);
      showToast(`Created "${name}"`);
    },
    [setPlaylists, showToast],
  );

  const shortcuts: Array<{ title: string; image?: string | null; isLiked?: boolean; onClick: () => void }> = useMemo(() => {
    const base: Array<{ title: string; image?: string | null; isLiked?: boolean; onClick: () => void }> = [
      {
        title: `Liked Songs (${likedSongs.length})`,
        isLiked: true,
        onClick: () => {
          setNavView('library');
          setLibraryFilter('liked');
          setActiveCollection(null);
          setActiveArtist(null);
          setActiveLocalPlaylistId(null);
        },
      },
      {
        title: 'Recently Played',
        image: recentHistory[0]?.thumbnailUrl,
        onClick: () => {
          setNavView('library');
          setLibraryFilter('history');
          setActiveCollection(null);
          setActiveArtist(null);
          setActiveLocalPlaylistId(null);
        },
      },
    ];

    const pool = [...shelves.flatMap((s) => s.items)].slice(0, 6);
    for (const item of pool) {
      base.push({
        title: item.title,
        image: item.thumbnailUrl,
        onClick: () => handleOpenItem(item),
      });
    }
    return base.slice(0, 8);
  }, [handleOpenItem, likedSongs.length, recentHistory, shelves]);

  const visibleShelves = homeFilter === 'explore' ? exploreShelves : shelves;

  const activeLocalPlaylist = playlists.find((p) => p.id === activeLocalPlaylistId) ?? null;

  return (
    <div className={`sp-shell ${sideTab ? 'with-panel' : ''}`}>
      <audio ref={audioRef} crossOrigin="anonymous" preload="auto" />

      <Sidebar
        view={navView}
        onNavigate={(v) => {
          setNavView(v);
          setActiveCollection(null);
          setActiveArtist(null);
          setActiveLocalPlaylistId(null);
        }}
        likedCount={likedSongs.length}
        playlists={playlists}
        onCreatePlaylist={() => createNewPlaylist()}
        onOpenLiked={() => {
          setNavView('library');
          setLibraryFilter('liked');
          setActiveCollection(null);
          setActiveArtist(null);
          setActiveLocalPlaylistId(null);
        }}
        onOpenPlaylist={(id) => {
          setNavView('library');
          setActiveCollection(null);
          setActiveArtist(null);
          setActiveLocalPlaylistId(id);
        }}
      />

      <main className="sp-main" id="scrollable-page">
        {activeCollection ? (
          <CollectionView
            collection={activeCollection}
            saved={savedSet.has(activeCollection.browseId)}
            currentVideoId={currentSong?.videoId}
            playing={playing}
            likedIds={likedSet}
            offlineIds={offlineSet}
            onToggleSave={() =>
              setSavedCollections((prev) =>
                savedSet.has(activeCollection.browseId)
                  ? prev.filter((c) => c.browseId !== activeCollection.browseId)
                  : [
                      {
                        browseId: activeCollection.browseId,
                        title: activeCollection.title,
                        subtitle: activeCollection.subtitle,
                        thumbnailUrl: activeCollection.thumbnailUrl,
                      },
                      ...prev,
                    ],
              )
            }
            onPlayAll={(shuf, startIdx = 0) => {
              const list = shuf ? [...activeCollection.songs].sort(() => Math.random() - 0.5) : activeCollection.songs;
              playSongs(list, startIdx);
            }}
            onToggleLike={toggleLike}
            onAddToQueue={addToQueue}
            onDownloadOffline={downloadOffline}
            onDownloadAll={(songs) => {
              songs.slice(0, 12).forEach((s) => void downloadOffline(s));
            }}
            onStartRadio={(s) => playSongs([s], 0)}
            onAddToPlaylist={(s) => setPlaylistModalSong(s)}
            onBack={() => setActiveCollection(null)}
          />
        ) : activeArtist ? (
          <ArtistView
            artist={activeArtist}
            currentVideoId={currentSong?.videoId}
            playing={playing}
            likedIds={likedSet}
            offlineIds={offlineSet}
            onPlaySongs={playSongs}
            onToggleLike={toggleLike}
            onAddToQueue={addToQueue}
            onDownloadOffline={downloadOffline}
            onStartRadio={(s) => playSongs([s], 0)}
            onAddToPlaylist={(s) => setPlaylistModalSong(s)}
            onOpenItem={handleOpenItem}
            onBack={() => setActiveArtist(null)}
          />
        ) : activeLocalPlaylist ? (
          <div>
            <button className="sp-btn-secondary" style={{ marginBottom: 14 }} onClick={() => setActiveLocalPlaylistId(null)}>
              ← Back to Library
            </button>
            <div className="sp-hero">
              <div className="sp-hero-art">
                {activeLocalPlaylist.songs[0]?.thumbnailUrl ? (
                  <img src={activeLocalPlaylist.songs[0].thumbnailUrl} alt={activeLocalPlaylist.name} />
                ) : null}
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--sp-green)', textTransform: 'uppercase' }}>
                  Playlist • {activeLocalPlaylist.songs.length} songs
                </div>
                <h1 style={{ fontSize: 32, fontWeight: 800 }}>{activeLocalPlaylist.name}</h1>
                <div className="sp-hero-actions">
                  <button
                    className="sp-btn-primary"
                    onClick={() => playSongs(activeLocalPlaylist.songs, 0)}
                    disabled={!activeLocalPlaylist.songs.length}
                  >
                    <Play size={16} fill="currentColor" /> Play
                  </button>
                  <button
                    className="sp-btn-secondary"
                    onClick={() => {
                      setPlaylists((prev) => prev.filter((p) => p.id !== activeLocalPlaylist.id));
                      setActiveLocalPlaylistId(null);
                    }}
                  >
                    Delete Playlist
                  </button>
                </div>
              </div>
            </div>
            <div className="sp-track-list">
              {activeLocalPlaylist.songs.map((s, idx) => (
                <TrackRow
                  key={s.videoId}
                  song={s}
                  index={idx}
                  active={currentSong?.videoId === s.videoId}
                  playing={playing}
                  liked={likedSet.has(s.videoId)}
                  offlineCached={offlineSet.has(s.videoId)}
                  onPlay={() => playSongs(activeLocalPlaylist.songs, idx)}
                  onToggleLike={() => toggleLike(s)}
                  onAddToQueue={() => addToQueue(s)}
                  onDownloadOffline={() => void downloadOffline(s)}
                  onStartRadio={() => playSongs([s], 0)}
                />
              ))}
            </div>
          </div>
        ) : navView === 'home' ? (
          <div>
            <div className="sp-top-bar">
              <div className="sp-filter-row">
                <button
                  className="sp-avatar-circle"
                  title="Audio & Settings"
                  onClick={() => setNavView('settings')}
                >
                  N
                </button>
                <button
                  className={`sp-pill ${homeFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setHomeFilter('all')}
                >
                  All
                </button>
                <button
                  className={`sp-pill ${homeFilter === 'music' ? 'active' : ''}`}
                  onClick={() => setHomeFilter('music')}
                >
                  Music
                </button>
                <button
                  className={`sp-pill ${homeFilter === 'explore' ? 'active' : ''}`}
                  onClick={() => setHomeFilter('explore')}
                >
                  Explore
                </button>
                <button className="sp-pill" onClick={() => setNavView('radio')}>
                  Radio
                </button>
                <button className="sp-pill" onClick={() => setNavView('together')}>
                  Together
                </button>
              </div>
              <button className="sp-icon-btn" onClick={() => void loadHomeData()} title="Refresh feeds">
                <RefreshCw size={17} className={homeLoading ? 'animate-spin' : ''} />
              </button>
            </div>

            {homeFilter === 'all' && shortcuts.length > 0 ? (
              <div className="sp-shortcut-grid">
                {shortcuts.map((sc) => (
                  <button key={sc.title} className="sp-shortcut-card" onClick={sc.onClick}>
                    <div className={`sp-shortcut-art ${sc.isLiked ? 'liked' : ''}`}>
                      {sc.isLiked ? (
                        <Heart size={20} fill="#fff" color="#fff" />
                      ) : sc.image ? (
                        <img src={sc.image} alt="" loading="lazy" />
                      ) : (
                        <ListMusic size={20} />
                      )}
                    </div>
                    <span className="sp-shortcut-title">{sc.title}</span>
                  </button>
                ))}
              </div>
            ) : null}

            {recentHistory.length > 0 && homeFilter !== 'explore' ? (
              <section className="sp-section">
                <div className="sp-section-header">
                  <div>
                    <div className="sp-section-strapline">Pick up where you left off</div>
                    <h2 className="sp-section-title">Jump back in</h2>
                  </div>
                </div>
                <div className="sp-carousel">
                  {recentHistory.slice(0, 12).map((song) => (
                    <button key={song.videoId} className="sp-card" onClick={() => playSongs([song], 0)}>
                      <div className="sp-card-art">
                        {song.thumbnailUrl ? <img src={song.thumbnailUrl} alt={song.title} loading="lazy" /> : null}
                        <div className="sp-card-play">
                          <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
                        </div>
                      </div>
                      <div className="sp-card-title">{song.title}</div>
                      <div className="sp-card-sub">{song.artist}</div>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {homeLoading && !shelves.length ? (
              <div style={{ color: 'var(--sp-text-sub)', padding: '30px 0' }}>Loading Nik Listen YouTube Music feed...</div>
            ) : homeError && !shelves.length ? (
              <div style={{ color: '#ff7b7b', padding: 20, background: 'var(--sp-surface)', borderRadius: 12 }}>
                <p style={{ marginBottom: 10 }}>{homeError}</p>
                <button className="sp-btn-primary" onClick={() => void loadHomeData()}>
                  Retry
                </button>
              </div>
            ) : (
              <>
                {visibleShelves.map((shelf, sIdx) => (
                  <section className="sp-section" key={`${shelf.title}-${sIdx}`}>
                    <div className="sp-section-header">
                      <div>
                        {shelf.strapline ? <div className="sp-section-strapline">{shelf.strapline}</div> : null}
                        <h2 className="sp-section-title">{sIdx === 0 && homeFilter === 'all' ? 'Made For Nik' : shelf.title}</h2>
                      </div>
                    </div>
                    <div className="sp-carousel">
                      {shelf.items.map((item) => {
                        const isArtistCard = Boolean(item.browseId?.startsWith('UC'));
                        return (
                          <button
                            key={item.videoId ?? item.browseId ?? item.title}
                            className="sp-card"
                            onClick={() => handleOpenItem(item)}
                          >
                            <div className={`sp-card-art ${isArtistCard ? 'round' : ''}`}>
                              {item.thumbnailUrl ? <img src={item.thumbnailUrl} alt={item.title} loading="lazy" /> : null}
                              <div className="sp-card-play">
                                <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
                              </div>
                            </div>
                            <div className="sp-card-title">{item.title}</div>
                            <div className="sp-card-sub">{item.subtitle}</div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}

                {homeCont && homeFilter !== 'explore' ? (
                  <div style={{ textAlign: 'center', marginTop: 12 }}>
                    <button
                      className="sp-btn-secondary"
                      onClick={() => {
                        void fetchHome(homeCont).then((more) => {
                          setShelves((prev) => [...prev, ...more.shelves]);
                          setHomeCont(more.continuation);
                        });
                      }}
                    >
                      Load more shelves
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : navView === 'search' ? (
          <div>
            <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 10 }}>Search</h1>
            <div className="sp-search-sticky">
              <form
                className="sp-search-input-wrap"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(searchQuery);
                }}
              >
                <Search size={19} color="#121212" />
                <input
                  ref={focusSearchInput}
                  aria-label="Search songs, artists and albums"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value.trim()) setSearchData(null);
                  }}
                  placeholder="What do you want to listen to?"
                />
              </form>
              {suggestions.length > 0 && !searchData ? (
                <div className="sp-filter-row" style={{ marginTop: 10 }}>
                  {suggestions.map((sg) => (
                    <button key={sg} className="sp-pill" onClick={() => void runSearch(sg)}>
                      {sg}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {searchLoading ? (
              <p style={{ color: 'var(--sp-text-sub)', marginTop: 14 }}>Searching YouTube Music...</p>
            ) : searchData ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                {searchData.topResult ? (
                  <section>
                    <h2 className="sp-section-title" style={{ marginBottom: 10 }}>Top result</h2>
                    {searchData.topResult.kind === 'track' ? (
                      <div
                        className="sp-card"
                        style={{ maxWidth: 380, background: 'var(--sp-grid)', cursor: 'pointer' }}
                        onClick={() => playSongs([searchData.topResult as Song], 0)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          <img
                            src={searchData.topResult.thumbnailUrl ?? ''}
                            alt=""
                            style={{ width: 78, height: 78, borderRadius: 8, objectFit: 'cover' }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 18, fontWeight: 800 }}>{searchData.topResult.title}</div>
                            <div style={{ color: 'var(--sp-text-sub)', fontSize: 13 }}>{searchData.topResult.artist}</div>
                          </div>
                          <div className="sp-pill active" style={{ padding: 12, borderRadius: '50%' }}>
                            <Play size={18} fill="currentColor" />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="sp-card"
                        style={{ maxWidth: 380, background: 'var(--sp-grid)', cursor: 'pointer' }}
                        onClick={() => {
                          const b = searchData.topResult;
                          if (b && b.kind === 'browse') {
                            if (b.type === 'artist') void openArtist(b.browseId);
                            else void openCollection(b.browseId);
                          }
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          <img
                            src={searchData.topResult.thumbnailUrl ?? ''}
                            alt=""
                            style={{
                              width: 78,
                              height: 78,
                              borderRadius: searchData.topResult.type === 'artist' ? '50%' : 8,
                              objectFit: 'cover',
                            }}
                          />
                          <div>
                            <div style={{ fontSize: 18, fontWeight: 800 }}>{searchData.topResult.title}</div>
                            <div style={{ color: 'var(--sp-text-sub)', fontSize: 13 }}>{searchData.topResult.subtitle}</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </section>
                ) : null}

                {searchData.tracks.length > 0 ? (
                  <section>
                    <h2 className="sp-section-title" style={{ marginBottom: 10 }}>Songs</h2>
                    <div className="sp-track-list">
                      {searchData.tracks.map((s, idx) => (
                        <TrackRow
                          key={s.videoId}
                          song={s}
                          index={idx}
                          active={currentSong?.videoId === s.videoId}
                          playing={playing}
                          liked={likedSet.has(s.videoId)}
                          offlineCached={offlineSet.has(s.videoId)}
                          onPlay={() => playSongs(searchData.tracks, idx)}
                          onToggleLike={() => toggleLike(s)}
                          onAddToQueue={() => addToQueue(s)}
                          onDownloadOffline={() => void downloadOffline(s)}
                          onStartRadio={() => playSongs([s], 0)}
                          onAddToPlaylist={() => setPlaylistModalSong(s)}
                        />
                      ))}
                    </div>
                  </section>
                ) : null}

                {searchData.browse.length > 0 ? (
                  <section>
                    <h2 className="sp-section-title" style={{ marginBottom: 10 }}>Artists, Albums & Playlists</h2>
                    <div className="sp-carousel">
                      {searchData.browse.map((b) => (
                        <button
                          key={b.browseId}
                          className="sp-card"
                          onClick={() => (b.type === 'artist' ? void openArtist(b.browseId) : void openCollection(b.browseId))}
                        >
                          <div className={`sp-card-art ${b.type === 'artist' ? 'round' : ''}`}>
                            {b.thumbnailUrl ? <img src={b.thumbnailUrl} alt={b.title} loading="lazy" /> : null}
                          </div>
                          <div className="sp-card-title">{b.title}</div>
                          <div className="sp-card-sub">{b.subtitle}</div>
                        </button>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>
            ) : (
              <div>
                {recentSearches.length > 0 ? (
                  <div style={{ marginBottom: 18 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>Recent searches</span>
                      <button style={{ fontSize: 12, color: 'var(--sp-text-sub)' }} onClick={() => setRecentSearches([])}>
                        Clear
                      </button>
                    </div>
                    <div className="sp-filter-row">
                      {recentSearches.map((rs) => (
                        <button key={rs} className="sp-pill" onClick={() => void runSearch(rs)}>
                          {rs}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <h2 className="sp-section-title" style={{ marginBottom: 12 }}>Browse all</h2>
                <div className="sp-browse-grid">
                  {BROWSE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.label}
                      className="sp-genre-tile"
                      style={{ background: cat.color }}
                      onClick={() => void runSearch(cat.query)}
                    >
                      {cat.label}
                      <div className="sp-genre-badge" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : navView === 'library' ? (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h1 style={{ fontSize: 28, fontWeight: 800 }}>Your Library</h1>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="sp-btn-secondary" onClick={() => createNewPlaylist()}>
                  <Plus size={15} /> New Playlist
                </button>
                <button className="sp-icon-btn" onClick={() => setNavView('settings')} title="Settings & Import">
                  <Settings size={18} />
                </button>
              </div>
            </div>

            <div className="sp-filter-row" style={{ marginBottom: 18 }}>
              {(
                [
                  ['playlists', 'Playlists'],
                  ['liked', `Liked (${likedSongs.length})`],
                  ['saved', `Saved (${savedCollections.length})`],
                  ['offline', `Offline (${offlineSongs.length})`],
                  ['history', 'History'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  className={`sp-pill ${libraryFilter === key ? 'active' : ''}`}
                  onClick={() => setLibraryFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {libraryFilter === 'playlists' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 14 }}>
                <button
                  className="sp-card"
                  style={{ background: 'linear-gradient(135deg, #450af5, #2e2744)' }}
                  onClick={() => setLibraryFilter('liked')}
                >
                  <div className="sp-card-art" style={{ background: 'transparent', display: 'grid', placeItems: 'center' }}>
                    <Heart size={48} fill="#fff" color="#fff" />
                  </div>
                  <div className="sp-card-title">Liked Songs</div>
                  <div className="sp-card-sub">{likedSongs.length} liked tracks</div>
                </button>

                {playlists.map((pl) => (
                  <button key={pl.id} className="sp-card" onClick={() => setActiveLocalPlaylistId(pl.id)}>
                    <div className="sp-card-art">
                      {pl.songs[0]?.thumbnailUrl ? (
                        <img src={pl.songs[0].thumbnailUrl} alt={pl.name} />
                      ) : (
                        <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
                          <ListMusic size={38} color="var(--sp-text-muted)" />
                        </div>
                      )}
                    </div>
                    <div className="sp-card-title">{pl.name}</div>
                    <div className="sp-card-sub">{pl.songs.length} songs</div>
                  </button>
                ))}
              </div>
            ) : null}

            {libraryFilter === 'liked' ? (
              <div className="sp-track-list">
                {likedSongs.length === 0 ? (
                  <p style={{ color: 'var(--sp-text-sub)' }}>Tap the heart on any song to save it here.</p>
                ) : (
                  likedSongs.map((s, i) => (
                    <TrackRow
                      key={s.videoId}
                      song={s}
                      index={i}
                      active={currentSong?.videoId === s.videoId}
                      playing={playing}
                      liked
                      offlineCached={offlineSet.has(s.videoId)}
                      onPlay={() => playSongs(likedSongs, i)}
                      onToggleLike={() => toggleLike(s)}
                      onAddToQueue={() => addToQueue(s)}
                      onDownloadOffline={() => void downloadOffline(s)}
                      onStartRadio={() => playSongs([s], 0)}
                    />
                  ))
                )}
              </div>
            ) : null}

            {libraryFilter === 'saved' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 14 }}>
                {savedCollections.map((c) => (
                  <button key={c.browseId} className="sp-card" onClick={() => void openCollection(c.browseId)}>
                    <div className="sp-card-art">{c.thumbnailUrl ? <img src={c.thumbnailUrl} alt={c.title} /> : null}</div>
                    <div className="sp-card-title">{c.title}</div>
                    <div className="sp-card-sub">{c.subtitle}</div>
                  </button>
                ))}
              </div>
            ) : null}

            {libraryFilter === 'offline' ? (
              <div className="sp-track-list">
                {offlineSongs.length === 0 ? (
                  <p style={{ color: 'var(--sp-text-sub)' }}>Use the download icon on any track to cache audio offline.</p>
                ) : (
                  offlineSongs.map((s, i) => (
                    <TrackRow
                      key={s.videoId}
                      song={s}
                      index={i}
                      active={currentSong?.videoId === s.videoId}
                      playing={playing}
                      liked={likedSet.has(s.videoId)}
                      offlineCached
                      onPlay={() => playSongs(offlineSongs, i)}
                      onToggleLike={() => toggleLike(s)}
                      onAddToQueue={() => addToQueue(s)}
                      onDownloadOffline={() => void downloadOffline(s)}
                    />
                  ))
                )}
              </div>
            ) : null}

            {libraryFilter === 'history' ? (
              <div className="sp-track-list">
                {recentHistory.map((s, i) => (
                  <TrackRow
                    key={`${s.videoId}-${i}`}
                    song={s}
                    index={i}
                    active={currentSong?.videoId === s.videoId}
                    playing={playing}
                    liked={likedSet.has(s.videoId)}
                    offlineCached={offlineSet.has(s.videoId)}
                    onPlay={() => playSongs(recentHistory, i)}
                    onToggleLike={() => toggleLike(s)}
                    onAddToQueue={() => addToQueue(s)}
                    onDownloadOffline={() => void downloadOffline(s)}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : navView === 'radio' ? (
          <RadioView currentVideoId={currentSong?.videoId} onPlayStation={(s) => playSongs([s], 0)} />
        ) : navView === 'together' ? (
          <TogetherView
            roomCode={roomCode}
            onJoinRoom={(c) => {
              setRoomCode(c);
              setInRoom(true);
            }}
            onLeaveRoom={() => setInRoom(false)}
            inRoom={inRoom}
            peersCount={inRoom ? 1 : 0}
            currentSong={currentSong}
            roomEvents={roomEvents}
            onBroadcastSong={() => {
              if (currentSong && bcRef.current) {
                bcRef.current.postMessage({ type: 'track', song: currentSong, at: Date.now() });
                showToast('Broadcast current track to room');
              }
            }}
          />
        ) : (
          <SettingsView
            useSaavnAddon={useSaavnAddon}
            onToggleSaavnAddon={setUseSaavnAddon}
            playlists={playlists}
            likedSongs={likedSongs}
            onImportPlaylist={(name, songs) => {
              setPlaylists((prev) => [{ id: `pl-${Date.now()}`, name, createdAt: Date.now(), songs }, ...prev]);
            }}
            onExportLibrary={() => {
              const payload = JSON.stringify({ likedSongs, playlists, savedCollections }, null, 2);
              const blob = new Blob([payload], { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'nik-listen-library.json';
              a.click();
            }}
          />
        )}

        {playerError ? (
          <div style={{ marginTop: 16, fontSize: 12, color: '#ff8a8a' }}>Last playback notice: {playerError}</div>
        ) : null}
      </main>

      {sideTab ? (
        <SidePanel
          tab={sideTab}
          onSelectTab={setSideTab}
          onClose={() => setSideTab(null)}
          currentSong={currentSong}
          positionSec={positionSec}
          lyrics={lyrics}
          lyricsLoading={lyricsLoading}
          onSeek={(sec) => {
            if (audioRef.current) audioRef.current.currentTime = sec;
          }}
          queue={queue}
          queueIndex={queueIndex}
          onPlayQueueIndex={(idx) => {
            setQueueIndex(idx);
            void loadTrack(queue[idx]);
          }}
          onRemoveQueueIndex={(idx) => {
            setQueue((prev) => prev.filter((_, i) => i !== idx));
          }}
          autoplay={autoplay}
          onToggleAutoplay={setAutoplay}
          remix={remix}
          onSelectRemix={setRemix}
          eqPreset={eqPreset}
          eqGains={eqGains}
          onSelectEqPreset={(name) => {
            setEqPreset(name);
            if (EQ_PRESETS[name]) setEqGains(EQ_PRESETS[name]);
          }}
          onChangeEqBand={(idx, db) => {
            setEqPreset('Custom');
            setEqGains((prev) => prev.map((v, i) => (i === idx ? db : v)));
          }}
          crossfadeSec={crossfadeSec}
          onChangeCrossfade={setCrossfadeSec}
          normalizeAudio={normalizeAudio}
          onToggleNormalize={setNormalizeAudio}
          speed={speed}
          keepPitch={keepPitch}
          onChangeSpeed={(v) => {
            setRemix('normal');
            setSpeed(v);
          }}
          onToggleKeepPitch={setKeepPitch}
          sleepRemainingSec={sleepRemainingSec}
          onSetSleepMinutes={(min) => setSleepEndAt(min ? Date.now() + min * 60_000 : null)}
        />
      ) : null}

      <PlayerBar
        currentSong={currentSong}
        playing={playing}
        buffering={buffering}
        positionSec={positionSec}
        durationSec={durationSec}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeatMode={repeatMode}
        liked={currentSong ? likedSet.has(currentSong.videoId) : false}
        streamLabel={streamLabel}
        sleepRemainingSec={sleepRemainingSec}
        activeTab={sideTab}
        onTogglePlay={togglePlay}
        onPrev={playPrev}
        onNext={() => void playNext()}
        onSeek={(sec) => {
          if (audioRef.current) audioRef.current.currentTime = sec;
        }}
        onVolumeChange={(v) => {
          setMuted(false);
          setVolume(v);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() => setRepeatMode((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))}
        onToggleLike={() => currentSong && toggleLike(currentSong)}
        onOpenFullscreen={() => currentSong && setFullscreen(true)}
        onTogglePanel={(t) => setSideTab((prev) => (prev === t ? null : t))}
      />

      {/* Mobile Spotui Chrome: Floating Tinted #2E2744 MiniPlayer + 3-tab bottom bar */}
      <div className="sp-mobile-chrome">
        {currentSong ? (
          <div className="sp-mini-card" onClick={() => setFullscreen(true)}>
            <div className="sp-mini-progress">
              <div style={{ width: `${durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0}%` }} />
            </div>
            <div className="sp-mini-body">
              <div className="sp-mini-art">
                {currentSong.thumbnailUrl ? <img src={currentSong.thumbnailUrl} alt="" /> : null}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentSong.title}
                </div>
                <div style={{ fontSize: 11, color: 'var(--sp-text-sub)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentSong.artist}
                </div>
              </div>
              <button
                className="sp-icon-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleLike(currentSong);
                }}
              >
                {likedSet.has(currentSong.videoId) ? <CheckCircle2 size={19} color="var(--sp-green)" /> : <Plus size={20} />}
              </button>
              <button
                className="sp-icon-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlay();
                }}
              >
                {playing ? <Pause size={20} fill="#fff" /> : <Play size={20} fill="#fff" />}
              </button>
            </div>
          </div>
        ) : null}

        <nav className="sp-mobile-nav" aria-label="Mobile Navigation">
          <button
            className={`sp-mobile-tab ${navView === 'home' ? 'active' : ''}`}
            onClick={() => {
              setNavView('home');
              setActiveCollection(null);
              setActiveArtist(null);
              setActiveLocalPlaylistId(null);
            }}
          >
            <Home size={20} />
            <span>Home</span>
          </button>
          <button
            className={`sp-mobile-tab ${navView === 'search' ? 'active' : ''}`}
            onClick={() => {
              setNavView('search');
              setActiveCollection(null);
              setActiveArtist(null);
              setActiveLocalPlaylistId(null);
            }}
          >
            <Search size={20} />
            <span>Search</span>
          </button>
          <button
            className={`sp-mobile-tab ${navView === 'library' ? 'active' : ''}`}
            onClick={() => {
              setNavView('library');
              setActiveCollection(null);
              setActiveArtist(null);
              setActiveLocalPlaylistId(null);
            }}
          >
            <ListMusic size={20} />
            <span>Your Library</span>
          </button>
        </nav>
      </div>

      {fullscreen && currentSong ? (
        <FullScreenPlayer
          song={currentSong}
          playing={playing}
          positionSec={positionSec}
          durationSec={durationSec}
          shuffle={shuffle}
          repeatMode={repeatMode}
          liked={likedSet.has(currentSong.videoId)}
          streamLabel={streamLabel}
          lyrics={lyrics}
          queue={queue}
          queueIndex={queueIndex}
          remix={remix}
          onSelectRemix={setRemix}
          eqPreset={eqPreset}
          eqGains={eqGains}
          onSelectEqPreset={(name) => {
            setEqPreset(name);
            if (EQ_PRESETS[name]) setEqGains(EQ_PRESETS[name]);
          }}
          onChangeEqBand={(idx, db) => {
            setEqPreset('Custom');
            setEqGains((prev) => prev.map((v, i) => (i === idx ? db : v)));
          }}
          crossfadeSec={crossfadeSec}
          onChangeCrossfade={setCrossfadeSec}
          normalizeAudio={normalizeAudio}
          onToggleNormalize={setNormalizeAudio}
          speed={speed}
          keepPitch={keepPitch}
          onChangeSpeed={(v) => {
            setRemix('normal');
            setSpeed(v);
          }}
          onToggleKeepPitch={setKeepPitch}
          sleepRemainingSec={sleepRemainingSec}
          onSetSleepMinutes={(min) => setSleepEndAt(min ? Date.now() + min * 60_000 : null)}
          onPlayQueueIndex={(idx) => {
            setQueueIndex(idx);
            void loadTrack(queue[idx]);
          }}
          onTogglePlay={togglePlay}
          onPrev={playPrev}
          onNext={() => void playNext()}
          onSeek={(sec) => {
            if (audioRef.current) audioRef.current.currentTime = sec;
          }}
          onToggleShuffle={() => setShuffle((s) => !s)}
          onCycleRepeat={() => setRepeatMode((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))}
          onToggleLike={() => toggleLike(currentSong)}
          onClose={() => setFullscreen(false)}
        />
      ) : null}

      {playlistModalSong ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            background: 'rgba(0,0,0,0.7)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
          onClick={() => setPlaylistModalSong(null)}
        >
          <div
            style={{ background: 'var(--sp-bg-elevated)', border: '1px solid var(--sp-border)', borderRadius: 14, padding: 18, width: '100%', maxWidth: 360 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Add "{playlistModalSong.title}" to Playlist</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
              <button
                className="sp-btn-primary"
                onClick={() => {
                  createNewPlaylist(undefined, playlistModalSong);
                  setPlaylistModalSong(null);
                }}
              >
                <Plus size={15} /> Create New Playlist
              </button>
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  className="sp-playlist-row"
                  style={{ width: '100%', background: 'var(--sp-grid)' }}
                  onClick={() => {
                    setPlaylists((prev) =>
                      prev.map((p) =>
                        p.id === pl.id && !p.songs.some((x) => x.videoId === playlistModalSong.videoId)
                          ? { ...p, songs: [...p.songs, playlistModalSong] }
                          : p,
                      ),
                    );
                    showToast(`Added to "${pl.name}"`);
                    setPlaylistModalSong(null);
                  }}
                >
                  <span>{pl.name}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--sp-text-muted)' }}>{pl.songs.length}</span>
                </button>
              ))}
            </div>
            <button className="sp-btn-secondary" style={{ width: '100%', justifyContent: 'center' }} onClick={() => setPlaylistModalSong(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {toastMsg ? (
        <div
          style={{
            position: 'fixed',
            bottom: 102,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 90,
            background: 'var(--sp-green)',
            color: '#000',
            fontWeight: 700,
            fontSize: 13,
            padding: '8px 16px',
            borderRadius: 999,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          }}
        >
          {toastMsg}
        </div>
      ) : null}
    </div>
  );
}
