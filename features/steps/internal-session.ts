import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import {
  activeLogonCooldown,
  appendCreated,
  appendInsight,
  attachDiagnostics,
  compare,
  coverage,
  createSampleSapSystem,
  dpapiSecrets,
  dumpScreen,
  ensureLoggedIn,
  envSecrets,
  FakeSapGui,
  formatCreated,
  formatScreenDump,
  isLockRisk,
  loadCreated,
  loadInsights,
  logon,
  logonMarkerPath,
  makeBaseline,
  markdownReport,
  median,
  orphans,
  percentile,
  ProcessTransport,
  readLogonFailure,
  resolveSecret,
  SapConnection,
  SapDataRegistry,
  SapGuiElementNotFoundError,
  SapGuiSession,
  SapGuiTransportError,
  SapLogonCooldownError,
  SapUserPool,
  startFromHome,
  storeDpapiSecret,
  surfaceCleanupFailures,
  timings,
  uncovered,
  writeLogonFailure,
  type CreatedObject,
  type SapGuiCommand,
  type SapGuiTransport,
  type StepRecord,
  type TestInsight,
} from '../../src';
import { test as supportTest } from '../../tests/sapgui/support/sapTest';
import { sapGuiTest } from '../../src';
import { demoSession, FAST } from '../../tests/gui/support';
import { test } from './fixtures';

// Internal steps for the SESSION / LOGON / DATA slice of the BDD-only conversion (Phase 2a): the old plain specs in
// tests/gui/{behaviour,connection,context,session,idle,reuse-*,logon,loggedInSap,logonGuard,data,data-*,insights*,
// pool,secrets}.spec.ts kept sessions, fakes and results in local variables; scenarios keep them in the `lab` Map
// fixture instead and these steps call src/gui classes directly, exactly as the specs did. All SAP work runs against
// the in-memory simulator / FakeSapGui and stand-ins - never a real SAP GUI.
const { Given, When, Then } = createBdd(test);

type Lab = Map<string, unknown>;
const get = <T>(lab: Lab, key: string): T => lab.get(key) as T;
const set = (lab: Lab, key: string, value: unknown): void => void lab.set(key, value);
const errOf = async (fn: () => Promise<unknown>): Promise<Error | undefined> => {
  try {
    await fn();
    return undefined;
  } catch (e) {
    return e instanceof Error ? e : new Error(String(e));
  }
};
const tmpDir = (prefix: string): string => fs.mkdtempSync(path.join(os.tmpdir(), prefix));
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

// ---------- generic lab assertions (shared by the scenarios in this slice) ----------

Then('the session lab error matches {string}', ({ lab }, pattern: string) => {
  const error = get<Error | undefined>(lab, 'error');
  expect(error, 'expected an error to have been recorded').toBeDefined();
  expect(error!.message).toMatch(new RegExp(pattern));
});
Then('the session lab error is set', ({ lab }) => {
  expect(get<unknown>(lab, 'error')).toBeDefined();
});
Then('the session lab error is not set', ({ lab }) => {
  expect(get<unknown>(lab, 'error')).toBeUndefined();
});
Then('the session lab flag {string} is true', ({ lab }, key: string) => {
  expect(get<unknown>(lab, key)).toBe(true);
});
Then('the session lab flag {string} is false', ({ lab }, key: string) => {
  expect(get<unknown>(lab, key)).toBe(false);
});
Then('the session lab text {string} is {string}', ({ lab }, key: string, expected: string) => {
  expect(get<unknown>(lab, key)).toBe(expected);
});
Then('the session lab text {string} contains {string}', ({ lab }, key: string, part: string) => {
  expect(String(get<unknown>(lab, key))).toContain(part);
});
Then('the session lab text {string} does not contain {string}', ({ lab }, key: string, part: string) => {
  expect(String(get<unknown>(lab, key))).not.toContain(part);
});
Then('the session lab text {string} matches {string}', ({ lab }, key: string, pattern: string) => {
  expect(String(get<unknown>(lab, key))).toMatch(new RegExp(pattern));
});
Then('the session lab number {string} is {int}', ({ lab }, key: string, expected: number) => {
  expect(get<unknown>(lab, key)).toBe(expected);
});
Then('the session lab list {string} equals {string}', ({ lab }, key: string, json: string) => {
  expect(get<unknown>(lab, key)).toEqual(JSON.parse(json));
});

// ---------- nested Playwright runs (cross-test / cross-worker behaviour) ----------
// Scenarios cannot reproduce state shared *between tests* inside one scenario, so - like ui's
// tests/support/runPlaywright.ts pattern - these steps write the old spec bodies as nested spec files into a temp
// dir, run them with a nested Playwright run (this repo's own playwright, a minimal temp config, the built dist as
// the framework import) and assert on the nested run's JSON results.

export interface NestedResult {
  title: string;
  status: string;
  errors: string[];
}
const DIST = path.resolve(__dirname, '..', '..', 'dist', 'index.js');

function runNested(specs: Record<string, string>, env: Record<string, string> = {}): NestedResult[] {
  const dir = tmpDir('sap-nested-pw-');
  fs.writeFileSync(
    path.join(dir, 'playwright.config.js'),
    `module.exports = { testDir: '.', reporter: [['json']], workers: 1, timeout: 60000, retries: 0, outputDir: 'out' };`,
  );
  for (const [name, source] of Object.entries(specs)) {
    fs.writeFileSync(path.join(dir, name), source.replace(/__DIST__/g, JSON.stringify(DIST)));
  }
  const cli = path.resolve(__dirname, '..', '..', 'node_modules', 'playwright', 'cli.js');
  const run = spawnSync(process.execPath, [cli, 'test', '--config', path.join(dir, 'playwright.config.js')], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, ...env, CI: '' },
  });
  let report: { suites: unknown[] };
  try {
    report = JSON.parse(run.stdout);
  } catch {
    throw new Error(`Nested Playwright run produced no JSON report.\nstdout: ${String(run.stdout).slice(0, 1500)}\nstderr: ${String(run.stderr).slice(0, 1500)}`);
  }
  const results: NestedResult[] = [];
  const walk = (suite: any): void => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests) {
        const last = t.results[t.results.length - 1];
        results.push({
          title: spec.title,
          // a test.fail(...) test that fails has raw status 'failed' but is an expected, passing outcome
          status: last.status === 'passed' || last.status === t.expectedStatus ? 'passed' : last.status,
          errors: (last.errors ?? []).map((e: { message: string }) => e.message.replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g'), '')),
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites as any[]) walk(suite);
  fs.rmSync(dir, { recursive: true, force: true });
  return results;
}

Then('the nested run passed every test', ({ lab }) => {
  const results = get<NestedResult[]>(lab, 'nested');
  expect(results.length, 'nested run reported no tests').toBeGreaterThan(0);
  for (const r of results) expect(r.status, `nested test "${r.title}" errors: ${r.errors.join(' | ')}`).toBe('passed');
});
Then('the nested run passed the tests named {string}', ({ lab }, json: string) => {
  const results = get<NestedResult[]>(lab, 'nested');
  const byTitle = new Map(results.map((r) => [r.title, r]));
  for (const title of JSON.parse(json) as string[]) {
    const r = byTitle.get(title);
    expect(r, `nested run has no test named "${title}" (got: ${results.map((x) => x.title).join(', ')})`).toBeDefined();
    expect(r!.status, `nested test "${title}" errors: ${r!.errors.join(' | ')}`).toBe('passed');
  }
  expect(results.every((r) => r.status === 'passed'), `nested failures: ${JSON.stringify(results)}`).toBe(true);
});

// A counting transport preamble shared by the nested specs: the old tests/gui/countingTest.ts, in plain JS over dist.
const NESTED_COUNTING_PREAMBLE = `
const { sapGuiTest, createSampleSapSystem, ensureLoggedIn, expect } = require(__DIST__);
const creds = { client: '100', user: 'TESTUSER', password: 'correct-horse' };
function countingTest(counter) {
  return sapGuiTest.extend({
    sapGuiTransport: [async ({}, use) => { await use(() => { counter.opened++; return createSampleSapSystem({ transitionDelayMs: 20 }); }); }, { scope: 'worker' }],
  });
}
`;

// ---------- behaviour.spec.ts: pop-up handlers ----------

async function popupDemo(lab: Lab): Promise<{ sap: SapGuiSession; fake: FakeSapGui }> {
  const made = await demoSession({ onPress: { 'wnd[0]/usr/btnCONT': () => 'popup' } });
  set(lab, 'sap', made.sap);
  set(lab, 'fake', made.fake);
  return made as { sap: SapGuiSession; fake: FakeSapGui };
}

When('I start the demo SAP where Continue raises the System Message pop-up', async ({ lab }) => {
  await popupDemo(lab);
});
When('I register a pop-up handler {string} for title {string} that presses the pop-up Continue button', async ({ lab }, name: string, title: string) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  sap.onPopup(name, { title: new RegExp(title) }, (s) => s.press('wnd[1]/tbar[0]/btn[0]'));
});
When('I register a pop-up handler {string} for the exact title {string}', async ({ lab }, name: string, title: string) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  sap.onPopup(name, { title }, (s) => s.press('wnd[1]/tbar[0]/btn[0]'));
});
When('I register a counting catch-all pop-up handler', async ({ lab }) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  set(lab, 'handlerRan', 0);
  sap.onPopup('catch-all', { title: /./ }, async (s) => {
    set(lab, 'handlerRan', (get<number>(lab, 'handlerRan') ?? 0) + 1);
    await s.press('wnd[1]/tbar[0]/btn[0]');
  });
});
When('I register a pop-up handler {string} for title {string} with times 1', async ({ lab }, name: string, title: string) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  sap.onPopup(name, { title: new RegExp(title) }, (s) => s.press('wnd[1]/tbar[0]/btn[0]'), { times: 1 });
});
When('I register and immediately remove a pop-up handler for title {string}', async ({ lab }, title: string) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  const remove = sap.onPopup('x', { title: new RegExp(title) }, (s) => s.press('wnd[1]/tbar[0]/btn[0]'));
  remove();
});
When('I click Continue on the demo screen', async ({ lab }) => {
  await get<SapGuiSession>(lab, 'sap').getByTooltip('Continue (Enter)').click();
});
When('I fill the City field with {string} on the demo screen', async ({ lab }, value: string) => {
  set(lab, 'error', await errOf(() => get<SapGuiSession>(lab, 'sap').getByLabel('City').fill(value)));
});
When('I press the pop-up Continue button directly', async ({ lab }) => {
  await get<SapGuiSession>(lab, 'sap').press('wnd[1]/tbar[0]/btn[0]');
});
Then('the demo fake is on screen {string}', ({ lab }, screen: string) => {
  expect(get<FakeSapGui>(lab, 'fake').currentScreen).toBe(screen);
});
Then('the last demo fake call is setting text to {string}', ({ lab }, value: string) => {
  expect(get<FakeSapGui>(lab, 'fake').calls.at(-1)).toMatchObject({ op: 'set', name: 'text', args: [value] });
});
Then('the Maintenance text count on the demo screen is {int}', async ({ lab }, expected: number) => {
  expect(await get<SapGuiSession>(lab, 'sap').getByText('Maintenance').count()).toBe(expected);
});
Then('dismissing pop-ups on the demo session dismisses {int}', async ({ lab }, expected: number) => {
  expect(await get<SapGuiSession>(lab, 'sap').dismissPopups()).toBe(expected);
});

// ---------- behaviour.spec.ts: home(), journal and evidence ----------

When('I start a plain demo SAP session', async ({ lab }) => {
  const made = await demoSession();
  set(lab, 'sap', made.sap);
  set(lab, 'fake', made.fake);
});
When('I start a session on the sample SAP system at the logon screen', async ({ lab }) => {
  const fake = createSampleSapSystem({ transitionDelayMs: 0 });
  set(lab, 'fake', fake);
  set(lab, 'sap', await SapGuiSession.attach(fake, FAST));
});
When('I call home on the session', async ({ lab }) => {
  await get<SapGuiSession>(lab, 'sap').home();
});
Then('the sample fake is on screen {string}', ({ lab }, screen: string) => {
  expect(get<ReturnType<typeof createSampleSapSystem>>(lab, 'fake').currentScreen).toBe(screen);
});
Then('the sample fake recorded no calls', ({ lab }) => {
  expect(get<ReturnType<typeof createSampleSapSystem>>(lab, 'fake').calls).toHaveLength(0);
});
When('I check the session health, close the fake, and check the health again', async ({ lab }) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  set(lab, 'healthBefore', await sap.healthCheck());
  await get<FakeSapGui>(lab, 'fake').close();
  set(lab, 'healthAfter', await sap.healthCheck());
});
When('I fill City with Leeds, click Save, and try to click a nonexistent label on the demo screen', async ({ lab }) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  await sap.getByLabel('City').fill('Leeds');
  await sap.getByTooltip('Save').click();
  await sap.getByLabel('Nonexistent').click().catch(() => undefined);
  set(lab, 'journal', sap.journalText());
  set(lab, 'someStepOk', sap.steps.some((s) => s.ok));
});
When('I try to set text on a nonexistent demo field', async ({ lab }) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  await sap.setText('wnd[0]/usr/txtNOPE', 'x').catch(() => undefined);
  set(lab, 'journal', sap.journalText());
});
When('I fill the demo Password field with a secret', async ({ lab }) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  await sap.getByLabel('Password').fill('hunter2-secret');
  set(lab, 'journal', sap.journalText());
});
When('I take evidence labelled {string} on the demo session and then reset diagnostics', async ({ lab }, label: string) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  const file = await sap.evidence(label);
  set(lab, 'evidenceExists', Boolean(file && fs.existsSync(file)));
  set(lab, 'evidenceLabels', sap.evidenceItems.map((e) => e.label));
  sap.resetDiagnostics();
  set(lab, 'evidenceAfterReset', sap.evidenceItems.length);
  set(lab, 'stepsAfterReset', sap.steps.length);
});
When('I attach a steps-evidence session to the demo fake and do a non-round-trip fill and a round-trip Save click', async ({ lab }) => {
  const { fake } = await demoSession();
  const sap = await SapGuiSession.attach(fake, { ...FAST, evidence: 'steps' });
  await sap.getByLabel('City').fill('x');
  await sap.getByTooltip('Save').click();
  set(lab, 'evidenceCount', sap.evidenceItems.length);
});
When('I attach diagnostics in {string} mode for a passing and a failing outcome', async ({ lab }, mode: string) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  await sap.getByLabel('City').fill('x');
  const attachedPass: string[] = [];
  await attachDiagnostics(sap, { attach: async (name: string) => void attachedPass.push(name) }, mode as 'failure', false);
  const attachedFail: string[] = [];
  await attachDiagnostics(sap, { attach: async (name: string) => void attachedFail.push(name) }, mode as 'failure', true);
  set(lab, 'attachedPass', attachedPass);
  set(lab, 'attachedFail', attachedFail);
});
When('I close the demo fake and attach diagnostics for a failure', async ({ lab }) => {
  const sap = get<SapGuiSession>(lab, 'sap');
  await get<FakeSapGui>(lab, 'fake').close();
  set(lab, 'error', await errOf(() => attachDiagnostics(sap, { attach: async () => undefined }, 'failure', true)));
});

