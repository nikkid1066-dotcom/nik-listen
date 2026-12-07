export interface Song {
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl?: string | null;
  durationText?: string | null;
  artistId?: string | null;
  albumId?: string | null;
  albumName?: string | null;
  isVideo?: boolean;
  isExplicit?: boolean;
  /** Live radio direct stream URL when playing a radio station */
  radioStreamUrl?: string;
}

export interface ShelfItem {
  title: string;
  subtitle: string;
  thumbnailUrl?: string | null;
  videoId?: string | null;
  browseId?: string | null;
  explicit?: boolean;
  song?: Song | null;
}

export interface HomeShelf {
  title: string;
  strapline?: string;
  items: ShelfItem[];
}

export interface SearchBrowseItem {
  browseId: string;
  title: string;
  subtitle: string;
  thumbnailUrl?: string | null;
  type: 'album' | 'artist' | 'playlist' | 'other';
  explicit?: boolean;
}

export interface SearchResponse {
  topResult:
    | ({ kind: 'track' } & Song)
    | ({ kind: 'browse' } & SearchBrowseItem)
    | null;
  tracks: Song[];
  browse: SearchBrowseItem[];
}

export interface CollectionPage {
  browseId: string;
  title: string;
  subtitle: string;
  thumbnailUrl?: string | null;
  description?: string | null;
  songs: Song[];
}

export interface ArtistPage {
  browseId: string;
  name: string;
  thumbnailUrl?: string | null;
  description?: string | null;
  subscriberCountText?: string | null;
  monthlyListenerCount?: string | null;
  songs: Song[];
  shelves: HomeShelf[];
}

export interface RadioStation {
  id: string;
  name: string;
  country: string;
  tags: string;
  bitrate: number;
  favicon?: string | null;
  url: string;
}

export interface LyricLine {
  startMs: number;
  endMs: number;
  text: string;
}

export interface LyricsResult {
  found: boolean;
  syncedLyrics: string | null;
  plainLyrics: string | null;
  source?: string;
  lines: LyricLine[];
}

export interface LocalPlaylist {
  id: string;
  name: string;
  createdAt: number;
  songs: Song[];
}

export interface SavedCollection {
  browseId: string;
  title: string;
  subtitle: string;
  thumbnailUrl?: string | null;
}

export type RepeatMode = 'off' | 'all' | 'one';

export type RemixPreset =
  | 'normal'
  | 'slowed-reverb'
  | 'nightcore'
  | 'vaporwave'
  | '8d'
  | 'bass-boost'
  | 'lofi';

export type NavView =
  | 'home'
  | 'search'
  | 'library'
  | 'radio'
  | 'together'
  | 'settings';
