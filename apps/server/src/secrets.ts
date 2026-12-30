import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Encrypts credentials before they are stored. */
export class SecretBox {
  #key: Buffer;

  constructor(key: Buffer) {
    if (key.length !== 32) throw new Error('The encryption key must be 32 bytes');
    this.#key = key;
  }

  /** `label` ties the result to its purpose, so stored values can't be swapped around. */
  seal(text: string, label: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.#key, iv).setAAD(Buffer.from(label));
    const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return `v1.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')}`;
  }

  open(sealed: string, label: string): string {
    const raw = Buffer.from(sealed.slice(3), 'base64url');
    if (!sealed.startsWith('v1.') || raw.length < 28) throw new Error('Stored credential is not readable');
    const decipher = createDecipheriv('aes-256-gcm', this.#key, raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(label)).setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  }
}

/** Uses SECRET_KEY when given, otherwise a key file created on first start. */
export function loadKey(dataDir: string, secretKey: string): Buffer {
  if (secretKey) {
    if (secretKey.length < 32) throw new Error('SECRET_KEY must be at least 32 random characters');
    return createHash('sha256').update(secretKey).digest();
  }
  const file = join(dataDir, 'secret.key');
  try {
    writeFileSync(file, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  return Buffer.from(readFileSync(file, 'utf8').trim(), 'hex');
}

/** Hides known secrets in anything written to the log. */
export class Redactor {
  #values = new Set<string>();

  add(value: string): void {
    // Very short values would blank out ordinary words.
    if (value.length < 6) return;
    this.#values.add(value);
    this.#values.add(encodeURIComponent(value));
    this.#values.add(JSON.stringify(value).slice(1, -1));
  }

  clean(line: string): string {
    // Longest first, so a secret that contains another one is hidden whole.
    for (const value of [...this.#values].sort((a, b) => b.length - a.length)) {
      line = line.replaceAll(value, '[hidden]');
    }
    return line;
  }
}
