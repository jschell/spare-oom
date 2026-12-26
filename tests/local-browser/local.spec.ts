import sharp from 'sharp';
import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const photo = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  'base64',
);
async function add(page: Page, name: string, withPhoto = false) {
  await page.getByRole('button', { name: 'Collection', exact: true }).click();
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Item name', { exact: true }).fill(name);
  await dialog.getByLabel('Category', { exact: true }).selectOption('jewelry');
  await dialog
    .getByLabel('Role in a combination', { exact: true })
    .selectOption('necklace');
  if (withPhoto) {
    await dialog.getByLabel('Item photo', { exact: true }).setInputFiles({
      name: 'necklace.png',
      mimeType: 'image/png',
      buffer: photo,
    });
    await expect(
      dialog.getByText('Ready to save with this item.'),
    ).toBeVisible();
  }
  await dialog.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(dialog).not.toBeVisible();
}
async function settings(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
}
async function exported(page: Page) {
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Export backup', exact: true })
    .click();
  return readFile((await (await download).path())!, 'utf8');
}
async function restore(page: Page, text: string) {
  await page.getByLabel('Backup file to restore (up to 50 MB)').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  await page
    .getByRole('button', { name: 'Restore backup', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Replace with backup', exact: true })
    .click();
}
test('device photos and wear survive reload and offline cold start without API calls', async ({
  page,
  context,
}) => {
  const apiCalls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/')) apiCalls.push(r.url());
  });
  await page.goto('./');
  await add(page, 'Local necklace', true);
  await expect(page.locator('article img')).toHaveAttribute(
    'src',
    /^data:image\/jpeg;base64,/,
  );
  await page.getByRole('button', { name: 'Wore this', exact: true }).click();
  await page
    .getByRole('button', { name: 'Save partial day', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm partial day', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await context.setOffline(true);
  await page.goto('./#/history');
  await expect(
    page.getByText('partial · Local necklace', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Collection', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Local necklace', exact: true }),
  ).toBeVisible();
  await expect(page.locator('article img')).toBeVisible();
  await add(page, 'Offline necklace');
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Offline necklace', exact: true }),
  ).toBeVisible();
  expect(apiCalls).toEqual([]);
  const cached = await page.evaluate(async () =>
    (
      await Promise.all(
        (await caches.keys()).map(async (key) =>
          (await (await caches.open(key)).keys()).map(
            (r) => new URL(r.url).pathname,
          ),
        ),
      )
    ).flat(),
  );
  expect(
    cached.every(
      (p) =>
        ['', 'index.html', 'icon.svg', 'manifest.webmanifest']
          .map((name) => (process.env.PWA_BASE_PATH || '/') + name)
          .includes(p) ||
        p.startsWith((process.env.PWA_BASE_PATH || '/') + 'assets/'),
    ),
  ).toBe(true);
});
test('complete export, erase and restore includes photo, wear, preferences and combinations', async ({
  page,
}) => {
  await page.goto('./');
  await add(page, 'Backup necklace', true);
  await page.getByRole('button', { name: 'Wore this', exact: true }).click();
  await page
    .getByRole('button', { name: 'Save partial day', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm partial day', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Collection', exact: true }).click();
  await page
    .getByRole('button', { name: 'Build a combination', exact: true })
    .click();
  await page
    .getByLabel('Combination name', { exact: true })
    .fill('Favorite pair');
  await page
    .getByRole('dialog')
    .getByLabel('Backup necklace', { exact: true })
    .check();
  await page
    .getByRole('button', { name: 'Save combination', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await settings(page);
  await page.getByLabel('Favored colors', { exact: true }).fill('blue');
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText('Preferences saved');
  const backup = await exported(page);
  const data = JSON.parse(backup);
  expect(
    data.records.find((r: { kind: string }) => r.kind === 'items').data
      .attributes.localPhoto,
  ).toMatch(/^data:image\/jpeg;base64,/);
  expect(
    data.records.find((r: { kind: string }) => r.kind === 'daily-logs'),
  ).toBeTruthy();
  await page
    .getByRole('button', { name: 'Erase this device’s wardrobe', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Erase all local data', exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText('erased');
  await settings(page);
  expect(JSON.parse(await exported(page)).records).toEqual([]);
  await restore(page, backup);
  await expect(page.getByRole('status')).toContainText('restored');
  await settings(page);
  const restored = JSON.parse(await exported(page));
  expect(restored.records).toEqual(data.records);
  await expect(page.getByLabel('Favored colors', { exact: true })).toHaveValue(
    'blue',
  );
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(
    page.getByText('partial · Backup necklace', { exact: true }),
  ).toBeVisible();
});
test('invalid restore leaves current wardrobe intact', async ({ page }) => {
  await page.goto('./');
  await add(page, 'Keep me');
  await settings(page);
  const backup = JSON.parse(await exported(page));
  backup.records[0].data.attributes.localPhoto =
    'data:image/svg+xml,<svg onload=alert(1)>';
  await restore(page, JSON.stringify(backup));
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'Invalid local photo',
  );
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Close', exact: true })
    .click();
  const current = JSON.parse(await exported(page));
  expect(current.records[0].data.name).toBe('Keep me');
  expect(current.records[0].data.attributes.localPhoto).toBeUndefined();
});
test('concurrent tab edit rejects stale revision and retains draft', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await add(page, 'Original');
  const other = await context.newPage();
  await other.goto('./#/collection');
  for (const tab of [page, other])
    await tab
      .getByRole('button', { name: 'Edit details', exact: true })
      .click();
  await other.getByLabel('Item name', { exact: true }).fill('Saved elsewhere');
  await other.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(other.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Item name', { exact: true }).fill('Stale draft');
  await page.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'changed in another tab',
  );
  await expect(page.getByLabel('Item name', { exact: true })).toHaveValue(
    'Stale draft',
  );
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Close', exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Saved elsewhere', exact: true }),
  ).toBeVisible();
});
test('restore in another tab invalidates open editors even when revisions coincide', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await add(page, 'Original');
  await settings(page);
  const backup = await exported(page);
  const other = await context.newPage();
  await other.goto('./#/collection');
  await other
    .getByRole('button', { name: 'Edit details', exact: true })
    .click();
  await restore(page, backup);
  await expect(page.getByRole('status')).toContainText('restored');
  await other.getByLabel('Item name', { exact: true }).fill('Old tab');
  await other.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(other.getByRole('dialog').getByRole('alert')).toContainText(
    'restored or erased in another tab',
  );
});

