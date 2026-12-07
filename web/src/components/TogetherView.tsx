import { Copy, Play, RadioTower, Users } from 'lucide-react';
import { useState } from 'react';
import type { Song } from '../types/music';

interface TogetherViewProps {
  roomCode: string;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  inRoom: boolean;
  peersCount: number;
  currentSong: Song | null;
  roomEvents: string[];
  onBroadcastSong: () => void;
}

export function TogetherView({
  roomCode,
  onJoinRoom,
  onLeaveRoom,
  inRoom,
  peersCount,
  currentSong,
  roomEvents,
  onBroadcastSong,
}: TogetherViewProps) {
  const [inputCode, setInputCode] = useState(roomCode || '');
  const [copied, setCopied] = useState(false);

  const randomCode = () => `NIK-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const copyCode = async () => {
    if (!roomCode) return;
    await navigator.clipboard.writeText(roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div style={{ maxWidth: 680 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--sp-green)', textTransform: 'uppercase' }}>OpenTune Session</div>
      <h1 style={{ fontSize: 28, fontWeight: 800, marginTop: 2, marginBottom: 8 }}>Listen Together</h1>
      <p style={{ color: 'var(--sp-text-sub)', fontSize: 14, marginBottom: 20 }}>
        Sync playback state and queue changes across tabs or browser windows on the same device using a room code.
      </p>

      {!inRoom ? (
        <div style={{ background: 'var(--sp-grid)', borderRadius: 12, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value.toUpperCase())}
              placeholder="Enter room code (e.g. NIK-7K2M)"
              style={{
                flex: 1,
                minWidth: 200,
                background: 'var(--sp-bg)',
                border: '1px solid var(--sp-border)',
                borderRadius: 8,
                padding: '10px 12px',
              }}
            />
            <button className="sp-btn-primary" onClick={() => onJoinRoom(inputCode.trim() || randomCode())}>
              <Users size={16} /> Join Room
            </button>
            <button
              className="sp-btn-secondary"
              onClick={() => {
                const code = randomCode();
                setInputCode(code);
                onJoinRoom(code);
              }}
            >
              Create New Room
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ background: 'var(--sp-mini-tint)', borderRadius: 12, padding: 18, border: '1px solid var(--sp-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--sp-green)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <RadioTower size={14} /> Connected • Room {roomCode}
                </div>
                <div style={{ fontSize: 13, color: 'var(--sp-text-sub)', marginTop: 4 }}>
                  Active synced tabs detected: {peersCount}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="sp-btn-secondary" onClick={copyCode}>
                  <Copy size={14} /> {copied ? 'Copied' : 'Copy Code'}
                </button>
                <button className="sp-btn-secondary" onClick={onLeaveRoom}>
                  Leave Room
                </button>
              </div>
            </div>

            {currentSong ? (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--sp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ fontSize: 13 }}>
                  Now playing: <strong>{currentSong.title}</strong> — {currentSong.artist}
                </div>
                <button className="sp-btn-primary" style={{ padding: '7px 14px', fontSize: 12 }} onClick={onBroadcastSong}>
                  <Play size={13} fill="currentColor" /> Sync Track Now
                </button>
              </div>
            ) : null}
          </div>

          <div style={{ background: 'var(--sp-surface)', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--sp-text-sub)', marginBottom: 8 }}>Room Activity</div>
            {roomEvents.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--sp-text-muted)' }}>Waiting for sync events...</div>
            ) : (
              roomEvents.map((ev, i) => (
                <div key={i} style={{ fontSize: 12, color: 'var(--sp-text-sub)', padding: '4px 0', borderBottom: '1px solid var(--sp-border)' }}>
                  {ev}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
