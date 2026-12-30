import { createPlaywrightConfig, loadEnv } from '@automation/referenced-automation-utils';

// Every repo in the family runs Playwright the same way, defined once in
// utils - see createPlaywrightConfig's doc comment for every env var it reads.
// This repo is a UTILITY repo (feature relocation, 2026-12-31): it ships the
// SAP GUI / Fiori functions and plain unit specs for them under tests/.
// BDD features live in the consumer repos (api, ui, ui-api) - see the
// relocation addendum in docs/BDD_CONVERSION.md. There is no bdd project and
// no bddgen step any more; the factory's browser projects run ./tests.

// ---- Parallelism: SAP GUI is ONE desktop ----
// In attach mode every worker would attach to the same SAP Logon session and interleave keystrokes in the same window, so
// a run that can reach a real SAP in attach mode gets exactly one worker and no fully-parallel files, whatever WORKERS says.
// Parallel workers are fine - and honoured - when each owns its SAP: the simulator (SAP_GUI_SIMULATOR=true) or
// SAP_GUI_MODE=open (a connection per worker, users from SAP_USER_POOL). The `sap` fixture independently refuses attach mode
// with more than one worker, so `--workers=4` on the command line fails loudly instead of corrupting a run.
// (The npm scripts that only use the simulator, test:framework and test:unit, pass --workers themselves.)
const env = loadEnv({ dir: __dirname });
// SAP_GUI_TRANSPORT=remote is always one worker: one interactive RDP desktop, one agent answering one request at a time.
const remoteDesktop = env.get('SAP_GUI_TRANSPORT', 'powershell').toLowerCase() === 'remote';
const ownSessionPerWorker =
  env.getBoolean('SAP_GUI_SIMULATOR', false) || (env.get('SAP_GUI_MODE', 'attach') === 'open' && !remoteDesktop);
const requestedWorkers = env.getOptional('WORKERS');
if (!ownSessionPerWorker && requestedWorkers && requestedWorkers !== '1' && process.env.TEST_WORKER_INDEX === undefined) {
  console.warn(
    `[sap] WORKERS=${requestedWorkers} ignored: SAP_GUI_MODE=attach (or SAP_GUI_TRANSPORT=remote) would put every worker in the same SAP window. ` +
      'Using 1 worker. (SAP_GUI_SIMULATOR=true or SAP_GUI_MODE=open with SAP_USER_POOL allow parallel workers.)',
  );
}

export default createPlaywrightConfig({
  dir: __dirname,
  name: '@automation/referenced-automation-sap',
  baseUrlKey: 'BASE_URL',
  // A second CI retry absorbs ordinary network jitter for any external site
  // a spec touches (the factory default the BDD-only config also used).
  retriesOnCi: 2,
  testTimeoutMs: 60_000,
  // attach: the SAP fixtures use the session the simulated SAP Logon already has open; for a real SAP, SAP_GUI_MODE decides
  overrides: {
    // Keep the output of passing tests too (CI already does). Specs attach SAP evidence screenshots even when they pass;
    // with 'failures-only' Playwright deletes a passing test's folder while the Allure reporter is still copying those
    // files, which logs ENOENT errors although every test passed (same fix as ui-api's config).
    preserveOutput: 'always',
    ...(ownSessionPerWorker ? {} : { workers: 1, fullyParallel: false }),
  },
});
