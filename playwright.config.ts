import { createPlaywrightConfig, loadEnv } from '@automation/referenced-automation-utils';
import { defineBddConfig } from 'playwright-bdd';

// Every repo in the family runs Playwright the same way, defined once in
// utils - see createPlaywrightConfig's doc comment for every env var it reads.
// This repo is BDD-only (see docs/BDD_CONVERSION.md): every test is a Gherkin
// scenario. `bddgen` turns features/*.feature + features/generated/*.feature +
// features/steps/*.ts into runnable tests in .features-gen/ (the npm scripts
// run it first), and the project below is the ONLY project - there is no
// plain-spec project. (features/examples/*.feature is documentation, not run.)
const bddTestDir = defineBddConfig({
  features: ['features/*.feature', 'features/generated/*.feature'],
  steps: 'features/steps/*.ts',
  outputDir: '.features-gen',
});

// ---- Parallelism: SAP GUI is ONE desktop ----
// In attach mode every worker would attach to the same SAP Logon session and interleave keystrokes in the same window, so
// a run that can reach a real SAP in attach mode gets exactly one worker and no fully-parallel files, whatever WORKERS says.
// Parallel workers are fine - and honoured - when each owns its SAP: the simulator (SAP_GUI_SIMULATOR=true) or
// SAP_GUI_MODE=open (a connection per worker, users from SAP_USER_POOL). The `sap` fixture independently refuses attach mode
// with more than one worker, so `--workers=4` on the command line fails loudly instead of corrupting a run.
// (The npm scripts that only use the simulator, test:framework and test:bdd, pass --workers themselves.)
const env = loadEnv({ dir: __dirname });
// `npm run test:sapgui` sets SAP_GUI_REAL=true: the scenarios tagged @real-sap run against a real SAP GUI, everything else is left out
// (it asserts what the simulator shows). Without it every scenario runs on the simulator - see features/steps/fixtures.ts.
const realSap = process.env.SAP_GUI_REAL === 'true';
if (realSap && env.getBoolean('SAP_GUI_SIMULATOR', false))
  throw new Error('SAP_GUI_REAL=true and SAP_GUI_SIMULATOR=true contradict each other: use `npm run test:sapgui` for a real SAP, `npm run try:simulator` for the fake one.');
// SAP_GUI_TRANSPORT=remote is always one worker: one interactive RDP desktop, one agent answering one request at a time.
const remoteDesktop = env.get('SAP_GUI_TRANSPORT', 'powershell').toLowerCase() === 'remote';
// On a real SAP parallel workers also need a user each (SAP_USER_POOL), or SAP asks what to do about the second logon.
const ownSessionPerWorker =
  env.getBoolean('SAP_GUI_SIMULATOR', false) || (env.get('SAP_GUI_MODE', 'attach') === 'open' && !remoteDesktop && (!realSap || env.getList('SAP_USER_POOL').length > 0));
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
  // fioriCart.spec.ts hits a live SAP-hosted demo - a second CI retry absorbs
  // ordinary network jitter the way it would for any external site.
  retriesOnCi: 2,
  testTimeoutMs: 60_000,
  // attach: the SAP steps use the session the simulated SAP Logon already has open; for a real SAP, SAP_GUI_MODE decides
  overrides: {
    ...(ownSessionPerWorker ? {} : { workers: 1, fullyParallel: false }),
    // Replace the factory's browser projects with the single bdd project.
    projects: [
      realSap
        ? { name: 'sapgui', testDir: bddTestDir, grep: /@real-sap\b/ }
        : { name: 'bdd', testDir: bddTestDir, use: { sapGuiMode: 'attach' } as Record<string, unknown> },
    ],
  },
});
