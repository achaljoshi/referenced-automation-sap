import * as path from 'node:path';
import * as fs from 'node:fs';
import * as os from 'node:os';
import { expect as pwExpectImpl, test as pwTest } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { spawnSync, execFile } from 'node:child_process';
import { demoSession, FAST } from '../../tests/gui/support';
import { promisify } from 'node:util';
import { remote, testing } from '@automation/referenced-automation-utils';
import { liveChildren, remoteEnv, rig, withEnv, type Rig, standInBridge } from '../../tests/gui/remoteSupport';
import { test } from './fixtures';
import { createSampleSapSystem, formatConformance, ProcessTransport, runConformance, SapGuiTransportError, type SapGuiCommand, type SapGuiTransport, captureContract, contractPath, diffContracts, FakeSapGui, loadContract, sapExpect as expect, saveContract, SapGuiSession, type FakeElementSpec, attachDiagnostics, closeness, describeScreen, editDistance, sapExpect, BRIDGE_SCRIPT, bridgeInvocation, dpapiSecrets, SapConnection, storeDpapiSecret, JavaTransport, releaseRemoteHost, selectedTransport, startRealTransport, decodeLine, encodeRequest, RemoteTransport } from '../../src';

// Internal steps for the framework's own SAP GUI specs (Phase 2a, LOCATORS/CONTRACTS/TRANSPORTS/HARDENING slice).
// Each original plain spec under tests/gui/ became a group below: its module-level helpers and every test body are
// preserved verbatim (only imports, relative paths and the test.skip/test.* plumbing were adapted to this file's
// location), registered as named cases. A scenario names one case; the When step runs it (with the original
// beforeAll/afterEach hooks of its group) and the Then step asserts it completed. Assertions inside a case are the
// original spec's own expect() calls, so a regression fails the scenario exactly as it failed the old test.
// The Java bridge group keeps its original JDK gate: without a JDK 9+ on PATH every one of its cases is skipped
// with the original reason - the skip reason is counted and printed by scripts/min-executed.js at the end of
// `npm run test:smoke` / `test:framework` ("skipped Nx: needs a JDK ..."), so an unexercised bridge is visible.

const { Given, When, Then } = createBdd(test);

type CaseFn = () => Promise<unknown> | unknown;
interface GroupHooks { beforeAll?: CaseFn; afterEach?: CaseFn; beforeEach?: CaseFn; skipReason?: string }
interface CaseDef { group: string; fn: CaseFn }

const caseGroups = new Map<string, GroupHooks>();
const internalCases = new Map<string, CaseDef>();
const beforeAllDone = new Set<string>();

class SkipSignal extends Error {}
function __skipHere(): never { throw new SkipSignal('skipped by the case itself'); }

// ===== tests/gui/conformance.spec.ts =====
function register_conformance(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const expect = pwExpectImpl;
  const bridge = path.resolve(__dirname, '../../tests/gui/bridges/standInBridge.js');
  function broken(tweak: (command: SapGuiCommand, real: () => Promise<unknown>) => Promise<unknown> | undefined): SapGuiTransport {
    const fake = createSampleSapSystem({ transitionDelayMs: 0 });
    return {
      request: async (command) => {
        const real = () => fake.request(command);
        const tweaked = tweak(command, real);
        return tweaked === undefined ? real() : tweaked;
      },
      close: () => fake.close(),
    };
  }
  const failures = async (transport: SapGuiTransport, write = false) => (await runConformance(transport, { write })).results.filter((r) => r.status === 'fail').map((r) => r.id);
  async function loggedOn(transport: SapGuiTransport) {
    await transport.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    await transport.request({ op: 'set', id: 'wnd[0]/usr/txtRSYST-MANDT', prop: 'text', value: '100' });
    await transport.request({ op: 'set', id: 'wnd[0]/usr/txtRSYST-BNAME', prop: 'text', value: 'TESTUSER' });
    await transport.request({ op: 'set', id: 'wnd[0]/usr/pwdRSYST-BCODE', prop: 'text', value: 'correct-horse' });
    await transport.request({ op: 'call', id: 'wnd[0]', method: 'sendVKey', args: [0] });
  }
  const attached = async (t: SapGuiTransport) => (await t.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 }), t);
  add("the simulator, called directly", async () => {
    const fake = createSampleSapSystem({ transitionDelayMs: 0 });
    await fake.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    const report = await runConformance(fake);
    expect(report.failed).toBe(0);
    expect(report.requiredFailed).toBe(0);
    expect(report.passed).toBeGreaterThanOrEqual(14);
    expect(report.latency).toBeDefined();
  });
  add("the same simulator behind a real child process speaking the line protocol", async () => {
    const transport = await ProcessTransport.start({ command: process.execPath, args: [bridge], label: 'Stand-in', requestTimeoutMs: 3000 });
    await transport.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    const report = await runConformance(transport);
    await transport.close();
    expect(report.results.filter((r) => r.status === 'fail')).toEqual([]);
  });
  add("--write is opt-in: without it nothing is typed; with it a Unicode value round-trips and the field is cleared", async () => {
    const fake = createSampleSapSystem({ transitionDelayMs: 0 });
    await loggedOn(fake);
    const calls = fake.calls.length;
    const without = await runConformance(fake);
    expect(without.results.some((r) => r.group === 'write')).toBe(false);
    expect(fake.calls).toHaveLength(calls); // nothing was typed or pressed

    const withWrite = await runConformance(fake, { write: true });
    expect(withWrite.results.find((r) => r.id === 'write-roundtrip')?.status).toBe('pass');
    expect(fake.calls.length).toBeGreaterThan(calls);
    expect(await fake.request({ op: 'get', id: 'wnd[0]/tbar[0]/okcd', prop: 'text' })).toBe('');
  });
  add("--write is skipped, not failed, on a screen without a command field (the logon screen)", async () => {
    const fake = createSampleSapSystem({ transitionDelayMs: 0 });
    await fake.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    const result = (await runConformance(fake, { write: true })).results.find((r) => r.id === 'write-roundtrip');
    expect(result?.status).toBe('skip');
    expect(result?.detail).toContain('logon screen');
  });
  add("busy that is not a boolean: the framework could never tell when SAP is idle", async () => {
    const t = await attached(broken((c) => (c.op === 'busy' ? Promise.resolve('no') : undefined)));
    expect(await failures(t)).toContain('busy');
  });
  add("a missing control reported with the wrong code: retries during screen changes would not happen", async () => {
    const t = await attached(broken((c, real) => (c.op === 'get' ? real().catch((e: SapGuiTransportError) => Promise.reject(new SapGuiTransportError(e.message, 'ERROR'))) : undefined)));
    expect(await failures(t)).toContain('err-not-found');
  });
  add("exists that throws instead of answering false", async () => {
    const t = await attached(broken((c) => (c.op === 'exists' && String(c.id).includes('conformance') ? Promise.reject(new SapGuiTransportError('boom', 'ERROR')) : undefined)));
    const failed = await failures(t);
    expect(failed).toContain('exists-false');
    expect(failed).toContain('concurrent');
  });
  add("replies mixed up between concurrent requests", async () => {
    const t = await attached(broken((c) => (c.op === 'ping' ? Promise.resolve(false) : undefined)));
    expect(await failures(t)).toEqual(expect.arrayContaining(['ping', 'concurrent']));
  });
  add("chained access not supported", async () => {
    const t = await attached(broken((c) => (c.op === 'get' && 'via' in c && c.via ? Promise.resolve(null) : undefined)));
    expect(await failures(t)).toContain('chain');
  });
  add("a failure that is never reported (everything \"succeeds\")", async () => {
    const t = await attached(broken((c) => (c.op === 'get' && String(c.prop).includes('NoSuch') ? Promise.resolve(null) : undefined)));
    expect(await failures(t)).toContain('err-other');
  });
  add("text that loses non-ASCII characters on the way (a code-page problem)", async () => {
    const fake = createSampleSapSystem({ transitionDelayMs: 0 });
    await loggedOn(fake);
    const t: SapGuiTransport = {
      request: (c) => (c.op === 'set' && c.prop === 'text' && typeof c.value === 'string' ? fake.request({ ...c, value: [...c.value].map((ch) => (ch.charCodeAt(0) > 127 ? '?' : ch)).join('') }) : fake.request(c)),
      close: () => fake.close(),
    };
    const report = await runConformance(t, { write: true });
    const roundtrip = report.results.find((r) => r.id === 'write-roundtrip');
    expect(roundtrip?.status).toBe('fail');
    expect(roundtrip?.detail).toContain('read back');
    expect(report.requiredFailed).toBe(0); // it is a warning: other things still work
  });
  add("no SAP session at all", async () => {
    const t = broken((c) => (c.op === 'exists' && c.id === 'wnd[0]' ? Promise.resolve(false) : undefined));
    const report = await runConformance(t);
    expect(report.results.find((r) => r.id === 'session')?.status).toBe('fail');
    expect(report.requiredFailed).toBeGreaterThan(0);
  });
  add("a slow bridge is flagged (every step of every test pays this)", async () => {
    const t = await attached(broken((c) => (c.op === 'ping' ? new Promise((r) => setTimeout(() => r('pong'), 1100)) : undefined)));
    test.setTimeout(60_000);
    const latency = (await runConformance(t)).results.find((r) => r.id === 'latency');
    expect(latency?.status).toBe('fail');
    expect(latency?.required).toBe(false);
  });
  add("says whether the transport conforms, distinguishing required failures from warnings", async () => {
    const good = createSampleSapSystem({ transitionDelayMs: 0 });
    await good.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    expect(formatConformance(await runConformance(good))).toContain('This transport conforms');

    const bad = broken((c) => (c.op === 'busy' ? Promise.resolve('no') : undefined));
    await bad.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    const text = formatConformance(await runConformance(bad));
    expect(text).toContain('FAIL');
    expect(text).toContain('does NOT conform');
  });
}

