import '@fontsource-variable/outfit';
import '@fontsource-variable/jetbrains-mono';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { startUpdates } from './pwa/updates';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

if (import.meta.env.PROD) window.addEventListener('load', () => void startUpdates(import.meta.env.BASE_URL));
