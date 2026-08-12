import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        navigateFallback: 'index.html',
      },
      manifest: {
        name: 'THE CARD',
        short_name: 'THE CARD',
        description: "Track what you spend on other people's cards — and what you still owe them.",
        start_url: './index.html',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        // Must match --bg in the dark theme, or the install splash flashes a
        // different colour than the app it opens into.
        background_color: '#060b16',
        theme_color: '#060b16',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          {
            name: 'New transaction',
            short_name: 'Add',
            description: 'Record a new payment made on someone else’s card',
            url: './index.html#/add',
            icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }],
          },
        ],
      },
    }),
  ],
});
