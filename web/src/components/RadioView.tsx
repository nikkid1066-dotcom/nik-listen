import { Play, Radio, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchRadioStations } from '../api/opentune';
import type { RadioStation, Song } from '../types/music';

const RADIO_TAGS = ['', 'pop', 'lofi', 'hindi', 'jazz', 'rock', 'chill', 'electronic', 'classical'];

interface RadioViewProps {
  currentVideoId?: string;
  onPlayStation: (song: Song) => void;
}

export function RadioView({ currentVideoId, onPlayStation }: RadioViewProps) {
  const [tag, setTag] = useState('pop');
  const [query, setQuery] = useState('');
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    void fetchRadioStations(tag, query)
      .then((list) => {
        if (live) setStations(list);
      })
      .catch((e: unknown) => {
        if (live) setError(e instanceof Error ? e.message : 'Unable to load stations');
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [tag, query]);

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--sp-green)', textTransform: 'uppercase' }}>Live Radio</div>
        <h1 style={{ fontSize: 28, fontWeight: 800, marginTop: 2 }}>Global Radio Stations</h1>
      </div>

      <div className="sp-search-input-wrap" style={{ marginBottom: 12 }}>
        <Search size={18} color="#121212" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter live radio stations..."
        />
      </div>

      <div className="sp-filter-row" style={{ marginBottom: 20 }}>
        {RADIO_TAGS.map((t) => (
          <button
            key={t || 'top'}
            className={`sp-pill ${tag === t ? 'active' : ''}`}
            onClick={() => setTag(t)}
          >
            {t ? t.toUpperCase() : 'Top Voted'}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ color: 'var(--sp-text-sub)', fontSize: 14 }}>Tuning global radio directory...</p>
      ) : error ? (
        <p style={{ color: '#ff7070', fontSize: 14 }}>{error}</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 12 }}>
          {stations.map((st) => {
            const active = currentVideoId === `radio:${st.id}`;
            return (
              <button
                key={st.id}
                className="sp-card"
                style={{ border: active ? '1px solid var(--sp-green)' : '1px solid var(--sp-border)' }}
                onClick={() =>
                  onPlayStation({
                    videoId: `radio:${st.id}`,
                    title: st.name,
                    artist: [st.country, st.bitrate ? `${st.bitrate} kbps` : 'Live'].filter(Boolean).join(' • '),
                    thumbnailUrl: st.favicon,
                    radioStreamUrl: st.url,
                  })
                }
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 10,
                      background: 'var(--sp-grid)',
                      display: 'grid',
                      placeItems: 'center',
                      overflow: 'hidden',
                      flexShrink: 0,
                    }}
                  >
                    {st.favicon ? <img src={st.favicon} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Radio size={20} color="var(--sp-green)" />}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="sp-card-title">{st.name}</div>
                    <div className="sp-card-sub">{st.country || st.tags || 'Live broadcast'}</div>
                  </div>
                  <div className="sp-pill active" style={{ padding: 8, borderRadius: '50%' }}>
                    <Play size={14} fill="currentColor" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
