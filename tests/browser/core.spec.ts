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

test('targeted replacement keeps other suggestion cards and never logs automatically', async ({
  page,
}) => {
  await page.goto('/today');
  for (let i = 0; i < 5; i++) {
    await page
      .getByRole('button', { name: 'Add an item', exact: true })
      .click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Item name', { exact: true }).fill('Pairing piece ' + i);
    await d.getByLabel('Category', { exact: true }).selectOption('jewelry');
    await d.getByRole('button', { name: 'Save item', exact: true }).click();
    await expect(d).not.toBeVisible();
  }
  const logsBefore = await (
    await page.request.get('/api/v1/daily-logs')
  ).json();
  // Request one role so the test has at least five distinct alternatives.
  const roleChecks = page.locator('.suggest-section input[type=checkbox]');
  for (const c of await roleChecks.all()) {
    if (await c.isChecked()) await c.uncheck();
  }
  await page.getByLabel('necklace', { exact: true }).check();
  await page.getByRole('button', { name: 'Find combinations' }).click();
  await expect(page.locator('.suggest-card')).toHaveCount(3);
  const before = await page.locator('.suggest-card').evaluateAll((cards) =>
    cards.map((c) => ({
      id: c.getAttribute('data-session-id'),
      items: [...c.querySelectorAll('h3')].map((n) => n.textContent),
    })),
  );
  await page
    .locator('.suggest-card')
    .first()
    .getByRole('button', { name: 'Try another', exact: true })
    .click();
  await expect
    .poll(() =>
      page.locator('.suggest-card').first().locator('h3').allTextContents(),
    )
    .not.toEqual(before[0].items);
  const after = await page.locator('.suggest-card').evaluateAll((cards) =>
    cards.map((c) => ({
      id: c.getAttribute('data-session-id'),
      items: [...c.querySelectorAll('h3')].map((n) => n.textContent),
    })),
  );
  expect(after[0].id).toBe(before[0].id);
  expect(after.slice(1)).toEqual(before.slice(1));
  await page.getByRole('button', { name: 'History', exact: true }).click();
  const logsAfter = await (await page.request.get('/api/v1/daily-logs')).json();
  expect(logsAfter).toEqual(logsBefore);
});

test('clears private screens and drafts when the account context changes', async ({
  page,
}) => {
  await page.goto('/collection');
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Item name', { exact: true })
    .fill('Private draft to purge');
  await page.route('**/api/v1/items/*', (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'ACCOUNT_CHANGED',
          message: 'The signed-in account changed.',
        },
      }),
    }),
  );
  await dialog.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Your session changed', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByText('Private draft to purge', { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Collection', exact: true }),
  ).toHaveCount(0);
});

test('a late save response cannot restore private state after a session change', async ({
  page,
}) => {
  await page.goto('/collection');
  const profile = await (await page.request.get('/api/v1/me')).json();
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const name = 'Late private draft ' + Date.now();
  await dialog.getByLabel('Item name', { exact: true }).fill(name);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let committed = false;
  await page.route('**/api/v1/items/*', async (route) => {
    const response = await route.fetch();
    committed = true;
    await gate;
    await route.fulfill({ response });
  });
  await dialog.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect.poll(() => committed).toBe(true);
  try {
    await page.route('**/api/v1/me', (route) =>
      route.fulfill({ json: { ...profile, id: 'new-verified-user' } }),
    );
    await page.evaluate("window.dispatchEvent(new Event('focus'))");
    await expect(
      page.getByRole('heading', { name: 'Your session changed', exact: true }),
    ).toBeVisible();
    await page.unroute('**/api/v1/me');
  } finally {
    release();
  }
  // Settle the deliberately delayed response and any accidental follow-up loads.
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Your session changed', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
});