test('suggestions and feedback run offline without recording wear', async ({
  page,
  context,
}) => {
  await page.goto('./');
  for (let i = 0; i < 4; i++) await add(page, 'Local option ' + i);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await page
    .getByRole('button', { name: 'Find combinations', exact: true })
    .click();
  await expect(page.locator('.suggest-card')).toHaveCount(3);
  await page
    .locator('.suggest-card')
    .first()
    .getByRole('button', { name: 'Like', exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText('Preference saved');
  await settings(page);
  const backup = JSON.parse(await exported(page));
  expect(
    backup.records.filter((r: { kind: string }) => r.kind === 'feedback'),
  ).toHaveLength(1);
  expect(
    backup.records.filter((r: { kind: string }) => r.kind === 'daily-logs'),
  ).toHaveLength(0);
});

test('aborted storage transaction preserves saved record and unsaved edit', async ({
  page,
}) => {
  await page.goto('./');
  await add(page, 'Before abort');
  await page.getByRole('button', { name: 'Edit details', exact: true }).click();
  await page.getByLabel('Item name', { exact: true }).fill('Unsaved edit');
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const request = original.call(this, value, key);
      if (this.name === 'records') this.transaction.abort();
      return request;
    };
  });
  await page.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'Save failed',
  );
  await expect(page.getByLabel('Item name', { exact: true })).toHaveValue(
    'Unsaved edit',
  );
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Before abort', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Unsaved edit', exact: true }),
  ).toHaveCount(0);
});

test('interrupted restore rolls back its clear and preserves previous wardrobe', async ({
  page,
}) => {
  await page.goto('./');
  await add(page, 'Keep on failed restore');
  await settings(page);
  const backup = JSON.parse(await exported(page));
  backup.records[0].data.name = 'Replacement';
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const request = original.call(this, value, key);
      if (this.name === 'records') this.transaction.abort();
      return request;
    };
  });
  await restore(page, JSON.stringify(backup));
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'previous wardrobe is still saved',
  );
  await page.reload();
  await page.getByRole('button', { name: 'Collection', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Keep on failed restore', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Replacement', exact: true }),
  ).toHaveCount(0);
});

