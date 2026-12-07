import type {
  ArtistPage,
  CollectionPage,
  HomeShelf,
  LyricsResult,
  RadioStation,
  SearchResponse,
  Song,
} from '../types/music';
import { parseDurationMs, parseLrc } from '../audio/lyrics';

export interface StreamResolution {
  videoId: string;
  playUrl: string;
  source: string;
  yt?: {
    proxyUrl: string;
    mimeType?: string;
    bitrate?: number;
    loudnessDb?: number | null;
    durationMs?: number | null;
    client?: string;
  } | null;
  saavn?: {
    url: string;
    kbps: number;
    title: string;
  } | null;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) msg = data.error;
    } catch {
      // ignore non-json body
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export function fetchHome(continuation?: string | null): Promise<{ shelves: HomeShelf[]; continuation: string | null }> {
  const qs = continuation ? `?continuation=${encodeURIComponent(continuation)}` : '';
  return getJson(`/api/home${qs}`);
}

export function fetchExplore(): Promise<{
  shelves: HomeShelf[];
  moods: Array<{ title: string; browseId: string; params?: string; color?: number }>;
}> {
  return getJson('/api/explore');
}

export function searchMusic(query: string): Promise<SearchResponse> {
  return getJson(`/api/search?q=${encodeURIComponent(query)}`);
}

export async function searchSuggestions(query: string): Promise<string[]> {
  if (!query.trim()) return [];
  const data = await getJson<{ suggestions: string[] }>(`/api/suggestions?q=${encodeURIComponent(query)}`);
  return data.suggestions ?? [];
}

export function fetchCollection(browseId: string): Promise<CollectionPage> {
  return getJson(`/api/collection/${encodeURIComponent(browseId)}`);
}

export function fetchArtist(browseId: string): Promise<ArtistPage> {
  return getJson(`/api/artist/${encodeURIComponent(browseId)}`);
}

export async function fetchRadioQueue(videoId: string): Promise<Song[]> {
  const data = await getJson<{ tracks: Song[] }>(`/api/radio?videoId=${encodeURIComponent(videoId)}`);
  return data.tracks ?? [];
}

export function resolveStream(song: Song, useSaavn = true): Promise<StreamResolution> {
  const durSec = Math.round(parseDurationMs(song.durationText) / 1000);
  const params = new URLSearchParams({
    videoId: song.videoId,
    title: song.title,
    artist: song.artist,
    duration: String(durSec),
    saavn: useSaavn ? '1' : '0',
  });
  return getJson(`/api/stream?${params.toString()}`);
}

export async function fetchLyrics(song: Song): Promise<LyricsResult> {
  const durSec = Math.round(parseDurationMs(song.durationText) / 1000);
  const params = new URLSearchParams({
    title: song.title,
    artist: song.artist,
    duration: String(durSec),
  });
  if (song.albumName) params.set('album', song.albumName);
  const raw = await getJson<{
    found: boolean;
    syncedLyrics: string | null;
    plainLyrics: string | null;
    source?: string;
  }>(`/api/lyrics?${params.toString()}`);
  const lines = raw.syncedLyrics ? parseLrc(raw.syncedLyrics, durSec * 1000) : [];
  return {
    found: raw.found,
    syncedLyrics: raw.syncedLyrics,
    plainLyrics: raw.plainLyrics,
    source: raw.source ?? 'LRCLIB',
    lines,
  };
}

export async function fetchRadioStations(tag = '', q = ''): Promise<RadioStation[]> {
  const params = new URLSearchParams({ limit: '36' });
  if (tag) params.set('tag', tag);
  if (q) params.set('q', q);
  const data = await getJson<{ stations: RadioStation[] }>(`/api/radio-stations?${params.toString()}`);
  return data.stations ?? [];
}