// ===== tests/gui/contract.spec.ts =====
function register_contract(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const pw = pwExpectImpl;
  const expect = sapExpect;
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sapcontract-'));
  type Elements = Record<string, FakeElementSpec>;
  const base: Elements = {
    'wnd[0]': { type: 'GuiMainWindow' },
    'wnd[0]/usr': { type: 'GuiUserArea' },
    'wnd[0]/usr/ctxtKUAGV-KUNNR': { type: 'GuiCTextField', props: { text: 'C-1000', leftLabel: 'Sold-To Party' } },
    'wnd[0]/usr/lblKUNNR': { type: 'GuiLabel', props: { text: 'Sold-To Party' } },
    'wnd[0]/usr/btnSAVE': { type: 'GuiButton', props: { text: 'Save' } },
    'wnd[0]/usr/tblORD': { type: 'GuiTableControl' },
    'wnd[0]/usr/tblORD/txtQTY[3,0]': { type: 'GuiTextField', props: { text: '5' } },
    'wnd[0]/sbar': { type: 'GuiStatusbar' },
  };
  async function screen(elements: Elements) {
    const fake = new FakeSapGui({ start: 's', screens: [{ name: 's', context: { transaction: 'VA01', program: 'SAPMV45A', screen: '4001' }, elements }] });
    return SapGuiSession.attach(fake, { timeoutMs: 1000, pollMs: 10 });
  }
  const without = (...ids: string[]): Elements => Object.fromEntries(Object.entries(base).filter(([id]) => !ids.includes(id)));
  const capture = async (e: Elements) => captureContract(await screen(e), 'c');
  const opts = (dir: string) => ({ dir });
  const cli = path.resolve(__dirname, '../../dist/cli/contracts.js');
  const run = (args: string[], dir: string) => spawnSync('node', [cli, ...args, '--dir', dir], { encoding: 'utf8', env: { ...process.env, SAP_GUI_SIMULATOR: 'true', LOG_LEVEL: 'error' } });
  add("records ids and types, and the caption of fixed-text controls - never the value of an input field", async () => {
    const contract = await captureContract(await screen(base), 'va01-overview');
    expect(contract).toMatchObject({ name: 'va01-overview', context: { transaction: 'VA01', program: 'SAPMV45A', screen: '4001' } });
    const byId = Object.fromEntries(contract.controls.map((c) => [c.id, c]));
    expect(byId['wnd[0]/usr/btnSAVE']).toEqual({ id: 'wnd[0]/usr/btnSAVE', type: 'GuiButton', text: 'Save' });
    expect(byId['wnd[0]/usr/lblKUNNR']?.text).toBe('Sold-To Party');
    expect(byId['wnd[0]/usr/ctxtKUAGV-KUNNR']).toEqual({ id: 'wnd[0]/usr/ctxtKUAGV-KUNNR', type: 'GuiCTextField' }); // 'C-1000' is data, not structure
    expect(JSON.stringify(contract)).not.toContain('C-1000');
  });
  add("table and list cell positions are left out by default (they change with scrolling and data)", async () => {
    const contract = await captureContract(await screen(base), 'x');
    expect(contract.controls.some((c) => c.id.includes('[3,0]'))).toBe(false);
    expect(contract.controls.some((c) => c.id === 'wnd[0]/usr/tblORD')).toBe(true);
  });
  add("custom ignore patterns", async () => {
    const contract = await captureContract(await screen(base), 'x', { ignore: [/btn/] });
    expect(contract.controls.some((c) => c.id.includes('btnSAVE'))).toBe(false);
  });
  add("controls are sorted, so the saved file diffs cleanly in code review", async () => {
    const ids = (await captureContract(await screen(base), 'x')).controls.map((c) => c.id);
    expect(ids).toEqual([...ids].sort());
  });
  add("save and load round-trip; the name cannot escape the folder", async () => {
    const dir = tmp();
    const contract = await captureContract(await screen(base), 'va01-overview');
    const file = saveContract(dir, contract);
    expect(path.basename(file)).toBe('va01-overview.contract.json');
    expect(loadContract(dir, 'va01-overview')).toEqual(contract);
    expect(loadContract(dir, 'other')).toBeUndefined();
    expect(() => contractPath(dir, '../evil')).toThrow(/may only contain/);
  });
  add("identical screens: no differences (negative control)", async () => {
    const diff = diffContracts(await capture(base), await capture(base));
    expect(diff).toMatchObject({ removed: [], added: [], typeChanged: [], textChanged: [], breaking: false });
  });
  add("a removed control is breaking", async () => {
    const diff = diffContracts(await capture(base), await capture(without('wnd[0]/usr/btnSAVE')));
    expect(diff.removed.map((c) => c.id)).toEqual(['wnd[0]/usr/btnSAVE']);
    expect(diff.breaking).toBe(true);
  });
  add("a retyped control is breaking", async () => {
    const diff = diffContracts(await capture(base), await capture({ ...base, 'wnd[0]/usr/btnSAVE': { type: 'GuiToolbarButton', props: { text: 'Save' } } }));
    expect(diff.typeChanged).toEqual([{ id: 'wnd[0]/usr/btnSAVE', was: 'GuiButton', now: 'GuiToolbarButton' }]);
    expect(diff.breaking).toBe(true);
  });
  add("an added control or a changed caption is not breaking, but is reported", async () => {
    const changed = { ...base, 'wnd[0]/usr/btnSAVE': { type: 'GuiButton', props: { text: 'Save order' } }, 'wnd[0]/usr/txtNEW': { type: 'GuiTextField' } };
    const diff = diffContracts(await capture(base), await capture(changed));
    expect(diff.breaking).toBe(false);
    expect(diff.added.map((c) => c.id)).toEqual(['wnd[0]/usr/txtNEW']);
    expect(diff.textChanged).toEqual([{ id: 'wnd[0]/usr/btnSAVE', was: 'Save', now: 'Save order' }]);
  });
  add("suggests where a removed control went: moved to another container, or renamed with the same caption", async () => {
    const moved = { ...without('wnd[0]/usr/btnSAVE'), 'wnd[0]/usr/subHEADER/btnSAVE': { type: 'GuiButton', props: { text: 'Save' } } };
    expect(diffContracts(await capture(base), await capture(moved)).suggestions).toEqual([{ was: 'wnd[0]/usr/btnSAVE', maybeNow: 'wnd[0]/usr/subHEADER/btnSAVE' }]);
    const renamed = { ...without('wnd[0]/usr/btnSAVE'), 'wnd[0]/usr/btnSAVE2': { type: 'GuiButton', props: { text: 'Save' } } };
    expect(diffContracts(await capture(base), await capture(renamed)).suggestions).toEqual([{ was: 'wnd[0]/usr/btnSAVE', maybeNow: 'wnd[0]/usr/btnSAVE2' }]);
  });
  add("without a baseline it fails and says how to create one - a missing contract is never a pass", async () => {
    const sap = await screen(base);
    const error = await expect(sap).toMatchScreenContract('va01', opts(tmp())).catch((e: unknown) => e as Error);
    pw((error as Error).message).toContain('There is no screen contract "va01"');
    pw((error as Error).message).toContain('SAP_GUI_UPDATE_CONTRACTS=true');
  });
  add("update mode writes the baseline; the next run matches it", async () => {
    const dir = tmp();
    await expect(await screen(base)).toMatchScreenContract('va01', { dir, update: true });
    pw(fs.existsSync(contractPath(dir, 'va01'))).toBe(true);
    await expect(await screen(base)).toMatchScreenContract('va01', opts(dir));
  });
  add("a control that disappeared fails the assertion with what is gone and where it probably went", async () => {
    const dir = tmp();
    await expect(await screen(base)).toMatchScreenContract('va01', { dir, update: true });
    const moved = { ...without('wnd[0]/usr/btnSAVE'), 'wnd[0]/usr/subHEADER/btnSAVE': { type: 'GuiButton', props: { text: 'Save' } } };
    const error = (await expect(await screen(moved)).toMatchScreenContract('va01', opts(dir)).catch((e: unknown) => e)) as Error;
    pw(error.message).toContain('GONE - tests using these will fail');
    pw(error.message).toContain('wnd[0]/usr/btnSAVE');
    pw(error.message).toContain('Probably moved');
    pw(error.message).toContain('wnd[0]/usr/subHEADER/btnSAVE');
    pw(error.message).toContain('SAP_GUI_UPDATE_CONTRACTS=true');
  });
  add("additions and changed captions pass by default and fail with strict: true", async () => {
    const dir = tmp();
    await expect(await screen(base)).toMatchScreenContract('va01', { dir, update: true });
    const changed = { ...base, 'wnd[0]/usr/txtNEW': { type: 'GuiTextField' } };
    await expect(await screen(changed)).toMatchScreenContract('va01', opts(dir));
    await expect(expect(await screen(changed)).toMatchScreenContract('va01', { dir, strict: true })).rejects.toThrow(/New on the screen/);
  });
  add("table cell noise does not fail the contract", async () => {
    const dir = tmp();
    await expect(await screen(base)).toMatchScreenContract('va01', { dir, update: true });
    const scrolled = { ...base, 'wnd[0]/usr/tblORD/txtQTY[3,5]': { type: 'GuiTextField' }, 'wnd[0]/usr/tblORD/txtQTY[3,6]': { type: 'GuiTextField' } };
    await expect(await screen(scrolled)).toMatchScreenContract('va01', opts(dir));
  });
  add("SAP_GUI_CONTRACTS_DIR / SAP_GUI_UPDATE_CONTRACTS are honoured", async () => {
    const dir = tmp();
    process.env.SAP_GUI_CONTRACTS_DIR = dir;
    process.env.SAP_GUI_UPDATE_CONTRACTS = 'true';
    try {
      await expect(await screen(base)).toMatchScreenContract('from-env');
    } finally {
      delete process.env.SAP_GUI_CONTRACTS_DIR;
      delete process.env.SAP_GUI_UPDATE_CONTRACTS;
    }
    pw(fs.existsSync(contractPath(dir, 'from-env'))).toBe(true);
  });
  add("the same two settings in a .env.<name> file count too (every setting comes through the shared config, not only the process environment)", async () => {
    const work = tmp();
    const dir = path.join(work, 'baselines');
    fs.writeFileSync(path.join(work, '.env.contractdocs'), `SAP_GUI_CONTRACTS_DIR=${dir.replace(/\\/g, '/')}\nSAP_GUI_UPDATE_CONTRACTS=true\n`);
    const savedEnv = process.env.ENV;
    const savedCwd = process.cwd();
    process.env.ENV = 'contractdocs';
    process.chdir(work);
    try {
      await expect(await screen(base)).toMatchScreenContract('from-env-file');
    } finally {
      process.chdir(savedCwd);
      if (savedEnv === undefined) delete process.env.ENV;
      else process.env.ENV = savedEnv;
    }
    pw(fs.existsSync(contractPath(dir, 'from-env-file'))).toBe(true);
  });
  add("capture then check: matches; after editing the saved baseline to expect a control that is not there, check fails with exit 1", () => {
    const dir = tmp();
    const captured = run(['capture', 'logon'], dir);
    pw(captured.status).toBe(0);
    pw(captured.stdout).toContain('saved');

    pw(run(['check', 'logon'], dir).status).toBe(0);

    const file = contractPath(dir, 'logon');
    const contract = JSON.parse(fs.readFileSync(file, 'utf8')) as { controls: Array<{ id: string; type: string }> };
    contract.controls.push({ id: 'wnd[0]/usr/txtGONE', type: 'GuiTextField' });
    fs.writeFileSync(file, JSON.stringify(contract));
    const failed = run(['check', 'logon'], dir);
    pw(failed.status).toBe(1);
    pw(failed.stdout).toContain('wnd[0]/usr/txtGONE');
  });
  add("check without a baseline says how to create one", () => {
    const result = run(['check', 'nothing'], tmp());
    pw(result.status).toBe(2);
    pw(result.stderr).toContain('sap-gui-contracts capture nothing');
  });
  add("diff compares two files with no SAP at all", async () => {
    const dir = tmp();
    const a = saveContract(dir, await captureContract(await screen(base), 'a'));
    const b = saveContract(dir, await captureContract(await screen(without('wnd[0]/usr/btnSAVE')), 'b'));
    const result = spawnSync('node', [cli, 'diff', a, b], { encoding: 'utf8' });
    pw(result.status).toBe(1);
    pw(result.stdout).toContain('wnd[0]/usr/btnSAVE');
  });
  add("without SAP_GUI_SIMULATOR on a non-Windows machine it refuses with an explanation instead of crashing", () => {
    if (process.platform === 'win32') __skipHere();
    const result = spawnSync('node', [cli, 'capture', 'x', '--dir', tmp()], { encoding: 'utf8', env: { ...process.env, SAP_GUI_SIMULATOR: 'false' } });
    pw(result.status).toBe(2);
    pw(result.stderr).toContain('Windows COM API');
  });
}

// ===== tests/gui/fallback.spec.ts =====
function register_fallback(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const expect = pwExpectImpl;
  async function drifted(options: { fallbacks?: 'report' | 'fail' | 'off'; lateOldId?: boolean; ambiguousLabel?: boolean } = {}) {
    const fake = new FakeSapGui({
      start: 'main',
      screens: [
        {
          name: 'main',
          context: { transaction: 'XK01', program: 'SAPMF02K', screen: '0100' },
          elements: {
            'wnd[0]': { type: 'GuiMainWindow' },
            'wnd[0]/usr/txtNEWCITY': { type: 'GuiTextField', props: { leftLabel: 'City' } },
            ...(options.ambiguousLabel ? { 'wnd[0]/usr/txtOTHERCITY': { type: 'GuiTextField', props: { leftLabel: 'City' } } } : {}),
            ...(options.lateOldId ? { 'wnd[0]/usr/txtCITY': { type: 'GuiTextField', appearsAfterMs: 600, props: { leftLabel: 'City (old)' } } } : {}),
            'wnd[0]/sbar': { type: 'GuiStatusbar' },
          },
        },
      ],
    });
    const sap = await SapGuiSession.attach(fake, { timeoutMs: 3_000, pollMs: 10, fallbacks: options.fallbacks });
    return { sap, fake };
  }
  add("when the id is gone but the label is there, the test continues and the drift is recorded with the new id", async () => {
    const { sap, fake } = await drifted();
    await sap.locator('wnd[0]/usr/txtCITY').orElse(sap.getByLabel('City')).fill('Leeds');

    expect(fake.calls[0]).toMatchObject({ id: 'wnd[0]/usr/txtNEWCITY', name: 'text', args: ['Leeds'] });
    expect(sap.driftItems).toEqual([
      { expected: 'wnd[0]/usr/txtCITY', usedFallback: 'label "City"', foundId: 'wnd[0]/usr/txtNEWCITY', tx: 'XK01', screen: '0100' },
    ]);
  });
  add("the drift reaches the report as an attachment (even though the test passed)", async () => {
    const { sap } = await drifted();
    await sap.locator('wnd[0]/usr/txtCITY').orElse(sap.getByLabel('City')).fill('Leeds');
    const attached: Array<{ name: string; body?: string }> = [];
    await attachDiagnostics(sap, { attach: async (name, o) => void attached.push({ name, body: o.body }) }, 'failure', false);
    const drift = attached.find((a) => a.name === 'sap-locator-drift');
    expect(drift?.body).toContain('wnd[0]/usr/txtCITY');
    expect(drift?.body).toContain('wnd[0]/usr/txtNEWCITY');
    expect(drift?.body).toContain('transaction XK01');
  });
  add("negative control: without a fallback the same step simply fails", async () => {
    const { sap } = await drifted();
    await expect(sap.locator('wnd[0]/usr/txtCITY').fill('Leeds')).rejects.toThrow(/txtCITY.*not found/);
  });
  add("the primary id wins when it is there - no drift is recorded", async () => {
    const { sap, fake } = await drifted();
    await sap.locator('wnd[0]/usr/txtNEWCITY').orElse(sap.getByLabel('Nonexistent')).fill('Leeds');
    expect(fake.calls[0]?.id).toBe('wnd[0]/usr/txtNEWCITY');
    expect(sap.driftItems).toHaveLength(0);
  });
  add("a slow screen is not a changed id: the primary gets a grace period before a fallback may be used", async () => {
    const { sap, fake } = await drifted({ lateOldId: true });
    // the old id appears after 600 ms; the grace period is a third of the 3 s timeout = 1 s
    await sap.locator('wnd[0]/usr/txtCITY').orElse(sap.getByLabel('City', { exact: true })).fill('Leeds');
    expect(fake.calls[0]?.id).toBe('wnd[0]/usr/txtCITY');
    expect(sap.driftItems).toHaveLength(0);
  });
  add("SAP_GUI_FALLBACKS=fail turns drift into a failure that names the id to put in the page object", async () => {
    const { sap } = await drifted({ fallbacks: 'fail' });
    const error = (await sap.locator('wnd[0]/usr/txtCITY').orElse(sap.getByLabel('City')).fill('x').catch((e: unknown) => e)) as Error;
    expect(error.message).toContain('locator drift');
    expect(error.message).toContain('wnd[0]/usr/txtNEWCITY');
    expect(error.message).toContain('Update the page object');
  });
  add("'off' ignores fallbacks entirely", async () => {
    const { sap } = await drifted({ fallbacks: 'off' });
    await expect(sap.locator('wnd[0]/usr/txtCITY').orElse(sap.getByLabel('City')).fill('x')).rejects.toThrow(/not found|no control matched/);
    expect(sap.driftItems).toHaveLength(0);
  });
  add("an ambiguous fallback is not used (it would be a guess); the next alternate is tried", async () => {
    const { sap, fake } = await drifted({ ambiguousLabel: true });
    await sap.locator('wnd[0]/usr/txtCITY').orElse(sap.getByLabel('City'), sap.locator('wnd[0]/usr/txtNEWCITY')).fill('Leeds');
    expect(fake.calls[0]?.id).toBe('wnd[0]/usr/txtNEWCITY');
    expect(sap.driftItems[0]?.usedFallback).toBe('wnd[0]/usr/txtNEWCITY');
  });
  add("works for reading and assertions too, not only fill", async () => {
    const { sap } = await drifted();
    const city = sap.locator('wnd[0]/usr/txtCITY').orElse(sap.getByLabel('City'));
    expect(await city.exists()).toBe(true);
    expect(await city.count()).toBe(1);
    expect(sap.driftItems).toHaveLength(0); // peeking does not count as use
    await city.fill('x');
    expect(sap.driftItems).toHaveLength(1);
  });
  add("resetDiagnostics clears the drift between tests", async () => {
    const { sap } = await drifted();
    await sap.locator('wnd[0]/usr/txtCITY').orElse(sap.getByLabel('City')).fill('x');
    sap.resetDiagnostics();
    expect(sap.driftItems).toHaveLength(0);
  });
}

