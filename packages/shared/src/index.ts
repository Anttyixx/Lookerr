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
  /** Apps that are connected, which decides the pages shown. Empty when signed out. */
  services: ServiceId[];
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
  /** offline: nothing answered. refused: the key or password was turned down. */
  reason?: 'offline' | 'refused';
}

export type ServiceStatus = Partial<Record<ServiceId, TestResult>>;

export interface Person {
  id: number;
  name: string;
  role: Role;
  owner: boolean;
  signedIn: boolean;
}

export interface People {
  server: string;
  people: Person[];
}

export const PAGES = ['discover', 'requests', 'queue', 'problems', 'settings'] as const;
export type PageId = (typeof PAGES)[number];

/** Pages of apps that aren't connected stay hidden. Settings is always there. */
export function pagesFor(role: Role, services: ServiceId[]): PageId[] {
  const any = (...wanted: ServiceId[]) => wanted.some((x) => services.includes(x));
  const browse = any('seerr', 'lidarr');
  const manage = role === 'admin' && any('radarr', 'sonarr', 'lidarr', 'qbittorrent');
  return PAGES.filter((page) => {
    if (page === 'settings') return true;
    return page === 'discover' || page === 'requests' ? browse : manage;
  });
}

/** Whether an address stays inside a home network, where plain http is acceptable. */
export function isHomeAddress(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host.includes(':')) return host === '::1' || /^(f[cd]|fe[89ab])/.test(host);
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    // The last range is used by private networks such as Tailscale.
    return /^(127|10)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(
      host,
    );
  }
  return !host.includes('.') || /\.(local|lan|home|internal|localhost|home\.arpa)$/.test(host);
}
