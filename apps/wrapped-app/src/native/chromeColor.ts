import { useCallback, useState } from 'react';
import { type WebToNative } from '../../../wrapped/src/shared/native-bridge/protocol';

export interface Chrome { color: string; icons: 'light' | 'dark' }

/** The ink of the first slide and of the cover: what shows until the web reports a colour. */
export const INITIAL_CHROME: Chrome = { color: '#0e0a14', icons: 'light' };

/** The payload comes from the web view: only a `#rrggbb` colour and a known icon style pass; null = ignore. */
export function parseChrome(m: Extract<WebToNative, { type: 'chrome' }>): Chrome | null {
  if (typeof m.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(m.color)) return null;
  if (m.icons !== 'light' && m.icons !== 'dark') return null;
  return { color: m.color, icons: m.icons };
}

export function useChromeBridge() {
  const [chrome, setChrome] = useState<Chrome>(INITIAL_CHROME);
  const onWebChrome = useCallback((m: Extract<WebToNative, { type: 'chrome' }>) => {
    const next = parseChrome(m);
    if (next) setChrome(prev => (prev.color === next.color && prev.icons === next.icons ? prev : next));
  }, []);
  return { chrome, onWebChrome };
}