// ===== tests/gui/locator.spec.ts =====
function register_locator(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const pwExpect = pwExpectImpl;
  const expect = sapExpect;
  async function lateElements() {
    return {
      'wnd[0]': { type: 'GuiMainWindow' },
      'wnd[0]/usr/txtLATE': { type: 'GuiTextField', appearsAfterMs: 250, props: { leftLabel: 'Late field' } },
      'wnd[0]/sbar': { type: 'GuiStatusbar' },
    };
  }
  add("by label, tooltip, text and type", async () => {
    const { sap } = await demoSession();
    expect(await sap.getByLabel('Priority').id()).toBe('wnd[0]/usr/cmbPRIO');
    expect(await sap.getByTooltip('Save').id()).toBe('wnd[0]/usr/btnSAVE');
    expect(await sap.getByText('Details').id()).toBe('wnd[0]/usr/tabsT/tabpDET');
    expect(await sap.getByType('GuiComboBox').id()).toBe('wnd[0]/usr/cmbPRIO');
    expect(await sap.getByLabel('priority').id()).toBe('wnd[0]/usr/cmbPRIO'); // case-insensitive
  });
  add("exact matches the whole text only", async () => {
    const { sap } = await demoSession();
    expect(await sap.getByText('Save', { exact: true }).count()).toBe(1);
    expect(await sap.getByText('Sav', { exact: true }).count()).toBe(0);
    expect(await sap.getByText('Sav').count()).toBe(1);
  });
  add("strict: an ambiguous locator fails and says which controls matched", async () => {
    const { sap } = await demoSession();
    const error = (await sap.getByType('GuiButton').id().catch((e: unknown) => e)) as Error;
    expect(error.message).toMatch(/ambiguous: 2 controls match.*btnCONT.*btnSAVE/);
    expect(error.message).toContain('.first()');
  });
  add("first / last / nth choose on purpose", async () => {
    const { sap } = await demoSession();
    expect(await sap.getByType('GuiButton').first().id()).toBe('wnd[0]/usr/btnCONT');
    expect(await sap.getByType('GuiButton').last().id()).toBe('wnd[0]/usr/btnSAVE');
    expect(await sap.getByType('GuiButton').nth(1).id()).toBe('wnd[0]/usr/btnSAVE');
    await expect(sap.getByType('GuiButton').nth(5).id()).rejects.toThrow(/no match number 5 \(only 2 found\)/);
  });
  add("not found: says what was looked for and how to see the screen", async () => {
    const { sap } = await demoSession();
    const error = (await sap.getByLabel('Nonexistent').id(200).catch((e: unknown) => e)) as Error;
    expect(error.message).toMatch(/no control matched label "Nonexistent" after 200ms.*doctor -- --dump/);
  });
  add("waits for a control that is not there yet", async () => {
    const { fake } = await demoSession({ elements: { ...(await lateElements()) } });
    const sap = await SapGuiSession.attach(fake, FAST);
    expect(await sap.getByLabel('Late field').id()).toBe('wnd[0]/usr/txtLATE');
  });
  add("a child locator is addressed relative to its parent", async () => {
    const { sap } = await demoSession();
    expect(await sap.locator('wnd[0]/usr').locator('txtCITY').id()).toBe('wnd[0]/usr/txtCITY');
    expect(await sap.getByLabel('City').exists()).toBe(true);
  });
  add("click: a button is pressed, a tab and radio button are selected, a checkbox is toggled", async () => {
    const { sap, fake } = await demoSession();
    await sap.getByTooltip('Save').click();
    await sap.getByText('Details').click();
    await sap.getByText('Option B').click();
    await sap.getByText('Include items').click();
    expect(fake.calls.map((c) => `${c.op}:${c.name}:${c.id.split('/').pop()}`)).toEqual([
      'call:press:btnSAVE',
      'call:select:tabpDET',
      'call:select:radOPTB',
      'set:selected:chkINCL',
    ]);
    expect(fake.calls[3]?.args).toEqual([true]);
  });
  add("click twice on a checkbox toggles back", async () => {
    const { sap, fake } = await demoSession();
    const box = sap.getByText('Include items');
    await box.click();
    await box.click();
    expect(fake.calls.map((c) => c.args[0])).toEqual([true, false]);
  });
  add("click on a control it cannot click explains what to do instead", async () => {
    const { sap } = await demoSession();
    await expect(sap.getByText('Information').click()).rejects.toThrow(/does not know what to do with a GuiLabel.*\.call\(/);
  });
  add("fill: text into a field, an option into a drop-down, a tick into a checkbox", async () => {
    const { sap, fake } = await demoSession();
    await sap.getByLabel('City').fill('Leeds');
    await sap.getByLabel('Priority').fill('High');
    await sap.getByText('Include items').fill('X');
    expect(fake.calls.map((c) => `${c.name}=${String(c.args[0])}`)).toEqual(['text=Leeds', 'value=High', 'selected=true']);
  });
  add("a drop-down lists its entries", async () => {
    const { sap } = await demoSession();
    expect(await sap.getByLabel('Priority').options()).toEqual(['Low', 'High']);
  });
  add("fill: an invalid drop-down option says so", async () => {
    const { sap } = await demoSession();
    await expect(sap.getByLabel('Priority').fill('Urgent')).rejects.toThrow(/"Urgent" is not an option of the drop-down/);
  });
  add("fill: a read-only field is refused before anything is typed", async () => {
    const { sap, fake } = await demoSession();
    await expect(sap.getByLabel('Created by').fill('me')).rejects.toThrow(/is read-only/);
    expect(fake.calls).toHaveLength(0);
  });
  add("fill: checkMaxLength refuses text longer than the field allows", async () => {
    const { sap } = await demoSession();
    await expect(sap.getByLabel('Name').fill('Toolong', { checkMaxLength: true })).rejects.toThrow(/7 characters but .* allows 5/);
    await sap.getByLabel('Name').fill('Okay', { checkMaxLength: true });
  });
  add("check / uncheck are idempotent", async () => {
    const { sap, fake } = await demoSession();
    const box = sap.getByText('Include items');
    await box.uncheck(); // already unticked: nothing to do
    expect(fake.calls).toHaveLength(0);
    await box.check();
    await box.check();
    expect(fake.calls).toHaveLength(1);
  });
  add("a typed password is masked in the log", async () => {
    const lines: string[] = [];
    const original = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string | Uint8Array) => {
      lines.push(String(chunk));
      return true;
    }) as typeof process.stdout.write;
    try {
      const { sap } = await demoSession();
      await sap.getByLabel('Password').fill('hunter2-secret');
    } finally {
      process.stdout.write = original;
    }
    const out = lines.join('');
    expect(out).toContain('[REDACTED]');
    expect(out).not.toContain('hunter2-secret');
  });
  add("toHaveText waits for a field that appears late", async () => {
    const { fake } = await demoSession({ elements: { ...(await lateElements()) } });
    const sap = await SapGuiSession.attach(fake, FAST);
    await expect(sap.getByLabel('Late field')).toExist({ timeout: 2000 });
  });
  add("toHaveText / toContainText / toBeEditable", async () => {
    const { sap } = await demoSession();
    await expect(sap.getByLabel('Created by')).toHaveText('SYSTEM');
    await expect(sap.getByLabel('Created by')).toContainText(/SYS/);
    await expect(sap.getByLabel('Created by')).not.toBeEditable();
    await expect(sap.getByLabel('City')).toBeEditable();
  });
  add("a failing assertion reports what was found", async () => {
    const { sap } = await demoSession();
    const failure = await expect(sap.getByLabel('Created by')).toHaveText('SOMEONE', { timeout: 300 }).catch((e: unknown) => e as Error);
    expect((failure as Error).message).toContain('SOMEONE');
    expect((failure as Error).message).toContain('SYSTEM');
  });
  add(".not.toExist passes for a control that is absent, and fails for one that is there", async () => {
    const { sap } = await demoSession();
    await expect(sap.getByLabel('Ghost')).not.toExist({ timeout: 200 });
    await expect(expect(sap.getByLabel('City')).not.toExist({ timeout: 200 })).rejects.toThrow(/City/);
  });
  add("toBeChecked follows a change", async () => {
    const { sap } = await demoSession();
    await expect(sap.getByText('Include items')).not.toBeChecked();
    await sap.getByText('Include items').check();
    await expect(sap.getByText('Include items')).toBeChecked();
  });
  add("toHaveStatusMessage waits for the message a server round trip produces", async () => {
    const fake = createSampleSapSystem({ transitionDelayMs: 150 });
    const sap = await SapGuiSession.attach(fake, FAST);
    await sap.setText('wnd[0]/usr/txtRSYST-MANDT', '100');
    await sap.setText('wnd[0]/usr/txtRSYST-BNAME', 'TESTUSER');
    await sap.setText('wnd[0]/usr/pwdRSYST-BCODE', 'correct-horse');
    await sap.sendVKey(0);
    await sap.startTransaction('VA01');
    await sap.setText('wnd[0]/usr/ctxtVBAK-AUART', 'OR');
    await sap.sendVKey(0);
    await sap.getByTooltip('Save').click();
    await expect(sap).toHaveStatusMessage(/has been saved/i, { type: 'S' });
    await expect(sap).toHaveTitle(/Create Standard Order/);
    await expect(expect(sap).toHaveStatusMessage(/has been saved/i, { type: 'E', timeout: 200 })).rejects.toThrow(/has been saved/);
  });
  add("the sample logon fields are findable by label", async () => {
    const sap = await SapGuiSession.attach(createSampleSapSystem(), FAST);
    await sap.getByLabel('User').fill('TESTUSER');
    pwExpect(await sap.getByLabel('User').text()).toBe('TESTUSER');
  });
}