// ---------- behaviour.spec.ts: grid, tree and table controls ----------

When('I start the grid tree table demo session', async ({ lab }) => {
  const rows = [
    { MATNR: 'TG11', MAKTX: 'Trading good 11' },
    { MATNR: 'TG12', MAKTX: 'Trading good 12' },
    { MATNR: 'TG13', MAKTX: 'Trading good 13' },
  ];
  const fake = new FakeSapGui({
    start: 'list',
    screens: [
      {
        name: 'list',
        elements: {
          'wnd[0]': { type: 'GuiMainWindow' },
          'wnd[0]/usr/cntlGRID/shellcont/shell': {
            type: 'GuiShell',
            props: { rowCount: rows.length },
            methods: { getCellValue: (args) => rows[Number(args[0])]?.[String(args[1]) as 'MATNR' | 'MAKTX'] ?? '' },
          },
          'wnd[0]/usr/cntlTREE/shellcont/shell': { type: 'GuiShell', methods: { getNodeTextByKey: (args) => `node ${String(args[0])}` }, props: { selectedNode: '000002' } },
          'wnd[0]/usr/tblORD': { type: 'GuiTableControl', props: { visibleRowCount: 8, rowCount: 20 } },
          'wnd[0]/usr/tblORD/txtQTY[3,0]': { type: 'GuiTextField' },
          'wnd[0]/sbar': { type: 'GuiStatusbar' },
        },
      },
    ],
  });
  set(lab, 'fake', fake);
  set(lab, 'sap', await SapGuiSession.attach(fake, FAST));
});
When('I read the demo grid cells and rows, find rows, select rows and double-click a cell', async ({ lab }) => {
  const grid = get<SapGuiSession>(lab, 'sap').grid('wnd[0]/usr/cntlGRID/shellcont/shell');
  set(lab, 'gridRowCount', await grid.rowCount());
  set(lab, 'gridCell', await grid.cell(1, 'MAKTX'));
  set(lab, 'gridRows', await grid.rows(['MATNR']));
  set(lab, 'gridFind13', await grid.findRow('MATNR', 'TG13'));
  set(lab, 'gridFindNope', await grid.findRow('MATNR', 'NOPE'));
  await grid.selectRows(0, 2);
  await grid.doubleClickCell(1, 'MATNR');
  set(lab, 'gridCallNames', get<FakeSapGui>(lab, 'fake').calls.map((c) => `${c.name}=${c.args.join(',')}`));
});
Then('the demo grid call names contain {string}', ({ lab }, entry: string) => {
  expect(get<string[]>(lab, 'gridCallNames')).toContain(entry);
});
When('I expand, double-click and read the demo tree', async ({ lab }) => {
  const tree = get<SapGuiSession>(lab, 'sap').tree('wnd[0]/usr/cntlTREE/shellcont/shell');
  await tree.expandNode('000001');
  await tree.doubleClickNode('000002');
  set(lab, 'treeText', await tree.nodeText('000002'));
  set(lab, 'treeSelected', await tree.selectedNode());
  set(lab, 'treeCallNames', get<FakeSapGui>(lab, 'fake').calls.map((c) => c.name));
});
When('I fill a demo table cell, read its visible rows, scroll and select a row', async ({ lab }) => {
  const table = get<SapGuiSession>(lab, 'sap').table('wnd[0]/usr/tblORD');
  await table.cell('txtQTY', 3, 0).fill('5');
  const fake = get<FakeSapGui>(lab, 'fake');
  set(lab, 'tableFirstCall', fake.calls[0]);
  set(lab, 'tableVisible', await table.visibleRowCount());
  await table.scrollTo(12);
  await table.selectRow(3);
  set(lab, 'tableLastNames', fake.calls.slice(-2).map((c) => c.name));
});
Then('the first demo table call set the addressed cell to {string}', ({ lab }, value: string) => {
  expect(get<unknown>(lab, 'tableFirstCall')).toMatchObject({ id: 'wnd[0]/usr/tblORD/txtQTY[3,0]', name: 'text', args: [value] });
});

// ---------- connection.spec.ts ----------

When('I build SapConnections with no transport and with a sample-system transport', async ({ lab }) => {
  const plain = new SapConnection({ sapGuiMode: 'attach', sapGuiTransport: undefined, sapGuiReuse: undefined });
  const simulated = process.env.SAP_GUI_SIMULATOR === 'true';
  set(lab, 'plainCanRun', plain.canRun);
  set(lab, 'plainExpected', process.platform === 'win32' || simulated);
  set(lab, 'customCanRun', new SapConnection({ sapGuiMode: undefined, sapGuiTransport: () => createSampleSapSystem(), sapGuiReuse: undefined }).canRun);
});
When('I acquire a connection twice, kill its session, and acquire again', async ({ lab }) => {
  let made = 0;
  const connection = new SapConnection({
    sapGuiMode: 'attach',
    sapGuiReuse: undefined,
    sapGuiTransport: () => {
      made++;
      return createSampleSapSystem({ transitionDelayMs: 0 });
    },
  });
  const first = await connection.acquire();
  set(lab, 'sameSession', (await connection.acquire()) === first);
  set(lab, 'madeAfterTwo', made);
  await first.close();
  const second = await connection.acquire();
  set(lab, 'differentSession', second !== first);
  set(lab, 'madeAfterReconnect', made);
  await connection.dispose();
});

// ---------- context.spec.ts ----------

async function contextLoggedOn(lab: Lab, options: { trackContext?: boolean; delay?: number } = {}): Promise<void> {
  const fake = createSampleSapSystem({ transitionDelayMs: options.delay ?? 40 });
  const sap = await SapGuiSession.attach(fake, { ...FAST, trackContext: options.trackContext });
  await sap.setText('wnd[0]/usr/txtRSYST-MANDT', '100');
  await sap.setText('wnd[0]/usr/txtRSYST-BNAME', 'TESTUSER');
  await sap.setText('wnd[0]/usr/pwdRSYST-BCODE', 'correct-horse');
  await sap.sendVKey(0);
  set(lab, 'sap', sap);
  set(lab, 'fake', fake);
}
const ctxJson = (lab: Lab): Record<string, unknown> => (get<SapGuiSession>(lab, 'sap').currentContext ?? {}) as Record<string, unknown>;

When('I log on to the sample system for context tracking and open VA01 then enter OR', async ({ lab }) => {
  await contextLoggedOn(lab);
  set(lab, 'ctxAfterLogon', { ...ctxJson(lab) });
  const sap = get<SapGuiSession>(lab, 'sap');
  await sap.startTransaction('VA01');
  set(lab, 'ctxVa01', { ...ctxJson(lab) });
  await sap.setText('wnd[0]/usr/ctxtVBAK-AUART', 'OR');
  await sap.sendVKey(0);
  set(lab, 'ctxAfterOr', { ...ctxJson(lab) });
});
Then('the context after logon is the session manager on the sample system', ({ lab }) => {
  expect(get<Record<string, unknown>>(lab, 'ctxAfterLogon')).toMatchObject({ system: 'FAKE', client: '100', user: 'TESTUSER', transaction: 'SESSION_MANAGER' });
});
Then('the context in VA01 is program SAPMV45A screen 0101', ({ lab }) => {
  expect(get<Record<string, unknown>>(lab, 'ctxVa01')).toMatchObject({ transaction: 'VA01', program: 'SAPMV45A', screen: '0101' });
});
Then('the context after entering OR is VA01 screen 4001', ({ lab }) => {
  expect(get<Record<string, unknown>>(lab, 'ctxAfterOr')).toMatchObject({ transaction: 'VA01', screen: '4001' });
});
When('I log on for context tracking and start transaction su3', async ({ lab }) => {
  await contextLoggedOn(lab);
  await get<SapGuiSession>(lab, 'sap').startTransaction('su3');
  set(lab, 'ctxTx', ctxJson(lab).transaction);
});
When('I log on slowly for context tracking and open VA01', async ({ lab }) => {
  await contextLoggedOn(lab, { delay: 120 });
  await get<SapGuiSession>(lab, 'sap').startTransaction('VA01');
  set(lab, 'ctxResponseMs', ctxJson(lab).responseMs);
  set(lab, 'ctxRoundTrips', ctxJson(lab).roundTrips);
});
Then('the context round trips are at least {int}', ({ lab }, n: number) => {
  expect(get<number>(lab, 'ctxRoundTrips')).toBeGreaterThanOrEqual(n);
});
When('I log on for context tracking, open VA01 and set the order type', async ({ lab }) => {
  await contextLoggedOn(lab);
  const sap = get<SapGuiSession>(lab, 'sap');
  await sap.startTransaction('VA01');
  await sap.setText('wnd[0]/usr/ctxtVBAK-AUART', 'OR');
  const entry = sap.steps.find((s) => s.label === 'set text' && s.id.endsWith('VBAK-AUART'));
  set(lab, 'ctxStep', entry ? { tx: entry.tx, program: entry.program, screen: entry.screen } : undefined);
  set(lab, 'journal', sap.journalText());
});
Then('the journal step for the order type ran in VA01 on SAPMV45A screen 0101', ({ lab }) => {
  expect(get<unknown>(lab, 'ctxStep')).toMatchObject({ tx: 'VA01', program: 'SAPMV45A', screen: '0101' });
  expect(get<string>(lab, 'journal')).toMatch(/VA01\s+set text\s+wnd\[0\]\/usr\/ctxtVBAK-AUART/);
});
When('I log on for context tracking, open VA01 and try to set a nonexistent field', async ({ lab }) => {
  await contextLoggedOn(lab);
  const sap = get<SapGuiSession>(lab, 'sap');
  await sap.startTransaction('VA01');
  set(lab, 'error', await errOf(() => sap.setText('wnd[0]/usr/txtNOPE', 'x')));
});
When('I log on for context tracking, open VA01 and attach failure diagnostics', async ({ lab }) => {
  await contextLoggedOn(lab);
  const sap = get<SapGuiSession>(lab, 'sap');
  await sap.startTransaction('VA01');
  const attached: Array<{ name: string; body?: string }> = [];
  await attachDiagnostics(sap, { attach: async (name: string, o: { body?: string }) => void attached.push({ name, body: o.body }) }, 'failure', true);
  set(lab, 'ctxAttachment', attached.find((a) => a.name === 'sap-context')?.body ?? '');
});
When('I log on with context tracking off and open VA01', async ({ lab }) => {
  await contextLoggedOn(lab, { trackContext: false });
  const sap = get<SapGuiSession>(lab, 'sap');
  await sap.startTransaction('VA01');
  set(lab, 'ctxUndefined', sap.currentContext === undefined);
  set(lab, 'allStepsNoTx', sap.steps.every((s) => s.tx === undefined));
});
When('I break context reporting on the sample transport, log on and open VA01', async ({ lab }) => {
  await contextLoggedOn(lab);
  const sap = get<SapGuiSession>(lab, 'sap');
  const fake = get<ReturnType<typeof createSampleSapSystem>>(lab, 'fake');
  const original = fake.request.bind(fake);
  fake.request = async (command) => {
    if (command.op === 'context') throw new Error('Info object not available on this SAP GUI');
    return original(command);
  };
  await sap.startTransaction('VA01');
  set(lab, 'ctxTx', sap.currentContext?.transaction);
});

// ---------- session.spec.ts ----------

const SFAST = { timeoutMs: 5_000, pollMs: 10 };
async function sessionAttached(lab: Lab, delay = 150): Promise<void> {
  const fake = createSampleSapSystem({ transitionDelayMs: delay });
  set(lab, 'fake', fake);
  set(lab, 'sap', await SapGuiSession.attach(fake, SFAST));
}
async function sessionLogOn(sap: SapGuiSession): Promise<void> {
  await sap.setText('wnd[0]/usr/txtRSYST-MANDT', '100');
  await sap.setText('wnd[0]/usr/txtRSYST-BNAME', 'TESTUSER');
  await sap.setText('wnd[0]/usr/pwdRSYST-BCODE', 'correct-horse');
  await sap.sendVKey(0);
}

