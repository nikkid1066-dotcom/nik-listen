import {
  Disc3,
  Heart,
  Home,
  ListMusic,
  Plus,
  Radio,
  Search,
  Settings,
  Users,
} from 'lucide-react';
import type { LocalPlaylist, NavView } from '../types/music';

interface SidebarProps {
  view: NavView;
  onNavigate: (view: NavView) => void;
  likedCount: number;
  playlists: LocalPlaylist[];
  onCreatePlaylist: () => void;
  onOpenLiked: () => void;
  onOpenPlaylist: (id: string) => void;
}

export function Sidebar({
  view,
  onNavigate,
  likedCount,
  playlists,
  onCreatePlaylist,
  onOpenLiked,
  onOpenPlaylist,
}: SidebarProps) {
  return (
    <aside className="sp-sidebar" aria-label="Primary navigation">
      <div className="sp-brand">
        <div className="sp-brand-logo">
          <Disc3 size={20} />
        </div>
        <div>
          <div className="sp-brand-title">nik-listen</div>
          <div className="sp-brand-sub">OpenTune × Spotui</div>
        </div>
      </div>

      <nav className="sp-nav-group">
        <button className={`sp-nav-btn ${view === 'home' ? 'active' : ''}`} onClick={() => onNavigate('home')}>
          <Home size={20} />
          <span>Home</span>
        </button>
        <button className={`sp-nav-btn ${view === 'search' ? 'active' : ''}`} onClick={() => onNavigate('search')}>
          <Search size={20} />
          <span>Search</span>
        </button>
        <button className={`sp-nav-btn ${view === 'library' ? 'active' : ''}`} onClick={() => onNavigate('library')}>
          <ListMusic size={20} />
          <span>Your Library</span>
        </button>
        <button className={`sp-nav-btn ${view === 'radio' ? 'active' : ''}`} onClick={() => onNavigate('radio')}>
          <Radio size={20} />
          <span>Live Radio</span>
        </button>
        <button className={`sp-nav-btn ${view === 'together' ? 'active' : ''}`} onClick={() => onNavigate('together')}>
          <Users size={20} />
          <span>Listen Together</span>
        </button>
        <button className={`sp-nav-btn ${view === 'settings' ? 'active' : ''}`} onClick={() => onNavigate('settings')}>
          <Settings size={20} />
          <span>Audio & Settings</span>
        </button>
      </nav>

      <div className="sp-side-section">
        <div className="sp-side-label">
          <span>Playlists</span>
          <button
            className="sp-icon-btn"
            style={{ width: 24, height: 24 }}
            title="Create playlist"
            onClick={onCreatePlaylist}
          >
            <Plus size={15} />
          </button>
        </div>

        <button className="sp-playlist-row" onClick={onOpenLiked}>
          <div className="sp-playlist-thumb liked">
            <Heart size={16} fill="currentColor" />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: '#fff', fontWeight: 600 }}>Liked Songs</div>
            <div style={{ fontSize: 11, color: 'var(--sp-text-muted)' }}>{likedCount} songs</div>
          </div>
        </button>

        {playlists.map((pl) => (
          <button key={pl.id} className="sp-playlist-row" onClick={() => onOpenPlaylist(pl.id)}>
            <div className="sp-playlist-thumb">
              {pl.songs[0]?.thumbnailUrl ? (
                <img src={pl.songs[0].thumbnailUrl} alt="" />
              ) : (
                <ListMusic size={16} />
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  color: '#fff',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {pl.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--sp-text-muted)' }}>{pl.songs.length} songs</div>
            </div>
          </button>
        ))}
      </div>
    </aside>
  );
}