// ===== tests/gui/screenHints.spec.ts =====
function register_screenHints(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const expect = pwExpectImpl;
  const FAST = { timeoutMs: 1_500, pollMs: 10 };
  const SHORT = { timeout: 150 };
  const bar = { 'wnd[0]/sbar': { type: 'GuiStatusbar', props: { messageType: 'W', text: 'Enter a customer' } } } as Record<string, FakeElementSpec>;
  async function session(elements: Record<string, FakeElementSpec>, popup?: Record<string, FakeElementSpec>) {
    const fake = new FakeSapGui({
      start: 'main',
      screens: [
        {
          name: 'main',
          elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'Customer: Overview' } }, 'wnd[0]/usr': { type: 'GuiUserArea' }, ...bar, ...elements, ...popup },
        },
      ],
    });
    return SapGuiSession.attach(fake, FAST);
  }
  const customerScreen: Record<string, FakeElementSpec> = {
    'wnd[0]/usr/lblADDR': { type: 'GuiLabel', props: { text: 'Addresses' } },
    'wnd[0]/usr/lblNAME': { type: 'GuiLabel', props: { text: 'Name' } },
    'wnd[0]/usr/tabsT/tabpGEN': { type: 'GuiTab', props: { text: 'General Data' } },
    'wnd[0]/usr/txtNAME1': { type: 'GuiTextField', props: { text: 'ACME Corp', leftLabel: 'Name' } },
    'wnd[0]/usr/txtCITY': { type: 'GuiTextField', props: { text: 'Walldorf', changeable: false, leftLabel: 'City' } },
    'wnd[0]/usr/chkBLOCK': { type: 'GuiCheckBox', props: { text: 'Blocked', selected: false } },
    'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save (Ctrl+S)' } },
    'wnd[0]/mbar/menu[0]': { type: 'GuiMenu', props: { text: 'Customer' } },
  };
  async function failure(run: () => Promise<unknown>): Promise<string> {
    const error = await run().then(
      () => undefined,
      (e: unknown) => e as Error,
    );
    expect(error, 'the assertion should have failed').toBeDefined();
    return (error as Error).message;
  }
  add("getByText(\"Address\", { exact: true }) on a screen that has \"Addresses\": the title, the status bar, the texts with ids, and the closest match", async () => {
    const sap = await session(customerScreen);
    await sapExpect(sap.getByText('Address').first()).toExist(); // "contains" finds "Addresses" - it is the exact match that is missing
    const message = await failure(() => sapExpect(sap.getByText('Address', { exact: true }).first()).toExist(SHORT));
    // the old message is still there
    expect(message).toMatch(/Expected: .*on the screen/);
    expect(message).toMatch(/Received: .*not on the screen/);
    // and what the screen shows
    expect(message).toContain('On the screen now (wnd[0]): title "Customer: Overview", status bar "Enter a customer" [W]');
    expect(message).toContain('"Addresses" (wnd[0]/usr/lblADDR)');
    expect(message).toContain('"General Data" (wnd[0]/usr/tabsT/tabpGEN)');
    expect(message).toContain('"Blocked" (wnd[0]/usr/chkBLOCK)');
    expect(message).toContain('"Customer" (wnd[0]/mbar/menu[0])');
    expect(message).toContain('tooltip "Save (Ctrl+S)" (wnd[0]/tbar[0]/btn[11])'); // a toolbar button has no text: its tooltip is what a user reads
    expect(message).toContain('Closest to "Address": "Addresses" (wnd[0]/usr/lblADDR)');
  });
  add("every assertion on a locator that cannot find its control says what is on the screen", async () => {
    const sap = await session(customerScreen);
    const missing = sap.getByText('Fax number');
    for (const [name, run] of [
      ['toExist', () => sapExpect(missing).toExist(SHORT)],
      ['toHaveText', () => sapExpect(missing).toHaveText('x', SHORT)],
      ['toContainText', () => sapExpect(missing).toContainText('x', SHORT)],
      ['toBeEditable', () => sapExpect(missing).toBeEditable(SHORT)],
      ['toBeChecked', () => sapExpect(missing).toBeChecked(SHORT)],
    ] as const) {
      const message = await failure(run);
      expect(message, name).toContain('not on the screen'); // 'not on the screen' (toExist) or '(control not on the screen)'
      expect(message, name).toContain('On the screen now (wnd[0]): title "Customer: Overview"');
      expect(message, name).toContain('"Addresses" (wnd[0]/usr/lblADDR)');
      expect(message, name).toContain('Nothing on the screen looks like "Fax number".');
    }
  });
  add("an id that is almost right: the closest ids are named", async () => {
    const sap = await session(customerScreen);
    const message = await failure(() => sapExpect(sap.locator('wnd[0]/usr/txtNAME2')).toExist(SHORT));
    expect(message).toContain('Closest to "txtNAME2": wnd[0]/usr/txtNAME1 (GuiTextField)');
  });
  add("a label locator names the labels that exist", async () => {
    const sap = await session(customerScreen);
    const message = await failure(() => sapExpect(sap.getByLabel('Nme')).toHaveText('x', SHORT));
    expect(message).toContain('Closest to "Nme": "Name" (wnd[0]/usr/lblNAME)');
  });
  add("a pop-up in front is named, with its own texts and ids", async () => {
    const sap = await session(customerScreen, {
      'wnd[1]': { type: 'GuiModalWindow', props: { text: 'System Message' } },
      'wnd[1]/usr/lblMSG': { type: 'GuiLabel', props: { text: 'Address data is being changed by user JDOE' } },
      'wnd[1]/tbar[0]/btn[0]': { type: 'GuiButton', props: { tooltip: 'Continue' } },
    });
    const message = await failure(() => sapExpect(sap.getByText('Address data').first()).toExist(SHORT));
    expect(message).toContain('A pop-up is in front (wnd[1], title "System Message")');
    expect(message).toContain('"Address data is being changed by user..." (wnd[1]/usr/lblMSG)'); // long texts are shortened
    expect(message).toContain('tooltip "Continue" (wnd[1]/tbar[0]/btn[0])');
    expect(message).toContain('Closest to "Address data" on the pop-up: "Address data is being changed by user..." (wnd[1]/usr/lblMSG)');
  });
  add("never shows a password, and never lists what an input field holds", async () => {
    const sap = await session({
      ...customerScreen,
      'wnd[0]/usr/pwdPASS': { type: 'GuiPasswordField', props: { text: 'hunter2-secret', leftLabel: 'Password' } },
      'wnd[0]/usr/lblPASS': { type: 'GuiLabel', props: { text: 'Password' } },
      'wnd[0]/usr/txtIBAN': { type: 'GuiTextField', props: { text: 'DE89370400440532013000', leftLabel: 'IBAN' } },
    });
    const message = await failure(() => sapExpect(sap.getByText('Passwort').first()).toExist(SHORT));
    expect(message).not.toContain('hunter2-secret');
    expect(message).not.toContain('pwdPASS');
    expect(message).not.toContain('DE89370400440532013000'); // the value of an input field is data, not a label
    expect(message).not.toContain('ACME Corp');
    expect(message).toContain('Closest to "Passwort": "Password" (wnd[0]/usr/lblPASS)'); // the label is fine
    // the hint helper itself, asked directly
    const direct = await describeScreen(sap, ['pwdPASS']);
    expect(direct).not.toContain('hunter2-secret');
  });
  add("is bounded: at most 25 texts are listed, and the whole block has a size limit", async () => {
    const many: Record<string, FakeElementSpec> = {};
    for (let i = 0; i < 150; i++) many[`wnd[0]/usr/lbl${i}`] = { type: 'GuiLabel', props: { text: `Label number ${i} ${'x'.repeat(200)}` } };
    const sap = await session(many);
    const message = await failure(() => sapExpect(sap.getByText('Address').first()).toExist(SHORT));
    const listed = message.slice(message.indexOf('On the screen now')).match(/\(wnd\[0\]\/usr\/lbl\d+\)/g) ?? [];
    expect(listed.length).toBeLessThanOrEqual(25);
    expect(listed.length).toBeGreaterThan(20);
    expect(message).toContain('texts (25 of 150)');
    expect(message.length).toBeLessThan(4_500);
    expect(message).toContain('...'); // long texts are shortened
    expect(message).not.toContain('x'.repeat(60));
  });
  add("is quick on a screen with many controls (the walk has a time budget)", async () => {
    const many: Record<string, FakeElementSpec> = {};
    for (let i = 0; i < 400; i++) many[`wnd[0]/usr/txtF${i}`] = { type: 'GuiTextField' };
    const sap = await session(many);
    const started = Date.now();
    await describeScreen(sap, ['x']);
    expect(Date.now() - started).toBeLessThan(5_000);
  });
  add("a control that is there passes with no screen walk, and a failing .not assertion (the control IS there) adds nothing", async () => {
    const sap = await session(customerScreen);
    await sapExpect(sap.getByText('Addresses')).toExist();
    const message = await failure(() => sapExpect(sap.getByText('Addresses')).not.toExist(SHORT));
    expect(message).not.toContain('On the screen now');
  });
  add("a failing text comparison on a control that exists is not \"missing\": no screen listing", async () => {
    const sap = await session(customerScreen);
    const message = await failure(() => sapExpect(sap.locator('wnd[0]/usr/txtNAME1')).toHaveText('Somebody else', SHORT));
    expect(message).toContain('ACME Corp');
    expect(message).not.toContain('On the screen now');
  });
  add("an action on a locator that matches nothing says the same (the message of the failed click / fill)", async () => {
    const fast = await SapGuiSession.attach(
      new FakeSapGui({ start: 'main', screens: [{ name: 'main', elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'Customer: Overview' } }, ...customerScreen } }] }),
      { timeoutMs: 300, pollMs: 10 },
    );
    const message = await failure(() => fast.getByText('Adresses').first().click());
    expect(message).toContain('no control matched text "Adresses" [0]');
    expect(message).toContain('On the screen now (wnd[0]): title "Customer: Overview"');
    expect(message).toContain('Closest to "Adresses": "Addresses" (wnd[0]/usr/lblADDR)');
  });
  add("keeps going when parts of the screen cannot be read: the failure message still comes through", async () => {
    const sap = await session(customerScreen);
    const broken = new Proxy(sap, {
      get: (target, key, receiver) => (key === 'statusBar' || key === 'peekProp' ? () => Promise.reject(new Error('RPC server unavailable')) : Reflect.get(target, key, receiver)),
    });
    await expect(describeScreen(broken, ['x'])).resolves.toContain('On the screen now');
  });
  add("contains either way, case-insensitive, or a small edit distance (a typo, a plural)", () => {
    expect(closeness('Address', 'Addresses')).toBe(0);
    expect(closeness('address data', 'ADDRESS')).toBe(0);
    expect(closeness('Custmer', 'Customer')).toBe(1);
    expect(closeness('Sold-To Party', 'Sold-to Prty')).toBeLessThanOrEqual(2);
    expect(closeness('Address', 'Material')).toBeUndefined();
    expect(closeness('', 'x')).toBeUndefined();
  });
  add("edit distance stops early once it is over the limit", () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('kitten', 'sitting', 1)).toBeGreaterThan(1);
    expect(editDistance('a', 'abcdefgh', 2)).toBeGreaterThan(2);
  });
}