When('I drive the raw sample transport through logon and immediately try to type the VA01 command', async ({ lab }) => {
  const fake = createSampleSapSystem({ transitionDelayMs: 150 });
  await fake.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
  await fake.request({ op: 'set', id: 'wnd[0]/usr/txtRSYST-MANDT', prop: 'text', value: '100' });
  await fake.request({ op: 'set', id: 'wnd[0]/usr/txtRSYST-BNAME', prop: 'text', value: 'TESTUSER' });
  await fake.request({ op: 'set', id: 'wnd[0]/usr/pwdRSYST-BCODE', prop: 'text', value: 'correct-horse' });
  await fake.request({ op: 'call', id: 'wnd[0]', method: 'sendVKey', args: [0] });
  const error = await errOf(() => fake.request({ op: 'set', id: 'wnd[0]/tbar[0]/okcd', prop: 'text', value: '/nVA01' }));
  set(lab, 'errorCode', (error as unknown as { code?: string })?.code);
});
When('I log on through the session and type the VA01 command', async ({ lab }) => {
  await sessionAttached(lab, 150);
  const sap = get<SapGuiSession>(lab, 'sap');
  await sessionLogOn(sap);
  await sap.setText('wnd[0]/tbar[0]/okcd', '/nVA01');
  await sap.sendVKey(0);
});
When('I log on through the session, open VA01, enter OR and fill the late-rendered material cell', async ({ lab }) => {
  await sessionAttached(lab, 50);
  const sap = get<SapGuiSession>(lab, 'sap');
  await sessionLogOn(sap);
  await sap.startTransaction('VA01');
  await sap.setText('wnd[0]/usr/ctxtVBAK-AUART', 'OR');
  await sap.sendVKey(0);
  set(lab, 'cellExistedAtOnce', await sap.exists('wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]'));
  await sap.setText('wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]', 'TG11');
  set(lab, 'lastCall', get<ReturnType<typeof createSampleSapSystem>>(lab, 'fake').calls.at(-1));
});
Then('the last sample call is setting text to {string}', ({ lab }, value: string) => {
  expect(get<unknown>(lab, 'lastCall')).toMatchObject({ op: 'set', name: 'text', args: [value] });
});
When('I log on through the session with a slow transition and immediately probe the raw transport', async ({ lab }) => {
  await sessionAttached(lab, 200);
  const sap = get<SapGuiSession>(lab, 'sap');
  const fake = get<ReturnType<typeof createSampleSapSystem>>(lab, 'fake');
  await sessionLogOn(sap);
  set(lab, 'busyAfter', await fake.request({ op: 'busy' }));
  set(lab, 'okcdExists', await fake.request({ op: 'exists', id: 'wnd[0]/tbar[0]/okcd' }));
});
When('I log on through the session, open VA01, enter OR and use chained table access', async ({ lab }) => {
  await sessionAttached(lab, 10);
  const sap = get<SapGuiSession>(lab, 'sap');
  await sessionLogOn(sap);
  await sap.startTransaction('VA01');
  await sap.setText('wnd[0]/usr/ctxtVBAK-AUART', 'OR');
  await sap.sendVKey(0);
  await sap.set('wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG', 'columns.elementAt(1).width', 18);
  await sap.set('wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG', 'getAbsoluteRow(3).selected', true);
  set(lab, 'lastTwoCalls', get<ReturnType<typeof createSampleSapSystem>>(lab, 'fake').calls.slice(-2));
});
Then('the last two sample calls are the chained width and row selection sets', ({ lab }) => {
  expect(get<unknown>(lab, 'lastTwoCalls')).toEqual([
    { op: 'set', id: 'wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG', name: 'columns.elementAt(1).width', args: [18] },
    { op: 'set', id: 'wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG', name: 'getAbsoluteRow(3).selected', args: [true] },
  ]);
});
When('I attach a short-timeout session to the sample system and set a nonexistent field', async ({ lab }) => {
  const fake = createSampleSapSystem({ transitionDelayMs: 0 });
  const sap = await SapGuiSession.attach(fake, { timeoutMs: 300, pollMs: 10 });
  const error = await errOf(() => sap.setText('wnd[0]/usr/txtNO-SUCH-FIELD', 'x'));
  set(lab, 'error', error);
  set(lab, 'isNotFoundError', error instanceof SapGuiElementNotFoundError);
  set(lab, 'nearestId', error instanceof SapGuiElementNotFoundError ? error.nearestExistingId : undefined);
});
When('I capture stdout while setting the logon password through the session', async ({ lab }) => {
  const lines: string[] = [];
  const original = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    lines.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  try {
    await sessionAttached(lab, 10);
    await get<SapGuiSession>(lab, 'sap').setText('wnd[0]/usr/pwdRSYST-BCODE', 'hunter2-secret');
  } finally {
    process.stdout.write = original;
  }
  set(lab, 'capturedOutput', lines.join(''));
});
When('I close the session transport and try to set the user field', async ({ lab }) => {
  await sessionAttached(lab, 0);
  const sap = get<SapGuiSession>(lab, 'sap');
  await get<ReturnType<typeof createSampleSapSystem>>(lab, 'fake').close();
  set(lab, 'error', await errOf(() => sap.setText('wnd[0]/usr/txtRSYST-BNAME', 'x')));
  set(lab, 'transportErrorCode', new SapGuiTransportError('x', 'BRIDGE_EXITED').code);
});
When('I check the session health before and after closing its transport', async ({ lab }) => {
  await sessionAttached(lab, 0);
  const sap = get<SapGuiSession>(lab, 'sap');
  set(lab, 'healthBefore', await sap.healthCheck());
  await get<ReturnType<typeof createSampleSapSystem>>(lab, 'fake').close();
  set(lab, 'healthAfter', await sap.healthCheck());
});

// ---------- idle.spec.ts ----------

const LAG_MS = 250;
function idleScreens(lag: number, reportRoundTrips = true): FakeSapGui {
  return new FakeSapGui({
    start: 'a',
    transitionDelayMs: 0,
    responseLagMs: lag,
    reportRoundTrips,
    screens: [
      {
        name: 'a',
        context: { transaction: 'ZA', program: 'PA', screen: '0100' },
        elements: {
          'wnd[0]': { type: 'GuiMainWindow', props: { text: 'Screen A' } },
          'wnd[0]/usr/btnNEXT': { type: 'GuiButton', props: { text: 'Next' } },
          'wnd[0]/usr/btnLOCAL': { type: 'GuiButton', props: { text: 'Client-side only' } },
          'wnd[0]/sbar': { type: 'GuiStatusbar' },
        },
        onPress: { 'wnd[0]/usr/btnNEXT': () => 'b' },
      },
      {
        name: 'b',
        context: { transaction: 'ZA', program: 'PB', screen: '0200' },
        elements: {
          'wnd[0]': { type: 'GuiMainWindow', props: { text: 'Screen B' } },
          'wnd[0]/usr/txtB': { type: 'GuiTextField' },
          'wnd[0]/sbar': { type: 'GuiStatusbar' },
        },
      },
    ],
  });
}
const idleSession = (fake: SapGuiTransport, options: { roundTripWaitMs?: number } = {}): Promise<SapGuiSession> =>
  SapGuiSession.attach(fake, { timeoutMs: 3_000, pollMs: 10, ...options });

When('I press Next on the lagging fake with round-trip waiting off', async ({ lab }) => {
  const sap = await idleSession(idleScreens(LAG_MS), { roundTripWaitMs: 0 });
  await sap.press('wnd[0]/usr/btnNEXT');
  set(lab, 'windowText', await sap.getText('wnd[0]'));
});
When('I press Next on the lagging fake with default waiting and type on the next screen', async ({ lab }) => {
  const sap = await idleSession(idleScreens(LAG_MS));
  await sap.press('wnd[0]/usr/btnNEXT');
  set(lab, 'windowText', await sap.getText('wnd[0]'));
  set(lab, 'ctxProgram', sap.currentContext?.program);
  set(lab, 'ctxScreen', sap.currentContext?.screen);
  await sap.setText('wnd[0]/usr/txtB', 'typed on the right screen');
  set(lab, 'typedText', await sap.getText('wnd[0]/usr/txtB'));
});
When('I press the local-only button on the lagging fake with a 120 ms round-trip wait', async ({ lab }) => {
  const sap = await idleSession(idleScreens(LAG_MS), { roundTripWaitMs: 120 });
  const startedAt = Date.now();
  await sap.press('wnd[0]/usr/btnLOCAL');
  set(lab, 'tookMs', Date.now() - startedAt);
  set(lab, 'windowText', await sap.getText('wnd[0]'));
});
Then('the idle wait took at least 100 ms and under 1500 ms', ({ lab }) => {
  const took = get<number>(lab, 'tookMs');
  expect(took).toBeGreaterThanOrEqual(100);
  expect(took).toBeLessThan(1_500);
});
When('I press Next on a lagging fake that reports no round trips counter', async ({ lab }) => {
  const sap = await idleSession(idleScreens(LAG_MS, false));
  await sap.press('wnd[0]/usr/btnNEXT');
  set(lab, 'windowText', await sap.getText('wnd[0]'));
});
When('I press Next twice through a legacy transport that rejects the progress op', async ({ lab }) => {
  const fake = idleScreens(0);
  const requests: string[] = [];
  const legacy: SapGuiTransport = {
    close: () => fake.close(),
    request: async (command: SapGuiCommand) => {
      requests.push(command.op);
      if (command.op === 'progress') throw new SapGuiTransportError('Unknown op progress', 'ERROR');
      return fake.request(command);
    },
  };
  const sap = await idleSession(legacy);
  await sap.press('wnd[0]/usr/btnNEXT');
  set(lab, 'windowText', await sap.getText('wnd[0]'));
  await sap.press('wnd[0]/usr/btnNEXT').catch(() => undefined);
  set(lab, 'progressRequests', requests.filter((op) => op === 'progress').length);
});
When('I simulate session loss on the idle fake and press Next', async ({ lab }) => {
  const fake = idleScreens(0);
  const sap = await idleSession(fake);
  fake.simulateSessionLoss();
  const startedAt = Date.now();
  const error = await errOf(() => sap.press('wnd[0]/usr/btnNEXT'));
  set(lab, 'error', error);
  set(lab, 'tookMs', Date.now() - startedAt);
  const cause = (error as unknown as { cause?: unknown })?.cause;
  set(lab, 'causeIsTransportError', cause instanceof SapGuiTransportError);
  set(lab, 'causeCode', cause instanceof SapGuiTransportError ? cause.code : undefined);
});
Then('the idle failure took under 1000 ms', ({ lab }) => {
  expect(get<number>(lab, 'tookMs')).toBeLessThan(1_000);
});

const BRIDGE = path.resolve(__dirname, '..', '..', 'tests', 'gui', 'bridges', 'standInBridge.js');
When('I drive the stand-in bridge directly through a delayed logon', async ({ lab }) => {
  const transport = await ProcessTransport.start({
    command: process.execPath,
    args: [BRIDGE],
    label: 'Stand-in',
    env: { ...process.env, BRIDGE_RESPONSE_LAG_MS: '150' },
    requestTimeoutMs: 5_000,
    startupTimeoutMs: 5_000,
  });
  try {
    await transport.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    const before = (await transport.request({ op: 'progress' })) as { roundTrips: number; title: string };
    await transport.request({ op: 'set', id: 'wnd[0]/usr/txtRSYST-BNAME', prop: 'text', value: 'TESTUSER' });
    await transport.request({ op: 'set', id: 'wnd[0]/usr/pwdRSYST-BCODE', prop: 'text', value: 'correct-horse' });
    await transport.request({ op: 'set', id: 'wnd[0]/usr/txtRSYST-MANDT', prop: 'text', value: '100' });
    await transport.request({ op: 'call', id: 'wnd[0]', method: 'sendVKey', args: [0] });
    const during = (await transport.request({ op: 'progress' })) as { roundTrips: number; title: string };
    set(lab, 'duringEqualsBefore', JSON.stringify(during) === JSON.stringify(before));
    set(lab, 'busyDuring', await transport.request({ op: 'busy' }));
    await sleep(250);
    const after = (await transport.request({ op: 'progress' })) as { roundTrips: number; title: string };
    set(lab, 'roundTripsDelta', after.roundTrips - before.roundTrips);
    set(lab, 'titleAfter', after.title);
  } finally {
    await transport.close();
  }
});
async function bridgeLogonTitle(roundTripWaitMs: number): Promise<string> {
  const transport = await ProcessTransport.start({
    command: process.execPath,
    args: [BRIDGE],
    label: 'Stand-in',
    env: { ...process.env, BRIDGE_RESPONSE_LAG_MS: String(LAG_MS) },
    requestTimeoutMs: 5_000,
    startupTimeoutMs: 5_000,
  });
  const sap = await SapGuiSession.attach(transport, { timeoutMs: 5_000, pollMs: 10, roundTripWaitMs });
  await sap.getByLabel('User').fill('TESTUSER');
  await sap.getByLabel('Password').fill('correct-horse');
  await sap.getByLabel('Client').fill('100');
  await sap.sendVKey(0);
  const title = String(await sap.peekProp('wnd[0]', 'text'));
  await sap.close();
  return title;
}
When('I log on through the stand-in bridge with round-trip wait {int} ms', async ({ lab }, ms: number) => {
  set(lab, 'bridgeTitle', await bridgeLogonTitle(ms));
});
Then('the bridge title is not SAP Easy Access', ({ lab }) => {
  expect(get<string>(lab, 'bridgeTitle')).not.toBe('SAP Easy Access');
});

