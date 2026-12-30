/** Types used by both the front end and the back end. */

export type Role = 'admin' | 'user';

export interface CurrentUser {
  id: number;
  name: string;
  role: Role;
  /** Owns the Plex server. Always an admin. */
  owner: boolean;
}

/** What the browser needs to know to pick its first screen. */
export interface AppState {
  /**
   * claim: nobody has entered the setup code in this browser yet.
   * setup: the code was accepted here and setup is in progress.
   * ready: setup is finished.
   */
  phase: 'claim' | 'setup' | 'ready';
  user: CurrentUser | null;
}

export interface ApiError {
  error: string;
  /** Shown to the person as is. */
  message: string;
  triesLeft?: number;
  retryAfterSeconds?: number;
}
