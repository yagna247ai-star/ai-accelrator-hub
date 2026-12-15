/**
 * Staff side of Idea Lab and Report a Problem (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md, AC-3, AC-4, AC-10, AC-15).
 * Uses the local demo seed (a learner and an institution admin). NOT run in the build session: needs a browser and a migrated database.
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
const stamp = Date.now().toString(36);
const A = `Dark theme for reading ${stamp}`, B = `Reading in a dark theme ${stamp}`;

test('a learner cannot open the staff pages', async ({ page }) => {
  await signIn(page, 'datalearner@aihub.in', 'Learner@12345');
  await page.goto('/admin/ideas');
  await expect(page.getByText('This page isn’t available to you')).toBeVisible();
  await page.goto('/admin/issues');
  await expect(page.getByText('This page isn’t available to you')).toBeVisible();
});

test('learner shares two similar ideas', async ({ page }) => {
  await signIn(page, 'datalearner@aihub.in', 'Learner@12345');
  for (const title of [A, B]) {
    await page.goto('/ideas/new');
    await page.getByLabel('Your idea in one line').fill(title);
    await page.getByLabel('Tell us more').fill('Long reading sessions tire my eyes at night, so a dark page would help.');
    await page.getByRole('button', { name: 'Share my idea' }).click();
    await expect(page.getByText('Thank you. Your idea is in.')).toBeVisible();
  }
});

test('admin moves an idea along, needs a reason to decline, and merges a duplicate (AC-3, AC-4)', async ({ page }) => {
  await signIn(page, 'tenantadmin@aihub.in', 'TenantAdmin@12345');
  await page.goto(`/admin/ideas?q=${encodeURIComponent(stamp)}`);
  await page.getByRole('link', { name: A }).click();
  // Decline without a reason is refused.
  await page.getByLabel('Move to').selectOption('declined');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('Move to').selectOption('planned');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  // Merge the second idea into the first.
  await page.goto(`/admin/ideas?q=${encodeURIComponent(B)}`);
  await page.getByRole('link', { name: B }).click();
  await page.getByRole('button', { name: 'Merge into another idea' }).click();
  await page.getByLabel('Search ideas').fill(A);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await page.waitForURL(/\/admin\/ideas\/.+/);
  await expect(page.getByRole('heading', { name: A })).toBeVisible();
});

test('learner reports a blocker, admin fixes it, learner confirms (AC-8, AC-10)', async ({ page }) => {
  await signIn(page, 'datalearner@aihub.in', 'Learner@12345');
  await page.getByTestId('report-button').click();
  const d = page.getByRole('dialog', { name: 'Report a problem' });
  await d.getByLabel('What is wrong, in one line?').fill(`Cannot submit my day ${stamp}`);
  await d.getByLabel('What happened?').fill('The Submit button stays grey even after I finish every step.');
  await d.getByLabel(/Blocker/).check();
  await d.getByRole('button', { name: 'Send report' }).click();
  await expect(d.getByText('Thank you. We got your report.')).toBeVisible();
  await page.context().clearCookies();

  await signIn(page, 'tenantadmin@aihub.in', 'TenantAdmin@12345');
  await page.goto(`/admin/issues?q=${encodeURIComponent(stamp)}`);
  await page.getByRole('link', { name: `Cannot submit my day ${stamp}` }).click();
  await page.getByLabel('Status').selectOption('fixed');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  await page.context().clearCookies();

  await signIn(page, 'datalearner@aihub.in', 'Learner@12345');
  await page.goto('/issues');
  await page.getByRole('link', { name: `Cannot submit my day ${stamp}` }).click();
  await expect(page.getByText('Is it working now?').first()).toBeVisible();
  await page.getByRole('button', { name: 'Yes, it works' }).click();
  await expect(page.getByText('Closed').first()).toBeVisible();
});
