import { join, resolve } from 'node:path';

export interface Config {
  dataDir: string;
  host: string;
  port: number;
  /** Encryption key. When empty, one is created in the data folder. */
  secretKey: string;
  /** The address people open, such as https://lookerr.example.com. Optional. */
  publicUrl: URL | null;
  /** Which proxies may report the visitor's real address and protocol. */
  trustProxy: boolean | number | string;
  webDir: string;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT || 5056);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be a port number');
  return {
    dataDir: resolve(env.DATA_DIR || join(import.meta.dirname, '../../../data')),
    host: env.HOST || '0.0.0.0',
    port,
    secretKey: env.SECRET_KEY || '',
    publicUrl: readUrl(env.PUBLIC_URL),
    trustProxy: readTrustProxy(env.TRUST_PROXY),
    webDir: resolve(import.meta.dirname, '../../web/dist'),
  };
}

function readUrl(value?: string): URL | null {
  if (!value) return null;
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !/^https?:$/.test(url.protocol)) throw new Error('PUBLIC_URL must start with http:// or https://');
  return url;
}

/**
 * Off by default: trusting every caller would let anyone fake their address
 * and dodge the attempt limits. Accepts a number of proxies or their addresses.
 */
function readTrustProxy(value?: string): boolean | number | string {
  if (!value || value === 'false') return false;
  if (value === 'true') throw new Error('TRUST_PROXY must be a number of proxies or their addresses, not "true"');
  return /^\d+$/.test(value) ? Number(value) : value;
}
