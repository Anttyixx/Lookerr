export type Fetch = typeof fetch;

/** Nothing usable came back: no answer, too slow, or an address that doesn't exist. */
export class Unreachable extends Error {}

const TIMEOUT = 8_000;

/**
 * One call to another service. Redirects are never followed, because that
 * could hand a key to a different address. Errors leave out the details,
 * which can include the address and headers.
 */
export async function call(fetcher: Fetch, url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetcher(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
  } catch {
    throw new Unreachable('No answer');
  }
}

/** Reads JSON, or gives null when the reply is something else. */
export async function json(reply: Response): Promise<Record<string, unknown> | unknown[] | null> {
  try {
    const value = await reply.json();
    return typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}