// ---------- reuse-test / reuse-worker: nested runs ----------

When('I run the nested per-test reuse spec pair', async ({ lab }) => {
  const spec = `
${NESTED_COUNTING_PREAMBLE}
const perTest = { opened: 0 };
const fresh = countingTest(perTest);
fresh.use({ sapGuiReuse: 'test', sapGuiMode: 'attach' });
fresh.describe("sapGuiReuse: 'test' gives every test its own connection, starting at the logon screen", () => {
  fresh.describe.configure({ mode: 'serial' });
  fresh('first', async ({ sap }) => {
    expect(await sap.exists('wnd[0]/usr/pwdRSYST-BCODE')).toBe(true);
    await ensureLoggedIn(sap, creds);
  });
  fresh('second', async ({ sap }) => {
    expect(perTest.opened).toBe(2);
    expect(await sap.exists('wnd[0]/usr/pwdRSYST-BCODE')).toBe(true);
  });
});
`;
  set(lab, 'nested', runNested({ 'reuse-test.spec.js': spec }));
});
When('I run the nested per-worker reuse spec triple', async ({ lab }) => {
  const spec = `
${NESTED_COUNTING_PREAMBLE}
const reused = { opened: 0 };
const worker = countingTest(reused);
worker.use({ sapGuiMode: 'attach' });
worker.describe('worker reuse (the default): one SAP connection per worker', () => {
  worker.describe.configure({ mode: 'serial' });
  worker('test 1 opens the connection, logs on and leaves SAP in a transaction', async ({ sap }) => {
    await ensureLoggedIn(sap, creds);
    await sap.startTransaction('VA01');
    expect(sap.steps.length).toBeGreaterThan(0);
    await sap.evidence('left a mess behind');
  });
  worker('test 2 reuses it: no new connection, already logged on, back at the start screen, clean diagnostics', async ({ sap }) => {
    expect(reused.opened).toBe(1);
    expect(await sap.getText('wnd[0]')).toBe('SAP Easy Access');
    expect(await sap.exists('wnd[0]/usr/pwdRSYST-BCODE')).toBe(false);
    expect(sap.evidenceItems).toHaveLength(0);
    expect(sap.steps.filter((s) => s.label.startsWith('home')).length).toBeLessThanOrEqual(sap.steps.length);
  });
  worker('pop-up handlers from an earlier test do not leak into this one', async ({ sap }) => {
    let ran = false;
    sap.onPopup('x', { title: /./ }, async () => void (ran = true));
    sap.resetDiagnostics();
    expect(await sap.dismissPopups()).toBe(0);
    expect(ran).toBe(false);
  });
});
`;
  set(lab, 'nested', runNested({ 'reuse-worker.spec.js': spec }));
});

// ---------- logon.spec.ts: multiple-logon pop-up and dumpScreen ----------

const GOOD = { client: '100', user: 'TESTUSER', password: 'correct-horse', language: 'EN' };
const LG_FAST = { timeoutMs: 3_000, pollMs: 10 };

When('I log on to a sample system that shows the multiple-logon pop-up', async ({ lab }) => {
  const fake = createSampleSapSystem({ transitionDelayMs: 30, multipleLogon: true });
  const sap = await SapGuiSession.attach(fake, LG_FAST);
  await logon(sap, GOOD);
  set(lab, 'fake', fake);
});
Then('the multiple-logon pop-up was answered by selecting the second option and pressing Continue', ({ lab }) => {
  const fake = get<ReturnType<typeof createSampleSapSystem>>(lab, 'fake');
  expect(fake.currentScreen).toBe('easyAccess');
  const calls = fake.calls.filter((c) => c.id.startsWith('wnd[1]')).map((c) => `${c.name}:${c.id}`);
  expect(calls).toEqual(['select:wnd[1]/usr/radMULTI_LOGON_OPT2', 'press:wnd[1]/tbar[0]/btn[0]']);
});
When('I try to log on with multiple-logon handling set to fail', async ({ lab }) => {
  const sap = await SapGuiSession.attach(createSampleSapSystem({ transitionDelayMs: 30, multipleLogon: true }), LG_FAST);
  set(lab, 'error', await errOf(() => logon(sap, { ...GOOD, onMultipleLogon: 'fail' })));
});
When('I log on to a sample system with no multiple-logon pop-up', async ({ lab }) => {
  const fake = createSampleSapSystem({ transitionDelayMs: 30 });
  await logon(await SapGuiSession.attach(fake, LG_FAST), GOOD);
  set(lab, 'anyPopupCalls', fake.calls.some((c) => c.id.startsWith('wnd[1]')));
});
When('I dump the logon screen', async ({ lab }) => {
  const sap = await SapGuiSession.attach(createSampleSapSystem({ transitionDelayMs: 30 }), LG_FAST);
  const nodes = await dumpScreen(sap);
  set(lab, 'dumpIds', nodes.map((n) => n.id));
  set(lab, 'dumpPasswordType', nodes.find((n) => n.id === 'wnd[0]/usr/pwdRSYST-BCODE')?.type);
  set(lab, 'dumpText', formatScreenDump(nodes));
});
When('I log on and dump the Easy Access screen', async ({ lab }) => {
  const sap = await SapGuiSession.attach(createSampleSapSystem({ transitionDelayMs: 30 }), LG_FAST);
  await logon(sap, GOOD);
  set(lab, 'dumpIds', (await dumpScreen(sap)).map((n) => n.id));
});
When('I dump the logon screen with a node budget', async ({ lab }) => {
  const sap = await SapGuiSession.attach(createSampleSapSystem({ transitionDelayMs: 30 }), LG_FAST);
  set(lab, 'dumpCount', (await dumpScreen(sap, 'wnd[0]', 6, 2)).length);
});
Then('the screen dump ids contain {string}', ({ lab }, id: string) => {
  expect(get<string[]>(lab, 'dumpIds')).toContain(id);
});
Then('the screen dump ids do not contain {string}', ({ lab }, id: string) => {
  expect(get<string[]>(lab, 'dumpIds')).not.toContain(id);
});

// ---------- loggedInSap.spec.ts ----------

When('I use the loggedInSap fixture', async ({ lab, loggedInSap, sap }) => {
  set(lab, 'sameSession', loggedInSap === sap);
  set(lab, 'windowText', await loggedInSap.getText('wnd[0]'));
});
When('I attach a fresh session to a new sample system without logging on', async ({ lab }) => {
  const sap = await SapGuiSession.attach(createSampleSapSystem({ transitionDelayMs: 10 }), LG_FAST);
  set(lab, 'pwdExists', await sap.exists('wnd[0]/usr/pwdRSYST-BCODE'));
  set(lab, 'okcdExists', await sap.exists('wnd[0]/tbar[0]/okcd'));
});
When('I use the loggedInSap fixture and open VA01', async ({ lab, loggedInSap }) => {
  await loggedInSap.startTransaction('VA01');
  set(lab, 'windowText', await loggedInSap.getText('wnd[0]'));
});
Then('the sapgui support test is the package sapGuiTest', () => {
  expect(supportTest).toBe(sapGuiTest);
});
When('I attach to a sample system where someone already logged on and make sure I am logged on', async ({ lab }) => {
  const fake = createSampleSapSystem({ transitionDelayMs: 10 });
  await logon(await SapGuiSession.attach(fake, LG_FAST), { client: '100', user: 'TESTUSER', password: 'correct-horse' });
  fake.calls.length = 0;
  const sap = await SapGuiSession.attach(fake, LG_FAST);
  await ensureLoggedIn(sap, { client: '100', user: 'WHATEVER', password: 'whatever' });
  set(lab, 'windowText', await sap.getText('wnd[0]'));
  set(lab, 'callsAfter', fake.calls.length);
});

// ---------- logonGuard.spec.ts ----------

const WRONG = { ...GOOD, password: 'Wr0ng-pa55#word' };
const WRONG_STATUS = /Name or password is incorrect \(repeat logon\)/;

