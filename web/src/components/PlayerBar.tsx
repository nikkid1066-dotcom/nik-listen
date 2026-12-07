import {
  AudioLines,
  Heart,
  ListMusic,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RepeatMode, Song } from '../types/music';

export type SidePanelTab = 'lyrics' | 'queue' | 'fx';

interface PlayerBarProps {
  currentSong: Song | null;
  playing: boolean;
  buffering: boolean;
  positionSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  liked: boolean;
  streamLabel: string;
  sleepRemainingSec: number | null;
  activeTab: SidePanelTab | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onOpenFullscreen: () => void;
  onTogglePanel: (tab: SidePanelTab) => void;
}

export function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export function PlayerBar(props: PlayerBarProps) {
  const {
    currentSong,
    playing,
    buffering,
    positionSec,
    durationSec,
    volume,
    muted,
    shuffle,
    repeatMode,
    liked,
    streamLabel,
    sleepRemainingSec,
    activeTab,
    onTogglePlay,
    onPrev,
    onNext,
    onSeek,
    onVolumeChange,
    onToggleMute,
    onToggleShuffle,
    onCycleRepeat,
    onToggleLike,
    onOpenFullscreen,
    onTogglePanel,
  } = props;

  return (
    <footer className="sp-player-bar" aria-label="Now Playing Bar">
      <div className="sp-player-left">
        {currentSong ? (
          <>
            <div className="sp-player-art" onClick={onOpenFullscreen} title="Open full player">
              {currentSong.thumbnailUrl ? <img src={currentSong.thumbnailUrl} alt={currentSong.title} /> : null}
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer' }}
                onClick={onOpenFullscreen}
              >
                {currentSong.title}
              </div>
              <div style={{ fontSize: 12, color: 'var(--sp-text-sub)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentSong.artist}
              </div>
              {streamLabel ? (
                <div style={{ fontSize: 10, color: 'var(--sp-green)', fontWeight: 700, marginTop: 1 }}>{streamLabel}</div>
              ) : null}
            </div>
            <button
              className={`sp-icon-btn ${liked ? 'liked' : ''}`}
              onClick={onToggleLike}
              title={liked ? 'Remove from Liked Songs' : 'Like song'}
            >
              <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
            </button>
          </>
        ) : (
          <div style={{ color: 'var(--sp-text-muted)', fontSize: 13 }}>Pick any song to start listening</div>
        )}
      </div>

      <div className="sp-player-center">
        <div className="sp-controls">
          <button
            className="sp-icon-btn"
            style={{ color: shuffle ? 'var(--sp-green)' : undefined }}
            onClick={onToggleShuffle}
            title="Shuffle"
          >
            <Shuffle size={16} />
          </button>
          <button className="sp-icon-btn" onClick={onPrev} title="Previous">
            <SkipBack size={18} fill="currentColor" />
          </button>
          <button className="sp-play-main" onClick={onTogglePlay} title={playing ? 'Pause' : 'Play'}>
            {buffering && !playing ? (
              <AudioLines size={18} />
            ) : playing ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
            )}
          </button>
          <button className="sp-icon-btn" onClick={onNext} title="Next">
            <SkipForward size={18} fill="currentColor" />
          </button>
          <button
            className="sp-icon-btn"
            style={{ color: repeatMode !== 'off' ? 'var(--sp-green)' : undefined }}
            onClick={onCycleRepeat}
            title={`Repeat: ${repeatMode}`}
          >
            {repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
          </button>
        </div>

        <div className="sp-scrubber-row">
          <span>{formatSec(positionSec)}</span>
          <input
            type="range"
            className="sp-range"
            min={0}
            max={Math.max(1, durationSec || 1)}
            value={Math.min(positionSec, durationSec || 1)}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Seek position"
          />
          <span>{formatSec(durationSec)}</span>
        </div>
      </div>

      <div className="sp-player-right">
        {sleepRemainingSec !== null ? (
          <span
            style={{
              fontSize: 11,
              color: 'var(--sp-green)',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              marginRight: 4,
            }}
          >
            <Timer size={13} />
            {Math.ceil(sleepRemainingSec / 60)}m
          </span>
        ) : null}
        <button
          className="sp-icon-btn"
          style={{ color: activeTab === 'lyrics' ? 'var(--sp-green)' : undefined }}
          onClick={() => onTogglePanel('lyrics')}
          title="Synced Lyrics"
        >
          <Mic2 size={16} />
        </button>
        <button
          className="sp-icon-btn"
          style={{ color: activeTab === 'queue' ? 'var(--sp-green)' : undefined }}
          onClick={() => onTogglePanel('queue')}
          title="Up Next Queue"
        >
          <ListMusic size={16} />
        </button>
        <button
          className="sp-icon-btn"
          style={{ color: activeTab === 'fx' ? 'var(--sp-green)' : undefined }}
          onClick={() => onTogglePanel('fx')}
          title="15-Band EQ, Remix & Crossfade"
        >
          <SlidersHorizontal size={16} />
        </button>
        <button className="sp-icon-btn" onClick={onToggleMute} title={muted ? 'Unmute' : 'Mute'}>
          {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
        <input
          type="range"
          className="sp-range"
          style={{ width: 82 }}
          min={0}
          max={1}
          step={0.01}
          value={muted ? 0 : volume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          aria-label="Volume"
        />
        <button className="sp-icon-btn" onClick={onOpenFullscreen} title="Expand Full Player">
          <Maximize2 size={15} />
        </button>
      </div>
    </footer>
  );
}
