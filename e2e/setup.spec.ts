import { expect } from '@playwright/test';
import { KEY } from '../apps/server/test/fakes.ts';
import { heading, shot, test, toServices } from './install.ts';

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

  // Sonarr is connected and Seerr isn't, so the first page is the queue.
  await heading(page, 'Downloading now');
  await page.getByRole('navigation').getByRole('button', { name: 'Settings' }).click();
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
  await expect(page.getByText('Signed in with Plex as a user')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Connections' })).toHaveCount(0);
});

test('explains a Plex sign-in that was not finished', async ({ page, install }) => {
  install.world.signsIn = null;
  await page.goto(install.url);
  await page.getByLabel('Setup code').fill(install.code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue with Plex' }).click();
  await expect(page.getByRole('alert')).toContainText('wasn’t finished');
});
