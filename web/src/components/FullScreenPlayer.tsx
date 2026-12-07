import {
  ChevronDown,
  Heart,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useState } from 'react';
import { activeLyricIndex } from '../audio/lyrics';
import type { LyricsResult, RemixPreset, RepeatMode, Song } from '../types/music';
import { AudioFxPanel } from './AudioFxPanel';
import { formatSec } from './PlayerBar';

interface FullScreenPlayerProps {
  song: Song;
  playing: boolean;
  positionSec: number;
  durationSec: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  liked: boolean;
  streamLabel: string;
  lyrics: LyricsResult | null;
  queue: Song[];
  queueIndex: number;
  remix: RemixPreset;
  onSelectRemix: (r: RemixPreset) => void;
  eqPreset: string;
  eqGains: number[];
  onSelectEqPreset: (name: string) => void;
  onChangeEqBand: (index: number, db: number) => void;
  crossfadeSec: number;
  onChangeCrossfade: (sec: number) => void;
  normalizeAudio: boolean;
  onToggleNormalize: (val: boolean) => void;
  speed: number;
  keepPitch: boolean;
  onChangeSpeed: (val: number) => void;
  onToggleKeepPitch: (val: boolean) => void;
  sleepRemainingSec: number | null;
  onSetSleepMinutes: (min: number | null) => void;
  onPlayQueueIndex: (idx: number) => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onClose: () => void;
}

export function FullScreenPlayer(props: FullScreenPlayerProps) {
  const {
    song,
    playing,
    positionSec,
    durationSec,
    shuffle,
    repeatMode,
    liked,
    streamLabel,
    lyrics,
    queue,
    queueIndex,
    onPlayQueueIndex,
    onTogglePlay,
    onPrev,
    onNext,
    onSeek,
    onToggleShuffle,
    onCycleRepeat,
    onToggleLike,
    onClose,
  } = props;

  const [pane, setPane] = useState<'lyrics' | 'queue' | 'fx'>('lyrics');
  const activeLine = lyrics?.lines.length ? activeLyricIndex(lyrics.lines, Math.floor(positionSec * 1000)) : -1;

  return (
    <div className="sp-fullscreen-overlay" role="dialog" aria-label="Full Screen Player">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: 1080, width: '100%', margin: '0 auto 14px' }}>
        <button className="sp-btn-secondary" onClick={onClose}>
          <ChevronDown size={18} /> Down
        </button>
        <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--sp-green)' }}>
          {streamLabel || 'Nik Listen'}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['lyrics', 'queue', 'fx'] as const).map((p) => (
            <button
              key={p}
              className={`sp-pill ${pane === p ? 'active' : ''}`}
              style={{ padding: '5px 11px', fontSize: 12 }}
              onClick={() => setPane(p)}
            >
              {p === 'lyrics' ? 'Lyrics' : p === 'queue' ? 'Queue' : 'EQ & FX'}
            </button>
          ))}
        </div>
      </div>

      <div className="sp-fullscreen-grid">
        <div>
          <div className="sp-fs-cover">
            {song.thumbnailUrl ? <img src={song.thumbnailUrl} alt={song.title} /> : null}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 18, gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 22, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {song.title}
              </h2>
              <p style={{ color: 'var(--sp-text-sub)', fontSize: 14, marginTop: 2 }}>{song.artist}</p>
            </div>
            <button className={`sp-icon-btn ${liked ? 'liked' : ''}`} onClick={onToggleLike}>
              <Heart size={22} fill={liked ? 'currentColor' : 'none'} />
            </button>
          </div>

          <div className="sp-scrubber-row" style={{ marginTop: 14 }}>
            <span>{formatSec(positionSec)}</span>
            <input
              type="range"
              className="sp-range"
              min={0}
              max={Math.max(1, durationSec || 1)}
              value={Math.min(positionSec, durationSec || 1)}
              onChange={(e) => onSeek(Number(e.target.value))}
            />
            <span>{formatSec(durationSec)}</span>
          </div>

          <div className="sp-controls" style={{ justifyContent: 'center', marginTop: 14, gap: 22 }}>
            <button className="sp-icon-btn" style={{ color: shuffle ? 'var(--sp-green)' : undefined }} onClick={onToggleShuffle}>
              <Shuffle size={20} />
            </button>
            <button className="sp-icon-btn" onClick={onPrev}>
              <SkipBack size={24} fill="currentColor" />
            </button>
            <button className="sp-play-main" style={{ width: 54, height: 54 }} onClick={onTogglePlay}>
              {playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" style={{ marginLeft: 3 }} />}
            </button>
            <button className="sp-icon-btn" onClick={onNext}>
              <SkipForward size={24} fill="currentColor" />
            </button>
            <button className="sp-icon-btn" style={{ color: repeatMode !== 'off' ? 'var(--sp-green)' : undefined }} onClick={onCycleRepeat}>
              {repeatMode === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}
            </button>
          </div>
        </div>

        <div
          style={{
            background: 'rgba(0,0,0,0.28)',
            border: '1px solid var(--sp-border)',
            borderRadius: 14,
            padding: 16,
            maxHeight: 460,
            overflowY: 'auto',
          }}
        >
          {pane === 'lyrics' ? (
            lyrics?.lines.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {lyrics.lines.map((line, idx) => (
                  <button
                    key={`${line.startMs}-${idx}`}
                    className={`sp-lyric-line ${idx === activeLine ? 'active' : ''}`}
                    onClick={() => onSeek(line.startMs / 1000)}
                  >
                    {line.text}
                  </button>
                ))}
              </div>
            ) : lyrics?.plainLyrics ? (
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 15, lineHeight: 1.65 }}>
                {lyrics.plainLyrics}
              </pre>
            ) : (
              <div style={{ color: 'var(--sp-text-sub)', fontSize: 14 }}>No synced lyrics found for this song yet.</div>
            )
          ) : null}

          {pane === 'queue' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {queue.map((item, idx) => (
                <button
                  key={`${item.videoId}-${idx}`}
                  onClick={() => onPlayQueueIndex(idx)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: 8,
                    borderRadius: 8,
                    textAlign: 'left',
                    background: idx === queueIndex ? 'rgba(30,215,96,0.16)' : 'rgba(255,255,255,0.03)',
                  }}
                >
                  <img
                    src={item.thumbnailUrl ?? ''}
                    alt=""
                    style={{ width: 40, height: 40, borderRadius: 6, objectFit: 'cover', background: 'var(--sp-grid)' }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: idx === queueIndex ? 'var(--sp-green)' : '#fff' }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--sp-text-sub)' }}>{item.artist}</div>
                  </div>
                </button>
              ))}
            </div>
          ) : null}

          {pane === 'fx' ? (
            <AudioFxPanel
              remix={props.remix}
              onSelectRemix={props.onSelectRemix}
              eqPreset={props.eqPreset}
              eqGains={props.eqGains}
              onSelectEqPreset={props.onSelectEqPreset}
              onChangeEqBand={props.onChangeEqBand}
              crossfadeSec={props.crossfadeSec}
              onChangeCrossfade={props.onChangeCrossfade}
              normalizeAudio={props.normalizeAudio}
              onToggleNormalize={props.onToggleNormalize}
              speed={props.speed}
              keepPitch={props.keepPitch}
              onChangeSpeed={props.onChangeSpeed}
              onToggleKeepPitch={props.onToggleKeepPitch}
              sleepRemainingSec={props.sleepRemainingSec}
              onSetSleepMinutes={props.onSetSleepMinutes}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