// ===== tests/gui/hardening.spec.ts =====
function register_hardening(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const pw = pwExpectImpl;
  const expect = sapExpect;
  const root = path.resolve(__dirname, '../..');
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'saphard-'));
  async function withEnv(vars: Record<string, string | undefined>, run: () => Promise<void> | void): Promise<void> {
    const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
    const apply = (values: Record<string, string | undefined>) => {
      for (const [k, v] of Object.entries(values)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    };
    apply(vars);
    try {
      await run();
    } finally {
      apply(saved);
    }
  }
  const loadConfig = (env: Record<string, string | undefined>) => {
      const file = require.resolve('../../playwright.config');
      let config: { workers?: unknown; fullyParallel?: unknown } = {};
      const warnings: string[] = [];
      const warn = console.warn;
      console.warn = (...args: unknown[]) => void warnings.push(args.join(' '));
      return withEnv(env, () => {
        delete require.cache[file];
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        config = require(file).default;
      }).then(() => {
        console.warn = warn;
        return { config, warnings };
      });
    };
  const clean = { ENV: 'example', SAP_GUI_SIMULATOR: undefined, SAP_GUI_MODE: undefined, WORKERS: undefined, TEST_WORKER_INDEX: undefined };
  const attacher = () => {
      const attached: Array<{ name: string; path?: string; existedWhenAttached: boolean }> = [];
      return {
        attached,
        attach: async (name: string, options: { path?: string; body?: string }) => void attached.push({ name, path: options.path, existedWhenAttached: options.path ? fs.existsSync(options.path) : false }),
      };
    };
  const screenWith = async (elements: Record<string, { type: string; props?: Record<string, string | number | boolean> }>) => {
      const fake = new FakeSapGui({ start: 's', screens: [{ name: 's', context: { transaction: 'VA01', program: 'P', screen: '1' }, elements }] });
      return SapGuiSession.attach(fake, FAST);
    };
  const elements = { 'wnd[0]': { type: 'GuiMainWindow' }, 'wnd[0]/sbar': { type: 'GuiStatusbar' }, 'wnd[0]/usr/txtA': { type: 'GuiTextField' } };
  const truncating = (fake: FakeSapGui, keep: number): SapGuiTransport => ({
      close: () => fake.close(),
      request: (command) => fake.request(command.op === 'set' && command.prop === 'text' && command.id.endsWith('txtNAME') ? { ...command, value: String(command.value).slice(0, keep) } : command),
    });
  const leaving = (popup: boolean) =>
      new FakeSapGui({
        start: 'tx',
        screens: [
          { name: 'tx', elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'Create Order' } }, 'wnd[0]/tbar[0]/okcd': { type: 'GuiOkCodeField' }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } } },
          // what /n lands on: the start screen - with a "data will be lost" confirmation in front when the transaction had unsaved data
          {
            name: 'easyAccess',
            elements: {
              'wnd[0]': { type: 'GuiMainWindow', props: { text: 'SAP Easy Access' } },
              'wnd[0]/tbar[0]/okcd': { type: 'GuiOkCodeField' },
              ...(popup ? { 'wnd[1]': { type: 'GuiModalWindow', props: { text: 'Exit Create Order' } }, 'wnd[1]/usr/btnSPOP-OPTION1': { type: 'GuiButton', props: { text: 'Yes' } } } : {}),
              'wnd[0]/sbar': { type: 'GuiStatusbar' },
            },
            onPress: { 'wnd[1]/usr/btnSPOP-OPTION1': () => 'clean' },
          },
          { name: 'clean', elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'SAP Easy Access' } }, 'wnd[0]/tbar[0]/okcd': { type: 'GuiOkCodeField' }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } } },
        ],
      });
  const ci = fs.readFileSync(path.join(root, '.gitlab-ci.yml'), 'utf8');
  const job = (name: string) => ci.slice(ci.search(new RegExp(`^${name}:`, 'm'))).split(/\n(?=[a-z][\w-]*:|# ----)/)[0] as string;
  const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts as Record<string, string>;
  const script = path.join(root, 'scripts/min-executed.js');
  const report = (tests: Array<{ status: string; skip?: string }>) => {
      const file = path.join(tmp(), 'results.json');
      fs.writeFileSync(
        file,
        JSON.stringify({
          suites: [{ specs: [], suites: [{ specs: tests.map((t) => ({ tests: [{ status: t.status, annotations: t.skip ? [{ type: 'skip', description: t.skip }] : [], results: [{ status: t.status === 'skipped' ? 'skipped' : 'passed' }] }] })) }] }],
        }),
      );
      return file;
    };
  const run = (file: string, min: number) => spawnSync('node', [script, '--input', file, '--min', String(min)], { encoding: 'utf8' });
  add("the default (attach, real SAP) is one worker and no fully-parallel files", async () => {
    const { config, warnings } = await loadConfig(clean);
    pw(config.workers).toBe(1);
    pw(config.fullyParallel).toBe(false);
    pw(warnings).toEqual([]);
  });
  add("WORKERS=4 is ignored in attach mode - with a log line that says so", async () => {
    const { config, warnings } = await loadConfig({ ...clean, WORKERS: '4' });
    pw(config.workers).toBe(1);
    pw(warnings.join('\n')).toMatch(/WORKERS=4 ignored.*attach/);
  });
  add("WORKERS is honoured where every worker has its own SAP: the simulator, and mode=open", async () => {
    for (const own of [{ SAP_GUI_SIMULATOR: 'true' }, { SAP_GUI_MODE: 'open' }]) {
      const { config, warnings } = await loadConfig({ ...clean, ...own, WORKERS: '4' });
      pw(config.workers, JSON.stringify(own)).toBe('4');
      pw(warnings).toEqual([]);
    }
  });
  add("the sap fixture refuses attach mode with more than one worker, saying what to do", () => {
    const connection = new SapConnection({ sapGuiMode: 'attach', sapGuiTransport: undefined, sapGuiReuse: undefined });
    pw(() => connection.assertSessionNotShared(2)).toThrow(/SAP_GUI_MODE=attach with 2 workers.*same SAP GUI window.*--workers=1.*SAP_GUI_MODE=open/s);
    connection.assertSessionNotShared(1); // one worker is fine
  });
  add("... but not where each worker owns its SAP: a custom transport, the simulator, mode=open", async () => {
    const fake = () => new FakeSapGui({ start: 's', screens: [{ name: 's', elements: {} }] });
    new SapConnection({ sapGuiMode: 'attach', sapGuiTransport: fake, sapGuiReuse: undefined }).assertSessionNotShared(8);
    new SapConnection({ sapGuiMode: 'open', sapGuiTransport: undefined, sapGuiReuse: undefined }).assertSessionNotShared(8);
    await withEnv({ SAP_GUI_SIMULATOR: 'true' }, () => new SapConnection({ sapGuiMode: 'attach', sapGuiTransport: undefined, sapGuiReuse: undefined }).assertSessionNotShared(8));
    // and the mode comes from SAP_GUI_MODE when the option is not set
    await withEnv({ SAP_GUI_MODE: 'attach', SAP_GUI_SIMULATOR: undefined }, () =>
      pw(() => new SapConnection({ sapGuiMode: undefined, sapGuiTransport: undefined, sapGuiReuse: undefined }).assertSessionNotShared(3)).toThrow(/attach with 3 workers/),
    );
  });
  add("docs/ARCHITECTURE.md describes this (and no longer says one worker is merely \"the default and the safe choice\")", () => {
    const text = fs.readFileSync(path.join(root, 'docs/ARCHITECTURE.md'), 'utf8');
    pw(text).toContain('workers: 1');
    pw(text).toContain('refuses');
    pw(text).not.toContain('one worker is the default and the safe choice');
  });
  add("evidence is written under the configured results folder (not os.tmpdir()) ...", async () => {
    const dir = path.join(tmp(), 'evidence');
    const { fake } = await demoSession();
    const sap = await SapGuiSession.attach(fake, { ...FAST, evidenceDir: dir });
    const file = await sap.evidence('after search');
    pw(file).toBeDefined();
    pw(path.dirname(file as string)).toBe(dir);
    pw(fs.existsSync(file as string)).toBe(true);
  });
  add("... and the default is test-results/sap-evidence under the working directory", async () => {
    const { sap } = await demoSession();
    pw(sap.screenshotDir()).toBe(path.resolve('test-results', 'sap-evidence'));
  });
  add("falls back to the temp folder only when the results folder cannot be created", async () => {
    const blocker = path.join(tmp(), 'blocker');
    fs.writeFileSync(blocker, 'a file where a folder is needed');
    const { fake } = await demoSession();
    const sap = await SapGuiSession.attach(fake, { ...FAST, evidenceDir: path.join(blocker, 'sub') });
    pw(sap.screenshotDir()).toBe(os.tmpdir());
  });
  add("requested evidence is attached and then DELETED", async () => {
    const dir = path.join(tmp(), 'evidence');
    const { fake } = await demoSession();
    const sap = await SapGuiSession.attach(fake, { ...FAST, evidenceDir: dir });
    const file = (await sap.evidence('one')) as string;
    const report = attacher();
    await attachDiagnostics(sap, report, 'failure', false);
    pw(report.attached).toEqual([{ name: 'sap-evidence: one', path: file, existedWhenAttached: true }]);
    pw(fs.existsSync(file)).toBe(false); // the report holds its own copy; the screenshot of a business screen is not left behind
  });
  add("the failure screenshot is attached and deleted too, and nothing is left in the folder", async () => {
    const dir = path.join(tmp(), 'evidence');
    const { fake } = await demoSession();
    const sap = await SapGuiSession.attach(fake, { ...FAST, evidenceDir: dir });
    const report = attacher();
    await attachDiagnostics(sap, report, 'failure', true);
    const shot = report.attached.find((a) => a.name === 'sap-screenshot');
    pw(shot?.existedWhenAttached).toBe(true);
    pw(fs.readdirSync(dir)).toEqual([]);
  });
  add("evidence that was never attached (the fixture failed first) is deleted when the next test resets the session", async () => {
    const dir = path.join(tmp(), 'evidence');
    const { fake } = await demoSession();
    const sap = await SapGuiSession.attach(fake, { ...FAST, evidenceDir: dir });
    const file = (await sap.evidence('orphan')) as string;
    sap.resetDiagnostics();
    pw(fs.existsSync(file)).toBe(false);
  });
  add("by default the script is written to a temp file and run with Bypass (documented), and removed afterwards", () => {
    const dir = tmp();
    const { args, cleanup } = bridgeInvocation({}, dir);
    pw(args).toEqual(expect.arrayContaining(['-ExecutionPolicy', 'Bypass', '-File']));
    const script = args[args.length - 1] as string;
    pw(path.dirname(script)).toBe(dir);
    pw(fs.readFileSync(script, 'ascii')).toBe(BRIDGE_SCRIPT);
    cleanup();
    pw(fs.existsSync(script)).toBe(false);
  });
  add("SAP_GUI_POWERSHELL_SCRIPT_DIR: an approved copy is run as it is, and the machine policy is left alone (no Bypass)", () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'sap-gui-bridge.ps1'), BRIDGE_SCRIPT.replace(/\n/g, '\r\n'), 'ascii'); // CRLF, as a Windows editor saves it
    const { args } = bridgeInvocation({ scriptDir: dir });
    pw(args).not.toContain('Bypass');
    pw(args).not.toContain('-ExecutionPolicy');
    pw(args.slice(-2)).toEqual(['-File', path.join(dir, 'sap-gui-bridge.ps1')]);
  });
  add("a code-signed copy (signature block appended) is accepted", () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'sap-gui-bridge.ps1'), `${BRIDGE_SCRIPT}\n# SIG # Begin signature block\n# MIIFakeSignatureBytes==\n# SIG # End signature block\n`, 'ascii');
    pw(() => bridgeInvocation({ scriptDir: dir })).not.toThrow();
  });
  add("a stale or edited copy is refused (a signed script that no longer matches what the framework sends commands to)", () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'sap-gui-bridge.ps1'), `${BRIDGE_SCRIPT}\nStart-Process calc.exe\n`, 'ascii');
    pw(() => bridgeInvocation({ scriptDir: dir })).toThrow(/not the bridge script this version of the framework ships.*--print-bridge/s);
  });
  add("code hidden after a fake signature marker is NOT ignored: the copy is refused", () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'sap-gui-bridge.ps1'), `${BRIDGE_SCRIPT}\n# SIG # Begin signature block\n# MIIFakeSignatureBytes==\nStart-Process calc.exe\n# SIG # End signature block\n`, 'ascii');
    pw(() => bridgeInvocation({ scriptDir: dir })).toThrow(/not the bridge script this version of the framework ships/);
    fs.writeFileSync(path.join(dir, 'sap-gui-bridge.ps1'), `${BRIDGE_SCRIPT}\n# SIG # Begin signature block\nStart-Process calc.exe\n`, 'ascii');
    pw(() => bridgeInvocation({ scriptDir: dir })).toThrow(/not the bridge script this version of the framework ships/);
  });
  add("a missing copy says how to create it", () => {
    pw(() => bridgeInvocation({ scriptDir: tmp() })).toThrow(/does not exist.*--print-bridge \| Out-File -Encoding ascii/s);
  });
  add("both the protect and the unprotect script set the console encodings first (a mangled password counts as a failed logon)", async () => {
    const dir = tmp();
    const scripts: string[] = [];
    const run = (script: string) => {
      scripts.push(script);
      return { status: 0, stdout: 'QUJD', stderr: '' };
    };
    storeDpapiSecret('SAP_PASSWORD', 'Grüße-€', { dir, run, platform: 'win32' });
    await dpapiSecrets({ dir, run, platform: 'win32' }).get('SAP_PASSWORD');
    pw(scripts).toHaveLength(2);
    for (const script of scripts) {
      pw(script).toContain('[Console]::InputEncoding = $u');
      pw(script).toContain('[Console]::OutputEncoding = $u');
      pw(script).toContain('UTF8Encoding($false)');
      pw(script.indexOf('InputEncoding')).toBeLessThan(script.indexOf('ProtectedData')); // before any data moves
    }
    pw(BRIDGE_SCRIPT).toContain('[Console]::InputEncoding = $utf8'); // the bridge's own, which this mirrors
  });
  add("toMatchScreenContract refuses to UPDATE a baseline when CI is set (env and option)", async () => {
    const dir = tmp();
    const sap = await screenWith(elements);
    for (const via of ['env', 'option'] as const) {
      await withEnv({ CI: 'true', SAP_GUI_UPDATE_CONTRACTS: via === 'env' ? 'true' : undefined }, async () => {
        const error = await (expect(sap) as unknown as { toMatchScreenContract(n: string, o: object): Promise<void> })
          .toMatchScreenContract('va01', { dir, ...(via === 'option' ? { update: true } : {}) })
          .catch((e: unknown) => e as Error);
        pw((error as Error).message, via).toMatch(/Refusing to update the screen contract "va01" in CI/);
        pw(fs.existsSync(path.join(dir, 'va01.contract.json')), via).toBe(false);
      });
    }
  });
  add("negative control: outside CI the same update writes the baseline; CI=false counts as not CI", async () => {
    const dir = tmp();
    const sap = await screenWith(elements);
    for (const ci of [undefined, 'false', '0']) {
      await withEnv({ CI: ci, SAP_GUI_UPDATE_CONTRACTS: 'true' }, async () => {
        await expect(sap).toMatchScreenContract('va01', { dir });
      });
      pw(fs.existsSync(path.join(dir, 'va01.contract.json')), String(ci)).toBe(true);
      fs.rmSync(path.join(dir, 'va01.contract.json'));
    }
    pw(await captureContract(sap, 'x')).toBeTruthy();
  });
  add("fill: with checkMaxLength on, a value SAP silently cut short or discarded is an error naming what the field holds", async () => {
    const { fake } = await demoSession();
    const sap = await SapGuiSession.attach(truncating(fake, 3), FAST);
    await pw(sap.getByLabel('Name').fill('Abcde', { checkMaxLength: true })).rejects.toThrow(/SAP did not accept "Abcde".*now holds "Abc"/);
    const none = await SapGuiSession.attach(truncating(fake, 0), FAST);
    await pw(none.getByLabel('Name').fill('Ab', { checkMaxLength: true })).rejects.toThrow(/now holds ""/);
  });
  add("negative control: without checkMaxLength nothing is read back (the documented trade-off), and an accepted value passes", async () => {
    const { fake } = await demoSession();
    const sap = await SapGuiSession.attach(truncating(fake, 3), FAST);
    await sap.getByLabel('Name').fill('Abcde'); // silently truncated, as before
    const ok = await demoSession();
    await ok.sap.getByLabel('Name').fill('Okay', { checkMaxLength: true });
    pw(await ok.sap.getText('wnd[0]/usr/txtNAME')).toBe('Okay');
  });
  add("fill: reformatting by SAP (case, leading zeros) is not a failure, and a password is never read back", async () => {
    const { fake } = await demoSession();
    const upcasing: SapGuiTransport = { close: () => fake.close(), request: (c) => fake.request(c.op === 'set' && c.prop === 'text' && c.id.endsWith('txtNAME') ? { ...c, value: String(c.value).toUpperCase() } : c) };
    const sap = await SapGuiSession.attach(upcasing, FAST);
    await sap.getByLabel('Name').fill('abc', { checkMaxLength: true });
    const reads: string[] = [];
    const spy: SapGuiTransport = { close: () => fake.close(), request: (c) => (c.op === 'get' && c.id.endsWith('pwdPASS') && c.prop === 'text' && reads.push(c.prop), fake.request(c)) };
    await (await SapGuiSession.attach(spy, FAST)).getByLabel('Password').fill('secret', { checkMaxLength: true });
    pw(reads).toEqual([]);
  });
  add("home() re-checks for a pop-up after /n: one still in front means the session is NOT home, and it says what to do", async () => {
    const sap = await SapGuiSession.attach(leaving(true), FAST);
    await pw(sap.home()).rejects.toThrow(/pop-up "Exit Create Order" is still in front after \/n.*sap\.onPopup/s);
  });
  add("... a registered pop-up handler answers it, and home() then completes", async () => {
    const fake = leaving(true);
    const sap = await SapGuiSession.attach(fake, FAST);
    sap.onPopup('leave transaction', { title: /Exit/ }, (s) => s.press('wnd[1]/usr/btnSPOP-OPTION1'));
    await sap.home();
    pw(fake.currentScreen).toBe('clean');
  });
  add("negative control: nothing in front after /n, home() is fine", async () => {
    const sap = await SapGuiSession.attach(leaving(false), FAST);
    await sap.home();
  });
  add("test:smoke and test:framework generate the features first and fail when too few tests executed", () => {
    for (const name of ['test:smoke', 'test:framework']) {
      pw(scripts[name], name).toMatch(/^bddgen && playwright test /);
      pw(scripts[name], name).toMatch(/node scripts\/min-executed\.js --min \d+$/);
    }
    pw(scripts['test:bdd']).toMatch(/^bddgen && playwright test --project=bdd .*min-executed/);
  });
  add("the build job type-checks (tests and steps, not just src)", () => {
    pw(job('build')).toContain('npm run typecheck');
    pw(scripts.typecheck).toContain('tsc --noEmit');
  });
  add("the Allure pages job needs Java: it checks for it and for results, and publishes only when both exist", () => {
    const pages = job('pages');
    pw(pages).toContain('command -v java');
    pw(pages).toContain('ls -A allure-results');
    pw(pages).toContain('allure generate allure-results --clean -o public');
    pw(pages.indexOf('command -v java')).toBeLessThan(pages.indexOf('allure generate'));
  });
  add("a conformance job exists as a manual/scheduled template, allowed to fail, and marked NOT VERIFIED - and the CLI it runs exists", () => {
    const conformance = job('sapgui-conformance');
    pw(conformance).toContain('allow_failure: true');
    pw(conformance).toContain('npm run conformance');
    pw(conformance).toMatch(/when: manual/);
    pw(conformance).toContain('$CI_PIPELINE_SOURCE == "schedule"');
    pw(ci).toMatch(/NOT VERIFIED: nobody has run this job/);
    pw(scripts.conformance).toBe('node dist/cli/doctor.js --conformance');
    pw(fs.readFileSync(path.join(root, 'src/cli/doctor.ts'), 'utf8')).toContain("'--conformance'");
  });
  add("the main test job says where the JDK skip count shows up", () => {
    pw(ci).toMatch(/skipped \dx: needs a JDK/);
    pw(fs.readFileSync(path.join(__dirname, 'internal-transports.ts'), 'utf8')).toContain('min-executed');
  });
  add("passes with enough executed tests and prints the skip reasons with their counts", () => {
    const result = run(report([{ status: 'expected' }, { status: 'expected' }, { status: 'skipped', skip: 'needs a JDK' }, { status: 'skipped', skip: 'needs a JDK' }, { status: 'flaky' }]), 3);
    pw(result.status).toBe(0);
    pw(result.stdout).toContain('3 executed, 2 skipped, 0 failed');
    pw(result.stdout).toContain('skipped 2x: needs a JDK');
  });
  add("fails an all-skipped run (Playwright itself exits 0 for it)", () => {
    const result = run(report([{ status: 'skipped', skip: 'needs a JDK' }, { status: 'skipped', skip: 'needs a JDK' }]), 1);
    pw(result.status).toBe(1);
    pw(result.stderr).toContain('only 0 test(s) executed, expected at least 1');
  });
  add("fails when a test failed, and exits 2 without a report", () => {
    pw(run(report([{ status: 'expected' }, { status: 'unexpected' }]), 1).status).toBe(1);
    pw(run(path.join(tmp(), 'missing.json'), 1).status).toBe(2);
  });
}

