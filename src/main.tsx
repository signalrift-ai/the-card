import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';

// Self-hosted so the app keeps its typography offline. Latin subset only —
// the full family drags in Cyrillic and Greek the app never renders.
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';

import './styles.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Register straight away rather than waiting for the load event, so an installed
// app checks for a new version as early as possible and picks up fixes on the
// next launch instead of the one after.
registerSW({ immediate: true });
