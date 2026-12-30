import type { SignInResult } from '@lookerr/shared';
import { api, Failure } from './api.ts';

export const RETURN_PATH = '/auth/return';

/** Leaves for Plex's own page, which comes back to RETURN_PATH. */
export async function goToPlex(): Promise<void> {
  const { url } = await api<{ url: string }>('POST', '/auth/plex/start');
  window.location.assign(url);
}

/** Runs once when the page loads after coming back from Plex. */
export async function finishPlex(): Promise<Failure | null> {
  if (window.location.pathname !== RETURN_PATH) return null;
  window.history.replaceState(null, '', '/');
  // Plex can take a moment to pass the sign-in on.
  for (let tries = 3; ; tries--) {
    try {
      await api<SignInResult>('POST', '/auth/plex/finish');
      return null;
    } catch (error) {
      if (!(error instanceof Failure)) throw error;
      if (error.code !== 'not_finished' || tries <= 1) return error;
      await new Promise((done) => setTimeout(done, 1000));
    }
  }
}