// ===== tests/gui/javaBridge.spec.ts =====
function register_javaBridge(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const expect = pwExpectImpl;
  const root = path.resolve(__dirname, '../..');
  const javac = spawnSync('javac', ['-version'], { encoding: 'utf8' });
  const javacMajor = (() => {
    const version = /javac\s+(?:1\.)?(\d+)/.exec(`${javac.stdout}${javac.stderr}`);
    return /javac\s+1\./.test(`${javac.stdout}${javac.stderr}`) ? 8 : version ? Number(version[1]) : 0;
  })();
  const hasJdk = javac.status === 0 && javacMajor >= 9 && spawnSync('java', ['-version']).status === 0;
  let classes = '';
  const start = (extraArgs: string[] = []) => ProcessTransport.start({ command: 'java', args: ['-cp', classes, ...extraArgs, 'SapBridge'], label: 'Java', requestTimeoutMs: 5000, startupTimeoutMs: 15_000 });
  async function attached(): Promise<SapGuiTransport> {
    const transport = await start();
    await transport.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    return transport;
  }
  hooks.beforeAll = () => {
  classes = fs.mkdtempSync(path.join(os.tmpdir(), 'sapbridge-java-'));
  const stubs = (function walk(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.java') ? [path.join(dir, e.name)] : []));
  })(path.join(__dirname, '../../tests/gui/bridges/jacob-stub'));
  const sources = fs.readdirSync(path.join(root, 'bridge/jacob/src')).map((f) => path.join(root, 'bridge/jacob/src', f));
  const compile = spawnSync('javac', ['--release', '8', '-encoding', 'UTF-8', '-d', classes, ...stubs, ...sources], { encoding: 'utf8' });
  if (compile.status !== 0) throw new Error(`the Java bridge does not compile:\n${compile.stderr}`);
};
  if (!hasJdk) hooks.skipReason = 'needs a JDK 9 or later (javac and java on PATH; javac --release is not in JDK 8) - the Java/JACOB bridge helper was NOT exercised';
  add("starts, says ready, answers ping, and quits cleanly", async () => {
    const transport = await start();
    expect(await transport.request({ op: 'ping' })).toBe('pong');
    await transport.close();
  });
  add("passes the conformance suite (the same one every transport must pass)", async () => {
    const transport = await attached();
    const report = await runConformance(transport, { write: true });
    await transport.close();
    expect(report.results.filter((r) => r.status === 'fail').map((r) => `${r.id}: ${r.detail}`)).toEqual([]);
    expect(report.passed).toBeGreaterThanOrEqual(15);
  });
  add("a missing control is NOT_FOUND, any other failure is ERROR - the codes the retry logic relies on", async () => {
    const transport = await attached();
    const missing = (await transport.request({ op: 'get', id: 'wnd[0]/usr/nope', prop: 'text' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(missing.code).toBe('NOT_FOUND');
    const other = (await transport.request({ op: 'get', id: 'wnd[0]', prop: 'noSuchProperty' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(other.code).toBe('ERROR');
    const unknownOp = (await transport.request({ op: 'frobnicate' } as never).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(unknownOp.code).toBe('ERROR');
    expect(unknownOp.message).toContain('Unknown op');
    expect(await transport.request({ op: 'ping' })).toBe('pong'); // still alive
    await transport.close();
  });
  add("NOT_FOUND does not depend on the wording: the (German) message of a failed FindById is classified by the failure, not its text", async () => {
    const transport = await attached();
    const missing = (await transport.request({ op: 'get', id: 'wnd[0]/usr/nope', prop: 'text' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(missing.message).toContain('konnte mit der ID nicht gefunden werden'); // the stub's FindById speaks German
    expect(missing.message).not.toContain('could not be found');
    expect(missing.code).toBe('NOT_FOUND');
    expect(await transport.request({ op: 'exists', id: 'wnd[0]/usr/nope' })).toBe(false);
    await transport.close();
  });
  add("a dead COM connection is SESSION_LOST (by HRESULT), and `exists` does not turn it into \"false\"", async () => {
    const transport = await attached();
    const dead = (await transport.request({ op: 'get', id: 'wnd[0]/usr/txtDEAD', prop: 'text' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(dead.code).toBe('SESSION_LOST');
    const exists = (await transport.request({ op: 'exists', id: 'wnd[0]/usr/txtDEAD' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(exists).toBeInstanceOf(SapGuiTransportError); // used to be `false`: a dead session looked like a missing control
    expect(exists.code).toBe('SESSION_LOST');
    expect(await transport.request({ op: 'ping' })).toBe('pong');
    await transport.close();
  });
  add("`progress` reports the round-trip counter, the screen and the window count", async () => {
    const transport = await attached();
    expect(await transport.request({ op: 'progress' })).toEqual({ roundTrips: 3, transaction: '', program: 'SAPMSYST', screen: '0100', title: 'Stub SAP', windows: 1 });
    await transport.close();
  });
  add("non-ASCII text survives the pipes in both directions (UTF-8 end to end)", async () => {
    const transport = await attached();
    const text = 'Grüße ✓ € é';
    await transport.request({ op: 'set', id: 'wnd[0]/usr/txtRSYST-BNAME', prop: 'text', value: text });
    expect(await transport.request({ op: 'get', id: 'wnd[0]/usr/txtRSYST-BNAME', prop: 'text' })).toBe(text);
    await transport.close();
  });
  add("chained access, find by label, and info work", async () => {
    const transport = await attached();
    expect(await transport.request({ op: 'get', id: 'wnd[0]', prop: 'count', via: [{ member: 'children' }] })).toBeGreaterThan(0);
    const ids = (await transport.request({ op: 'find', criteria: { root: 'wnd[0]', label: 'user' } })) as string[];
    expect(ids).toEqual(['/app/con[0]/ses[0]/wnd[0]/usr/txtRSYST-BNAME']);
    expect(await transport.request({ op: 'info', id: 'wnd[0]/usr/pwdRSYST-BCODE' })).toMatchObject({ type: 'GuiPasswordField', changeable: true });
    expect(await transport.request({ op: 'context' })).toMatchObject({ system: 'STUB', user: 'TESTUSER', program: 'SAPMSYST', responseMs: 12 });
    await transport.close();
  });
  add("whole numbers are sent to COM as 32-bit integers (SAP rejects 64-bit)", async () => {
    const transport = await attached();
    await transport.request({ op: 'set', id: 'wnd[0]/usr/txtRSYST-BNAME', prop: 'caretPosition', value: 5 });
    expect(await transport.request({ op: 'get', id: 'wnd[0]/usr/txtRSYST-BNAME', prop: 'caretPosition' })).toBe(5);
    await transport.close();
  });
  add("a malformed line does not kill the bridge", async () => {
    const transport = await attached();
    // not reachable through request(); write straight to the process through a fresh raw spawn instead
    const raw = spawnSync('java', ['-cp', classes, 'SapBridge'], { input: 'this is not json\n{"rid":1,"op":"ping"}\n{"rid":2,"op":"quit"}\n', encoding: 'utf8' });
    expect(raw.stdout).toContain('"value":"pong"');
    expect(raw.stdout).toContain('"ok":false'); // the malformed line got an error reply
    await transport.close();
  });
  add("stdout carries only protocol lines: a library printing to stdout cannot corrupt it", () => {
    const raw = spawnSync('java', ['-cp', classes, 'SapBridge'], { input: '{"rid":1,"op":"ping"}\n{"rid":2,"op":"quit"}\n', encoding: 'utf8' });
    for (const line of raw.stdout.trim().split('\n')) expect(() => JSON.parse(line)).not.toThrow();
  });
  add("a bridge that cannot start (bad classpath) fails with Java's own message", async () => {
    const error = (await ProcessTransport.start({ command: 'java', args: ['-cp', os.tmpdir(), 'SapBridge'], label: 'Java', startupTimeoutMs: 8000 }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(error.code).toBe('BRIDGE_EXITED');
    expect(error.message).toMatch(/Java bridge exited.*(NoClassDefFound|ClassNotFound|Could not find or load main class)/s);
  });
  add("SapGuiSession: locate by label, fill, read, health, context", async () => {
    const transport = await start();
    const sap = await SapGuiSession.attach(transport, { timeoutMs: 5000, pollMs: 20 });
    await sap.getByLabel('User').fill('TESTUSER');
    expect(await sap.getByLabel('User').text()).toBe('TESTUSER');
    expect(sap.currentContext).toMatchObject({ system: 'STUB', user: 'TESTUSER' });
    expect(await sap.healthCheck()).toBe(true);
    await sap.close();
  });
  add("missing jar / DLL are named with the setting that controls them", async () => {
    const error = (await JavaTransport.start({ bridgeJar: '/nope/sap-bridge.jar', jacobJar: '/nope/jacob.jar', jacobDll: '/nope/jacob.dll' }).catch((e: unknown) => e)) as Error;
    expect(error.message).toContain('bridge jar (SAP_GUI_BRIDGE_JAR) was not found: /nope/sap-bridge.jar');
    expect(error.message).toContain('bridge/jacob/README.md');
    const unconfigured = (await JavaTransport.start({ bridgeJar: '', jacobJar: '', jacobDll: '' }).catch((e: unknown) => e)) as Error;
    expect(unconfigured.message).toContain('is not configured');
  });
}

// ===== tests/gui/processTransport.spec.ts =====
function register_processTransport(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const expect = pwExpectImpl;
  const processOf = (transport: ProcessTransport) => (transport as unknown as { child: import('node:child_process').ChildProcess }).child;
  const exited = (transport: ProcessTransport) => new Promise<void>((resolve) => (processOf(transport).exitCode !== null || processOf(transport).signalCode !== null ? resolve() : processOf(transport).once('exit', () => resolve())));
  const bridge = path.resolve(__dirname, '../../tests/gui/bridges/standInBridge.js');
  const start = (env: NodeJS.ProcessEnv = {}, extra: { requestTimeoutMs?: number; startupTimeoutMs?: number; quitTimeoutMs?: number; cleanup?: () => void } = {}) =>
    ProcessTransport.start({ command: process.execPath, args: [bridge], label: 'Stand-in', env: { ...process.env, ...env }, requestTimeoutMs: 2000, startupTimeoutMs: 3000, ...extra });
  add("starts when the bridge says ready, answers requests, and closes cleanly (cleanup runs once)", async () => {
    let cleanups = 0;
    const transport = await start({}, { cleanup: () => void cleanups++ });
    expect(await transport.request({ op: 'ping' })).toBe('pong');
    expect(await transport.request({ op: 'busy' })).toBe(false);
    await transport.close();
    expect(cleanups).toBe(1);
  });
  add("a null result comes back as null, a structured one intact", async () => {
    const transport = await start();
    expect(await transport.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 })).toBeNull();
    expect(await transport.request({ op: 'context' })).toMatchObject({ system: 'FAKE', transaction: '' });
    await transport.close();
  });
  add("a failure carries the bridge's message, and NOT_FOUND keeps its code (the retry logic depends on it)", async () => {
    const transport = await start();
    await transport.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    const missing = (await transport.request({ op: 'get', id: 'wnd[0]/usr/nope', prop: 'text' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(missing).toBeInstanceOf(SapGuiTransportError);
    expect(missing.code).toBe('NOT_FOUND');
    expect(missing.message).toContain('could not be found');
    await transport.close();
  });
  add("a dead COM connection comes back as SESSION_LOST (not ERROR, not a retryable NOT_FOUND)", async () => {
    const transport = await start({ BRIDGE_SESSION_LOST_OP: 'busy' });
    const error = (await transport.request({ op: 'busy' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(error.code).toBe('SESSION_LOST');
    expect(await transport.request({ op: 'ping' })).toBe('pong');
    await transport.close();
  });
  add("NOT_FOUND is decided by the bridge's code, not by the (localised) wording of the message", async () => {
    const transport = await start({ BRIDGE_NOT_FOUND_TEXT: 'Das Steuerelement konnte nicht gefunden werden' });
    await transport.request({ op: 'attach', connectionIndex: 0, sessionIndex: 0 });
    const missing = (await transport.request({ op: 'get', id: 'wnd[0]/usr/nope', prop: 'text' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(missing.code).toBe('NOT_FOUND');
    expect(missing.message).toBe('Das Steuerelement konnte nicht gefunden werden');
    await transport.close();
  });
  add("replies are matched to their requests even when they arrive out of order", async () => {
    const transport = await start({ BRIDGE_DELAY_OPS: 'ping:300' });
    const [slow, fast] = await Promise.all([transport.request({ op: 'ping' }), transport.request({ op: 'busy' })]);
    expect(slow).toBe('pong');
    expect(fast).toBe(false);
    await transport.close();
  });
  add("a non-JSON line is ignored, not fatal", async () => {
    const transport = await start({ BRIDGE_JUNK: '1' });
    expect(await transport.request({ op: 'ping' })).toBe('pong');
    await transport.close();
  });
  add("a bridge that never says ready fails to start with a TIMEOUT and is cleaned up exactly once", async () => {
    let cleanups = 0;
    const error = (await start({ BRIDGE_NO_READY: '1' }, { startupTimeoutMs: 300, cleanup: () => void cleanups++ }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(error.code).toBe('TIMEOUT');
    expect(error.message).toContain('did not become ready within 300ms');
    expect(cleanups).toBe(1);
  });
  add("a startup failure costs the startup timeout, not the startup timeout plus a 60 s `quit` wait", async () => {
    test.setTimeout(15_000);
    // the bridge neither says ready nor answers `quit`: asking it to quit politely used to cost one more request timeout (+3 s kill delay)
    const startedAt = Date.now();
    const error = (await start({ BRIDGE_NO_READY: '1', BRIDGE_HANG_OPS: 'quit' }, { startupTimeoutMs: 300, requestTimeoutMs: 60_000 }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(error.code).toBe('TIMEOUT');
    expect(Date.now() - startedAt).toBeLessThan(3_000);
  });
  add("a request the bridge never answers times out and says SAP may be blocked by a dialog", async () => {
    const transport = await start({ BRIDGE_HANG_OPS: 'busy' }, { requestTimeoutMs: 300 });
    const error = (await transport.request({ op: 'busy' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(error.code).toBe('TIMEOUT');
    expect(error.message).toMatch(/no reply to "busy" within 300ms.*dialog/);
    await transport.close();
  });
  add("after a timeout the bridge is killed, pending requests fail at once and later ones do not wait again", async () => {
    const transport = await start({ BRIDGE_HANG_OPS: 'busy' }, { requestTimeoutMs: 400 });
    const first = transport.request({ op: 'busy' }).catch((e: unknown) => e);
    await new Promise((resolve) => setTimeout(resolve, 200));
    const second = transport.request({ op: 'busy' }).catch((e: unknown) => e); // would time out at ~600 ms on its own
    expect(((await first) as SapGuiTransportError).code).toBe('TIMEOUT');
    const stopped = (await second) as SapGuiTransportError;
    expect(stopped.code).toBe('BRIDGE_EXITED');
    expect(stopped.message).toContain('was stopped');
    const startedAt = Date.now();
    const later = (await transport.request({ op: 'ping' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(later.code).toBe('BRIDGE_EXITED');
    expect(Date.now() - startedAt).toBeLessThan(200); // failed immediately, no second request timeout
    await exited(transport); // the hung process is gone, not left holding the SAP session
    await transport.close();
  });
  add("a bridge that closed its input does not crash the test run with an uncaught EPIPE: the request fails with a clear error", async () => {
    const transport = await start({ BRIDGE_CLOSE_STDIN: '1' }, { requestTimeoutMs: 1500 });
    await new Promise((resolve) => setTimeout(resolve, 300)); // let the bridge close its end
    const error = (await transport.request({ op: 'ping' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(error).toBeInstanceOf(SapGuiTransportError);
    expect(error.code).toBe('BRIDGE_EXITED');
    expect(error.message).toMatch(/closed its input|could not send/);
    await exited(transport); // killed
    await transport.close();
  });
  add("close() asks the bridge to quit for 2 s at most, then kills it - not a 60 s request timeout", async () => {
    test.setTimeout(15_000);
    const transport = await start({ BRIDGE_HANG_OPS: 'quit' }, { requestTimeoutMs: 60_000, quitTimeoutMs: 300 });
    const startedAt = Date.now();
    await transport.close();
    expect(Date.now() - startedAt).toBeLessThan(3_000);
    await exited(transport);
  });
  add("the default quit timeout is short (2 s), whatever the request timeout is", async () => {
    test.setTimeout(15_000);
    const transport = await start({ BRIDGE_HANG_OPS: 'quit' }, { requestTimeoutMs: 60_000 });
    const startedAt = Date.now();
    await transport.close();
    expect(Date.now() - startedAt).toBeLessThan(5_000);
  });
  add("a bridge that dies mid-request fails that request with its stderr, and every later one fast", async () => {
    const transport = await start({ BRIDGE_CRASH_OP: 'exists' });
    const died = (await transport.request({ op: 'exists', id: 'wnd[0]' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(died.code).toBe('BRIDGE_EXITED');
    expect(died.message).toContain('Stand-in bridge exited (code 3)');
    expect(died.message).toContain('stand-in bridge crashed on exists');
    const later = (await transport.request({ op: 'ping' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(later.code).toBe('BRIDGE_EXITED');
    await transport.close(); // closing a dead transport is fine
  });
  add("a program that cannot be started is reported as such", async () => {
    const error = (await ProcessTransport.start({ command: '/definitely/not/a/program', args: [], label: 'Ghost' }).catch((e: unknown) => e)) as SapGuiTransportError;
    expect(error.code).toBe('BRIDGE_EXITED');
    expect(error.message).toContain('could not start Ghost');
  });
  add("close is idempotent", async () => {
    const transport = await start();
    await transport.close();
    await expect(transport.close()).resolves.toBeUndefined();
  });
  add("SapGuiSession drives the simulator through a real child process: logon, locate, act, read", async () => {
    const transport = await start();
    const sap = await SapGuiSession.attach(transport, { timeoutMs: 3000, pollMs: 10 });
    await sap.getByLabel('User').fill('TESTUSER');
    await sap.getByLabel('Password').fill('correct-horse');
    await sap.getByLabel('Client').fill('100');
    await sap.sendVKey(0);
    expect(await sap.getText('wnd[0]')).toBe('SAP Easy Access');
    expect(sap.currentContext).toMatchObject({ transaction: 'SESSION_MANAGER' });
    expect(await sap.healthCheck()).toBe(true);
    await sap.close();
  });
  add("a lost bridge is visible as an unhealthy session", async () => {
    const transport = await start({ BRIDGE_CRASH_OP: 'busy' });
    const sap = await SapGuiSession.attach(transport, { timeoutMs: 1000, pollMs: 10, trackContext: false });
    expect(await sap.healthCheck()).toBe(false);
  });
}

// ===== tests/gui/remoteSelection.spec.ts =====
function register_remoteSelection(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const expect = pwExpectImpl;
  const run = promisify(execFile);
  const root = path.resolve(__dirname, '../..');
  const connection = (mode: 'attach' | 'open' = 'attach') => new SapConnection({ sapGuiMode: mode, sapGuiTransport: undefined, sapGuiReuse: undefined });
  let r: Rig | undefined;
  const doctor = (env: Record<string, string>, ...args: string[]) =>
      run(process.execPath, [path.join(root, 'dist/cli/doctor.js'), ...args], { cwd: os.tmpdir(), env: { ...process.env, SAP_GUI_SIMULATOR: 'false', ...env }, timeout: 40_000 }).then(
        (out) => ({ code: 0, out: out.stdout + out.stderr }),
        (e: { code: number; stdout: string; stderr: string }) => ({ code: e.code, out: e.stdout + e.stderr }),
      );
  hooks.afterEach = async () => {
  await releaseRemoteHost().catch(() => undefined);
  await r?.done();
  r = undefined;
};
  add("\"remote\" is accepted in any case; anything else is refused with the three valid values", async () => {
    await withEnv({ SAP_GUI_TRANSPORT: 'remote' }, () => expect(selectedTransport()).toBe('remote'));
    await withEnv({ SAP_GUI_TRANSPORT: 'REMOTE' }, () => expect(selectedTransport()).toBe('remote'));
    await withEnv({ SAP_GUI_TRANSPORT: 'java' }, () => expect(selectedTransport()).toBe('java'));
    await withEnv({ SAP_GUI_TRANSPORT: undefined }, () => expect(selectedTransport()).toBe('powershell'));
    await withEnv({ SAP_GUI_TRANSPORT: 'rdp' }, () => expect(() => selectedTransport()).toThrow('SAP_GUI_TRANSPORT must be "powershell", "java" or "remote" (found "rdp")'));
  });
  add("remote without REMOTE_ENABLED says what to set, and leaves nothing remembered", async () => {
    await withEnv({ SAP_GUI_TRANSPORT: 'remote', REMOTE_ENABLED: undefined }, async () => {
      await expect(startRealTransport()).rejects.toThrow(/SAP_GUI_TRANSPORT=remote needs the remote desktop host: set REMOTE_ENABLED=true/);
    });
  });
  add("starts the bridge on the stand-in host, names the transport, and release() leaves no process and no half-closed host", async () => {
    r = await rig();
    await withEnv(remoteEnv(r.dir), async () => {
      const started = await startRealTransport();
      expect(started.name).toBe('PowerShell on the remote desktop host');
      expect(started.release).toBeDefined();
      expect(await started.transport.request({ op: 'ping' })).toBe('pong');
      expect(liveChildren(r!)).toBe(1);
      await started.transport.close();
      expect(liveChildren(r!)).toBe(0);
      await started.release!();
      // a second start connects afresh through a new RemoteHost instead of finding a closed one
      const again = await startRealTransport();
      expect(await again.transport.request({ op: 'ping' })).toBe('pong');
      await again.transport.close();
      await again.release!();
      expect(liveChildren(r!)).toBe(0);
    });
  });
  add("DENIED (REMOTE_ALLOW without sap) names REMOTE_ALLOW; fixing it works at once - the failure is not remembered", async () => {
    r = await rig();
    await withEnv({ ...remoteEnv(r.dir), REMOTE_ALLOW: 'http,db' }, async () => {
      await expect(startRealTransport()).rejects.toThrow(/REMOTE_ALLOW must include "sap"/);
    });
    await withEnv({ ...remoteEnv(r.dir), REMOTE_ALLOW: 'http,db,sap' }, async () => {
      const started = await startRealTransport();
      expect(await started.transport.request({ op: 'ping' })).toBe('pong');
      await started.transport.close();
      await started.release!();
    });
  });
  add("one worker only, in every mode - but not for the simulator or a custom transport", async () => {
    await withEnv({ SAP_GUI_TRANSPORT: 'remote', SAP_GUI_SIMULATOR: 'false' }, async () => {
      for (const mode of ['attach', 'open'] as const) {
        expect(() => connection(mode).assertSessionNotShared(2)).toThrow(/SAP_GUI_TRANSPORT=remote with 2 workers.*same SAP GUI.*--workers=1/s);
        connection(mode).assertSessionNotShared(1);
      }
      new SapConnection({ sapGuiMode: 'attach', sapGuiTransport: () => ({ request: async () => null, close: async () => undefined }), sapGuiReuse: undefined }).assertSessionNotShared(8);
    });
    await withEnv({ SAP_GUI_TRANSPORT: 'remote', SAP_GUI_SIMULATOR: 'true' }, () => connection('open').assertSessionNotShared(8));
    // negative control: without the remote transport, mode=open still allows many workers
    await withEnv({ SAP_GUI_TRANSPORT: 'powershell', SAP_GUI_SIMULATOR: 'false' }, () => connection('open').assertSessionNotShared(8));
  });
  add("canRun is true for the remote transport on any OS", async () => {
    await withEnv({ SAP_GUI_TRANSPORT: 'remote', SAP_GUI_SIMULATOR: 'false' }, () => expect(connection().canRun).toBe(true));
    if (process.platform !== 'win32') await withEnv({ SAP_GUI_TRANSPORT: 'powershell', SAP_GUI_SIMULATOR: 'false' }, () => expect(connection().canRun).toBe(false));
  });
  add("acquire attaches through the remote bridge; dispose stops the bridge; releaseHost closes the host", async () => {
    r = await rig();
    await withEnv(remoteEnv(r.dir), async () => {
      const c = connection();
      const session = await c.acquire();
      expect(await session.healthCheck()).toBe(true);
      expect(await session.get('wnd[0]/usr/txtRSYST-MANDT', 'text')).toBeDefined();
      expect(liveChildren(r!)).toBe(1);
      await c.dispose();
      expect(liveChildren(r!)).toBe(0);
      expect(await remote.getRemoteHost().then((h) => h?.healthCheck())).toBe(true); // dispose alone keeps the host for the next test
      await c.releaseHost();
      await c.releaseHost(); // idempotent
      expect(liveChildren(r!)).toBe(0);
    });
  });
  add("a dead agent is reported by the health check and the next acquire reconnects through a fresh host", async () => {
    r = await rig();
    let second: InstanceType<typeof testing.StandInAgent> | undefined;
    try {
      await withEnv(remoteEnv(r.dir), async () => {
        const c = connection();
        const first = await c.acquire();
        expect(await first.healthCheck()).toBe(true);
        await r!.agent.crash();
        expect(await first.healthCheck()).toBe(false);
        second = new testing.StandInAgent({ shareDir: r!.dir });
        await second.start();
        const next = await c.acquire();
        expect(next).not.toBe(first);
        expect(await next.healthCheck()).toBe(true);
        await c.dispose();
        await c.releaseHost();
      });
    } finally {
      await second?.stop();
    }
  });
  add("the sapConnection worker fixture disposes the bridge and then releases the remote host (checked in the source: a worker fixture cannot be observed from inside a test)", () => {
    const source = fs.readFileSync(path.join(root, 'src/gui/fixtures.ts'), 'utf8');
    expect(source).toMatch(/await use\(connection\);\s*await connection\.dispose\(\);\s*await connection\.releaseHost\(\);/);
  });
  add("runs the suite through the stand-in host and says which transport it ran", async () => {
    test.setTimeout(60_000);
    r = await rig();
    const result = await doctor(remoteEnv(r.dir), '--conformance');
    expect(result.out).toContain('using SAP GUI on the remote desktop host');
    expect(result.out).toContain('bridge started (PowerShell on the remote desktop host)');
    expect(result.out).toContain('Transport conformance (PowerShell on the remote desktop host)');
    expect(result.out).toContain('This transport conforms');
    expect(result.code).toBe(0);
    expect(liveChildren(r)).toBe(0); // the CLI released the remote process
  });
  add("negative control: without REMOTE_ENABLED it fails and says what is missing", async () => {
    test.setTimeout(60_000);
    r = await rig();
    const result = await doctor({ ...remoteEnv(r.dir), REMOTE_ENABLED: 'false' }, '--conformance');
    expect(result.code).toBe(1);
    expect(result.out).toContain('REMOTE_ENABLED=true');
    expect(result.out).not.toContain('This transport conforms');
  });
}

// ===== tests/gui/remoteTransport.spec.ts =====
function register_remoteTransport(add: (title: string, fn: CaseFn) => void, hooks: GroupHooks): void {
  const expect = pwExpectImpl;
  let r: Rig;
  const start = (extra: Partial<Parameters<typeof RemoteTransport.start>[0]> = {}) =>
    RemoteTransport.start({ host: r.host, bridgeFile: standInBridge, requestTimeoutMs: 2000, startupTimeoutMs: 3000, ...extra });
  const attach = { op: 'attach', connectionIndex: 0, sessionIndex: 0 } as const;
  const caught = (promise: Promise<unknown>) => promise.then(() => undefined, (e: unknown) => e as SapGuiTransportError);
  hooks.afterEach = async () => {
  await r?.done();
};
  add("sends the shipped PowerShell bridge as script text with shell powershell - or the approved file on the host", async () => {
    const specs: unknown[] = [];
    const sent: string[] = [];
    const host = {
      startProcess: async (spec: unknown) => {
        specs.push(spec);
        return { send: async (line: string) => (sent.push(line), line === '' ? '{"rid":0,"ok":true,"value":"ready"}' : '{"rid":1,"ok":true,"value":"pong"}'), stop: async () => undefined };
      },
    } as unknown as remote.RemoteHost;
    const a = await RemoteTransport.start({ host });
    expect(specs[0]).toEqual({ scriptText: BRIDGE_SCRIPT, shell: 'powershell' });
    expect(await a.request({ op: 'ping' })).toBe('pong');
    expect(sent).toEqual(['', JSON.stringify({ rid: 1, op: 'ping' })]);
    await a.close();
    await RemoteTransport.start({ host, bridgeFile: 'C:\\approved\\sap-gui-bridge.ps1' });
    expect(specs[1]).toEqual({ file: 'C:\\approved\\sap-gui-bridge.ps1', shell: 'powershell' });
  });
  add("starts, answers requests, and close() stops the remote process but leaves the RemoteHost usable", async () => {
    r = await rig();
    const transport = await start();
    expect(liveChildren(r)).toBe(1);
    expect(await transport.request({ op: 'ping' })).toBe('pong');
    expect(await transport.request({ op: 'busy' })).toBe(false);
    await transport.close();
    expect(liveChildren(r)).toBe(0);
    expect((await r.host.ping()).host).toBe('STAND-IN-HOST'); // the host is still open for other steps
    expect(await r.host.healthCheck()).toBe(true);
    await transport.close(); // twice is fine
    await expect(transport.request({ op: 'ping' })).rejects.toMatchObject({ code: 'BRIDGE_EXITED' });
  });
  add("the codes survive the line protocol: NOT_FOUND, SESSION_LOST, ERROR; null and structured values arrive intact", async () => {
    r = await rig();
    const t = await withEnv({ BRIDGE_SESSION_LOST_OP: 'busy' }, () => start());
    expect(await t.request(attach)).toBeNull();
    const missing = await caught(t.request({ op: 'get', id: 'wnd[0]/usr/nope', prop: 'text' }));
    expect(missing).toBeInstanceOf(SapGuiTransportError);
    expect(missing?.code).toBe('NOT_FOUND');
    expect(missing?.message).toContain('could not be found');
    expect((await caught(t.request({ op: 'busy' })))?.code).toBe('SESSION_LOST');
    const other = await caught(t.request({ op: 'get', id: 'wnd[0]', prop: 'conformanceNoSuchProperty' }));
    expect(other?.code).toBe('ERROR');
    expect(other?.message.length).toBeGreaterThan(0);
    expect(await t.request({ op: 'context' })).toMatchObject({ system: 'FAKE' });
    expect(await t.request({ op: 'ping' })).toBe('pong'); // none of those failures stopped the bridge
    await t.close();
  });
  add("NOT_FOUND follows the bridge code, not the localised wording", async () => {
    r = await rig();
    const t = await withEnv({ BRIDGE_NOT_FOUND_TEXT: 'Das Steuerelement konnte nicht gefunden werden' }, () => start());
    await t.request(attach);
    const missing = await caught(t.request({ op: 'get', id: 'wnd[0]/usr/nope', prop: 'text' }));
    expect(missing?.code).toBe('NOT_FOUND');
    expect(missing?.message).toBe('Das Steuerelement konnte nicht gefunden werden');
    await t.close();
  });
  add("chained access and find go through as one line each", async () => {
    r = await rig();
    const t = await start();
    await t.request(attach);
    const count = await t.request({ op: 'get', id: 'wnd[0]', prop: 'count', via: [{ member: 'children' }] });
    expect(typeof count).toBe('number');
    const found = (await t.request({ op: 'find', criteria: { root: 'wnd[0]', type: 'GuiStatusbar' } })) as string[];
    expect(found.some((id) => /\/sbar$/.test(id))).toBe(true);
    await t.close();
  });
  add("concurrent requests get their own replies even when the bridge answers out of order", async () => {
    r = await rig();
    const t = await withEnv({ BRIDGE_DELAY_OPS: 'ping:300' }, () => start());
    const [slow, fast, again] = await Promise.all([t.request({ op: 'ping' }), t.request({ op: 'busy' }), t.request({ op: 'ping' })]);
    expect([slow, fast, again]).toEqual(['pong', false, 'pong']);
    await t.close();
  });
  add("a non-JSON line before the ready message is skipped, not fatal", async () => {
    r = await rig();
    const t = await withEnv({ BRIDGE_JUNK: '1' }, () => start());
    expect(await t.request({ op: 'ping' })).toBe('pong');
    await t.close();
  });
  add("a bridge that never says ready fails the start with TIMEOUT and leaves no process behind", async () => {
    r = await rig();
    const error = await caught(withEnv({ BRIDGE_NO_READY: '1' }, () => start({ startupTimeoutMs: 400 })));
    expect(error?.code).toBe('TIMEOUT');
    expect(error?.message).toContain('did not become ready within 400ms');
    expect(liveChildren(r)).toBe(0);
  });
  add("a request that gets no reply: TIMEOUT, the remote process is killed, and every later request (queued or new) fails at once", async () => {
    r = await rig();
    const t = await withEnv({ BRIDGE_HANG_OPS: 'busy' }, () => start({ requestTimeoutMs: 400 }));
    expect(liveChildren(r)).toBe(1);
    const queued = caught(t.request({ op: 'ping' }));
    const first = await caught(t.request({ op: 'busy' }));
    expect(first?.code).toBe('TIMEOUT');
    expect(first?.message).toContain('no reply to "busy" within 400ms');
    expect(liveChildren(r)).toBe(0);
    const started = Date.now();
    const later = await caught(t.request({ op: 'ping' }));
    expect(later?.code).toBe('BRIDGE_EXITED');
    expect(later?.message).toContain('stopped after "busy"');
    expect(Date.now() - started).toBeLessThan(100); // not another 400 ms
    // the request queued behind the hung one was ahead of it in line (it ran first and succeeded) - the one queued AFTER it fails fast
    expect(await queued).toBeUndefined();
    await t.close();
  });
  add("requests queued behind the one that times out fail at once instead of waiting their own timeout", async () => {
    r = await rig();
    const t = await withEnv({ BRIDGE_HANG_OPS: 'busy' }, () => start({ requestTimeoutMs: 400 }));
    const started = Date.now();
    const results = await Promise.all([caught(t.request({ op: 'busy' })), caught(t.request({ op: 'ping' })), caught(t.request({ op: 'ping' }))]);
    expect(results.map((e) => e?.code)).toEqual(['TIMEOUT', 'BRIDGE_EXITED', 'BRIDGE_EXITED']);
    expect(Date.now() - started).toBeLessThan(1200);
    await t.close();
  });
  add("a bridge that crashes: BRIDGE_EXITED, then fast failures", async () => {
    r = await rig();
    const t = await withEnv({ BRIDGE_CRASH_OP: 'exists' }, () => start());
    const error = await caught(t.request({ op: 'exists', id: 'wnd[0]' }));
    expect(error?.code).toBe('BRIDGE_EXITED');
    expect((await caught(t.request({ op: 'ping' })))?.code).toBe('BRIDGE_EXITED');
    await t.close();
    expect(liveChildren(r)).toBe(0);
  });
  add("the agent dies mid-session: a clear stale-agent error (SESSION_LOST), the health check says dead, close() does not hang", async () => {
    r = await rig();
    const t = await start();
    const sap = await SapGuiSession.attach(t, { timeoutMs: 2000, pollMs: 10 });
    expect(await sap.healthCheck()).toBe(true);
    await r.agent.crash();
    const started = Date.now();
    expect(await sap.healthCheck()).toBe(false);
    const error = await caught(t.request({ op: 'ping' }));
    expect(error).toBeInstanceOf(SapGuiTransportError);
    expect(error?.code).toBe('SESSION_LOST');
    expect(error?.message).toMatch(/remote desktop host's agent stopped answering/);
    expect(error?.message).toMatch(/RDP session|connected and unlocked/);
    expect(Date.now() - started).toBeLessThan(4000);
    await t.close(); // no agent to ask: must not throw or wait for it
  });
  add("DENIED when REMOTE_ALLOW lacks sap: says to add it, and starts nothing", async () => {
    r = await rig(['http', 'db']);
    const error = await caught(start());
    expect(error).toBeInstanceOf(SapGuiTransportError);
    expect(error?.code).toBe('ERROR');
    expect(error?.message).toContain('REMOTE_ALLOW must include "sap"');
    expect(error?.message).toContain('refused');
    expect(liveChildren(r)).toBe(0);
  });
  add("negative control: with sap allowed the same start works", async () => {
    r = await rig(['sap']);
    const t = await start();
    expect(await t.request({ op: 'ping' })).toBe('pong');
    await t.close();
  });
  add("passes everything against the stand-in bridge", async () => {
    r = await rig();
    const t = await start({ requestTimeoutMs: 3000 });
    await t.request(attach);
    const report = await runConformance(t);
    await t.close();
    expect(report.results.filter((x) => x.status === 'fail')).toEqual([]);
    expect(report.passed).toBeGreaterThanOrEqual(14);
    expect(liveChildren(r)).toBe(0);
  });
  add("negative control: the suite notices a remote transport that mislabels NOT_FOUND", async () => {
    r = await rig();
    const real = await start({ requestTimeoutMs: 3000 });
    await real.request(attach);
    const wrapped: SapGuiTransport = {
      request: (c: SapGuiCommand) => real.request(c).catch((e: SapGuiTransportError) => Promise.reject(e.code === 'NOT_FOUND' ? new SapGuiTransportError(e.message, 'ERROR') : e)),
      close: () => real.close(),
    };
    const failed = (await runConformance(wrapped)).results.filter((x) => x.status === 'fail').map((x) => x.id);
    await wrapped.close();
    expect(failed).toContain('err-not-found');
  });
  add("encodes one request per line and decodes ready, replies, errors with their codes, and junk", () => {
    expect(encodeRequest(3, { op: 'get', id: 'a\nb', prop: 'text' })).toBe('{"rid":3,"op":"get","id":"a\\nb","prop":"text"}');
    expect(decodeLine('{"rid":0,"ok":true}')).toEqual({ kind: 'ready' });
    expect(decodeLine('{"rid":4,"ok":true}')).toEqual({ kind: 'reply', rid: 4, ok: true, value: null });
    const bad = decodeLine('{"rid":5,"ok":false,"error":"x","code":"SESSION_LOST"}');
    expect(bad).toMatchObject({ kind: 'reply', rid: 5, ok: false, error: { code: 'SESSION_LOST', message: 'x' } });
    expect(decodeLine('{"rid":5,"ok":false,"error":"x","code":"WHATEVER"}')).toMatchObject({ error: { code: 'ERROR' } });
    expect(decodeLine('not json')).toEqual({ kind: 'junk' });
    expect(decodeLine('null')).toEqual({ kind: 'junk' });
  });
}

const REGISTRARS: Array<[string, (add: (title: string, fn: CaseFn) => void, hooks: GroupHooks) => void]> = [
  ["conformance", register_conformance],
  ["contract", register_contract],
  ["fallback", register_fallback],
  ["locator", register_locator],
  ["screenHints", register_screenHints],
  ["hardening", register_hardening],
  ["javaBridge", register_javaBridge],
  ["processTransport", register_processTransport],
  ["remoteSelection", register_remoteSelection],
  ["remoteTransport", register_remoteTransport],
];
let registered = false;
function ensureRegistered(): void {
  if (registered) return;
  registered = true;
  for (const [group, registrar] of REGISTRARS) {
    const hooks: GroupHooks = {};
    caseGroups.set(group, hooks);
    registrar((title, fn) => internalCases.set(group + ':' + title, { group, fn }), hooks);
  }
}

When('I run the internal case {string}', async ({ lab }, key: string) => {
  ensureRegistered();
  const def = internalCases.get(key);
  if (!def) throw new Error('No internal case "' + key + '". Known groups: ' + [...caseGroups.keys()].join(', '));
  const hooks = caseGroups.get(def.group) ?? {};
  if (hooks.skipReason) pwTest.skip(true, hooks.skipReason);
  if (hooks.beforeAll && !beforeAllDone.has(def.group)) { await hooks.beforeAll(); beforeAllDone.add(def.group); }
  try {
    if (hooks.beforeEach) await hooks.beforeEach();
    await def.fn();
    lab.set('internalCaseRun', key);
  } catch (error) {
    if (error instanceof SkipSignal) pwTest.skip(true, error.message);
    throw error;
  } finally {
    if (hooks.afterEach) await hooks.afterEach();
  }
});

Then('the internal case passes', async ({ lab }) => {
  if (!lab.get('internalCaseRun')) throw new Error('The internal case did not run to completion');
});
