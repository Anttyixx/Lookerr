import '@fontsource-variable/manrope';
import '@fontsource-variable/outfit';
import './tokens.css';
import type { AppState } from '@lookerr/shared';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, type Start } from './App.tsx';
import { api, explain } from './api.ts';
import { finishPlex } from './signin.ts';

/** Outside React, so that a Plex sign-in is only ever finished once. */
async function begin(): Promise<Start> {
  const problem = await finishPlex();
  try {
    return { state: await api<AppState>('GET', '/state'), problem, error: '' };
  } catch (error) {
    return { state: null, problem, error: explain(error) };
  }
}

const root = document.getElementById('root');
if (root) {
  begin().then((start) =>
    createRoot(root).render(
      <StrictMode>
        <App start={start} />
      </StrictMode>,
    ),
  );
}
