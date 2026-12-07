import { CheckCircle2, Download, Heart, ListPlus, Pause, Play, Radio } from 'lucide-react';
import type { Song } from '../types/music';

interface TrackRowProps {
  song: Song;
  index: number;
  active: boolean;
  playing: boolean;
  liked: boolean;
  offlineCached: boolean;
  onPlay: () => void;
  onToggleLike: () => void;
  onAddToQueue: () => void;
  onDownloadOffline: () => void;
  onStartRadio?: () => void;
  onAddToPlaylist?: () => void;
}

export function TrackRow({
  song,
  index,
  active,
  playing,
  liked,
  offlineCached,
  onPlay,
  onToggleLike,
  onAddToQueue,
  onDownloadOffline,
  onStartRadio,
  onAddToPlaylist,
}: TrackRowProps) {
  return (
    <div className={`sp-track-row ${active ? 'active' : ''}`} onClick={onPlay} role="button" tabIndex={0}>
      <div className="sp-track-idx">
        {active && playing ? <Pause size={14} color="var(--sp-green)" /> : active ? <Play size={14} color="var(--sp-green)" /> : index + 1}
      </div>

      <div className="sp-track-art">
        {song.thumbnailUrl ? <img src={song.thumbnailUrl} alt={song.title} loading="lazy" /> : null}
      </div>

      <div className="sp-track-meta">
        <div className="sp-track-title">{song.title}</div>
        <div className="sp-track-sub">
          {song.isExplicit ? <span className="sp-explicit">E</span> : null}
          {offlineCached ? <CheckCircle2 size={12} color="var(--sp-green)" /> : null}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{song.artist}</span>
        </div>
      </div>

      <div className="sp-track-actions" onClick={(e) => e.stopPropagation()}>
        <button
          className={`sp-icon-btn ${liked ? 'liked' : ''}`}
          title={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
          onClick={onToggleLike}
        >
          <Heart size={16} fill={liked ? 'currentColor' : 'none'} />
        </button>
        <button className="sp-icon-btn" title="Add to queue" onClick={onAddToQueue}>
          <ListPlus size={16} />
        </button>
        {onStartRadio ? (
          <button className="sp-icon-btn" title="Start song radio" onClick={onStartRadio}>
            <Radio size={15} />
          </button>
        ) : null}
        {onAddToPlaylist ? (
          <button className="sp-icon-btn" title="Add to playlist" onClick={onAddToPlaylist}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>+</span>
          </button>
        ) : null}
        <button
          className="sp-icon-btn"
          title={offlineCached ? 'Saved for offline playback' : 'Cache for offline playback'}
          onClick={onDownloadOffline}
          style={{ color: offlineCached ? 'var(--sp-green)' : undefined }}
        >
          <Download size={15} />
        </button>
      </div>

      <div className="sp-duration">{song.durationText ?? '--:--'}</div>
    </div>
  );
}
