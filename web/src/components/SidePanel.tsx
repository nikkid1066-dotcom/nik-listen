import { Trash2, X } from 'lucide-react';
import { activeLyricIndex } from '../audio/lyrics';
import type { LyricsResult, RemixPreset, Song } from '../types/music';
import { AudioFxPanel } from './AudioFxPanel';
import type { SidePanelTab } from './PlayerBar';

interface SidePanelProps {
  tab: SidePanelTab;
  onSelectTab: (tab: SidePanelTab) => void;
  onClose: () => void;
  currentSong: Song | null;
  positionSec: number;
  lyrics: LyricsResult | null;
  lyricsLoading: boolean;
  onSeek: (sec: number) => void;
  queue: Song[];
  queueIndex: number;
  onPlayQueueIndex: (index: number) => void;
  onRemoveQueueIndex: (index: number) => void;
  autoplay: boolean;
  onToggleAutoplay: (val: boolean) => void;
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
}

export function SidePanel(props: SidePanelProps) {
  const {
    tab,
    onSelectTab,
    onClose,
    currentSong,
    positionSec,
    lyrics,
    lyricsLoading,
    onSeek,
    queue,
    queueIndex,
    onPlayQueueIndex,
    onRemoveQueueIndex,
    autoplay,
    onToggleAutoplay,
  } = props;

  const activeLine = lyrics?.lines.length ? activeLyricIndex(lyrics.lines, Math.floor(positionSec * 1000)) : -1;

  return (
    <aside className="sp-side-panel" aria-label="Now Playing Drawer">
      <div className="sp-panel-tabs" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['lyrics', 'queue', 'fx'] as SidePanelTab[]).map((t) => (
            <button
              key={t}
              className={`sp-pill ${tab === t ? 'active' : ''}`}
              style={{ padding: '5px 12px', fontSize: 12 }}
              onClick={() => onSelectTab(t)}
            >
              {t === 'lyrics' ? 'Lyrics' : t === 'queue' ? 'Up Next' : 'EQ & FX'}
            </button>
          ))}
        </div>
        <button className="sp-icon-btn" onClick={onClose} title="Close panel">
          <X size={16} />
        </button>
      </div>

      <div className="sp-panel-body">
        {tab === 'lyrics' ? (
          lyricsLoading ? (
            <div style={{ color: 'var(--sp-text-sub)', fontSize: 13 }}>Loading synced lyrics from LRCLIB...</div>
          ) : !currentSong ? (
            <div style={{ color: 'var(--sp-text-muted)', fontSize: 13 }}>Play a track to see live lyrics.</div>
          ) : lyrics?.lines.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 11, color: 'var(--sp-text-muted)', marginBottom: 6 }}>
                Source: {lyrics.source ?? 'LRCLIB'} • Tap any line to seek
              </div>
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
            <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 14, lineHeight: 1.6, color: 'var(--sp-text-sub)' }}>
              {lyrics.plainLyrics}
            </pre>
          ) : (
            <div style={{ color: 'var(--sp-text-muted)', fontSize: 13 }}>No lyrics found for this track.</div>
          )
        ) : null}

        {tab === 'queue' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '4px 6px' }}>
              <span>Autoplay Radio (YouTube Music)</span>
              <input type="checkbox" checked={autoplay} onChange={(e) => onToggleAutoplay(e.target.checked)} />
            </label>
            {queue.map((song, idx) => (
              <div
                key={`${song.videoId}-${idx}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '6px 8px',
                  borderRadius: 8,
                  background: idx === queueIndex ? 'rgba(30,215,96,0.14)' : 'rgba(255,255,255,0.03)',
                  cursor: 'pointer',
                }}
                onClick={() => onPlayQueueIndex(idx)}
              >
                <img
                  src={song.thumbnailUrl ?? ''}
                  alt=""
                  style={{ width: 38, height: 38, borderRadius: 6, objectFit: 'cover', background: 'var(--sp-grid)' }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: idx === queueIndex ? 'var(--sp-green)' : '#fff',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {song.title}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--sp-text-sub)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {song.artist}
                  </div>
                </div>
                {idx !== queueIndex ? (
                  <button
                    className="sp-icon-btn"
                    style={{ width: 26, height: 26 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveQueueIndex(idx);
                    }}
                    title="Remove"
                  >
                    <Trash2 size={13} />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'fx' ? (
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
    </aside>
  );
}
