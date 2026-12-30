import { test as base, expect, type Page } from '@playwright/test';
import { buildApp } from '../apps/server/src/app.ts';
import { readConfig } from '../apps/server/src/config.ts';
import { openDb } from '../apps/server/src/db.ts';
import { Redactor, SecretBox } from '../apps/server/src/secrets.ts';
import { fakeWorld, KEY } from '../apps/server/test/fakes.ts';

/** Every test gets its own new install, with simulated services. */
const test = base.extend<{ install: { url: string; code: string; world: ReturnType<typeof fakeWorld> } }>({
  install: async ({ page }, use) => {
    const world = fakeWorld();
    const { app, setup } = buildApp({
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
    await use({ url, code: setup.code, world });
    await app.close();
    expect(problems).toEqual([]);
  },
});

const heading = (page: Page, name: string) => expect(page.getByRole('heading', { name })).toBeVisible();
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const shot = async (page: Page, name: string) => {
  await fits(page);
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
  }
};

async function toServices(page: Page, install: { url: string; code: string }) {
  await page.goto(install.url);
  await page.getByLabel('Setup code').fill(install.code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue with Plex' }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await heading(page, 'Connect your apps');
}

test('sets up a new install from start to finish', async ({ page, install }) => {
  await page.goto(install.url);
  await heading(page, 'Set up Lookerr');
  await shot(page, '1-claim');
  await page.getByLabel('Setup code').fill('AAAA-AAAA');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText('You have 4 tries left');
  await shot(page, '2-wrong-code');
  await page.getByLabel('Setup code').fill(install.code.toLowerCase());
  await page.getByRole('button', { name: 'Continue' }).click();

  await heading(page, 'Sign in with Plex');
  await shot(page, '3-plex');
  await page.getByRole('button', { name: 'Continue with Plex' }).click();

  await heading(page, 'Choose your server');
  await expect(page).toHaveURL(`${install.url}/`);
  await expect(page.getByRole('radio', { name: /Living Room/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /Riley/ })).toBeDisabled();
  await shot(page, '4-server');
  await page.getByRole('button', { name: 'Continue' }).click();

  await heading(page, 'Connect your apps');
  // Reloading keeps the place in setup.
  await page.reload();
  await page.getByRole('button', { name: /Sonarr/ }).click();
  await page.getByLabel('Address').fill('http://radarr.test');
  await page.getByLabel('API key').fill(KEY);
  await page.getByRole('button', { name: 'Test' }).click();
  await expect(page.getByRole('alert')).toContainText('That address belongs to Radarr, not Sonarr');
  await shot(page, '5-services');
  await page.getByLabel('Address').fill('http://sonarr.test');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Connected to Sonarr 4.0.1.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Sonarr.*Connected/ })).toBeVisible();
  await expect(page.getByLabel('API key')).toHaveValue('');
  await page.getByRole('button', { name: 'Finish setup' }).click();

  await heading(page, 'Hello, Alex');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await heading(page, 'Welcome');
  await shot(page, '6-sign-in');
});

test('connects qBittorrent with a password', async ({ page, install }) => {
  await toServices(page, install);
  await page.getByRole('button', { name: /qBittorrent/ }).click();
  await page.getByRole('button', { name: 'Password' }).click();
  await page.getByLabel('Address').fill('http://qbit-old.test');
  await page.getByLabel('Username').fill('admin');
  await page.getByRole('textbox', { name: 'Password' }).fill('right-password');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Connected to qBittorrent 4.6.7.')).toBeVisible();
});

test('turns away someone without access, then lets them in once shared', async ({ page, install }) => {
  await toServices(page, install);
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();

  install.world.signsIn = 'token-stranger';
  await page.getByRole('button', { name: 'Continue with Plex' }).click();
  await heading(page, 'You don’t have access yet');
  await expect(page.getByText('stranger_k')).toBeVisible();
  await shot(page, '7-no-access');

  const account = install.world.accounts['token-stranger'];
  account?.servers.push({ id: 'server-living', name: 'Living Room', owned: false });
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('button', { name: 'Continue with Plex' }).click();
  await heading(page, 'Hello, stranger_k');
  await expect(page.getByText('signed in as a user')).toBeVisible();
});

test('explains a Plex sign-in that was not finished', async ({ page, install }) => {
  install.world.signsIn = null;
  await page.goto(install.url);
  await page.getByLabel('Setup code').fill(install.code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue with Plex' }).click();
  await expect(page.getByRole('alert')).toContainText('wasn’t finished');
});
