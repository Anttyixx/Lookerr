import { expect, type Page } from '@playwright/test';
import { KEY } from '../apps/server/test/fakes.ts';
import { heading, shot, test, toServices } from './install.ts';

const menu = (page: Page) => page.getByRole('navigation');
const go = (page: Page, name: string) => menu(page).getByRole('button', { name }).click();
/** Saves a connection the way the setup page does. */
const connect = (page: Page, service: string) =>
  page.evaluate(
    ([service, apiKey]) =>
      fetch(`/api/connections/${service}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: `http://${service}.test`, method: 'key', apiKey }),
      }).then((reply) => reply.json()),
    [service, KEY],
  );

async function ready(page: Page, install: { url: string; code: string }, services: string[]) {
  await toServices(page, install);
  for (const service of services) expect(await connect(page, service)).toMatchObject({ ok: true });
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expect(menu(page)).toBeVisible();
}

/** The highlight must end up exactly on the selected item. */
async function settled(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const box = (selector: string) => {
          const r = document.querySelector(selector)?.getBoundingClientRect();
          return r && [r.x, r.y, r.width, r.height].map(Math.round).join();
        };
        return document.querySelectorAll('.highlight').length === 1 && box('.highlight') === box('nav [aria-current]');
      }),
    )
    .toBe(true);
}

test('moves between pages, and the address, Back and reload follow', async ({ page, install }) => {
  await ready(page, install, ['seerr', 'sonarr']);
  await heading(page, 'Trending now');
  await settled(page);
  await shot(page, '8-discover');
  for (const [name, title] of [
    ['Requests', 'All requests'],
    ['Queue', 'Downloading now'],
    ['Settings', 'Connections'],
    ['Problems', 'Needs attention'],
  ] as const) {
    await go(page, name);
    await heading(page, title);
    await expect(page).toHaveURL(`${install.url}/${name.toLowerCase()}`);
    await settled(page);
  }
  await page.goBack();
  await heading(page, 'Connections');
  await page.reload();
  await heading(page, 'Connections');
  await settled(page);
});

test('the highlight lands right when pages are changed quickly', async ({ page, install }) => {
  await ready(page, install, ['seerr', 'sonarr']);
  for (const name of ['Settings', 'Discover', 'Settings', 'Queue', 'Problems', 'Settings']) await go(page, name);
  await settled(page);
});

test('the menu follows the connected apps', async ({ page, install }) => {
  await ready(page, install, []);
  await expect(menu(page).getByRole('button')).toHaveText(['Settings']);
  await page.getByRole('button', { name: /^Radarr/ }).click();
  await page.getByLabel('Address').fill('http://radarr.test');
  await page.getByLabel('API key').fill(KEY);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(menu(page).getByRole('button')).toHaveText(['Queue', 'Problems', 'Settings']);
  await expect(page.getByText('Connected to Radarr 4.0.1.')).toBeVisible();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await page.getByRole('button', { name: 'Confirm disconnect' }).click();
  await expect(menu(page).getByRole('button')).toHaveText(['Settings']);
  await settled(page);
});

test('Settings shows which app is offline', async ({ page, install }) => {
  await ready(page, install, ['seerr', 'radarr']);
  install.world.offline.add('radarr.test');
  install.forgetStatus();
  await go(page, 'Settings');
  await page.getByRole('button', { name: /Radarr.*Offline/ }).click();
  await expect(page.getByText('Radarr isn’t answering right now')).toBeVisible();
  await expect(page.getByRole('button', { name: /Seerr.*Connected/ })).toBeVisible();
  await page.waitForTimeout(700);
  await shot(page, '9-settings');
  await page.locator('main').evaluate((main) => main.scrollTo(0, 9999));
  await page.waitForTimeout(100);
  await shot(page, '9-settings-end');
});

test('an admin changes a role, and it applies to that person', async ({ page, install, browser }) => {
  await ready(page, install, ['seerr', 'sonarr']);
  install.world.signsIn = 'token-jordan';
  const other = await browser.newContext();
  const jordan = await other.newPage();
  await jordan.route('https://app.plex.tv/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<script>location = new URLSearchParams(location.hash.slice(2)).get('forwardUrl')</script>`,
    }),
  );
  await jordan.goto(install.url);
  await jordan.getByRole('button', { name: 'Continue with Plex' }).click();
  await expect(menu(jordan).getByRole('button')).toHaveText(['Discover', 'Requests', 'Settings']);

  await go(page, 'Settings');
  const role = page.getByRole('group', { name: 'Role for Jordan' });
  await role.getByRole('button', { name: 'Admin' }).click();
  await expect(role.getByRole('button', { name: 'Admin' })).toHaveAttribute('aria-pressed', 'true');
  await jordan.reload();
  await expect(menu(jordan).getByRole('button')).toHaveText(['Discover', 'Requests', 'Queue', 'Problems', 'Settings']);

  // Taken away again while Jordan has admin pages open.
  await role.getByRole('button', { name: 'User' }).click();
  await expect(role.getByRole('button', { name: 'User' })).toHaveAttribute('aria-pressed', 'true');
  await go(jordan, 'Settings');
  await expect(jordan.getByRole('heading', { name: 'Connections' })).toHaveCount(0);
  await expect(menu(jordan).getByRole('button')).toHaveText(['Discover', 'Requests', 'Settings']);
  await other.close();
});

test('the top edge stays the page color while scrolling', async ({ page, install }) => {
  await ready(page, install, ['seerr', 'radarr', 'sonarr', 'lidarr']);
  await go(page, 'Settings');
  await page.waitForTimeout(700);
  for (const y of [0, 60, 300]) {
    await page.locator('main').evaluate((main, y) => main.scrollTo(0, y), y);
    await page.waitForTimeout(80);
    const clip = { x: 0, y: 0, width: page.viewportSize()?.width ?? 0, height: 1 };
    const row = (await page.screenshot({ clip })).toString('base64');
    const colors = await page.evaluate(async (data) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
      const context = new OffscreenCanvas(image.width, 1).getContext('2d');
      if (!context) return [];
      context.drawImage(image, 0, 0);
      const { data: px } = context.getImageData(0, 0, image.width, 1);
      return [...new Set(Array.from({ length: image.width }, (_, i) => px.slice(i * 4, i * 4 + 3).join()))];
    }, row);
    expect(colors).toEqual(['15,18,32']);
  }
});

test('with reduced motion, nothing animates', async ({ page, install }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page, install, ['seerr', 'sonarr']);
  await go(page, 'Settings');
  await go(page, 'Discover');
  const running = await page.evaluate(
    () => document.getAnimations().filter((a) => Number(a.effect?.getComputedTiming().duration) > 0).length,
  );
  expect(running).toBe(0);
  await settled(page);
});
