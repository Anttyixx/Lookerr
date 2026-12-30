/** Counts failed tries per visitor and makes them wait after too many. */
export class Attempts {
  #seen = new Map<string, { count: number; until: number }>();
  readonly max: number;
  readonly waitMs: number;

  constructor(max: number, waitMs: number) {
    this.max = max;
    this.waitMs = waitMs;
  }

  /** Milliseconds left to wait, or 0 when a try is allowed. */
  waitLeft(who: string, now = Date.now()): number {
    const entry = this.#seen.get(who);
    return entry && entry.count >= this.max ? Math.max(0, entry.until - now) : 0;
  }

  /** Records a failure and returns how many tries are left. */
  fail(who: string, now = Date.now()): number {
    if (this.#seen.size > 10_000) {
      for (const [key, entry] of this.#seen) if (entry.until <= now) this.#seen.delete(key);
    }
    const old = this.#seen.get(who);
    const count = old && old.until > now ? old.count + 1 : 1;
    this.#seen.set(who, { count, until: now + this.waitMs });
    return Math.max(0, this.max - count);
  }

  clear(who: string): void {
    this.#seen.delete(who);
  }
}
