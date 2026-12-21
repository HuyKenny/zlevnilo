import { expect, test } from '@playwright/test';
import { overflowX } from './helpers';

test('home: header, hero, tabs and the first deal card', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Co dnes zlevnilo?' })).toBeVisible();
  await expect(page.getByText('Z odkazů označených * můžeme získat provizi.')).toBeVisible();
  const tabs = page.getByRole('navigation', { name: /Řazení/ });
  for (const t of ['Oblíbené', 'Nejžhavější', 'Trendy', 'Vše']) await expect(tabs.getByRole('link', { name: t })).toBeVisible();
  const card = page.locator('article.card').first();
  await expect(card.locator('.card-title')).toBeVisible();
  await expect(card.locator('.cta')).toBeVisible();
  expect(await card.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('8px');
  expect(await overflowX(page)).toBe(0);
});

test('mobile: first deal with price and CTA is visible without scrolling', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  await page.goto('/');
  const card = page.locator('article.card').first();
  const vh = page.viewportSize()!.height;
  for (const sel of ['.price', '.cta']) {
    const box = await card.locator(sel).first().boundingBox();
    expect(box, sel).not.toBeNull();
    expect(box!.y + box!.height, `${sel} bottom`).toBeLessThanOrEqual(vh);
  }
});

test('affiliate links are sponsored, the asterisk only where a commission can be paid', async ({ page }) => {
  await page.goto('/vse/');
  const ctas = page.locator('article.card a.cta:not(.is-dead)');
  const n = await ctas.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const a = ctas.nth(i);
    const rel = (await a.getAttribute('rel')) ?? '';
    const text = (await a.innerText()).trim();
    expect(rel).toContain('noopener');
    expect(text.endsWith('*')).toBe(rel.includes('sponsored'));
    expect(await a.getAttribute('href')).toMatch(/^\/go\/\d+\/$/);
  }
});

test('sidebar can be closed and restored, choice survives reload', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sidebar is below the list on phones');
  await page.goto('/');
  const side = page.locator('[data-hotbox]');
  await expect(side).toBeVisible();
  await page.getByRole('button', { name: 'Skrýt panel Nejžhavější akce' }).click();
  await expect(side).toBeHidden();
  await page.reload();
  await expect(side).toBeHidden();
  await page.getByRole('button', { name: 'Zobrazit Nejžhavější akce' }).click();
  await expect(side).toBeVisible();
});

test('anonymous vote sends the user to login and back', async ({ page }) => {
  await page.goto('/vse/');
  await page.locator('article.card').first().getByRole('button', { name: /Horké/ }).click();
  await expect(page).toHaveURL(/\/prihlaseni\/\?next=%2Fvse%2F/);
});

test('keyboard: skip link first, focus is visible', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no hardware keyboard');
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Přeskočit na obsah' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => { const s = getComputedStyle(document.activeElement!); return `${s.outlineStyle} ${s.outlineWidth} ${s.boxShadow}`; });
  expect(outline).not.toMatch(/^none 0px none$/);
});

test('scroll position is restored on back navigation', async ({ page }) => {
  await page.goto('/vse/');
  await page.evaluate(() => scrollTo(0, 900));
  await page.waitForTimeout(150);
  const y = await page.evaluate(() => scrollY);
  const link = page.locator('article.card .card-title a').nth(4);
  await link.click();
  await expect(page).toHaveURL(/\/akce\//);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y - 60);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('listing, pagination links and detail work as plain HTML', async ({ page }) => {
    await page.goto('/vse/');
    await expect(page.locator('article.card').first()).toBeVisible();
    const pager = page.locator('nav.pager a');
    if (await pager.count()) expect(await pager.first().getAttribute('href')).toMatch(/^\/vse\/\d+\/$/);
    await page.locator('article.card .card-title a').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});

for (const path of ['/', '/vse/', '/hledat/?q=lego', '/kategorie/lego/', '/kupony/', '/hlidani/', '/pridat/', '/prihlaseni/', '/jak-to-funguje/', '/neexistuje/']) {
  test(`no horizontal overflow: ${path}`, async ({ page }) => {
    await page.goto(path);
    expect(await overflowX(page)).toBe(0);
  });
}
