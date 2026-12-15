/**
 * Customize switches for Idea Lab and Report a Problem (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md, AC-13, section 8).
 * Turns each sub-module off as the institution admin and checks the learner no longer sees it, then turns it back on.
 * NOT run in the build session: needs a browser and a migrated database.
 */
import { test, expect, type Page } from 'playwright/test';

test.describe.configure({ mode: 'serial' });
test.setTimeout(2 * 60_000);

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/(dashboard|admin|settings)/);
}
const ADMIN = ['tenantadmin@aihub.in', 'TenantAdmin@12345'] as const, LEARNER = ['datalearner@aihub.in', 'Learner@12345'] as const;

async function setSub(page: Page, sub: 'Idea Lab' | 'Report a Problem', on: boolean) {
  await page.goto('/settings/customize');
  await page.getByRole('button', { name: /Ideas and problem reports/ }).click();
  const b = page.getByRole('button', { name: sub, exact: true });
  if ((await b.getAttribute('aria-pressed')) !== String(on)) { await b.click(); await page.getByRole('button', { name: 'Save Changes' }).click(); await expect(page.getByText('Saved. The menu now matches.')).toBeVisible(); }
}

test('Idea Lab off: no menu entry, page closes, API answers 404', async ({ page }) => {
  await signIn(page, ...ADMIN); await setSub(page, 'Idea Lab', false);
  await page.context().clearCookies(); await signIn(page, ...LEARNER);
  await expect(page.getByRole('link', { name: 'Idea Lab' })).toHaveCount(0);
  await page.goto('/ideas'); await page.waitForURL('**/dashboard');
  expect((await page.request.get('/api/v1/ideas')).status()).toBe(404);
  await expect(page.getByTestId('you-asked-we-built')).toHaveCount(0);
  await page.context().clearCookies(); await signIn(page, ...ADMIN); await setSub(page, 'Idea Lab', true);
});

test('Report a Problem off: no floating button, page closes, API answers 404', async ({ page }) => {
  await signIn(page, ...ADMIN); await setSub(page, 'Report a Problem', false);
  await page.context().clearCookies(); await signIn(page, ...LEARNER);
  await expect(page.getByTestId('report-button')).toHaveCount(0);
  await page.goto('/issues'); await page.waitForURL('**/dashboard');
  expect((await page.request.get('/api/v1/issues')).status()).toBe(404);
  await page.context().clearCookies(); await signIn(page, ...ADMIN); await setSub(page, 'Report a Problem', true);
});
