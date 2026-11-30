// @ts-check
// The visual gate: three high-signal pages, one Strict full-page checkpoint each. The run fails
// on any unreviewed difference (failTestsOnDiff in playwright.config.js), and in CI the Applitools
// GitHub App holds the PR's merge button until someone reviews it in Eyes.
// Demo script: demo/VISUAL-GATE-DEMO.md.
import { test, expect } from '@applitools/eyes-playwright/fixture';

/** Fixed data: the rating engine derives the reference number and premium from it, so every run
 *  prices the same quote and the result page needs no dynamic regions. */
const CUSTOMER = {
  first: 'Robert', last: 'Parr', email: 'r.parr@example.com',
  dob: '04/12/1981', zip: '80301', year: '2021', make: 'Toyota',
};

/** @param {import('@playwright/test').Page} page */
async function settled(page) {
  await page.evaluate(() => document.fonts.ready);
}

/** @param {import('@playwright/test').Page} page */
async function fillQuote(page) {
  await page.goto('index.html');
  await page.getByLabel('First name').fill(CUSTOMER.first);
  await page.getByLabel('Last name').fill(CUSTOMER.last);
  await page.getByLabel('Email address').fill(CUSTOMER.email);
  await page.getByLabel('Date of birth').fill(CUSTOMER.dob);
  await page.getByPlaceholder('80301').fill(CUSTOMER.zip);
  await page.getByLabel('Vehicle year').selectOption(CUSTOMER.year);
  await page.getByLabel('Vehicle make').fill(CUSTOMER.make);
  await page.getByRole('radio', { name: 'Standard' }).check();
  await page.getByLabel('Paperless billing').check();
}

test.describe('InsuraCare visual gate', () => {
  test('Quote form', async ({ page, eyes }) => {
    await fillQuote(page);
    await settled(page);
    await eyes.check('Quote form', { fully: true, matchLevel: 'Strict' });
  });

  test('Quote result', async ({ page, eyes }) => {
    await fillQuote(page);
    await page.getByRole('button', { name: 'Get quote' }).click();
    // Loaded, not the skeleton or the button loader (apps/web/v1/result.js).
    await expect(page.getByText('Quote submitted')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Get quote' })).toBeEnabled();
    await settled(page);
    await eyes.check('Quote result', { fully: true, matchLevel: 'Strict' });
  });

  test('Policy summary', async ({ page, eyes }) => {
    await page.goto('dashboard.html');
    await settled(page);
    await eyes.check('Policy summary', { fully: true, matchLevel: 'Strict' });
  });
});
