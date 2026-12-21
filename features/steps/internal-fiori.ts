import * as path from 'node:path';
import { expect } from '@playwright/test';
import { actions } from '@automation/referenced-automation-ui';
import { createBdd } from 'playwright-bdd';
import { byControlId, waitForUI5Ready } from '../../src/pages/fioriHelpers';
import { test } from './fixtures';

// Internal steps for the Fiori/UI5 helpers (the old tests/fioriPage.spec.ts): they drive the helpers directly against the
// local fixture HTML in tests/support/fioriStyleFixture.html (and, for the busy-indicator cases, page content set inline,
// exactly as the old spec did). No live SAPUI5 demo is involved - the live demo is fiori-cart.feature's @live scenario.
const { Given, When, Then } = createBdd(test);

const fixtureUrl = `file://${path.join(__dirname, '..', '..', 'tests', 'support', 'fioriStyleFixture.html')}`;

Given('the Fiori style fixture page is open', async ({ page }) => {
  await actions.goto(page, fixtureUrl);
});

Given('a page with a busy indicator that never clears', async ({ page }) => {
  await page.setContent('<div class="sapUiLocalBusyIndicator" style="width:50px;height:50px">Loading...</div>');
});

Given('a page with only a hidden block layer and nothing busy', async ({ page }) => {
  await page.setContent('<div class="sapUiBlockLayer" style="display:none">hidden</div><p>nothing busy</p>');
});

Then('the control with logical id {string} is visible', async ({ page }, logicalId: string) => {
  await expect(byControlId(page, logicalId)).toBeVisible();
});

Then('the control with logical id {string} has DOM id {string}', async ({ page }, logicalId: string, domId: string) => {
  expect(await byControlId(page, logicalId).getAttribute('id')).toBe(domId);
});

Then('the control with logical id {string} has count {int}', async ({ page }, logicalId: string, count: number) => {
  await expect(byControlId(page, logicalId)).toHaveCount(count);
});

When('I click the control with logical id {string}', async ({ page }, logicalId: string) => {
  await actions.click(byControlId(page, logicalId));
});

When('I wait for UI5 to be ready with a timeout of {int} ms', async ({ page, lab }, timeoutMs: number) => {
  lab.delete('ui5ReadyError');
  try {
    await waitForUI5Ready(page, timeoutMs);
  } catch (error) {
    lab.set('ui5ReadyError', error instanceof Error ? error.message : String(error));
  }
});

Then('the UI5 ready wait fails with a busy indicator message mentioning {string}', async ({ lab }, text: string) => {
  const message = lab.get('ui5ReadyError');
  expect(message, 'waitForUI5Ready should have thrown').toBeDefined();
  expect(String(message)).toMatch(new RegExp(`busy indicator.*still showing after ${text}`));
});

Then('the UI5 ready wait succeeds', async ({ lab }) => {
  expect(lab.get('ui5ReadyError')).toBeUndefined();
});

Then('I wait for UI5 to be ready', async ({ page }) => {
  await waitForUI5Ready(page);
});

Then('the busy overlay is hidden', async ({ page }) => {
  await expect(page.locator('#busy-overlay')).toBeHidden();
});
