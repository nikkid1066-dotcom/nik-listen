import { Download, Heart, Play, Shuffle } from 'lucide-react';
import type { CollectionPage, Song } from '../types/music';
import { TrackRow } from './TrackRow';

interface CollectionViewProps {
  collection: CollectionPage;
  saved: boolean;
  currentVideoId?: string;
  playing: boolean;
  likedIds: Set<string>;
  offlineIds: Set<string>;
  onToggleSave: () => void;
  onPlayAll: (shuffled: boolean, startIndex?: number) => void;
  onToggleLike: (song: Song) => void;
  onAddToQueue: (song: Song) => void;
  onDownloadOffline: (song: Song) => void;
  onDownloadAll: (songs: Song[]) => void;
  onStartRadio: (song: Song) => void;
  onAddToPlaylist: (song: Song) => void;
  onBack: () => void;
}

export function CollectionView(props: CollectionViewProps) {
  const {
    collection,
    saved,
    currentVideoId,
    playing,
    likedIds,
    offlineIds,
    onToggleSave,
    onPlayAll,
    onToggleLike,
    onAddToQueue,
    onDownloadOffline,
    onDownloadAll,
    onStartRadio,
    onAddToPlaylist,
    onBack,
  } = props;

  return (
    <div>
      <button className="sp-btn-secondary" style={{ marginBottom: 14 }} onClick={onBack}>
        ← Back
      </button>

      <div className="sp-hero">
        <div className="sp-hero-art">
          {collection.thumbnailUrl ? <img src={collection.thumbnailUrl} alt={collection.title} /> : null}
        </div>
        <div style={{ minWidth: 220, flex: 1 }}>
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--sp-green)', marginBottom: 6 }}>
            Collection • {collection.songs.length} songs
          </div>
          <h1 style={{ fontSize: 'clamp(24px, 4vw, 38px)', fontWeight: 800, lineHeight: 1.1 }}>{collection.title}</h1>
          {collection.subtitle ? (
            <p style={{ color: 'var(--sp-text-sub)', marginTop: 8, fontSize: 14 }}>{collection.subtitle}</p>
          ) : null}
          {collection.description ? (
            <p style={{ color: 'var(--sp-text-muted)', marginTop: 6, fontSize: 12, maxWidth: 640 }}>{collection.description}</p>
          ) : null}

          <div className="sp-hero-actions">
            <button className="sp-btn-primary" onClick={() => onPlayAll(false, 0)} disabled={!collection.songs.length}>
              <Play size={16} fill="currentColor" /> Play
            </button>
            <button className="sp-btn-secondary" onClick={() => onPlayAll(true, 0)} disabled={!collection.songs.length}>
              <Shuffle size={15} /> Shuffle
            </button>
            <button className="sp-btn-secondary" onClick={onToggleSave}>
              <Heart size={15} fill={saved ? 'var(--sp-green)' : 'none'} color={saved ? 'var(--sp-green)' : '#fff'} />
              {saved ? 'Saved' : 'Save'}
            </button>
            <button className="sp-btn-secondary" onClick={() => onDownloadAll(collection.songs)} disabled={!collection.songs.length}>
              <Download size={15} /> Offline All
            </button>
          </div>
        </div>
      </div>

      <div className="sp-track-list">
        {collection.songs.map((song, idx) => (
          <TrackRow
            key={song.videoId}
            song={song}
            index={idx}
            active={currentVideoId === song.videoId}
            playing={playing}
            liked={likedIds.has(song.videoId)}
            offlineCached={offlineIds.has(song.videoId)}
            onPlay={() => onPlayAll(false, idx)}
            onToggleLike={() => onToggleLike(song)}
            onAddToQueue={() => onAddToQueue(song)}
            onDownloadOffline={() => onDownloadOffline(song)}
            onStartRadio={() => onStartRadio(song)}
            onAddToPlaylist={() => onAddToPlaylist(song)}
          />
        ))}
      </div>
    </div>
  );
}
