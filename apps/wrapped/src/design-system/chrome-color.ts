import { useEffect } from 'react';
import type { Surface } from './surfaces';

/**
 * Tints the browser chrome with the surface on screen, so the status bar and
 * toolbar continue the slide instead of framing it: `theme-color` for Chrome on
 * Android, Safari up to 18 and the installed app, the body background for
 * Safari 26, which samples the page instead of reading the meta tag.
 */
export function useChromeColor(surface: Surface) {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const color = getComputedStyle(document.documentElement).getPropertyValue(`--color-wr-${surface}`).trim();
    if (!meta || !color) return;
    const initial = meta.content;
    meta.content = color;
    document.body.style.backgroundColor = color;
    return () => {
      meta.content = initial;
      document.body.style.backgroundColor = '';
    };
  }, [surface]);
}
