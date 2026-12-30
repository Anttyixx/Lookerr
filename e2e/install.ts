/** Shared by the browser tests. */
import { test as base, expect, type Page } from '@playwright/test';
import { buildApp } from '../apps/server/src/app.ts';
import { readConfig } from '../apps/server/src/config.ts';
import { openDb } from '../apps/server/src/db.ts';
import { Redactor, SecretBox } from '../apps/server/src/secrets.ts';
import { fakeWorld } from '../apps/server/test/fakes.ts';

/** Every test gets its own new install, with simulated services. */
export const test = base.extend<{
  install: { url: string; code: string; world: ReturnType<typeof fakeWorld>; forgetStatus: () => void };
}>({
  install: async ({ page }, use) => {
    const world = fakeWorld();
    const { app, setup, connections } = buildApp({
      config: readConfig({}),
      db: openDb(':memory:'),
      redactor: new Redactor(),
      box: new SecretBox(Buffer.alloc(32, 7)),
      fetch: world.fetch,
      writeLog: () => {},
    });
    const url = await app.listen({ host: '127.0.0.1', port: 0 });
    // Plex's page, for someone who signs in straight away.
    await page.route('https://app.plex.tv/**', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<script>location = new URLSearchParams(location.hash.slice(2)).get('forwardUrl')</script>`,
      }),
    );
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (line) => {
      if (/Content Security Policy/i.test(line.text())) problems.push(line.text());
    });
    await use({ url, code: setup.code, world, forgetStatus: () => connections.forgetStatus() });
    await app.close();
    expect(problems).toEqual([]);
  },
});

export const heading = (page: Page, name: string) => expect(page.getByRole('heading', { name })).toBeVisible();
export const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
export const shot = async (page: Page, name: string) => {
  await fits(page);
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
  }
};

export async function toServices(page: Page, install: { url: string; code: string }) {
  await page.goto(install.url);
  await page.getByLabel('Setup code').fill(install.code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue with Plex' }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await heading(page, 'Connect your apps');
}