interface GuardWorld {
  dir: string;
  savedEnv: Record<string, string | undefined>;
}
function guardSetup(lab: Lab): GuardWorld {
  const dir = tmpDir('sap-logon-guard-');
  const savedEnv: Record<string, string | undefined> = {};
  for (const key of ['SAP_GUI_LOGON_MARKER_DIR', 'SAP_LOGON_FAILURE_COOLDOWN_MIN', 'ENV']) {
    savedEnv[key] = process.env[key];
  }
  process.env.SAP_GUI_LOGON_MARKER_DIR = dir;
  delete process.env.SAP_LOGON_FAILURE_COOLDOWN_MIN;
  const world = { dir, savedEnv };
  set(lab, 'guard', world);
  return world;
}
function guardTeardown(lab: Lab): void {
  const world = get<GuardWorld>(lab, 'guard');
  if (!world) return;
  fs.rmSync(world.dir, { recursive: true, force: true });
  for (const [key, value] of Object.entries(world.savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
async function guardFresh(options: Parameters<typeof createSampleSapSystem>[0] = {}): Promise<{ fake: ReturnType<typeof createSampleSapSystem>; sap: SapGuiSession }> {
  const fake = createSampleSapSystem({ transitionDelayMs: 20, ...options });
  return { fake, sap: await SapGuiSession.attach(fake, LG_FAST) };
}
/** Runs a guard scenario body with the old spec's beforeEach/afterEach env handling, storing its error. */
async function guardRun(lab: Lab, body: (dir: string) => Promise<void>): Promise<void> {
  const { dir } = guardSetup(lab);
  try {
    const error = await errOf(() => body(dir));
    if (error) set(lab, 'error', error);
  } finally {
    guardTeardown(lab);
  }
}

When('I attempt a wrong logon in the qa environment for the guard message checks', async ({ lab }) => {
  await guardRun(lab, async () => {
    process.env.ENV = 'qa';
    const { sap } = await guardFresh();
    const error = await errOf(() => logon(sap, { ...WRONG, markerDir: get<GuardWorld>(lab, 'guard').dir }));
    set(lab, 'guardMessage', error?.message ?? '');
    throw error ?? new Error('logon unexpectedly succeeded');
  });
});
When('I attempt wrong logons with the guard armed and with the cooldown off', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    const armed = await errOf(async () => logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }));
    set(lab, 'armedMessage', armed?.message ?? '');
    const off = await errOf(async () => logon((await guardFresh()).sap, { ...WRONG, markerDir: dir, cooldownMinutes: 0 }));
    set(lab, 'offMessage', off?.message ?? '');
  });
});
When('I attempt a wrong logon on a system that locks after one failure', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    const { sap, fake } = await guardFresh({ lockAfterFailures: 1 });
    const error = await errOf(async () => logon(sap, { ...WRONG, markerDir: dir }));
    set(lab, 'guardMessage', error?.message ?? '');
    set(lab, 'sampleLocked', fake.sample.locked);
    set(lab, 'markerStatus', readLogonFailure(dir)?.status ?? '');
  });
});
Then('the lock-risk check classifies the sample statuses as in the original spec', () => {
  for (const status of ['Name or password is incorrect (repeat logon)', 'User TEST is locked', 'Name oder Kennwort ist nicht korrekt (Anmeldung wiederholen)', 'Benutzer ist gesperrt', 'Password logon no longer possible - too many failed attempts - user locked'])
    expect(isLockRisk(status), status).toBe(true);
  for (const status of ['', 'Client 999 is not available in this system', 'Standard Order 4711 has been saved'])
    expect(isLockRisk(status), status).toBe(false);
});
When('I attempt a wrong logon and read the marker file the guard wrote', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    const before = Date.now();
    await logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }).catch(() => undefined);
    const file = logonMarkerPath(dir);
    const text = fs.readFileSync(file, 'utf8');
    const marker = JSON.parse(text) as Record<string, string>;
    set(lab, 'markerClient', marker.client);
    set(lab, 'markerUser', marker.user);
    set(lab, 'markerStatus', marker.status ?? '');
    set(lab, 'markerAtOk', Date.parse(marker.at ?? '') >= before - 1_000);
    set(lab, 'markerSalt', marker.salt ?? '');
    set(lab, 'markerFingerprint', marker.passwordFingerprint ?? '');
    set(lab, 'markerText', text);
    const first = marker;
    writeLogonFailure({ client: '100', user: 'TESTUSER', password: 'Wr0ng-pa55#word', status: 'x' }, dir);
    const second = readLogonFailure(dir);
    set(lab, 'secondSaltDiffers', second?.salt !== first.salt);
    set(lab, 'secondFingerprintDiffers', second?.passwordFingerprint !== first.passwordFingerprint);
  });
});
Then('the default logon marker path is the .sap-state folder and is gitignored', () => {
  const savedDir = process.env.SAP_GUI_LOGON_MARKER_DIR;
  delete process.env.SAP_GUI_LOGON_MARKER_DIR;
  try {
    const file = logonMarkerPath();
    expect(path.relative(process.cwd(), file)).toBe(path.join('.sap-state', 'logon-failed.json'));
    expect(file).not.toContain('test-results');
    expect(fs.readFileSync(path.join(process.cwd(), '.gitignore'), 'utf8')).toMatch(/^\.sap-state\/$/m);
  } finally {
    if (savedDir !== undefined) process.env.SAP_GUI_LOGON_MARKER_DIR = savedDir;
  }
});
When('I fail logon on the multiple-logon pop-up with a good password', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    const { sap } = await guardFresh({ multipleLogon: true });
    set(lab, 'error', await errOf(() => logon(sap, { ...GOOD, markerDir: dir, onMultipleLogon: 'fail' })));
    set(lab, 'markerExists', fs.existsSync(logonMarkerPath(dir)));
  });
});
When('I damage the marker file and log on with good credentials', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    fs.writeFileSync(logonMarkerPath(dir), '{ not json');
    const { sap } = await guardFresh();
    await logon(sap, { ...GOOD, markerDir: dir });
    set(lab, 'windowText', await sap.getText('wnd[0]'));
  });
});
When('I attempt the same wrong logon twice on fresh sessions of a locking system', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    const first = await guardFresh({ lockAfterFailures: 3 });
    const firstError = await errOf(() => logon(first.sap, { ...WRONG, markerDir: dir }));
    set(lab, 'firstFailedLogons', first.fake.sample.failedLogons);
    set(lab, 'firstMessage', firstError?.message ?? '');
    const second = await guardFresh({ lockAfterFailures: 3 });
    const error = await errOf(() => logon(second.sap, { ...WRONG, markerDir: dir }));
    set(lab, 'error', error);
    set(lab, 'isCooldownError', error instanceof SapLogonCooldownError);
    set(lab, 'secondTouched', second.fake.calls.length);
    set(lab, 'secondFailedLogons', second.fake.sample.failedLogons);
    set(lab, 'secondOnLogonScreen', await second.sap.exists('wnd[0]/usr/pwdRSYST-BCODE'));
  });
});
When('I attempt a wrong logon and then repeat it to read the cooldown message', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    await logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }).catch(() => undefined);
    const error = await errOf(async () => logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }));
    set(lab, 'error', error);
    set(lab, 'guardMessage', error?.message ?? '');
    set(lab, 'markerAt', error instanceof SapLogonCooldownError ? error.marker.at : '');
    set(lab, 'markerPathText', logonMarkerPath(dir));
  });
});
Then('the cooldown message names the marker time and the delete-the-marker way on', ({ lab }) => {
  const message = get<string>(lab, 'guardMessage');
  expect(message).toContain(get<string>(lab, 'markerAt'));
  expect(message).toContain(`delete ${get<string>(lab, 'markerPathText')}`);
});
When('I fail ensureLoggedIn and then try ensureLoggedIn on a fresh session', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    await ensureLoggedIn((await guardFresh()).sap, { ...WRONG, markerDir: dir }).catch(() => undefined);
    const second = await guardFresh();
    const error = await errOf(async () => ensureLoggedIn(second.sap, { ...WRONG, markerDir: dir }));
    set(lab, 'error', error);
    set(lab, 'isCooldownError', error instanceof SapLogonCooldownError);
    set(lab, 'secondTouched', second.fake.calls.length);
  });
});
When('I retry a wrong logon in the same session that showed the error', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    const { sap, fake } = await guardFresh({ lockAfterFailures: 3 });
    const firstError = await errOf(async () => logon(sap, { ...WRONG, markerDir: dir }));
    set(lab, 'firstMessage', firstError?.message ?? '');
    const calls = fake.calls.length;
    const error = await errOf(async () => logon(sap, { ...WRONG, markerDir: dir }));
    set(lab, 'error', error);
    set(lab, 'isCooldownError', error instanceof SapLogonCooldownError);
    set(lab, 'callsUnchanged', fake.calls.length === calls);
    set(lab, 'failedLogons', fake.sample.failedLogons);
  });
});
When('I fail a wrong logon and then log on with the right password', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    await logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }).catch(() => undefined);
    set(lab, 'markerExistsAfterFail', fs.existsSync(logonMarkerPath(dir)));
    const { sap } = await guardFresh();
    await logon(sap, { ...GOOD, markerDir: dir });
    set(lab, 'windowText', await sap.getText('wnd[0]'));
    set(lab, 'markerExists', fs.existsSync(logonMarkerPath(dir)));
  });
});
When('I fail a wrong logon and then try a different user and a different client', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    await logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }).catch(() => undefined);
    const outcomes: Array<{ cooldown: boolean; message: string; touched: number }> = [];
    for (const other of [{ ...WRONG, user: 'OTHERUSER' }, { ...WRONG, client: '200' }]) {
      const attempt = await guardFresh();
      const error = await errOf(() => logon(attempt.sap, { ...other, markerDir: dir }));
      outcomes.push({ cooldown: error instanceof SapLogonCooldownError, message: error?.message ?? '', touched: attempt.fake.calls.length });
    }
    set(lab, 'otherOutcomes', outcomes);
    set(lab, 'finalMarkerClient', readLogonFailure(dir)?.client);
  });
});
Then('both different-identity attempts really tried and were not cooldown refusals', ({ lab }) => {
  for (const outcome of get<Array<{ cooldown: boolean; message: string; touched: number }>>(lab, 'otherOutcomes')) {
    expect(outcome.cooldown).toBe(false);
    expect(outcome.message).toMatch(WRONG_STATUS);
    expect(outcome.touched).toBeGreaterThan(0);
  }
});
When('I fail a wrong logon and retry with the user name in lower case', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    await logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }).catch(() => undefined);
    const error = await errOf(async () => logon((await guardFresh()).sap, { ...WRONG, markerDir: dir, user: 'testuser' }));
    set(lab, 'isCooldownError', error instanceof SapLogonCooldownError);
  });
});
When('I write an old logon failure marker and probe the cooldown directly', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    const credentials = { client: '100', user: 'TESTUSER', password: WRONG.password };
    writeLogonFailure({ ...credentials, status: 'Name or password is incorrect' }, dir, Date.now() - 20 * 60_000);
    set(lab, 'cooldown15', activeLogonCooldown(credentials, 15, dir) === undefined ? 'none' : 'active');
    const remaining = activeLogonCooldown(credentials, 30, dir)?.remainingMs ?? 0;
    set(lab, 'remainingOver9Min', remaining > 9 * 60_000);
    const tried = await errOf(async () => logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }));
    set(lab, 'triedMessage', tried?.message ?? '');
    set(lab, 'triedWasCooldown', tried instanceof SapLogonCooldownError);
    await logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }).catch(() => undefined);
    fs.rmSync(logonMarkerPath(dir));
    const afterDelete = await errOf(async () => logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }));
    set(lab, 'afterDeleteMessage', afterDelete?.message ?? '');
  });
});
When('I exercise the cooldown-minutes environment setting', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    process.env.SAP_LOGON_FAILURE_COOLDOWN_MIN = '0';
    const first = await guardFresh({ lockAfterFailures: 5 });
    const e1 = await errOf(() => logon(first.sap, { ...WRONG, markerDir: dir }));
    set(lab, 'offMessage', e1?.message ?? '');
    set(lab, 'markerExists', fs.existsSync(logonMarkerPath(dir)));
    const second = await guardFresh({ lockAfterFailures: 5 });
    const e2 = await errOf(() => logon(second.sap, { ...WRONG, markerDir: dir }));
    set(lab, 'secondMessage', e2?.message ?? '');
    set(lab, 'secondTouchedBool', second.fake.calls.length > 0);
    process.env.SAP_LOGON_FAILURE_COOLDOWN_MIN = '1';
    writeLogonFailure({ client: '100', user: 'TESTUSER', password: WRONG.password, status: 'x' }, dir, Date.now() - 90_000);
    const e3 = await errOf(async () => logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }));
    set(lab, 'expiredMessage', e3?.message ?? '');
    process.env.SAP_LOGON_FAILURE_COOLDOWN_MIN = 'soon';
    const e4 = await errOf(async () => logon((await guardFresh()).sap, { ...WRONG, markerDir: dir }));
    set(lab, 'invalidMessage', e4?.message ?? '');
  });
});
When('I run five wrong logons without protection and five with it', async ({ lab }) => {
  await guardRun(lab, async (dir) => {
    const attempts = async (cooldownMinutes: number): Promise<{ locked: boolean; failedLogons: number }> => {
      const fake = createSampleSapSystem({ transitionDelayMs: 10, lockAfterFailures: 3 });
      for (let run = 0; run < 5; run++) {
        const sap = await SapGuiSession.attach(fake, LG_FAST);
        await logon(sap, { ...WRONG, markerDir: dir, cooldownMinutes }).catch(() => undefined);
      }
      return fake.sample;
    };
    const unprotected = await attempts(0);
    set(lab, 'unprotectedLocked', unprotected.locked);
    fs.rmSync(logonMarkerPath(dir), { force: true });
    const protectedRun = await attempts(15);
    set(lab, 'protectedLocked', protectedRun.locked);
    set(lab, 'protectedFailedLogons', protectedRun.failedLogons);
  });
});

// ---------- data.spec.ts ----------

const DATA_CLI = path.resolve(__dirname, '..', '..', 'dist', 'cli', 'data.js');
const INSIGHTS_CLI = path.resolve(__dirname, '..', '..', 'dist', 'cli', 'insights.js');

async function savedOrderSap(): Promise<SapGuiSession> {
  const fake = createSampleSapSystem({ transitionDelayMs: 10 });
  const sap = await SapGuiSession.attach(fake, FAST);
  await sap.setText('wnd[0]/usr/txtRSYST-MANDT', '100');
  await sap.setText('wnd[0]/usr/txtRSYST-BNAME', 'TESTUSER');
  await sap.setText('wnd[0]/usr/pwdRSYST-BCODE', 'correct-horse');
  await sap.sendVKey(0);
  await sap.startTransaction('VA01');
  await sap.setText('wnd[0]/usr/ctxtVBAK-AUART', 'OR');
  await sap.sendVKey(0);
  await sap.getByTooltip('Save').click();
  return sap;
}
async function dataRegistry(lab: Lab): Promise<SapDataRegistry> {
  const sap = await savedOrderSap();
  set(lab, 'sap', sap);
  return new SapDataRegistry(sap, 'create order');
}

