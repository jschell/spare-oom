import { test, expect } from '@playwright/test';
test('mobile catalog → wear → history; separate account sees no records', async ({
  page,
}) => {
  const name = 'Test necklace ' + Date.now();
  await page.goto('/today');
  await expect(
    page.getByRole('heading', { name: 'What feels like you today?' }),
  ).toBeVisible();
  const add = page
    .getByRole('button', { name: /Add (your first )?item|Add an item/ })
    .first();
  await add.click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Item name', { exact: true }).fill(name);
  await modal.getByLabel('Category', { exact: true }).selectOption('jewelry');
  await modal.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(modal).not.toBeVisible();
  await page.getByRole('button', { name: 'Collection', exact: true }).click();
  const card = page
    .locator('article')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Wore this' }).click();
  await page
    .getByRole('button', { name: /Save partial day|Edit recorded day/ })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Confirm partial day' })
    .click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(
    page.getByText('partial · ' + name, { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Account', { exact: true }).selectOption('bob');
  await expect(
    page.getByText('partial · ' + name, { exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Collection', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
  await page.getByLabel('Account', { exact: true }).selectOption('alice');
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await page.screenshot({
    path: 'test-results/collection-mobile.png',
    fullPage: true,
  });
});
test('retains item draft when a save fails and submits text safely', async ({
  page,
}) => {
  await page.goto('/collection');
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  const modal = page.getByRole('dialog');
  const name = '<img src=x onerror=alert(1)> ' + Date.now();
  await modal.getByLabel('Item name', { exact: true }).fill(name);
  await page.route('**/api/v1/items/*', (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({
        error: { message: 'Conflict: review your changes.' },
      }),
    }),
  );
  await modal.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(modal.getByRole('alert')).toHaveText(
    'Conflict: review your changes.',
  );
  await expect(modal.getByLabel('Item name', { exact: true })).toHaveValue(
    name,
  );
  await page.unroute('**/api/v1/items/*');
  await modal.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(modal).not.toBeVisible();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  expect(await page.locator('article img').count()).toBe(0);
});
