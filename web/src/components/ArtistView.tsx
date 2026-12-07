import { Play, Shuffle } from 'lucide-react';
import type { ArtistPage, ShelfItem, Song } from '../types/music';
import { TrackRow } from './TrackRow';

interface ArtistViewProps {
  artist: ArtistPage;
  currentVideoId?: string;
  playing: boolean;
  likedIds: Set<string>;
  offlineIds: Set<string>;
  onPlaySongs: (songs: Song[], startIndex: number) => void;
  onToggleLike: (song: Song) => void;
  onAddToQueue: (song: Song) => void;
  onDownloadOffline: (song: Song) => void;
  onStartRadio: (song: Song) => void;
  onAddToPlaylist: (song: Song) => void;
  onOpenItem: (item: ShelfItem) => void;
  onBack: () => void;
}

export function ArtistView(props: ArtistViewProps) {
  const {
    artist,
    currentVideoId,
    playing,
    likedIds,
    offlineIds,
    onPlaySongs,
    onToggleLike,
    onAddToQueue,
    onDownloadOffline,
    onStartRadio,
    onAddToPlaylist,
    onOpenItem,
    onBack,
  } = props;

  return (
    <div>
      <button className="sp-btn-secondary" style={{ marginBottom: 14 }} onClick={onBack}>
        ← Back
      </button>

      <div className="sp-hero">
        <div className="sp-hero-art round">
          {artist.thumbnailUrl ? <img src={artist.thumbnailUrl} alt={artist.name} /> : null}
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--sp-green)', marginBottom: 6 }}>
            Verified Artist
          </div>
          <h1 style={{ fontSize: 'clamp(28px, 5vw, 44px)', fontWeight: 800, lineHeight: 1.05 }}>{artist.name}</h1>
          <div style={{ color: 'var(--sp-text-sub)', marginTop: 8, fontSize: 13 }}>
            {[artist.monthlyListenerCount, artist.subscriberCountText].filter(Boolean).join(' • ') || 'Artist profile'}
          </div>
          <div className="sp-hero-actions">
            <button className="sp-btn-primary" onClick={() => onPlaySongs(artist.songs, 0)} disabled={!artist.songs.length}>
              <Play size={16} fill="currentColor" /> Play Top Songs
            </button>
            <button
              className="sp-btn-secondary"
              onClick={() => onPlaySongs([...artist.songs].sort(() => Math.random() - 0.5), 0)}
              disabled={!artist.songs.length}
            >
              <Shuffle size={15} /> Shuffle
            </button>
          </div>
        </div>
      </div>

      {artist.songs.length > 0 ? (
        <section className="sp-section">
          <div className="sp-section-header">
            <h2 className="sp-section-title">Popular</h2>
          </div>
          <div className="sp-track-list">
            {artist.songs.map((song, idx) => (
              <TrackRow
                key={song.videoId}
                song={song}
                index={idx}
                active={currentVideoId === song.videoId}
                playing={playing}
                liked={likedIds.has(song.videoId)}
                offlineCached={offlineIds.has(song.videoId)}
                onPlay={() => onPlaySongs(artist.songs, idx)}
                onToggleLike={() => onToggleLike(song)}
                onAddToQueue={() => onAddToQueue(song)}
                onDownloadOffline={() => onDownloadOffline(song)}
                onStartRadio={() => onStartRadio(song)}
                onAddToPlaylist={() => onAddToPlaylist(song)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {artist.shelves.map((shelf) => (
        <section className="sp-section" key={shelf.title}>
          <div className="sp-section-header">
            <h2 className="sp-section-title">{shelf.title}</h2>
          </div>
          <div className="sp-carousel">
            {shelf.items.map((item) => (
              <button key={item.browseId ?? item.videoId ?? item.title} className="sp-card" onClick={() => onOpenItem(item)}>
                <div className="sp-card-art">
                  {item.thumbnailUrl ? <img src={item.thumbnailUrl} alt={item.title} loading="lazy" /> : null}
                  <div className="sp-card-play">
                    <Play size={17} fill="currentColor" style={{ marginLeft: 2 }} />
                  </div>
                </div>
                <div className="sp-card-title">{item.title}</div>
                <div className="sp-card-sub">{item.subtitle}</div>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
