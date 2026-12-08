import { Volume2, VolumeX, Music, Menu, X } from 'lucide-react';
import { useState, useEffect } from 'react';
import { IS_DEV_AUDIO_DISABLED, useAudioStore, useTrackInfo } from '@/stores/audioStore';
import { themeMusic } from '@/lib/theme-music';

interface WrappedToolbarProps {
  isMenuOpen: boolean;
  onMenuToggle: () => void;
}

export function WrappedToolbar({ isMenuOpen, onMenuToggle }: WrappedToolbarProps) {
  const muted = useAudioStore((s) => s.isMuted);
  const toggleMute = useAudioStore((s) => s.toggleMute);
  const currentTheme = useAudioStore((s) => s.currentTheme);
  const trackInfo = useTrackInfo();
  const [showTrackInfo, setShowTrackInfo] = useState(false);

  // Show track info briefly when theme changes
  useEffect(() => {
    if (currentTheme && !muted) {
      const frame = requestAnimationFrame(() => setShowTrackInfo(true));
      const timer = setTimeout(() => setShowTrackInfo(false), 3000);
      return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
    }
  }, [currentTheme, muted]);

  const handleToggleMute = () => {
    const newMuted = toggleMute();

    // Also control theme music when muting/unmuting
    if (newMuted) {
      themeMusic.pause();
    } else {
      themeMusic.resume();
    }
  };

  return (
    <div className="fixed top-4 right-4 z-50 flex items-center gap-3">
      {/* Track info (shows on theme change). Always mounted and faded with a
          CSS class (compositor-only), so a theme change never mounts components
          mid-story. On phones it briefly covers the story progress. */}
      {trackInfo && (
        <div className="ds-track-pill ds-glass" data-show={showTrackInfo && !muted} aria-hidden={!(showTrackInfo && !muted)}>
          <Music size={14} aria-hidden="true" className="shrink-0" />
          <div className="ds-track-pill__text">
            <div className="font-bold">{trackInfo.title}</div>
            <div>{trackInfo.artist}</div>
          </div>
        </div>
      )}

      {/* Audio toggle */}
      <button
        type="button"
        onClick={handleToggleMute}
        disabled={IS_DEV_AUDIO_DISABLED}
        className="ds-icon-button ds-glass"
        aria-label={IS_DEV_AUDIO_DISABLED ? 'Ton im Entwicklungsmodus deaktiviert' : muted ? 'Ton einschalten' : 'Ton ausschalten'}
        title={IS_DEV_AUDIO_DISABLED ? 'Ton ist im Entwicklungsmodus deaktiviert' : trackInfo ? `${trackInfo.title} - ${trackInfo.artist}` : undefined}
      >
        {muted ? (
          <VolumeX size={20} strokeWidth={2.4} aria-hidden="true" />
        ) : currentTheme ? (
          // Music is confirmed playing (currentTheme is only set once play() resolved): equalizer bars.
          <span className="ds-eq" aria-hidden="true">{[0, 1, 2, 3].map(i => <span key={i}><span /></span>)}</span>
        ) : (
          <Volume2 size={20} strokeWidth={2.4} aria-hidden="true" />
        )}
      </button>

      {/* Menu toggle */}
      <button
        type="button"
        onClick={event => { event.currentTarget.focus(); onMenuToggle(); }}
        className="ds-icon-button ds-glass"
        aria-expanded={isMenuOpen}
        aria-label={isMenuOpen ? 'Menü schließen' : 'Menü öffnen'}
      >
        {isMenuOpen ? <X size={20} strokeWidth={2.6} aria-hidden="true" /> : <Menu size={20} strokeWidth={2.6} aria-hidden="true" />}
      </button>
    </div>
  );
}
