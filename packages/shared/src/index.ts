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
  /** Where setup has got to. Null outside setup. */
  step: 'plex' | 'server' | 'services' | null;
  user: CurrentUser | null;
}

export interface ApiError {
  error: string;
  /** Shown to the person as is. */
  message: string;
  /** With no_access: who signed in to Plex. */
  name?: string;
  triesLeft?: number;
  retryAfterSeconds?: number;
}

/** What happened after coming back from Plex's page. */
export type SignInResult = { next: 'home' } | { next: 'choose_server' };

export interface PlexServer {
  id: string;
  name: string;
  owned: boolean;
}

export const SERVICES = ['seerr', 'radarr', 'sonarr', 'lidarr', 'qbittorrent'] as const;
export type ServiceId = (typeof SERVICES)[number];

export const SERVICE_NAMES: Record<ServiceId, string> = {
  seerr: 'Seerr',
  radarr: 'Radarr',
  sonarr: 'Sonarr',
  lidarr: 'Lidarr',
  qbittorrent: 'qBittorrent',
};

export type SignInMethod = 'key' | 'password';

/** A saved connection. Never includes the key or password. */
export interface Connection {
  service: ServiceId;
  saved: boolean;
  url: string;
  method: SignInMethod;
  username: string;
}

/** Leave the key or password empty to use the saved one. */
export interface ConnectionInput {
  url: string;
  method: SignInMethod;
  apiKey?: string;
  username?: string;
  password?: string;
}

export interface TestResult {
  ok: boolean;
  message: string;
}
