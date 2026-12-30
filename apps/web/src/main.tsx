import '@fontsource-variable/manrope';
import '@fontsource-variable/outfit';
import './tokens.css';
import './app.css';
import type { AppState } from '@lookerr/shared';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

const TEXT: Record<AppState['phase'], string> = {
  claim: 'The server is running and waiting to be set up.',
  setup: 'Setup has started.',
  ready: 'The server is running.',
};

/** Stands in until the setup and sign-in designs are approved. */
function App() {
  const [text, setText] = useState('Connecting to the server…');
  useEffect(() => {
    fetch('/api/state')
      .then((reply) => (reply.ok ? (reply.json() as Promise<AppState>) : Promise.reject()))
      .then((state) => setText(TEXT[state.phase]))
      .catch(() => setText('Can’t reach the Lookerr server.'));
  }, []);
  return (
    <main className="placeholder">
      <h1>Lookerr</h1>
      <p role="status">{text}</p>
    </main>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
