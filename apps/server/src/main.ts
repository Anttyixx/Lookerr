import { buildApp, webBuilt } from './app.ts';
import { readConfig } from './config.ts';
import { openDb } from './db.ts';
import { loadKey, Redactor, SecretBox } from './secrets.ts';

const config = readConfig();
const db = openDb(config.dataDir);
const redactor = new Redactor();
if (config.secretKey) redactor.add(config.secretKey);
// Opened now so that a bad key stops the start instead of failing later.
new SecretBox(loadKey(config.dataDir, config.secretKey));

const { app, setup } = buildApp({ config, db, redactor });

await app.listen({ host: config.host, port: config.port });
if (!webBuilt(config)) app.log.warn('The web app is not built. Run: npm run build');
if (!setup.finished) {
  process.stdout.write(`\n  Lookerr is not set up yet.\n  Setup code: ${setup.code}\n\n`);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close();
    db.close();
    process.exit(0);
  });
}
