import { buildApp, webBuilt } from './app.ts';
import { readConfig } from './config.ts';
import { openDb } from './db.ts';
import { loadKey, Redactor, SecretBox } from './secrets.ts';

// Everything written to the data folder is private to this account.
process.umask(0o077);

const config = readConfig();
const db = openDb(config.dataDir);
const redactor = new Redactor();
if (config.secretKey) redactor.add(config.secretKey);
const box = new SecretBox(loadKey(config.dataDir, config.secretKey));

const { app, setup, users, connections } = buildApp({ config, db, redactor, box });
const unreadable = connections.unreadable();
if (unreadable.length) {
  app.log.warn(`The encryption key has changed. Enter the credentials again for: ${unreadable.join(', ')}`);
}
const recheck = setInterval(() => users.recheckAccess(app.log), 3_600_000);

await app.listen({ host: config.host, port: config.port });
if (!webBuilt(config)) app.log.warn('The web app is not built. Run: npm run build');
if (!setup.finished) {
  process.stdout.write(`\n  Lookerr is not set up yet.\n  Setup code: ${setup.code}\n\n`);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    clearInterval(recheck);
    await app.close();
    db.close();
    process.exit(0);
  });
}
