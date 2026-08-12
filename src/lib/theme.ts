import { useEffect } from 'react';
import type { Settings } from './types';

// Kept in step with --bg in styles.css for each theme.
const META_LIGHT = '#f5f8ff';
const META_DARK = '#060b16';

export function useTheme(theme: Settings['theme']): void {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
      // Keep the iOS status bar and Android chrome in step with the app.
      for (const el of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
        el.content = resolved === 'dark' ? META_DARK : META_LIGHT;
        el.removeAttribute('media');
      }
    };

    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}
