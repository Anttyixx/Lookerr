import type { ApiError } from '@lookerr/shared';

export class Failure extends Error {
  readonly code: string;
  readonly details: Partial<ApiError>;

  constructor(details: Partial<ApiError>) {
    super(details.message ?? 'Something went wrong. Try again.');
    this.code = details.error ?? 'unknown';
    this.details = details;
  }
}

export async function api<T = unknown>(method: 'GET' | 'POST' | 'PUT', path: string, body?: object): Promise<T> {
  let reply: Response;
  try {
    reply = await fetch(`/api${path}`, {
      method,
      ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Failure({ error: 'offline', message: 'Can’t reach the Lookerr server. Check that it’s running.' });
  }
  const data = await reply.json().catch(() => ({}));
  if (!reply.ok) throw new Failure(data);
  return data as T;
}

/** Turns anything thrown into text for the person. */
export const explain = (error: unknown) =>
  error instanceof Failure ? error.message : 'Something went wrong. Try again.';
