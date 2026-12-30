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

/** Sent when the server says this person is signed out or no longer an admin. */
export const ACCESS_CHANGED = 'lookerr:access-changed';

export async function api<T = unknown>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: object,
): Promise<T> {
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
  if (!reply.ok) {
    const failure = new Failure(data);
    if (['signed_out', 'admins_only'].includes(failure.code)) window.dispatchEvent(new Event(ACCESS_CHANGED));
    throw failure;
  }
  return data as T;
}

/** Turns anything thrown into text for the person. */
export const explain = (error: unknown) =>
  error instanceof Failure ? error.message : 'Something went wrong. Try again.';
