import '@fontsource-variable/outfit';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startUpdates } from './pwa/updates';

// The new interface is looked over on the live site at ?look before it takes the old one's place.
const look = new URLSearchParams(window.location.search).has('look');
const [{ default: App }] = look ? await Promise.all([import('./App'), import('./styles.css')]) : await Promise.all([import('./old/App'), import('./old/styles.css')]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const go = () => void startUpdates(import.meta.env.BASE_URL);
if (import.meta.env.PROD) { if (document.readyState === 'complete') go(); else window.addEventListener('load', go); }
