import { execFileSync } from 'node:child_process';
import type { Page } from '@playwright/test';

export const d1 = <T = Record<string, unknown>>(sql: string): T[] =>
  JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'zlevnilo', '--local', '--json', '--command', sql], { stdio: ['ignore', 'pipe', 'pipe'] }).toString())[0].results;

/** Logs in through the real magic-link flow (link read from the local outbox). */
export async function login(page: Page, email: string, next = '/') {
  d1(`DELETE FROM rate WHERE key LIKE 'login%'`); // local D1 only: every test logs in from 127.0.0.1
  await page.goto(`/prihlaseni/?next=${encodeURIComponent(next)}`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('button', { name: /Poslat odkaz/ }).click();
  await page.getByText(/Odkaz je na cestě|Zkontrolujte e-mail/).waitFor();
  const body = d1<{ body: string }>(`SELECT body FROM outbox WHERE to_email = '${email}' ORDER BY id DESC LIMIT 1`)[0]!.body;
  const link = new URL(body.match(/https?:\/\/\S+/)![0]);
  await page.goto(link.pathname + link.search);
}

export async function overflowX(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}
