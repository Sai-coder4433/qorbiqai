import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { attemptStaleChunkReload } from './lib/lazy-retry.ts';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  attemptStaleChunkReload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