When('I capture the created order from the status bar with a capture group', async ({ lab }) => {
  const registry = await dataRegistry(lab);
  set(lab, 'capturedId', await registry.captureFromStatusBar('SalesOrder', /Order (\d+) has been saved/));
  set(lab, 'registryItems', registry.items);
});
Then('the registry item is the captured order on the sample system', ({ lab }) => {
  expect(get<unknown>(lab, 'registryItems')).toMatchObject([
    { type: 'SalesOrder', id: '4711', test: 'create order', status: 'created', system: 'FAKE', client: '100', user: 'TESTUSER' },
  ]);
});
When('I capture the created order from the status bar with a group-less pattern', async ({ lab }) => {
  const sap = await savedOrderSap();
  set(lab, 'capturedId', await new SapDataRegistry(sap, 't').captureFromStatusBar('Order', /\d{4}/));
});
When('I try to capture an order from an empty status bar', async ({ lab }) => {
  const fake = createSampleSapSystem({ transitionDelayMs: 0 });
  const sap = await SapGuiSession.attach(fake, FAST);
  const registry = new SapDataRegistry(sap, 't');
  set(lab, 'error', await errOf(() => registry.captureFromStatusBar('SalesOrder', /Order (\d+)/)));
  set(lab, 'registryCount', registry.items.length);
});
When('I record three objects whose middle cleanup fails and run cleanup', async ({ lab }) => {
  const sap = await savedOrderSap();
  const registry = new SapDataRegistry(sap, 't');
  const ran: string[] = [];
  registry.record('Customer', 'C1', { cleanup: async () => void ran.push('C1') });
  registry.record('Order', 'O1', {
    cleanup: async () => {
      ran.push('O1');
      throw new Error('document is locked by another user');
    },
  });
  registry.record('Delivery', 'D1', { cleanup: async () => void ran.push('D1') });
  const result = await registry.cleanup();
  set(lab, 'cleanupRan', ran);
  set(lab, 'cleanupSummary', result.map((r) => `${r.id}:${r.status}`));
  set(lab, 'o1Note', result.find((r) => r.id === 'O1')?.note ?? '');
});
When('I record an object with no cleanup and run cleanup', async ({ lab }) => {
  const sap = await savedOrderSap();
  const registry = new SapDataRegistry(sap, 't');
  registry.record('Customer', 'C9');
  const [only] = await registry.cleanup();
  set(lab, 'onlyStatus', only?.status);
  set(lab, 'onlyNote', only?.note ?? '');
});
When('I record a kept object with a cleanup and run cleanup', async ({ lab }) => {
  const sap = await savedOrderSap();
  const registry = new SapDataRegistry(sap, 't');
  set(lab, 'keptTouched', false);
  registry.record('Material', 'M1', { keep: true, cleanup: async () => void set(lab, 'keptTouched', true) });
  const result = await registry.cleanup();
  set(lab, 'keptStatus', result[0]?.status);
  set(lab, 'keptOrphans', orphans(result).length);
});
When('I record an object whose cleanup reads the live screen title', async ({ lab }) => {
  const sap = await savedOrderSap();
  const registry = new SapDataRegistry(sap, 't');
  let sawTitle = '';
  registry.record('Order', '4711', { cleanup: async (s) => void (sawTitle = await s.getText('wnd[0]')) });
  await registry.cleanup();
  set(lab, 'cleanupSawTitle', sawTitle);
});
When('I run a slow cleanup and a fast cleanup with a 60 ms cleanup timeout', async ({ lab }) => {
  const sap = await savedOrderSap();
  const registry = new SapDataRegistry(sap, 't', { cleanupTimeoutMs: 60, cleanupGraceMs: 2_000 });
  const timeline: string[] = [];
  let slowSignalAborted = false;
  registry.record('Fast', 'F1', { cleanup: async () => void timeline.push('fast:start', 'fast:end') });
  registry.record('Slow', 'S1', {
    cleanup: async (_sap, { signal }) => {
      timeline.push('slow:start');
      await sleep(250);
      slowSignalAborted = signal.aborted;
      timeline.push('slow:end');
    },
  });
  const result = await registry.cleanup();
  set(lab, 'cleanupTimeline', timeline);
  set(lab, 'slowSignalAborted', slowSignalAborted);
  set(lab, 'cleanupSummary', result.map((o) => `${o.id}:${o.status}`));
  set(lab, 's1Note', result.find((o) => o.id === 'S1')?.note ?? '');
});
When('I run a stuck cleanup and a fast cleanup with a short grace period', async ({ lab }) => {
  const sap = await savedOrderSap();
  const registry = new SapDataRegistry(sap, 't', { cleanupTimeoutMs: 40, cleanupGraceMs: 80 });
  set(lab, 'fastRan', false);
  registry.record('Fast', 'F1', { cleanup: async () => void set(lab, 'fastRan', true) });
  registry.record('Stuck', 'S1', { cleanup: () => new Promise<void>(() => undefined) });
  const result = await registry.cleanup();
  const fast = result.find((o) => o.id === 'F1');
  set(lab, 'fastStatus', fast?.status);
  set(lab, 'fastNote', fast?.note ?? '');
  set(lab, 's1Note', result.find((o) => o.id === 'S1')?.note ?? '');
});
When('I run a throwing cleanup and a succeeding cleanup', async ({ lab }) => {
  const sap = await savedOrderSap();
  const registry = new SapDataRegistry(sap, 't');
  registry.record('A', 'A1', { cleanup: async () => undefined });
  registry.record('B', 'B1', { cleanup: async () => Promise.reject(new Error('boom')) });
  set(lab, 'cleanupSummary', (await registry.cleanup()).map((o) => `${o.id}:${o.status}`));
});
When('I make unique values with two worker indexes and fixed random sources', async ({ lab }) => {
  const sap = await savedOrderSap();
  const registry = new SapDataRegistry(sap, 't');
  const saved = { worker: process.env.TEST_WORKER_INDEX, random: Math.random };
  try {
    process.env.TEST_WORKER_INDEX = '7';
    Math.random = () => 0;
    const a = registry.unique('X', 12);
    process.env.TEST_WORKER_INDEX = '9';
    Math.random = () => 0.5;
    const b = registry.unique('X', 12);
    set(lab, 'uniqueAWorkerChar', a[8]);
    set(lab, 'uniqueBWorkerChar', b[8]);
    set(lab, 'uniqueATail', a.slice(-3));
    set(lab, 'uniqueBTailDiffers', b.slice(-3) !== '000');
  } finally {
    if (saved.worker === undefined) delete process.env.TEST_WORKER_INDEX;
    else process.env.TEST_WORKER_INDEX = saved.worker;
    Math.random = saved.random;
  }
});
When('I make 200 unique customer values and a short unique value', async ({ lab }) => {
  const sap = await savedOrderSap();
  const registry = new SapDataRegistry(sap, 't');
  const values = Array.from({ length: 200 }, () => registry.unique('CUST', 12));
  set(lab, 'uniqueCount', new Set(values).size);
  set(lab, 'uniqueShapeOk', values.every((v) => v.startsWith('CUST') && v.length <= 12));
  set(lab, 'shortUniqueLength', registry.unique('A', 6).length);
});
When('I ask for a unique value with too little room', async ({ lab }) => {
  const sap = await savedOrderSap();
  set(lab, 'error', await errOf(async () => void new SapDataRegistry(sap, 't').unique('CUSTOMER', 10)));
});
const runDataCli = (...args: string[]): { status: number | null; stdout: string; stderr: string } => {
  const r = spawnSync('node', [DATA_CLI, ...args], { encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};
const dataEntry = (status: string, id: string): string => JSON.stringify({ type: 'SalesOrder', id, test: 't', at: 'now', status });
When('I run the data CLI list gate on a folder with a failed cleanup and on a clean folder', async ({ lab }) => {
  const bad = tmpDir('sapdata-');
  fs.writeFileSync(path.join(bad, 'created-1.jsonl'), `${dataEntry('cleaned', '1')}\n${dataEntry('cleanup-failed', '2')}\n`);
  const failing = runDataCli('list', '--dir', bad, '--fail-on-orphans');
  set(lab, 'gateFailStatus', failing.status);
  set(lab, 'gateFailStderr', failing.stderr);
  set(lab, 'plainListStatus', runDataCli('list', '--dir', bad).status);
  const good = tmpDir('sapdata-');
  fs.writeFileSync(path.join(good, 'created-1.jsonl'), `${dataEntry('cleaned', '1')}\n`);
  set(lab, 'gatePassStatus', runDataCli('list', '--dir', good, '--fail-on-orphans').status);
});
When('I run the data CLI orphans command on a missing folder with and without require-data', async ({ lab }) => {
  const missing = path.join(tmpDir('sapdata-'), 'nothing-here');
  set(lab, 'legacyStatus', runDataCli('orphans', '--dir', missing).status);
  const required = runDataCli('orphans', '--dir', missing, '--require-data');
  set(lab, 'requiredStatus', required.status);
  set(lab, 'requiredStderr', required.stderr);
});
When('I run the data CLI orphans command on a damaged list', async ({ lab }) => {
  const dir = tmpDir('sapdata-');
  fs.writeFileSync(path.join(dir, 'created-1.jsonl'), `${dataEntry('cleanup-failed', '1')}\n{"type":"SalesOrd\n`);
  const result = runDataCli('orphans', '--dir', dir);
  set(lab, 'damagedStatus', result.status);
  set(lab, 'damagedStderr', result.stderr);
});
const dataSample = (status: CreatedObject['status'], id: string): CreatedObject => ({ type: 'SalesOrder', id, test: 't', at: 'now', status, system: 'QA1', client: '100', user: 'U' });
When('I append created objects from two writers and read the audit list back', async ({ lab }) => {
  const dir = tmpDir('sapdata-');
  appendCreated([dataSample('cleaned', '1'), dataSample('cleanup-failed', '2')], dir);
  appendCreated([dataSample('kept', '3')], dir);
  const all = loadCreated(dir);
  set(lab, 'auditIds', all.map((o) => o.id));
  set(lab, 'auditOrphans', orphans(all).map((o) => o.id));
  set(lab, 'auditText', formatCreated(all));
});
When('I run the data CLI orphans and list commands on failed and clean folders', async ({ lab }) => {
  const dirBad = tmpDir('sapdata-');
  appendCreated([dataSample('cleanup-failed', '4711')], dirBad);
  const bad = runDataCli('orphans', '--dir', dirBad);
  set(lab, 'orphansBadStatus', bad.status);
  set(lab, 'orphansBadStdout', bad.stdout);
  const dirGood = tmpDir('sapdata-');
  appendCreated([dataSample('cleaned', '1')], dirGood);
  set(lab, 'orphansGoodStatus', runDataCli('orphans', '--dir', dirGood).status);
  set(lab, 'listJsonLength', (JSON.parse(runDataCli('list', '--dir', dirGood, '--json').stdout) as unknown[]).length);
});

// ---------- data-failure.spec.ts: surfacing failures (direct) ----------

const failureItem = (status: CreatedObject['status'], id: string, note?: string): CreatedObject => ({ type: 'SalesOrder', id, test: 't', at: 'now', status, ...(note ? { note } : {}) });
When('I surface a failed cleanup in fail mode', async ({ lab }) => {
  const testInfo = { annotations: [] as Array<{ type: string; description?: string }> };
  set(lab, 'error', await errOf(async () => void surfaceCleanupFailures([failureItem('cleaned', '1'), failureItem('cleanup-failed', '4711', 'locked by another user')], testInfo, 'fail')));
  set(lab, 'annotations', testInfo.annotations);
});
Then('the cleanup annotation names the locked order', ({ lab }) => {
  expect(get<unknown>(lab, 'annotations')).toEqual([{ type: 'sap-cleanup-failed', description: 'SalesOrder 4711: locked by another user' }]);
});
When('I surface a failed cleanup in warn mode', async ({ lab }) => {
  const testInfo = { annotations: [] as Array<{ type: string; description?: string }> };
  surfaceCleanupFailures([failureItem('cleanup-failed', '4712', 'boom')], testInfo, 'warn');
  set(lab, 'annotations', testInfo.annotations);
});
When('I surface only cleaned kept and created objects in fail mode', async ({ lab }) => {
  const testInfo = { annotations: [] as Array<{ type: string; description?: string }> };
  set(lab, 'error', await errOf(async () => void surfaceCleanupFailures([failureItem('cleaned', '1'), failureItem('kept', '2'), failureItem('created', '3')], testInfo, 'fail')));
  set(lab, 'annotations', testInfo.annotations);
});
When('I start from home with a session whose home fails, in {string} mode', async ({ lab }, mode: string) => {
  const { sap } = await demoSession();
  sap.home = async () => Promise.reject(new Error('wnd[1] is still open'));
  set(lab, 'dropped', false);
  set(lab, 'error', await errOf(() => startFromHome(sap, mode as 'fail' | 'warn', async () => void set(lab, 'dropped', true))));
});

// ---------- data lifecycle: nested fixture runs ----------

When('I run the nested cleanup-off fixture spec pair', async ({ lab }) => {
  const dir = tmpDir('sapdata-off-');
  set(lab, 'lifecycleDir', dir);
  const spec = `
${NESTED_COUNTING_PREAMBLE}
const { loadCreated } = require(__DIST__);
let cleanupRan = false;
const test = countingTest({ opened: 0 });
test.use({ sapGuiMode: 'attach' });
test.describe.configure({ mode: 'serial' });
test('with SAP_GUI_CLEANUP=off the test leaves its data for inspection', async ({ sap, sapData }) => {
  await ensureLoggedIn(sap, creds);
  sapData.record('SalesOrder', '4711', { cleanup: async () => void (cleanupRan = true) });
});
test('nothing was cleaned, but the audit list still names it as an orphan', async () => {
  expect(cleanupRan).toBe(false);
  expect(loadCreated(process.env.SAP_GUI_DATA_DIR)).toMatchObject([{ id: '4711', status: 'created' }]);
});
`;
  set(lab, 'nested', runNested({ 'data-cleanup-off.spec.js': spec }, { SAP_GUI_DATA_DIR: dir, SAP_GUI_CLEANUP: 'off' }));
});
Then('the lifecycle audit list still names order 4711 as created', ({ lab }) => {
  expect(loadCreated(get<string>(lab, 'lifecycleDir'))).toMatchObject([{ id: '4711', status: 'created' }]);
});
When('I run the nested data fixture spec triple', async ({ lab }) => {
  const dir = tmpDir('sapdata-fixture-');
  set(lab, 'lifecycleDir', dir);
  const spec = `
${NESTED_COUNTING_PREAMBLE}
const { loadCreated } = require(__DIST__);
const cleaned = [];
const test = countingTest({ opened: 0 });
test.use({ sapGuiMode: 'attach' });
test.describe.configure({ mode: 'serial' });
test('a passing test creates an order and registers its cleanup', async ({ sap, sapData }) => {
  await ensureLoggedIn(sap, creds);
  await sap.startTransaction('VA01');
  await sap.setText('wnd[0]/usr/ctxtVBAK-AUART', 'OR');
  await sap.sendVKey(0);
  await sap.getByTooltip('Save').click();
  const id = await sapData.captureFromStatusBar('SalesOrder', /Order (\\d+) has been saved/, {
    cleanup: async (s) => { cleaned.push(id + '@' + (await s.getText('wnd[0]'))); },
  });
});
test.fail('a FAILING test still gets its cleanup (expected to fail)', async ({ sap, sapData }) => {
  await ensureLoggedIn(sap, creds);
  sapData.record('Customer', 'C-FAILED-TEST', { cleanup: async () => void cleaned.push('C-FAILED-TEST') });
  expect(1).toBe(2);
});
test('both objects were cleaned, newest first-per-test, and the audit list says so', async () => {
  expect(cleaned).toEqual(['4711@SAP Easy Access', 'C-FAILED-TEST']);
  const audit = loadCreated(process.env.SAP_GUI_DATA_DIR);
  expect(audit.map((o) => o.id + ':' + o.status)).toEqual(['4711:cleaned', 'C-FAILED-TEST:cleaned']);
});
`;
  set(lab, 'nested', runNested({ 'data-fixture.spec.js': spec }, { SAP_GUI_DATA_DIR: dir }));
});
Then('the lifecycle audit list shows both objects cleaned', ({ lab }) => {
  expect(loadCreated(get<string>(lab, 'lifecycleDir')).map((o) => `${o.id}:${o.status}`)).toEqual(['4711:cleaned', 'C-FAILED-TEST:cleaned']);
});
When('I run the nested lenient cleanup fixture spec', async ({ lab }) => {
  const spec = `
${NESTED_COUNTING_PREAMBLE}
const lenient = countingTest({ opened: 0 });
lenient.use({ sapGuiMode: 'attach', sapCleanupFailure: 'warn' });
lenient('with sapCleanupFailure: "warn" a failing cleanup does not fail the test', async ({ sapData }) => {
  sapData.record('SalesOrder', '4712', { cleanup: async () => Promise.reject(new Error('locked by another user')) });
});
`;
  set(lab, 'nested', runNested({ 'data-failure-wiring.spec.js': spec }));
});

// ---------- insights.spec.ts ----------

const iStep = (tx: string, label: string, ms: number, extra: Partial<StepRecord> = {}): StepRecord => ({ tx, label, ms, ok: true, ...extra });
const iInsight = (name: string, steps: StepRecord[], status = 'passed'): TestInsight => ({ test: name, status, durationMs: 1000, system: 'QA1', client: '100', steps });
const iRunOf = (n: number, ms: number): TestInsight[] => Array.from({ length: n }, (_, i) => iInsight(`t${i}`, [iStep('VA01', 'press', ms)]));
const I_RECORDS: TestInsight[] = [
  iInsight('create order', [iStep('VA01', 'startTransaction', 800, { serverMs: 600 }), iStep('VA01', 'set', 20), iStep('VA01', 'press', 1200, { serverMs: 900 })]),
  iInsight('display order', [iStep('VA03', 'startTransaction', 500), iStep('VA01', 'press', 1000)]),
  iInsight('broken', [iStep('MM01', 'press', 5000, { ok: false })], 'failed'),
];

Then('the insights median and percentile samples match the original values', () => {
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 2, 3])).toBe(2.5);
  expect(median([])).toBe(0);
  expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90)).toBe(9);
  expect(percentile([5], 90)).toBe(5);
});
Then('the insights coverage lists MM01 VA01 and VA03 with the original tallies', () => {
  const cov = coverage(I_RECORDS);
  expect(cov.map((c) => c.transaction)).toEqual(['MM01', 'VA01', 'VA03']);
  expect(cov.find((c) => c.transaction === 'VA01')).toMatchObject({ tests: ['create order', 'display order'], steps: 4, failedSteps: 0, totalServerMs: 1500 });
  expect(cov.find((c) => c.transaction === 'MM01')).toMatchObject({ failedSteps: 1 });
});
Then('the insights timings are per transaction and step kind and exclude failed steps', () => {
  const stats = timings(I_RECORDS);
  expect(stats.find((s) => s.key === 'VA01|press')).toMatchObject({ count: 2, medianMs: 1100, maxMs: 1200, medianServerMs: 900 });
  expect(stats.some((s) => s.transaction === 'MM01')).toBe(false);
});
Then('house-keeping steps produce no insights timings', () => {
  expect(timings([iInsight('x', [iStep('VA01', 'home', 100), iStep('VA01', 'logoff', 100)])])).toEqual([]);
});
Then('the uncovered transactions are VA02 and FB60', () => {
  expect(uncovered(I_RECORDS, ['va01', 'VA02', ' MM01 ', 'FB60'])).toEqual(['VA02', 'FB60']);
});
const I_BASE = (): ReturnType<typeof makeBaseline> => makeBaseline(timings(iRunOf(5, 1000)));
Then('comparing 1600 ms runs against the 1000 ms baseline flags one regression', () => {
  const result = compare(I_BASE(), timings(iRunOf(5, 1600)));
  expect(result.regressions).toHaveLength(1);
  expect(result.regressions[0]).toMatchObject({ transaction: 'VA01', op: 'press', baselineMs: 1000, currentMs: 1600, deltaMs: 600, deltaPct: 60 });
});
Then('comparing the baseline run against itself reports nothing', () => {
  expect(compare(I_BASE(), timings(iRunOf(5, 1000)))).toMatchObject({ regressions: [], improvements: [], added: [], missing: [] });
});
Then('a 40 to 80 ms change is not an insights regression', () => {
  const small = makeBaseline(timings(iRunOf(5, 40)));
  expect(compare(small, timings(iRunOf(5, 80))).regressions).toEqual([]);
});
Then('a 10 s to 10.4 s change is not an insights regression', () => {
  const slow = makeBaseline(timings(iRunOf(5, 10_000)));
  expect(compare(slow, timings(iRunOf(5, 10_400))).regressions).toEqual([]);
});
Then('two samples against the baseline are skipped as noise', () => {
  const result = compare(I_BASE(), timings(iRunOf(2, 5000)));
  expect(result.regressions).toEqual([]);
  expect(result.skippedForSamples).toBe(1);
});
Then('adjustable thresholds flag the 1200 ms run that default thresholds pass', () => {
  expect(compare(I_BASE(), timings(iRunOf(5, 1200)), { thresholdPct: 10, minAbsoluteMs: 100 }).regressions).toHaveLength(1);
  expect(compare(I_BASE(), timings(iRunOf(5, 1200))).regressions).toHaveLength(0);
});
Then('the comparison reports improvements, added and missing step kinds', () => {
  const current = timings([...iRunOf(5, 400), ...Array.from({ length: 5 }, (_, i) => iInsight(`n${i}`, [iStep('VA02', 'press', 700)]))]);
  const result = compare(I_BASE(), current);
  expect(result.improvements.map((c) => c.key)).toEqual(['VA01|press']);
  expect(result.added).toEqual(['VA02|press']);
  const gone = compare(I_BASE(), timings(iRunOf(5, 1000).map((r) => ({ ...r, steps: [iStep('VA03', 'press', 1000)] }))));
  expect(gone.missing).toEqual(['VA01|press']);
});
Then('the insights Markdown report summarises coverage, uncovered transactions, slowest steps and regressions', () => {
  const records = iRunOf(5, 1600);
  const comparison = compare(makeBaseline(timings(iRunOf(5, 1000))), timings(records));
  const md = markdownReport(records, { expected: ['VA01', 'VA02'], comparison });
  expect(md).toContain('## Transactions covered');
  expect(md).toMatch(/\| VA01 \| 5 \| 5 \| 0 \|/);
  expect(md).toContain('**Not exercised (1 of 2):** VA02');
  expect(md).toContain('## Slowest steps');
  expect(md).toMatch(/\*\*1 regression\(s\):\*\*[\s\S]*\+600 ms \(\+60%\)/);
  expect(md).toContain('System: QA1/100');
});
Then('insight records written by two workers are read back together and a missing folder is empty', () => {
  const dir = tmpDir('sapinsights-');
  appendInsight(iInsight('a', [iStep('VA01', 'press', 1)]), dir);
  appendInsight(iInsight('b', [iStep('VA03', 'press', 1)]), dir);
  expect(loadInsights(dir).map((r) => r.test)).toEqual(['a', 'b']);
  expect(loadInsights(path.join(dir, 'missing'))).toEqual([]);
});
const runInsightsCli = (args: string[]): { status: number | null; stdout: string; stderr: string } => {
  const r = spawnSync('node', [INSIGHTS_CLI, ...args], { encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};
When('I run the insights CLI baseline and check on unchanged and slower folders', async ({ lab }) => {
  const good = tmpDir('sapinsights-');
  const slow = tmpDir('sapinsights-');
  const baselineFile = path.join(tmpDir('sapinsights-'), 'baseline.json');
  for (const r of iRunOf(5, 1000)) appendInsight(r, good);
  for (const r of iRunOf(5, 2000)) appendInsight(r, slow);
  set(lab, 'baselineStatus', runInsightsCli(['baseline', '--dir', good, '--out', baselineFile]).status);
  set(lab, 'checkGoodStatus', runInsightsCli(['check', '--dir', good, '--baseline', baselineFile]).status);
  const bad = runInsightsCli(['check', '--dir', slow, '--baseline', baselineFile]);
  set(lab, 'checkSlowStatus', bad.status);
  set(lab, 'checkSlowStdout', bad.stdout);
});
When('I run the insights CLI report with expected transactions', async ({ lab }) => {
  const dir = tmpDir('sapinsights-');
  for (const r of iRunOf(3, 500)) appendInsight(r, dir);
  const out = path.join(tmpDir('sapinsights-'), 'insights.md');
  set(lab, 'reportStatus', runInsightsCli(['report', '--dir', dir, '--out', out, '--expected', 'VA01,FB60']).status);
  set(lab, 'reportText', fs.readFileSync(out, 'utf8'));
});
When('I run the insights CLI with no data, no baseline and an unknown command', async ({ lab }) => {
  set(lab, 'noDataStderr', runInsightsCli(['report', '--dir', path.join(tmpDir('sapinsights-'), 'nothing')]).stderr);
  const dir = tmpDir('sapinsights-');
  for (const r of iRunOf(3, 500)) appendInsight(r, dir);
  set(lab, 'noBaselineStderr', runInsightsCli(['check', '--dir', dir, '--baseline', '/nonexistent/b.json']).stderr);
  set(lab, 'unknownStatus', runInsightsCli(['wat']).status);
});
When('I run the nested insights fixture spec pair', async ({ lab }) => {
  const dir = tmpDir('sapinsights-fixture-');
  set(lab, 'insightsDir', dir);
  const spec = `
${NESTED_COUNTING_PREAMBLE}
const { loadInsights } = require(__DIST__);
const test = countingTest({ opened: 0 });
test.use({ sapGuiMode: 'attach' });
test.describe.configure({ mode: 'serial' });
test('first test does something in VA01', async ({ sap }) => {
  await ensureLoggedIn(sap, creds);
  await sap.startTransaction('VA01');
  await sap.setText('wnd[0]/usr/ctxtVBAK-AUART', 'OR');
});
test('the finished test left a record of its transactions and timings', async () => {
  const records = loadInsights(process.env.SAP_GUI_INSIGHTS_DIR);
  expect(records).toHaveLength(1);
  expect(records[0].test).toContain('first test does something in VA01');
  expect(records[0].status).toBe('passed');
  expect(records[0].system).toBe('FAKE');
  const va01 = records[0].steps.filter((s) => s.tx === 'VA01');
  expect(va01.map((s) => s.label)).toContain('set text');
  expect(records[0].steps.some((s) => s.serverMs !== undefined)).toBe(true);
});
`;
  set(lab, 'nested', runNested({ 'insights-fixture.spec.js': spec }, { SAP_GUI_INSIGHTS_DIR: dir }));
});
Then('the insights fixture folder holds the one VA01 record', ({ lab }) => {
  const records = loadInsights(get<string>(lab, 'insightsDir'));
  expect(records).toHaveLength(1);
  expect(records[0]?.steps.filter((s) => s.tx === 'VA01').map((s) => s.label)).toContain('set text');
});

// ---------- pool.spec.ts ----------

const POOL_FAST = { pollMs: 10 };
const poolTmp = (): string => tmpDir('sappool-');

When('I lease all three pool users', async ({ lab }) => {
  const pool = new SapUserPool(['U1', 'U2', 'U3'], { dir: poolTmp(), ...POOL_FAST });
  const leases = [await pool.lease(500), await pool.lease(500), await pool.lease(500)];
  set(lab, 'leasedUsers', leases.map((l) => l.user).sort());
  leases.forEach((l) => l.release());
});
When('I lease the only pool user and release it after a waiter starts waiting', async ({ lab }) => {
  const pool = new SapUserPool(['U1'], { dir: poolTmp(), ...POOL_FAST });
  const first = await pool.lease(500);
  const waiting = pool.lease(2000);
  setTimeout(() => first.release(), 150);
  set(lab, 'waiterUser', (await waiting).user);
});
When('I lease both pool users as worker 3 and try to lease another', async ({ lab }) => {
  const pool = new SapUserPool(['U1', 'U2'], { dir: poolTmp(), owner: 'worker 3', ...POOL_FAST });
  await pool.lease(500);
  await pool.lease(500);
  set(lab, 'error', await errOf(() => pool.lease(150)));
});
Then('the pool error names the holders', ({ lab }) => {
  const message = get<Error>(lab, 'error').message;
  expect(message).toMatch(/no free SAP user after 150ms - all 2 are leased/);
  expect(message).toContain(`U1: pid ${process.pid}`);
  expect(message).toContain('(worker 3)');
});
When('I lease the only pool user, release it twice, and lease again', async ({ lab }) => {
  const pool = new SapUserPool(['U1'], { dir: poolTmp(), ...POOL_FAST });
  const lease = await pool.lease(500);
  lease.release();
  lease.release();
  set(lab, 'releasableUser', (await pool.lease(500)).user);
});
When('I lease the same user name from pools of two different scopes', async ({ lab }) => {
  const dir = poolTmp();
  const qa = new SapUserPool(['U1'], { dir, scope: 'QA1', ...POOL_FAST });
  const uat = new SapUserPool(['U1'], { dir, scope: 'UAT1', ...POOL_FAST });
  await qa.lease(500);
  set(lab, 'uatUser', (await uat.lease(500)).user);
});
Then('an empty user pool is refused', () => {
  expect(() => new SapUserPool([])).toThrow(/at least one user/);
});
When('I plant a pool lock from a dead process and lease the user', async ({ lab }) => {
  const dir = poolTmp();
  const pool = new SapUserPool(['U1'], { dir, ...POOL_FAST });
  const dead = spawnSync('node', ['-e', '']);
  fs.writeFileSync(path.join(dir, 'default__U1.lock'), JSON.stringify({ user: 'U1', pid: dead.pid, host: os.hostname(), since: 'long ago' }));
  set(lab, 'leasedUser', (await pool.lease(500)).user);
});
When('I plant a pool lock held by a live process and try to lease the user', async ({ lab }) => {
  const dir = poolTmp();
  const pool = new SapUserPool(['U1'], { dir, ...POOL_FAST });
  const live = spawn('node', ['-e', 'setTimeout(()=>{}, 5000)']);
  try {
    fs.writeFileSync(path.join(dir, 'default__U1.lock'), JSON.stringify({ user: 'U1', pid: live.pid, host: os.hostname(), since: 'now' }));
    set(lab, 'error', await errOf(() => pool.lease(200)));
  } finally {
    live.kill();
  }
});
When('I plant a pool lock with a stopped heartbeat from another machine and lease the user', async ({ lab }) => {
  const dir = poolTmp();
  const pool = new SapUserPool(['U1'], { dir, staleAfterMs: 100, ...POOL_FAST });
  const file = path.join(dir, 'default__U1.lock');
  fs.writeFileSync(file, JSON.stringify({ user: 'U1', pid: process.pid, host: 'some-other-machine', since: 'earlier' }));
  const old = new Date(Date.now() - 60_000);
  fs.utimesSync(file, old, old);
  set(lab, 'leasedUser', (await pool.lease(500)).user);
});
When('I plant a fresh pool lock from another machine and try to lease the user', async ({ lab }) => {
  const dir = poolTmp();
  const pool = new SapUserPool(['U1'], { dir, ...POOL_FAST });
  fs.writeFileSync(path.join(dir, 'default__U1.lock'), JSON.stringify({ user: 'U1', pid: 1, host: 'some-other-machine', since: 'now' }));
  set(lab, 'error', await errOf(() => pool.lease(150)));
});
When('I hold a pool lease past the stale threshold while its heartbeat runs and a contender tries', async ({ lab }) => {
  const dir = poolTmp();
  const holder = new SapUserPool(['U1'], { dir, staleAfterMs: 300, heartbeatMs: 50, ...POOL_FAST });
  const lease = await holder.lease(500);
  await sleep(700);
  const contender = new SapUserPool(['U1'], { dir, staleAfterMs: 300, ...POOL_FAST });
  set(lab, 'error', await errOf(() => contender.lease(150)));
  lease.release();
});
When('I replace a held pool lock file and release the original lease', async ({ lab }) => {
  const dir = poolTmp();
  const pool = new SapUserPool(['U1'], { dir, ...POOL_FAST });
  const lease = await pool.lease(500);
  const file = path.join(dir, 'default__U1.lock');
  fs.writeFileSync(file, JSON.stringify({ user: 'U1', pid: process.pid + 1, host: os.hostname(), since: 'taken over' }));
  lease.release();
  set(lab, 'lockStillExists', fs.existsSync(file));
});
When('I run two child processes competing for the one pool user', async ({ lab }) => {
  const dir = poolTmp();
  const poolModule = JSON.stringify(path.resolve(__dirname, '..', '..', 'dist', 'gui', 'pool.js'));
  const script = `
    const { SapUserPool } = require(${poolModule});
    new SapUserPool(['ONLY'], { dir: ${JSON.stringify(dir)}, pollMs: 10 }).lease(3000)
      .then((l) => { console.log('LEASED'); setTimeout(() => { l.release(); }, 700); })
      .catch(() => console.log('REFUSED'));`;
  const start = Date.now();
  const run = (): Promise<{ out: string; at: number }> =>
    new Promise((resolve) => {
      const child = spawn('node', ['-e', script]);
      let out = '';
      child.stdout.on('data', (d) => (out += String(d)));
      child.on('close', () => resolve({ out: out.trim(), at: Date.now() - start }));
    });
  const [a, b] = await Promise.all([run(), run()]);
  set(lab, 'procAOut', a.out);
  set(lab, 'procBOut', b.out);
  set(lab, 'procFinishGap', Math.abs(a.at - b.at));
});
Then('the two pool processes finished at least 500 ms apart', ({ lab }) => {
  expect(get<number>(lab, 'procFinishGap')).toBeGreaterThanOrEqual(500);
});
When('I run six child processes competing for two pool users', async ({ lab }) => {
  const dir = poolTmp();
  const poolModule = JSON.stringify(path.resolve(__dirname, '..', '..', 'dist', 'gui', 'pool.js'));
  const script = `
    const { SapUserPool } = require(${poolModule});
    new SapUserPool(['A', 'B'], { dir: ${JSON.stringify(dir)}, pollMs: 5 }).lease(30000).then((l) => {
      const from = Date.now();
      setTimeout(() => { const to = Date.now(); l.release(); console.log('SPAN ' + l.user + ' ' + from + ' ' + to); }, 150);
    }).catch((e) => console.log('FAILED ' + e.message));`;
  const run = (): Promise<string> =>
    new Promise((resolve) => {
      const child = spawn('node', ['-e', script]);
      let out = '';
      child.stdout.on('data', (d) => (out += String(d)));
      child.on('close', () => resolve(out));
    });
  const outputs = await Promise.all(Array.from({ length: 6 }, run));
  set(lab, 'stressFailed', outputs.join('').includes('FAILED'));
  const spans = outputs
    .flatMap((o) => o.split('\n'))
    .filter((l) => l.startsWith('SPAN '))
    .map((l) => l.split(' '))
    .map(([, user, from, to]) => ({ user: user as string, from: Number(from), to: Number(to) }));
  set(lab, 'stressSpans', spans);
});
Then('the pool stress spans never exceed two holders overall or one per user', ({ lab }) => {
  const spans = get<Array<{ user: string; from: number; to: number }>>(lab, 'stressSpans');
  expect(spans).toHaveLength(6);
  const peak = (items: typeof spans): number => {
    const events = items.flatMap((i) => [{ at: i.from, d: 1 }, { at: i.to, d: -1 }]).sort((x, y) => x.at - y.at || x.d - y.d);
    let now = 0;
    let max = 0;
    for (const e of events) max = Math.max(max, (now += e.d));
    return max;
  };
  expect(peak(spans)).toBeLessThanOrEqual(2);
  expect(peak(spans.filter((x) => x.user === 'A'))).toBe(1);
  expect(peak(spans.filter((x) => x.user === 'B'))).toBe(1);
});
/** Pool env for the integrated scenarios, set and restored inside the step (the old spec's beforeEach/afterEach). */
async function poolIntegrated<T>(lab: Lab, body: () => Promise<T>): Promise<T> {
  const keys = ['SAP_USER_POOL', 'SAP_GUI_POOL_DIR', 'SAP_GUI_POOL_TIMEOUT_MS', 'SAP_GUI_SIMULATOR', 'SAP_PASSWORD_U1', 'SAP_PASSWORD_U2'];
  const savedEnv: Record<string, string | undefined> = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  process.env.SAP_USER_POOL = 'U1,U2';
  process.env.SAP_GUI_POOL_DIR = poolTmp();
  process.env.SAP_GUI_POOL_TIMEOUT_MS = '500';
  process.env.SAP_GUI_SIMULATOR = 'true';
  process.env.SAP_PASSWORD_U1 = 'pw-for-u1';
  process.env.SAP_PASSWORD_U2 = 'pw-for-u2';
  try {
    return await body();
  } finally {
    for (const k of keys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  }
}
const poolConnectionFor = (user: string, password: string): SapConnection =>
  new SapConnection({ sapGuiMode: 'open', sapGuiReuse: undefined, sapGuiTransport: () => createSampleSapSystem({ user, password, client: '100', transitionDelayMs: 0 }) });
When('I acquire two pooled connections and log each on with its own user', async ({ lab }) => {
  await poolIntegrated(lab, async () => {
    const a = poolConnectionFor('U1', 'pw-for-u1');
    const b = poolConnectionFor('U2', 'pw-for-u2');
    const sa = await a.acquire();
    const sb = await b.acquire();
    set(lab, 'assignedUsers', [sa.assignedUser, sb.assignedUser]);
    await logon(sa, { client: '100' });
    await logon(sb, { client: '100' });
    set(lab, 'aLoggedOn', !(await sa.exists('wnd[0]/usr/pwdRSYST-BCODE')));
    set(lab, 'bLoggedOn', !(await sb.exists('wnd[0]/usr/pwdRSYST-BCODE')));
    await a.dispose();
    await b.dispose();
  });
});
When('I acquire both pooled users, try a third connection, dispose one and retry', async ({ lab }) => {
  await poolIntegrated(lab, async () => {
    const a = poolConnectionFor('U1', 'pw-for-u1');
    const b = poolConnectionFor('U2', 'pw-for-u2');
    await a.acquire();
    await b.acquire();
    const c = poolConnectionFor('U1', 'pw-for-u1');
    set(lab, 'error', await errOf(() => c.acquire()));
    await a.dispose();
    const session = await c.acquire();
    set(lab, 'thirdAssignedUser', session.assignedUser);
    await b.dispose();
    await c.dispose();
  });
});
When('I acquire a pooled connection whose transport fails and then a working one', async ({ lab }) => {
  await poolIntegrated(lab, async () => {
    const broken = new SapConnection({
      sapGuiMode: 'open',
      sapGuiReuse: undefined,
      sapGuiTransport: () => {
        throw new Error('bridge would not start');
      },
    });
    set(lab, 'error', await errOf(() => broken.acquire()));
    const ok = poolConnectionFor('U1', 'pw-for-u1');
    set(lab, 'recoveredUser', (await ok.acquire()).assignedUser);
    await ok.dispose();
  });
});

// ---------- secrets.spec.ts ----------

When('I set secret environment variables and read them through the env provider', async ({ lab }) => {
  process.env.SAP_TEST_SECRET = 'from-env';
  process.env.SAP_TEST_EMPTY = '';
  try {
    set(lab, 'envSecret', await envSecrets.get('SAP_TEST_SECRET'));
    set(lab, 'envEmpty', (await envSecrets.get('SAP_TEST_EMPTY')) ?? 'undefined');
    set(lab, 'envMissing', (await envSecrets.get('SAP_TEST_MISSING')) ?? 'undefined');
  } finally {
    delete process.env.SAP_TEST_SECRET;
    delete process.env.SAP_TEST_EMPTY;
  }
});
When('I read a DPAPI secret file through a fake PowerShell runner', async ({ lab }) => {
  const dir = tmpDir('sapsecrets-');
  fs.writeFileSync(path.join(dir, 'SAP_PASSWORD.dpapi'), 'AAAAprotectedbytes');
  let seenEnv: Record<string, string> = {};
  let seenScript = '';
  const provider = dpapiSecrets({
    dir,
    platform: 'win32',
    run: (script, env) => {
      seenScript = script;
      seenEnv = env ?? {};
      return { status: 0, stdout: 'p@ss w0rd', stderr: '' };
    },
  });
  set(lab, 'dpapiValue', await provider.get('SAP_PASSWORD'));
  set(lab, 'dpapiFileEnv', seenEnv.SAP_SECRET_FILE ?? '');
  set(lab, 'dpapiExpectedFile', path.resolve(dir, 'SAP_PASSWORD.dpapi'));
  set(lab, 'dpapiScript', seenScript);
});
When('I read a DPAPI secret whose decryption fails', async ({ lab }) => {
  const dir = tmpDir('sapsecrets-');
  fs.writeFileSync(path.join(dir, 'K.dpapi'), 'x');
  const provider = dpapiSecrets({ dir, platform: 'win32', run: () => ({ status: 1, stdout: '', stderr: 'Key not valid for use in specified state.' }) });
  set(lab, 'dpapiValue', (await provider.get('K')) ?? 'undefined');
});
When('I read DPAPI secrets on the wrong platform and for a missing name', async ({ lab }) => {
  const dir = tmpDir('sapsecrets-');
  fs.writeFileSync(path.join(dir, 'K.dpapi'), 'x');
  set(lab, 'darwinValue', (await dpapiSecrets({ dir, platform: 'darwin' }).get('K')) ?? 'undefined');
  set(lab, 'missingValue', (await dpapiSecrets({ dir, platform: 'win32', run: () => ({ status: 0, stdout: 'x', stderr: '' }) }).get('OTHER')) ?? 'undefined');
});
When('I ask the DPAPI provider for a path-traversal secret name', async ({ lab }) => {
  const provider = dpapiSecrets({ dir: tmpDir('sapsecrets-'), platform: 'win32', run: () => ({ status: 0, stdout: 'x', stderr: '' }) });
  set(lab, 'error', await errOf(() => provider.get('../../etc/passwd')));
});
When('I store a DPAPI secret through a fake PowerShell runner', async ({ lab }) => {
  const dir = tmpDir('sapsecrets-');
  let stdinSeen = '';
  let scriptSeen = '';
  const file = storeDpapiSecret('SAP_PASSWORD', 'my-secret', {
    dir,
    platform: 'win32',
    run: (script, _env, stdin) => {
      scriptSeen = script;
      stdinSeen = stdin ?? '';
      return { status: 0, stdout: 'Y2lwaGVydGV4dA==', stderr: '' };
    },
  });
  set(lab, 'storeStdin', stdinSeen);
  set(lab, 'storeScript', scriptSeen);
  set(lab, 'storeFileText', fs.readFileSync(file, 'utf8'));
});
When('I try to store a DPAPI secret off Windows', async ({ lab }) => {
  set(lab, 'error', await errOf(async () => void storeDpapiSecret('K', 'v', { dir: tmpDir('sapsecrets-'), platform: 'linux' })));
});
When('I resolve a secret through three providers in order', async ({ lab }) => {
  const calls: string[] = [];
  const first = { name: 'first', get: async (): Promise<string | undefined> => (calls.push('first'), undefined) };
  const second = { name: 'second', get: async (): Promise<string | undefined> => (calls.push('second'), 'found') };
  const third = { name: 'third', get: async (): Promise<string | undefined> => (calls.push('third'), 'never') };
  set(lab, 'resolvedSecret', await resolveSecret('K', [first, second, third]));
  set(lab, 'providerCalls', calls);
});

Then('the session lab flags {string} and {string} are equal', ({ lab }, a: string, b: string) => {
  expect(get<unknown>(lab, a)).toBe(get<unknown>(lab, b));
});
