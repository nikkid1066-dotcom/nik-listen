import { Sparkles, Timer } from 'lucide-react';
import { EQ_BANDS, EQ_PRESETS, REMIX_CONFIGS } from '../audio/dspEngine';
import type { RemixPreset } from '../types/music';

interface AudioFxPanelProps {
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

function formatHz(hz: number): string {
  return hz >= 1000 ? `${hz / 1000}k` : `${hz}`;
}

export function AudioFxPanel(props: AudioFxPanelProps) {
  const {
    remix,
    onSelectRemix,
    eqPreset,
    eqGains,
    onSelectEqPreset,
    onChangeEqBand,
    crossfadeSec,
    onChangeCrossfade,
    normalizeAudio,
    onToggleNormalize,
    speed,
    keepPitch,
    onChangeSpeed,
    onToggleKeepPitch,
    sleepRemainingSec,
    onSetSleepMinutes,
  } = props;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
          <Sparkles size={14} color="var(--sp-green)" /> Remix Engine
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(Object.keys(REMIX_CONFIGS) as RemixPreset[]).map((key) => (
            <button
              key={key}
              className={`sp-pill ${remix === key ? 'active' : ''}`}
              style={{ padding: '6px 11px', fontSize: 12 }}
              onClick={() => onSelectRemix(key)}
            >
              {REMIX_CONFIGS[key].label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>15-Band Equalizer & AutoEq</span>
          <select
            value={eqPreset}
            onChange={(e) => onSelectEqPreset(e.target.value)}
            style={{
              background: 'var(--sp-grid)',
              border: '1px solid var(--sp-border)',
              borderRadius: 6,
              padding: '4px 8px',
              fontSize: 12,
            }}
          >
            {Object.keys(EQ_PRESETS).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value="Custom">Custom</option>
          </select>
        </div>

        <div className="sp-eq-grid">
          {EQ_BANDS.map((hz, i) => (
            <label className="sp-eq-band" key={hz}>
              <span>{eqGains[i] > 0 ? `+${eqGains[i].toFixed(0)}` : eqGains[i].toFixed(0)}</span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={eqGains[i] ?? 0}
                onChange={(e) => onChangeEqBand(i, Number(e.target.value))}
              />
              <span>{formatHz(hz)}</span>
            </label>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, background: 'rgba(255,255,255,0.03)', borderRadius: 10 }}>
        <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, alignItems: 'center' }}>
          <span>Crossfade / Automix</span>
          <span style={{ color: 'var(--sp-green)', fontWeight: 700 }}>{crossfadeSec === 0 ? 'Off' : `${crossfadeSec}s`}</span>
        </label>
        <input
          type="range"
          className="sp-range"
          min={0}
          max={12}
          step={1}
          value={crossfadeSec}
          onChange={(e) => onChangeCrossfade(Number(e.target.value))}
        />

        <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, alignItems: 'center', marginTop: 4 }}>
          <span>Playback Speed ({speed.toFixed(2)}x)</span>
          <button className="sp-pill" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => onChangeSpeed(1)}>
            Reset
          </button>
        </label>
        <input
          type="range"
          className="sp-range"
          min={0.5}
          max={2}
          step={0.05}
          value={speed}
          onChange={(e) => onChangeSpeed(Number(e.target.value))}
        />

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, marginTop: 4 }}>
          <span>Keep Vocal Pitch</span>
          <input type="checkbox" checked={keepPitch} onChange={(e) => onToggleKeepPitch(e.target.checked)} />
        </label>

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
          <span>Loudness Normalization</span>
          <input type="checkbox" checked={normalizeAudio} onChange={(e) => onToggleNormalize(e.target.checked)} />
        </label>
      </div>

      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Timer size={14} color="var(--sp-green)" /> Sleep Timer (Fade-Out)
          </span>
          {sleepRemainingSec !== null ? (
            <span style={{ fontSize: 12, color: 'var(--sp-green)' }}>{Math.ceil(sleepRemainingSec / 60)} min left</span>
          ) : null}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {[null, 10, 15, 30, 45, 60].map((min) => (
            <button
              key={String(min)}
              className={`sp-pill ${(min === null && sleepRemainingSec === null) ? 'active' : ''}`}
              style={{ padding: '6px 10px', fontSize: 12 }}
              onClick={() => onSetSleepMinutes(min)}
            >
              {min === null ? 'Off' : `${min}m`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
