import '@fontsource-variable/outfit';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { startUpdates } from './pwa/updates';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const go = () => void startUpdates(import.meta.env.BASE_URL);
if (import.meta.env.PROD) { if (document.readyState === 'complete') go(); else window.addEventListener('load', go); }
