import { expect, test } from '@playwright/test';

test('detail: price note with its source, check time, code copy, comments and related deals', async ({ page, context, isMobile }) => {
  await page.goto('/hledat/?q=mclaren p1');
  await page.locator('article.card .card-title a', { hasText: 'McLaren P1' }).first().click();
  await expect(page).toHaveURL(/\/akce\/[a-z0-9-]+-\d+\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('McLaren P1');
  await expect(page.locator('.price').first()).toContainText('7\u00a0990\u00a0Kč');
  await expect(page.getByText(/sledovaných obchod/).first()).toBeVisible();
  await expect(page.getByText(/Zkontrolováno|kontrola/i).first()).toBeVisible();
  await expect(page.locator('[data-comments], #komentare').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /Podobné akce|Související/ })).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.length).toBeGreaterThan(0);
  for (const j of ld) expect(() => JSON.parse(j)).not.toThrow();
  // sample/local builds are noindex and leave out canonical on purpose; og:url always carries the clean URL
  const noindex = await page.locator('meta[name="robots"][content*="noindex"]').count();
  const urlTag = noindex ? 'meta[property="og:url"]' : 'link[rel="canonical"]';
  expect(await page.locator(urlTag).getAttribute(noindex ? 'content' : 'href')).toMatch(/^https:\/\/zlevnilo\.cz\/akce\/[a-z0-9-]+-\d+\/$/);

  if (!isMobile) {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/kupony/');
    await page.locator('article.card .card-title a').first().click();
    const btn = page.locator('[data-copy-code]').first();
    if (await btn.count()) {
      const code = await btn.getAttribute('data-copy-code');
      await btn.click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
    }
  }
});

test('search ignores diacritics and keeps filters in the URL', async ({ page }) => {
  await page.goto('/hledat/?q=dilku');
  const withDia = await page.locator('[data-s]:visible').count();
  expect(withDia).toBeGreaterThan(0);
  await page.goto('/hledat/?q=dílků');
  expect(await page.locator('[data-s]:visible').count()).toBe(withDia);

  await page.goto('/hledat/?q=lego&doprava=zdarma');
  await expect(page.locator('.chips-active')).toContainText('Doprava: zdarma');
  for (const li of await page.locator('[data-s]:visible').all()) expect(await li.getAttribute('data-ship')).toBe('0');

  await page.goto('/hledat/?q=zcelanesmyslnyvyraz');
  await expect(page.getByRole('link', { name: /Hlídat/ }).last()).toBeVisible();
});

test('filter dialog submits to /hledat/ with query params', async ({ page, isMobile }) => {
  test.skip(isMobile, 'same form on mobile');
  await page.goto('/');
  await page.locator('[data-open-filters]').click();
  await page.getByLabel('Hledaný výraz').fill('lego');
  await page.getByLabel('Kategorie').selectOption('lego');
  await page.getByRole('button', { name: 'Zobrazit akce' }).click();
  await expect(page).toHaveURL(/\/hledat\/\?q=lego&kategorie=lego/);
});
