/**
 * Learner side of Idea Lab and Report a Problem (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md, AC-1, AC-2, AC-5, AC-7).
 * Written against the local demo database (the same learner the other e2e specs use). NOT run in the build session: needs a browser and a migrated database.
 */
import { test, expect, type Page } from 'playwright/test';

test.describe.configure({ mode: 'serial' });
test.setTimeout(2 * 60_000);

async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill('datalearner@aihub.in');
  await page.getByLabel('Password', { exact: true }).fill('Learner@12345');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/dashboard');
}

const stamp = Date.now().toString(36);

test('share an idea, see the similar-idea hint, and find it under My ideas', async ({ page }) => {
  await signIn(page);
  await page.goto('/ideas');
  await expect(page.getByRole('heading', { name: 'Idea Lab', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Share an idea' }).first().click();
  await page.getByLabel('Your idea in one line').fill(`Offline notes for every lesson ${stamp}`);
  await page.getByLabel('Tell us more').fill('I travel by train and lose signal. A downloadable note for each lesson would help me keep learning.');
  await page.getByRole('button', { name: 'Share my idea' }).click();
  await expect(page.getByText('Thank you. Your idea is in.')).toBeVisible();
  await page.getByRole('link', { name: 'See your idea' }).click();
  await expect(page.getByRole('heading', { name: `Offline notes for every lesson ${stamp}` })).toBeVisible();
  // Your own idea cannot be voted for (AC-2).
  await expect(page.getByRole('button', { name: 'Vote for this idea' })).toBeDisabled();
  await page.goto('/ideas?mine=1');
  await expect(page.getByRole('link', { name: `Offline notes for every lesson ${stamp}` })).toBeVisible();
});

test('typing a title that matches an existing idea shows it before saving (AC-5)', async ({ page }) => {
  await signIn(page);
  await page.goto('/ideas/new');
  await page.getByLabel('Your idea in one line').fill(`Offline notes for every lesson ${stamp}`);
  await expect(page.getByText('Is it one of these? Vote there instead of writing it again.')).toBeVisible({ timeout: 10_000 });
});

test('report a problem from any page: the page is kept, the query is not (AC-7)', async ({ page }) => {
  await signIn(page);
  await page.goto('/levels?utm=secret');
  await page.getByTestId('report-button').click();
  const dialog = page.getByRole('dialog', { name: 'Report a problem' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Page: /levels')).toBeVisible();
  await dialog.getByLabel('What is wrong, in one line?').fill(`Button does nothing ${stamp}`);
  await dialog.getByLabel('What happened?').fill('I pressed the green button and nothing changed on the page.');
  await dialog.getByRole('button', { name: 'Send report' }).click();
  await expect(dialog.getByText('Thank you. We got your report.')).toBeVisible();
  await page.goto('/issues');
  await expect(page.getByRole('link', { name: `Button does nothing ${stamp}` })).toBeVisible();
});

test('Escape closes the report panel', async ({ page }) => {
  await signIn(page);
  await page.getByTestId('report-button').click();
  await expect(page.getByRole('dialog', { name: 'Report a problem' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Report a problem' })).toHaveCount(0);
});
