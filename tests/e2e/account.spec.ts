import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('login, vote once, change it, save a deal and see it in the account', async ({ page, isMobile }, info) => {
  const email = `e2e-${info.project.name}-${Date.now()}@zlevnilo.invalid`;
  await login(page, email, '/vse/');
  await expect(page).toHaveURL(/\/ucet\/\?vitejte=1/);

  await page.goto('/vse/');
  const card = page.locator('article.card').first();
  const up = card.getByRole('button', { name: /Horké/ });
  const down = card.getByRole('button', { name: /Studené/ });
  const temp = card.locator('[data-temp]');
  await expect(temp).not.toHaveText('');
  const raw = await temp.innerText();
  const before = parseInt(raw.replace(/\D/g, ''), 10) * (/^[−-]/.test(raw) ? -1 : 1);
  const fmt = (t: number) => `${t < 0 ? '−' : ''}${Math.abs(t)}°`; // typographic minus, as on the page
  await up.click();
  await expect(up).toHaveAttribute('aria-pressed', 'true');
  await expect(temp).toHaveText(fmt(before + 4));
  await down.click();
  await expect(down).toHaveAttribute('aria-pressed', 'true');
  await expect(temp).toHaveText(fmt(before - 4));
  await down.click();
  await expect(down).toHaveAttribute('aria-pressed', 'false');
  await expect(temp).toHaveText(fmt(before));

  // phones: the card has no bookmark (as in the reference); save from the detail page
  if (isMobile) await card.locator('.card-title a').click();
  const save = isMobile ? page.locator('main [data-save]').first() : card.locator('[data-save]');
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/ucet/');
  await expect(page.getByRole('heading', { name: /Uložené/ })).toBeVisible();
  await expect(page.locator('main a[href^="/akce/"]').first()).toBeVisible();
});

test('price alert: create from the alerts page, empty state before', async ({ page }, info) => {
  await login(page, `e2e-alert-${info.project.name}-${Date.now()}@zlevnilo.invalid`, '/hlidani/');
  await page.goto('/hlidani/');
  await expect(page.locator('.empty img')).toBeVisible();
  await page.getByLabel(/Co hlídat/).fill('lego technic');
  await page.getByRole('button', { name: 'Hlídat', exact: true }).click();
  await expect(page.getByText('lego technic').first()).toBeVisible();
});