async function openSelfPhoto(page: Page) {
  await settings(page);
  await page
    .getByRole('button', {
      name: 'Assess colors from a self-photo',
      exact: true,
    })
    .click();
  const d = page.getByRole('dialog', {
    name: 'Photo-assisted palette',
    exact: true,
  });
  const pixels = await sharp({
    create: {
      width: 300,
      height: 300,
      channels: 3,
      background: { r: 180, g: 130, b: 105 },
    },
  })
    .png()
    .toBuffer();
  await d
    .getByLabel('Self photo (JPEG, PNG or WebP)', { exact: true })
    .setInputFiles({
      name: 'selfie.png',
      mimeType: 'image/png',
      buffer: pixels,
    });
  await expect(d.getByRole('status')).toContainText('Photo ready');
  return d;
}
async function sampleSelfPhoto(page: Page) {
  const canvas = page.getByRole('img', { name: /Self-photo sampling canvas/ });
  await canvas.press('Enter');
  for (let i = 0; i < 4; i++) await canvas.press('ArrowLeft');
  await canvas.press('Enter');
  for (let i = 0; i < 8; i++) await canvas.press('ArrowRight');
  await canvas.press('Enter');
}
test('self-photo assessment requires distinct samples and approval; saves palette only and round-trips backup', async ({
  page,
  context,
}) => {
  const apiCalls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/')) apiCalls.push(r.url());
  });
  await page.goto('./');
  const d = await openSelfPhoto(page);
  await context.setOffline(true);
  await expect(
    d.getByRole('button', { name: 'Review photo colors', exact: true }),
  ).toBeDisabled();
  const canvas = d.getByRole('img', { name: /Self-photo sampling canvas/ });
  await canvas.press('Enter');
  await canvas.press('Enter');
  await expect(d.getByRole('status')).toContainText('different skin area');
  await d.getByRole('button', { name: 'Reset samples', exact: true }).click();
  await sampleSelfPhoto(page);
  await d
    .getByRole('button', { name: 'Review photo colors', exact: true })
    .click();
  await expect(d.getByText(/No neutral reference was sampled/)).toBeVisible();
  await d.getByRole('button', { name: 'Cool comparison', exact: true }).click();
  await d
    .getByLabel('Palette name', { exact: true })
    .fill('My approved colors');
  await d
    .getByRole('button', { name: 'Approve and save palette', exact: true })
    .click();
  await expect(d.getByRole('alert')).toContainText(
    'Confirm that you have reviewed',
  );
  await d
    .getByLabel(
      'I reviewed the palette and understand photo colors are approximate',
      { exact: true },
    )
    .check();
  await d
    .getByLabel('Use this palette as a soft preference in suggestions', {
      exact: true,
    })
    .check();
  await d
    .getByRole('button', { name: 'Approve and save palette', exact: true })
    .click();
  await expect(d).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'My approved colors', exact: true }),
  ).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  const backup = await exported(page);
  expect(backup).not.toContain('data:image');
  expect(backup).not.toContain('selfie');
  const profile = JSON.parse(backup).records.find(
    (r: { kind: string }) => r.kind === 'preferences',
  );
  expect(profile.data.coloring.mode).toBe('coordinate');
  expect(profile.data.coloring.approvedPalette.colors).toHaveLength(8);
  await page.getByLabel('Favored colors', { exact: true }).fill('green');
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText('Preferences saved');
  expect(
    JSON.parse(await exported(page)).records[0].data.coloring.approvedPalette
      .name,
  ).toBe('My approved colors');
  await page
    .getByRole('button', { name: 'Clear saved palette', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'My approved colors', exact: true }),
  ).toHaveCount(0);
  await restore(page, backup);
  await expect(
    page.getByRole('heading', { name: 'My approved colors', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'My approved colors', exact: true }),
  ).toBeVisible();
  expect(apiCalls).toEqual([]);
});
test('canceling a self-photo or replacing it never saves a profile or leaves old samples', async ({
  page,
}) => {
  await page.goto('./');
  const d = await openSelfPhoto(page);
  await sampleSelfPhoto(page);
  await d
    .getByRole('button', { name: 'Review photo colors', exact: true })
    .click();
  await d
    .getByRole('button', { name: 'Balanced comparison', exact: true })
    .click();
  const replacement = await sharp({
    create: {
      width: 300,
      height: 300,
      channels: 3,
      background: { r: 80, g: 55, b: 40 },
    },
  })
    .png()
    .toBuffer();
  await d
    .getByLabel('Self photo (JPEG, PNG or WebP)', { exact: true })
    .setInputFiles({
      name: 'retake.png',
      mimeType: 'image/png',
      buffer: replacement,
    });
  await expect(d.getByRole('status')).toContainText('Photo ready');
  await expect(
    d.getByRole('button', { name: 'Review photo colors', exact: true }),
  ).toBeDisabled();
  await expect(
    d.getByRole('button', { name: 'Approve and save palette', exact: true }),
  ).toHaveCount(0);
  await d
    .getByRole('button', { name: 'Close assessment', exact: true })
    .click();
  expect(JSON.parse(await exported(page)).records).toEqual([]);
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('automatic face samples use local model and allow manual correction @vision', async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  const external: string[] = [];
  context.on('request', (r) => {
    if (
      !r.url().startsWith('http://127.0.0.1:4174') &&
      !r.url().startsWith('blob:') &&
      !r.url().startsWith('data:')
    )
      external.push(r.url());
  });
  await page.goto('./');
  await settings(page);
  await page
    .getByRole('button', {
      name: 'Assess colors from a self-photo',
      exact: true,
    })
    .click();
  const d = page.getByRole('dialog', {
    name: 'Photo-assisted palette',
    exact: true,
  });
  await d
    .getByLabel('Self photo (JPEG, PNG or WebP)', { exact: true })
    .setInputFiles('.cache/vision/portrait.jpg');
  await expect(d.getByRole('status')).toContainText('Photo ready');
  await d
    .getByRole('button', { name: 'Find face and suggest samples', exact: true })
    .click();
  await expect(d.getByRole('status')).toContainText('Face found', {
    timeout: 60000,
  });
  await expect(
    d.getByRole('button', { name: 'Review photo colors', exact: true }),
  ).toBeEnabled();
  await d.getByRole('button', { name: 'Adjust sample 1', exact: true }).click();
  const canvas = d.getByRole('img', { name: /Self-photo sampling canvas/ });
  await canvas.press('Enter');
  await expect(d.getByRole('status')).toContainText('Sample added');
  await d
    .getByRole('button', { name: 'Review photo colors', exact: true })
    .click();
  await expect(
    d.getByRole('heading', {
      name: 'Season estimates & virtual draping',
      exact: true,
    }),
  ).toBeVisible();
  await expect(d.getByLabel('Left season', { exact: true })).toBeVisible();
  await d
    .getByLabel('Right season', { exact: true })
    .selectOption('cool-winter');
  await expect(
    d.getByRole('img', { name: /Cool Winter virtual color frame/ }),
  ).toBeVisible();
  await d
    .getByRole('button', { name: 'Choose right season palette', exact: true })
    .click();
  await expect(d.getByLabel('Palette name', { exact: true })).toHaveValue(
    'Cool Winter',
  );
  await d
    .getByRole('button', { name: 'Close assessment', exact: true })
    .click();
  expect(external).toEqual([]);
  // The public model/runtime cache is sufficient for another automatic pass offline.
  await context.setOffline(true);
  await page
    .getByRole('button', {
      name: 'Assess colors from a self-photo',
      exact: true,
    })
    .click();
  await d
    .getByLabel('Self photo (JPEG, PNG or WebP)', { exact: true })
    .setInputFiles('.cache/vision/portrait.jpg');
  await expect(d.getByRole('status')).toContainText('Photo ready');
  await d
    .getByRole('button', { name: 'Find face and suggest samples', exact: true })
    .click();
  await expect(d.getByRole('status')).toContainText('Face found', {
    timeout: 60000,
  });
});

test('seasonal comparison saves only an approved 24-color palette and downloads a labeled report', async ({
  page,
}) => {
  await page.goto('./');
  const d = await openSelfPhoto(page);
  await sampleSelfPhoto(page);
  await d.getByLabel('Sample area', { exact: true }).selectOption('hair');
  const canvas = d.getByRole('img', { name: /Self-photo sampling canvas/ });
  await canvas.press('Enter');
  await d.getByLabel('Sample area', { exact: true }).selectOption('eyes');
  await canvas.press('Enter');
  await d
    .getByRole('button', { name: 'Review photo colors', exact: true })
    .click();
  await expect(d.getByText(/Nearest rule-based matches/)).toBeVisible();
  await expect(
    d.getByRole('button', {
      name: /^Compare (Light|Warm|Bright|Cool|Soft|Deep) /,
    }),
  ).toHaveCount(3);
  const downloading = page.waitForEvent('download');
  await d
    .getByRole('button', {
      name: 'Download drape comparison (includes photo)',
      exact: true,
    })
    .click();
  const report = await downloading;
  expect(report.suggestedFilename()).toMatch(/^spare-oom-drapes-.*\.png$/);
  const metadata = await sharp((await report.path())!).metadata();
  expect(metadata.width).toBe(600);
  expect(metadata.height).toBe(390);
  await d
    .getByLabel('Right season', { exact: true })
    .selectOption('deep-autumn');
  await d
    .getByRole('button', { name: 'Choose right season palette', exact: true })
    .click();
  await d
    .getByLabel(
      'I reviewed the palette and understand photo colors are approximate',
      { exact: true },
    )
    .check();
  await d
    .getByRole('button', { name: 'Approve and save palette', exact: true })
    .click();
  await expect(d).toHaveCount(0);
  const backup = await exported(page);
  expect(backup).not.toContain('data:image');
  const profile = JSON.parse(backup).records.find(
    (r: { kind: string }) => r.kind === 'preferences',
  );
  expect(profile.data.coloring.approvedPalette.season).toBe('deep-autumn');
  expect(profile.data.coloring.approvedPalette.colors).toHaveLength(24);
  await restore(page, backup);
  await expect(
    page.getByRole('heading', { name: 'Deep Autumn', exact: true }),
  ).toBeVisible();
});
test('canceling automatic downloads preserves manual samples and allows manual review', async ({
  page,
}) => {
  await page.goto('./');
  const d = await openSelfPhoto(page);
  await sampleSelfPhoto(page);
  const pending: import('@playwright/test').Route[] = [];
  await page.route('**/vision/**', (route) => {
    pending.push(route);
  });
  await d
    .getByRole('button', { name: 'Find face and suggest samples', exact: true })
    .click();
  await expect(
    d.getByRole('button', { name: 'Cancel automatic sampling', exact: true }),
  ).toBeVisible();
  await d
    .getByRole('button', { name: 'Cancel automatic sampling', exact: true })
    .click();
  await expect(d.getByRole('status')).toContainText('canceled');
  await Promise.all(pending.map((route) => route.abort().catch(() => {})));
  await page.unroute('**/vision/**');
  await expect(
    d.getByRole('button', { name: 'Review photo colors', exact: true }),
  ).toBeEnabled();
  await d
    .getByRole('button', { name: 'Review photo colors', exact: true })
    .click();
  await expect(
    d.getByRole('heading', { name: 'Review your photo colors', exact: true }),
  ).toBeVisible();
});

test('offline shell installation bypasses stale canonical HTML', async ({
  page,
  context,
}) => {
  await context.route(/\/index\.html$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Stale cached release</title><p>Old release</p>',
    }),
  );
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(
    page.getByRole('heading', {
      name: 'What feels like you today?',
      exact: true,
    }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole('heading', {
      name: 'What feels like you today?',
      exact: true,
    }),
  ).toBeVisible();
  const canonical = await page.evaluate(async () => {
    for (const key of await caches.keys()) {
      if (!key.startsWith('spare-oom-local-')) continue;
      const response = await (
        await caches.open(key)
      ).match(new URL('index.html', location.href.split('#')[0]).href);
      if (response) return response.text();
    }
    return '';
  });
  expect(canonical).toContain('assets/index-');
  expect(canonical).not.toContain('Stale cached release');
});
