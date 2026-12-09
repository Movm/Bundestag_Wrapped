import { useLayoutEffect } from 'react';
import { postToNative } from '@/lib/native-shell';
import type { Surface } from './surfaces';

/** Pink is the one light field; dark icons read on it, light icons on the rest. */
const icons = (surface: Surface) => (surface === 'pink' ? 'dark' : 'light');

/**
 * Tints the browser chrome with the surface on screen, so the status bar and
 * toolbar continue the slide instead of framing it: `theme-color` for Chrome on
 * Android, Safari up to 18 and the installed app, the body background for
 * Safari 26, which samples the page instead of reading the meta tag. Inside the
 * native app neither exists, so the same colour goes to the shell as `chrome`.
 */
export function useChromeColor(surface: Surface) {
  useLayoutEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const initialThemeColor = meta?.content ?? '';
    const initialBackground = document.body.style.backgroundColor;
    return () => {
      if (meta) meta.content = initialThemeColor;
      document.body.style.backgroundColor = initialBackground;
    };
  }, []);

  useLayoutEffect(() => {
    const color = getComputedStyle(document.documentElement).getPropertyValue(`--color-wr-${surface}`).trim();
    if (!color) return;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    document.body.style.backgroundColor = color;
    postToNative({ type: 'chrome', color, icons: icons(surface) });
  }, [surface]);
}
