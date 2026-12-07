import { Download, Smartphone, Upload } from 'lucide-react';
import { useState } from 'react';
import type { LocalPlaylist, Song } from '../types/music';

interface SettingsViewProps {
  useSaavnAddon: boolean;
  onToggleSaavnAddon: (val: boolean) => void;
  playlists: LocalPlaylist[];
  likedSongs: Song[];
  onImportPlaylist: (name: string, songs: Song[]) => void;
  onExportLibrary: () => void;
}

export function SettingsView({
  useSaavnAddon,
  onToggleSaavnAddon,
  playlists,
  likedSongs,
  onImportPlaylist,
  onExportLibrary,
}: SettingsViewProps) {
  const [importText, setImportText] = useState('');
  const [importName, setImportName] = useState('Imported Playlist');
  const [status, setStatus] = useState('');

  const handleImportJsonOrText = () => {
    const raw = importText.trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const songs: Song[] = parsed
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item, idx) => ({
            videoId: String(item.videoId ?? item.id ?? `imp-${Date.now()}-${idx}`),
            title: String(item.title ?? item.name ?? 'Unknown Track'),
            artist: String(item.artist ?? item.artists ?? 'Unknown Artist'),
            thumbnailUrl: typeof item.thumbnailUrl === 'string' ? item.thumbnailUrl : undefined,
            durationText: typeof item.durationText === 'string' ? item.durationText : undefined,
          }));
        if (songs.length) {
          onImportPlaylist(importName || 'Imported JSON', songs);
          setStatus(`Imported ${songs.length} tracks into "${importName}".`);
          setImportText('');
          return;
        }
      }
    } catch {
      // Fall back to line-by-line text ("Title - Artist" or M3U)
    }

    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    const songs: Song[] = lines.map((line, i) => {
      const parts = line.split(/\s+[-–—]\s+/);
      return {
        videoId: `m3u-${Date.now()}-${i}`,
        title: parts[0] || line,
        artist: parts[1] || 'Unknown Artist',
      };
    });
    if (songs.length) {
      onImportPlaylist(importName || 'Imported Mix', songs);
      setStatus(`Imported ${songs.length} tracks from text list.`);
      setImportText('');
    } else {
      setStatus('No valid tracks detected.');
    }
  };

  return (
    <div style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--sp-green)', textTransform: 'uppercase' }}>Nik Listen Configuration</div>
        <h1 style={{ fontSize: 28, fontWeight: 800, marginTop: 2 }}>Audio Sources, Library & iOS App</h1>
      </div>

      <section style={{ background: 'var(--sp-surface)', borderRadius: 12, padding: 16, border: '1px solid var(--sp-border)' }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>Audio Engine</h2>
        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>JioSaavn 320 kbps AAC Add-on</div>
            <div style={{ fontSize: 12, color: 'var(--sp-text-sub)' }}>
              Matches YouTube Music catalogue tracks with JioSaavn 320 kbps AAC streams via OpenTune verification rules.
            </div>
          </div>
          <input type="checkbox" checked={useSaavnAddon} onChange={(e) => onToggleSaavnAddon(e.target.checked)} />
        </label>
      </section>

      <section style={{ background: 'var(--sp-surface)', borderRadius: 12, padding: 16, border: '1px solid var(--sp-border)' }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Smartphone size={18} color="var(--sp-green)" /> Native iOS App (NikListen.ipa) & PWA
        </h2>
        <p style={{ fontSize: 13, color: 'var(--sp-text-sub)', lineHeight: 1.55 }}>
          This repository includes the full native SwiftUI iOS project in <code>ios/</code> (<code>NikListenCore</code> + <code>NikListen</code> with Spotui styling, AVPlayer, LRCLIB synced lyrics, offline downloads, and AirPlay) plus the GitHub Actions macOS workflow (<code>.github/workflows/ios.yml</code>) to build <code>NikListen-iOS.ipa</code> for SideStore / AltStore / Sideloadly.
        </p>
        <p style={{ fontSize: 12, color: 'var(--sp-text-muted)', marginTop: 8 }}>
          On iPhone Safari right now, you can also tap <strong>Share → Add to Home Screen</strong> to install Nik Listen directly with full audio playback.
        </p>
      </section>

      <section style={{ background: 'var(--sp-surface)', borderRadius: 12, padding: 16, border: '1px solid var(--sp-border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700 }}>Import / Export Library</h2>
          <button className="sp-btn-secondary" onClick={onExportLibrary}>
            <Download size={14} /> Export JSON ({playlists.length} playlists, {likedSongs.length} liked)
          </button>
        </div>
        <input
          value={importName}
          onChange={(e) => setImportName(e.target.value)}
          placeholder="Playlist name"
          style={{
            width: '100%',
            background: 'var(--sp-bg)',
            border: '1px solid var(--sp-border)',
            borderRadius: 8,
            padding: '8px 12px',
            marginBottom: 8,
          }}
        />
        <textarea
          rows={4}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder={'Paste JSON track array or "Song Title - Artist" lines...'}
          style={{
            width: '100%',
            background: 'var(--sp-bg)',
            border: '1px solid var(--sp-border)',
            borderRadius: 8,
            padding: '10px 12px',
            marginBottom: 10,
            resize: 'vertical',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="sp-btn-primary" onClick={handleImportJsonOrText}>
            <Upload size={15} /> Import Tracks
          </button>
          {status ? <span style={{ fontSize: 12, color: 'var(--sp-green)' }}>{status}</span> : null}
        </div>
      </section>
    </div>
  );
}
