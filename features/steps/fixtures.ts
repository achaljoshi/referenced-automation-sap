import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { mergeTests } from '@playwright/test';
import { test as bddTest } from 'playwright-bdd';
import { createSampleSapSystem } from '../../src/gui/fakeSapGui';
import { sapGuiTest } from '../../src/gui/fixtures';
import { createFioriCartPage, type FioriCartPage } from '../../tests/support/FioriCartPage';

/** `npm run test:sapgui`: drive the SAP GUI on this machine (or its remote desktop host), not the built-in simulator. */
const realSap = process.env.SAP_GUI_REAL === 'true';

// The simulator's own made-up credentials (not real; never commit real ones - use .env.<name>.local or CI variables).
// Never set for a real SAP: a variable of the process wins over the .env files, so SAP would get these instead of your user.
if (!realSap) {
  process.env.SAP_USER ??= 'TESTUSER';
  process.env.SAP_PASSWORD ??= 'correct-horse';
  process.env.SAP_CLIENT ??= '100';
}

/**
 * The test the Gherkin steps run in: `sapGuiTest` (session, correlation id, evidence, data cleanup, `vars` ...) pointed at
 * the built-in simulator so the features run on any machine. With SAP_GUI_REAL=true (`npm run test:sapgui`) there is no
 * simulator: the transport and the mode come from SAP_GUI_TRANSPORT / SAP_GUI_MODE and the .env files, as for any SAP test.
 */
// playwright-bdd needs its own `test` underneath; mergeTests combines it with the SAP one.
export const test = mergeTests(bddTest, sapGuiTest).extend<{ logonMarkerDir: string; fioriCart: FioriCartPage; lab: Map<string, unknown> }>({
  // A per-scenario scratchpad for the framework-internal step vocabularies (features/steps/internal-*.ts): the old plain
  // specs kept sessions, fakes and results in local variables; scenarios keep them here, by name, instead.
  lab: async ({}, use) => {
    await use(new Map<string, unknown>());
  },
  sapGuiTransport: [
    async ({}, use) => {
      await use(realSap ? undefined : () => createSampleSapSystem({ transitionDelayMs: 20 }));
    },
    { scope: 'worker' },
  ],
  // A rejected logon arms the logon cooldown (see src/gui/logonGuard.ts): the logon steps keep their marker in a folder of
  // this scenario's own, so neither another scenario nor the next run is refused because of a failure provoked on purpose.
  logonMarkerDir: async ({}, use) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-logon-marker-'));
    await use(dir);
    fs.rmSync(dir, { recursive: true, force: true });
  },
  // The page object of SAP's public SAPUI5 shopping cart demo (the fiori-cart feature), on this scenario's browser page.
  fioriCart: async ({ page }, use) => {
    await use(createFioriCartPage(page));
  },
});
