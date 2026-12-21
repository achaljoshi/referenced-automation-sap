import { execFileSync, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect } from '@playwright/test';
import { csvUtils } from '@automation/referenced-automation-utils';
import { createBdd } from 'playwright-bdd';
import {
  assertionLines,
  BRIDGE_SCRIPT,
  convertToPageObjects,
  convertVbs,
  convertVbsToFeature,
  createSampleSapSystem,
  decodeRecording,
  ensureLoggedIn,
  logonStepLine,
  parseMemberPath,
  parseVbs,
  propertyName,
  redactSource,
  SapGuiSession,
  type Step,
} from '../../src';
import { test } from './fixtures';

/**
 * The vbs-converter feature's steps: every scenario re-runs one test of the plain specs this feature replaces
 * (converterAssertions, converterSecrets, generator, memberPath, noAssertion, pageobjects, parser,
 * recordingEncoding, endToEnd). The assertion logic of each old test lives in the registry below - one entry
 * per old test, in the old files' order - and the scenario names in features/vbs-converter.feature are the old
 * test titles, so `converter check <n>` in a scenario is the <n>-th registered check.
 */
const { Given } = createBdd(test);

interface Check {
  title: string;
  run: () => unknown;
}

const checks: Check[] = [];

function register_converterAssertions(checks: Check[]): void {
const root = path.resolve(__dirname, '../..');
const cli = path.join(root, 'dist/cli/convertVbs.js');
const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as new (...args: string[]) => (...values: unknown[]) => Promise<void>;
const IMPORT_EXPECT = "import { sapExpect as expect } from '@automation/referenced-automation-sap';";
const loggedOn = fs.readFileSync(path.join(root, 'examples/va01_logged_on.vbs'), 'utf8');
const fromLogon = fs.readFileSync(path.join(root, 'examples/va01_create_order.vbs'), 'utf8');
const options = { testName: 'recorded: demo', sourceName: 'demo.vbs' };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sapassert-'));
const run = (...args: string[]) => spawnSync('node', [cli, ...args], { encoding: 'utf8' });
{
const simple = 'session.findById("wnd[0]/tbar[0]/okcd").text = "/nSU3"\nsession.findById("wnd[0]").sendVKey 0';
checks.push({ title: ('flat, page-object and data-driven tests import it with no assertion option at all - so `await expect(sap.getByText(...)).toExist()` typed by hand works'), run: (() => {
    const flat = convertVbs(simple, options).code;
    const pages = convertToPageObjects(simple, { ...options, baseName: 'demo' }).spec;
    const data = convertToPageObjects(simple, { ...options, baseName: 'demo', dataDriven: true }).spec;
    for (const code of [flat, pages, data]) expect(code).toContain(IMPORT_EXPECT);
  }) });
checks.push({ title: ('--expect-import moves it (to your own support module), also when nothing is asserted'), run: (() => {
    const code = convertVbs(simple, { ...options, expectImport: './support/sapTest' }).code;
    expect(code).toContain("import { sapExpect as expect } from './support/sapTest';");
    expect(code).not.toContain(IMPORT_EXPECT);
  }) });
checks.push({ title: ('the generated file is valid TypeScript that uses what it imports (the placeholder keeps expect "used")'), run: (async () => {
    const { code } = convertVbs(simple, options);
    expect(code).toMatch(/void expect;/);
    // the line is real code: it needs `expect` in scope, which the import provides
    await new AsyncFunction('expect', 'void expect;')(expect);
  }) });
}
{
const asserted = (extra: Record<string, unknown>) => convertVbs(loggedOn, { ...options, ...extra });
checks.push({ title: ('expectText writes `await expect(sap.getByText(...).first()).toExist();`, once per text, in the order given'), run: (() => {
    const { code } = asserted({ expectText: ['Address', 'Order saved'] });
    expect(code).toContain("await expect(sap.getByText('Address').first()).toExist();");
    expect(code).toContain("await expect(sap.getByText('Order saved').first()).toExist();");
    expect(code.indexOf("'Address'")).toBeLessThan(code.indexOf("'Order saved'"));
  }) });
checks.push({ title: ('a text is quoted, so an apostrophe or backslash cannot break the generated code'), run: (() => {
    const { code } = asserted({ expectText: ["Customer's \\ name"] });
    expect(code).toContain("sap.getByText('Customer\\'s \\\\ name').first()");
  }) });
checks.push({ title: ('expectTitle writes `await expect(sap).toHaveTitle(/.../i);` (a pattern containing a slash becomes a RegExp)'), run: (() => {
    expect(asserted({ expectTitle: 'Standard Order' }).code).toContain('await expect(sap).toHaveTitle(/Standard Order/i);');
    expect(asserted({ expectTitle: 'Sales/Orders' }).code).toContain("await expect(sap).toHaveTitle(new RegExp('Sales/Orders', 'i'));");
    expect(() => asserted({ expectTitle: '(' })).toThrow(SyntaxError); // a bad pattern fails at conversion time
  }) });
checks.push({ title: ('all three together: text, then title, then status bar - and none of them leaves the TODO or the failing guard behind'), run: (() => {
    const { code } = asserted({ expectText: ['Address'], expectTitle: 'Standard Order', expectStatus: 'has been saved' });
    const text = code.indexOf('getByText');
    const title = code.indexOf('toHaveTitle');
    const status = code.indexOf('toHaveStatusMessage');
    expect(text).toBeGreaterThan(0);
    expect(title).toBeGreaterThan(text);
    expect(status).toBeGreaterThan(title);
    expect(code).not.toMatch(/TODO\(converter\)|NO ASSERTION|add an assertion|void expect/);
  }) });
checks.push({ title: ('each one alone satisfies the "no assertion" guard (flat, page objects, data-driven)'), run: (() => {
    for (const given of [{ expectText: ['Address'] }, { expectTitle: 'Order' }, { expectStatus: 'saved' }]) {
      const flat = convertVbs(loggedOn, { ...options, ...given }).code;
      const pages = convertToPageObjects(loggedOn, { ...options, baseName: 'demo', ...given }).spec;
      const data = convertToPageObjects(loggedOn, { ...options, baseName: 'demo', dataDriven: true, ...given }).spec;
      for (const code of [flat, pages, data]) {
        expect(code, JSON.stringify(given)).not.toMatch(/TODO\(converter\)|NO ASSERTION|add an assertion|void expect/);
        expect(code, JSON.stringify(given)).toMatch(/await expect\(sap/);
      }
    }
  }) });
checks.push({ title: ('an empty list of texts is no assertion: the guard stays'), run: (() => {
    expect(convertVbs(loggedOn, { ...options, expectText: [] }).code).toContain('add an assertion');
  }) });
checks.push({ title: ('page-object and data-driven tests put the assertions inside the test (and inside the per-row loop)'), run: (() => {
    const data = convertToPageObjects(loggedOn, { ...options, baseName: 'demo', dataDriven: true, expectText: ['Address'], expectTitle: 'Order' }).spec;
    expect(data).toContain("    await expect(sap.getByText('Address').first()).toExist();");
    expect(data).toContain('    await expect(sap).toHaveTitle(/Order/i);');
  }) });
}
{
checks.push({ title: ('--expect-text is repeatable, --expect-title and --expect-status combine, and with --strict the run still succeeds (they satisfy the guard)'), run: (() => {
    const dir = tmp();
    const result = run(path.join(root, 'examples/va01_logged_on.vbs'), '--out', dir, '--strict', '--expect-text', 'Address', '--expect-text', "Customer's name", '--expect-title', 'Standard Order', '--expect-status', 'has been saved');
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).not.toContain('no assertion');
    const code = fs.readFileSync(path.join(dir, 'va01_logged_on.feature'), 'utf8');
    expect(code).toContain('Then the text "Address" is on the screen');
    expect(code).toContain('Then the text "Customer\'s name" is on the screen');
    expect(code).toContain('Then the title matches "Standard Order"');
    expect(code).toContain('Then the status bar matches "has been saved"');
    expect(code).not.toContain('add an assertion');
    expect(code).not.toContain('the converted recording has no assertion yet');
  }) });
for (const flag of [['--expect-text', 'Address'], ['--expect-title', 'Order']]) {
    checks.push({ title: (`${flag[0]} alone is enough for --strict, and without any of the three the output says so`), run: (() => {
      const dir = tmp();
      const asserted = run(path.join(root, 'examples/va01_logged_on.vbs'), '--out', dir, '--strict', ...flag);
      expect(asserted.status, asserted.stderr).toBe(0);
      expect(asserted.stdout).not.toContain('no assertion');
      const plain = run(path.join(root, 'examples/va01_logged_on.vbs'), '--out', dir);
      expect(plain.stdout).toContain('no assertion: the test fails until you add one');
    }) });
  }
checks.push({ title: ('the page-object and data-driven modes take the same options'), run: (() => {
    const dir = tmp();
    const result = run(path.join(root, 'examples/va01_logged_on.vbs'), '--out', dir, '--data', '--expect-text', 'Address', '--expect-title', 'Order');
    expect(result.status, result.stderr).toBe(0);
    const spec = fs.readFileSync(path.join(dir, 'va01_logged_on.feature'), 'utf8');
    expect(spec).toContain('Then the text "Address" is on the screen');
    expect(spec).toContain('Then the title matches "Order"');
    expect(spec).toContain('session: loggedInSap');
    expect(fs.existsSync(path.join(dir, 'pages', 'Va01LoggedOnPages.ts'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'va01_logged_on.data.csv'))).toBe(true);
  }) });
checks.push({ title: ('a missing value or an unknown --fixture is a usage error (exit 2)'), run: (() => {
    for (const args of [['--expect-text'], ['--expect-title'], ['--fixture', 'both'], ['--fixture']]) {
      const result = run(path.join(root, 'examples/va01_logged_on.vbs'), ...args);
      expect(result.status, args.join(' ')).toBe(2);
      expect(result.stderr).toContain('Usage:');
    }
  }) });
checks.push({ title: ('--help documents the new options next to --expect-status'), run: (() => {
    const help = run('--help').stdout;
    for (const option of ['--expect-status', '--expect-text', '--expect-title', '--fixture']) expect(help).toContain(option);
    expect(help.indexOf('--expect-text')).toBeGreaterThan(help.indexOf('--expect-status'));
    expect(help).toMatch(/--fixture <sap\|loggedInSap\|auto>/);
  }) });
checks.push({ title: ('the npm convert scripts import expect and the pages module from this repo (the package name does not resolve inside its own repo)'), run: (() => {
    const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts as Record<string, string>;
    for (const name of ['convert', 'convert:pages', 'convert:data']) expect(scripts[name], name).toContain('--expect-import ./support/sapTest');
    for (const name of ['convert:pages', 'convert:data']) expect(scripts[name], name).toContain('--sap-import ../../../src');
    const support = fs.readFileSync(path.join(root, 'tests/sapgui/support/sapTest.ts'), 'utf8');
    expect(support).toMatch(/export \{[^}]*sapExpect[^}]*\}/); // `import { sapExpect as expect } from './support/sapTest'` has to work
  }) });
}
{
checks.push({ title: ('a recording made inside SAP (no logon steps) uses loggedInSap: flat, page objects, data-driven'), run: (() => {
    expect(convertVbs(loggedOn, options).code).toContain("async ({ loggedInSap: sap }) => {");
    expect(convertToPageObjects(loggedOn, { ...options, baseName: 'demo' }).spec).toContain("async ({ loggedInSap: sap }) => {");
    expect(convertToPageObjects(loggedOn, { ...options, baseName: 'demo', dataDriven: true }).spec).toContain("async ({ loggedInSap: sap }) => {");
    expect(convertVbs(loggedOn, options).fixture).toBe('loggedInSap');
  }) });
checks.push({ title: ('a recording of the logon uses sap: flat, page objects, data-driven'), run: (() => {
    expect(convertVbs(fromLogon, options).code).toContain('async ({ sap }) => {');
    expect(convertToPageObjects(fromLogon, { ...options, baseName: 'demo' }).spec).toContain('async ({ sap }) => {');
    expect(convertToPageObjects(fromLogon, { ...options, baseName: 'demo', dataDriven: true }).spec).toContain('async ({ sap }) => {');
    expect(convertVbs(fromLogon, options).fixture).toBe('sap');
  }) });
checks.push({ title: ('the logon is recognised by the logon screen\'s fields, or a password field before anything is typed in SAP - not by a password changed later'), run: (() => {
    const line = (vbs: string) => logonStepLine(parseVbs(vbs).steps);
    for (const field of ['txtRSYST-MANDT', 'txtRSYST-BNAME', 'pwdRSYST-BCODE', 'txtRSYST-LANGU'])
      expect(line(`session.findById("wnd[0]/usr/${field}").text = "x"`), field).toBe(1);
    expect(line('session.findById("wnd[0]/usr/pwdSOMETHING").text = "x"')).toBe(1); // a password field and nothing typed in SAP yet
    expect(line('session.findById("/app/con[0]/ses[0]/wnd[0]/usr/txtRSYST-BNAME").text = "x"')).toBe(1); // with the recorder's prefix
    const changePassword = 'session.StartTransaction "SU3"\nsession.findById("wnd[0]/usr/pwdUSR02-BCODE").text = "new"';
    expect(line(changePassword)).toBeUndefined();
    expect(convertVbs(changePassword, options).fixture).toBe('loggedInSap');
    expect(line('session.findById("wnd[0]/tbar[0]/okcd").text = "/nSU3"\nsession.findById("wnd[0]/usr/pwdUSR02-BCODE").text = "new"')).toBeUndefined();
    expect(line('session.findById("wnd[0]").sendVKey 0')).toBeUndefined();
  }) });
checks.push({ title: ('--fixture decides when you know better: sap for a recording without logon, loggedInSap for one with'), run: (() => {
    expect(convertVbs(loggedOn, { ...options, fixture: 'sap' }).code).toContain('async ({ sap }) => {');
    expect(convertVbs(loggedOn, { ...options, fixture: 'auto' }).code).toContain('async ({ loggedInSap: sap }) => {');
    expect(convertToPageObjects(loggedOn, { ...options, baseName: 'demo', fixture: 'sap' }).spec).toContain('async ({ sap }) => {');
    const forced = convertVbs(fromLogon, { ...options, fixture: 'loggedInSap' });
    expect(forced.code).toContain('async ({ loggedInSap: sap }) => {');
    // ... but it says that the logon steps will not work there, as a TODO that fails --strict
    const warning = forced.warnings.find((w) => w.message.includes('--fixture loggedInSap'));
    expect(warning?.severity).not.toBe('info');
    expect(forced.code).toContain('--fixture loggedInSap, but the recording logs on itself');
    expect(convertVbs(fromLogon, options).warnings.some((w) => w.message.includes('--fixture'))).toBe(false);
  }) });
checks.push({ title: ('the header says where the logon comes from'), run: (() => {
    expect(convertVbs(loggedOn, options).code).toContain('session: loggedInSap (the recording has no logon steps)');
    expect(convertVbs(fromLogon, options).code).toContain('session: sap (the recording contains the logon)');
    expect(convertVbs(loggedOn, { ...options, fixture: 'sap' }).code).toContain('session: sap (--fixture sap)');
  }) });
checks.push({ title: ('CLI: --fixture, and the output names the fixture chosen'), run: (() => {
    const dir = tmp();
    const auto = run(path.join(root, 'examples/va01_logged_on.vbs'), '--out', dir);
    expect(auto.stdout).toContain('session fixture: loggedInSap');
    const forced = run(path.join(root, 'examples/va01_logged_on.vbs'), '--out', dir, '--fixture', 'sap');
    expect(forced.stdout).toContain('session fixture: sap');
    expect(fs.readFileSync(path.join(dir, 'va01_logged_on.feature'), 'utf8')).toContain('session: sap (--fixture sap)');
    expect(run(path.join(root, 'examples/va01_create_order.vbs'), '--out', dir, '--fixture', 'loggedInSap', '--strict').status).toBe(1);
  }) });
}
{
const FAST = { timeoutMs: 600, pollMs: 10 };
const env = { get: (key: string, fallback?: string) => fallback };
const generated = convertVbs(loggedOn, options);
checks.push({ title: ('with sap on a fresh connection (the logon screen) it fails to find the command field - the problem loggedInSap solves'), run: (async () => {
    const sap = await SapGuiSession.attach(createSampleSapSystem({ transitionDelayMs: 10 }), FAST);
    const failure = (await new AsyncFunction('sap', 'env', [...generated.preamble, ...generated.body].join('\n'))(sap, env).catch((e: unknown) => e)) as Error;
    expect(failure.message).toContain('wnd[0]/tbar[0]/okcd');
    expect(failure.message).toContain('not found');
  }) });
checks.push({ title: ('after loggedInSap\'s logon it creates the order'), run: (async () => {
    const fake = createSampleSapSystem({ transitionDelayMs: 10 });
    const sap = await SapGuiSession.attach(fake, { timeoutMs: 5_000, pollMs: 10 });
    await ensureLoggedIn(sap, { client: '100', user: 'TESTUSER', password: 'correct-horse', language: 'EN' });
    await new AsyncFunction('sap', 'env', [...generated.preamble, ...generated.body].join('\n'))(sap, env);
    expect(fake.currentScreen).toBe('saved');
    expect(fake.sample.created).toHaveLength(1);
  }) });
checks.push({ title: ('the committed generated example (it runs in this suite through sapFakeTest) is exactly what the converter writes'), run: (() => {
    const regenerated = convertVbsToFeature(loggedOn, {
      testName: 'recorded: va01_logged_on',
      sourceName: 'examples/va01_logged_on.vbs',
      tag: '@sapgui-sample',
      expectStatus: 'has been saved',
      expectTitle: 'Standard Order: Overview',
    }).feature;
    expect(fs.readFileSync(path.join(root, 'features/generated/va01_logged_on.feature'), 'utf8')).toBe(regenerated);
  }) });
}
{
checks.push({ title: ('the README and the guide document the new converter options next to --expect-status'), run: (() => {
    for (const file of ['README.md', 'docs/SAP_GUI_GUIDE.md']) {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      for (const option of ['--expect-text', '--expect-title', '--expect-status', '--fixture']) expect(text, `${file} ${option}`).toContain(option);
      expect(text, file).toContain('loggedInSap');
    }
  }) });
}
}

function register_converterSecrets(checks: Check[]): void {
const options = { testName: 'recorded: demo', sourceName: 'demo.vbs', inline: true };
const both = (vbs: string) => {
  const flat = convertVbs(vbs, options);
  const pages = convertToPageObjects(vbs, { testName: 'recorded: demo', baseName: 'demo', sourceName: 'demo.vbs' });
  return { flat, pages, all: [flat.code, pages.spec, pages.pages.code].join('\n\n') };
};
{
const vbs = `pw = "Sup3r-Secret!"
session.findById("wnd[0]/usr/pwdRSYST-BCODE").text = pw
session.findById("wnd[0]").sendVKey 0`;
checks.push({ title: ('the variable assigned the literal is read from the environment instead (flat and page-object output)'), run: (() => {
    const { flat, all } = both(vbs);
    expect(all).not.toContain('Sup3r-Secret!');
    expect(flat.body[0]).toBe("let pw = env.get('SAP_PASSWORD'); // vbs:1");
    expect(flat.envVars).toContain('SAP_PASSWORD');
    expect(flat.warnings.some((w) => w.message.includes('"pw"') && w.severity === 'info')).toBe(true);
  }) });
checks.push({ title: ('through several variables and a concatenation'), run: (() => {
    const { all } = both(`base = "Sup3r"
mid = base & "-Secret"
final = mid
session.findById("wnd[0]/usr/pwdRSYST-BCODE").text = final & "!"`);
    expect(all).not.toMatch(/Sup3r|-Secret/);
  }) });
checks.push({ title: ('a literal concatenated straight into a secret field is replaced as a whole'), run: (() => {
    const { all } = both(`session.findById("wnd[0]/usr/pwdRSYST-BCODE").text = "abc" & "123"`);
    expect(all).not.toMatch(/abc|123/);
    expect(all).toContain('SAP_PASSWORD');
  }) });
checks.push({ title: ('negative control: a variable that only goes into an ordinary field keeps its value'), run: (() => {
    const { flat } = both(`customer = "1000"
session.findById("wnd[0]/usr/ctxtKUAGV-KUNNR").text = customer`);
    expect(flat.body[0]).toContain("let customer = '1000'");
    expect(flat.envVars).toEqual([]);
  }) });
}
{
for (const [field, env] of [
    ['wnd[0]/usr/txtZ_PIN', 'SAP_PIN'],
    ['wnd[0]/usr/txtZLOGIN-OTP', 'SAP_OTP'],
    ['wnd[0]/usr/txtZ_ACCESS_TOKEN', 'SAP_TOKEN'],
    ['wnd[0]/usr/txtZAUTH-SECRET', 'SAP_SECRET'],
  ] as const) {
    checks.push({ title: (`${field.split('/').pop()} is read from ${env}, as a string or a number`), run: (() => {
      const { all, flat } = both(`session.findById("${field}").text = "483921"
session.findById("${field}").text = 483921`);
      expect(all).not.toContain('483921');
      expect(flat.envVars).toEqual([env]);
    }) });
  }
checks.push({ title: ('names are judged by their words: a spinner or a mapping is not a PIN'), run: (() => {
    const { flat } = both(`session.findById("wnd[0]/usr/txtSPINNER").text = "12"
mapping = "x"`);
    expect(flat.envVars).toEqual([]);
    expect(flat.body[0]).toContain("'12'");
  }) });
checks.push({ title: ('a secret field reached through another property is replaced too'), run: (() => {
    const { all } = both(`session.findById("wnd[0]/usr/txtZ_PIN").value = "1234"`);
    expect(all).not.toContain('1234');
  }) });
}
{
checks.push({ title: ('x = "literal" becomes an environment read, with Const and numbers too'), run: (() => {
    const { all, flat } = both(`password = "abc123XYZ"
Const API_TOKEN = "tok-9f8e7d"
pin = 4711
userName = "JDOE"`);
    expect(all).not.toMatch(/abc123XYZ|tok-9f8e7d|4711/);
    expect(flat.body.join('\n')).toContain("let password = env.get('SAP_PASSWORD')");
    expect(flat.body.join('\n')).toContain("let API_TOKEN = env.get('SAP_TOKEN')");
    expect(flat.body.join('\n')).toContain("let pin = env.get('SAP_PIN')");
    expect(flat.body.join('\n')).toContain("let userName = 'JDOE'"); // not secret
  }) });
}
{
checks.push({ title: ('are redacted when the line handles a secret, and the id stays so the line can be repaired'), run: (() => {
    const { all } = both(`If retry Then session.findById("wnd[0]/usr/pwdRSYST-BCODE").text = "Sup3r-Secret!"
session.findById("wnd[0]/usr/txtZ_OTP").text = "12" & x(1)
Dim s: s = Left("A-very-long-secret-value", 3)`);
    expect(all).not.toContain('Sup3r-Secret!');
    expect(all).not.toContain('A-very-long-secret-value');
    expect(all).toContain('wnd[0]/usr/pwdRSYST-BCODE'); // the control id is not a secret
    expect(all).toContain('[REDACTED]');
  }) });
checks.push({ title: ('also in the conversion warnings that end up in the file header and on the console'), run: (() => {
    const { warnings } = parseVbs(`session.findById("wnd[0]/usr/txtZ_TOKEN").text = Mid("tok-secret-1", 1, 3)`);
    expect(JSON.stringify(warnings)).not.toContain('tok-secret-1');
  }) });
checks.push({ title: ('a literal shaped like a JWT is redacted wherever it appears'), run: (() => {
    expect(redactSource('foo "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc" bar')).toBe('foo "[REDACTED]" bar');
  }) });
checks.push({ title: ('negative control: an unsupported line about an ordinary field keeps its literals (that is what the human needs)'), run: (() => {
    const { flat } = both(`If x = 1 Then session.findById("wnd[0]/usr/txtZ_CITY").text = "Berlin"`);
    expect(flat.code).toContain('"Berlin"');
  }) });
}
{
const vbs = `With someObject
  .text = "Sup3r-Secret!"
  .press
End With
session.findById("wnd[0]/usr/txtA").text = "after"`;
checks.push({ title: ('every statement inside is unsupported - nothing is resolved against the session'), run: (() => {
    const { steps } = parseVbs(vbs);
    expect(steps.filter((s) => s.kind === 'unsupported')).toHaveLength(4); // With, .text, .press, End With
    expect(steps.filter((s) => s.kind === 'set' || s.kind === 'call')).toEqual([expect.objectContaining({ kind: 'set', id: 'wnd[0]/usr/txtA' })]);
  }) });
checks.push({ title: ('the typed value in there is redacted (the target could be a password field) and nothing is emitted against ""'), run: (() => {
    const { all, flat } = both(vbs);
    expect(all).not.toContain('Sup3r-Secret!');
    expect(flat.body.join('\n')).not.toMatch(/sap\.setText\(''|sap\.call\(''/);
    expect(flat.warnings.some((w) => w.message.includes('With block was not converted'))).toBe(true);
  }) });
checks.push({ title: ('nested With blocks inside it stay unsupported until the matching End With'), run: (() => {
    const { steps } = parseVbs(`With someObject
  With session.findById("wnd[0]")
    .sendVKey 0
  End With
  .press
End With
session.findById("wnd[0]").sendVKey 3`);
    expect(steps.filter((s) => s.kind === 'call')).toEqual([expect.objectContaining({ method: 'sendVKey', args: [{ kind: 'number', value: 3 }] })]);
  }) });
checks.push({ title: ('negative control: a With on a known target still converts, including With session and With <element variable>'), run: (() => {
    const { steps } = parseVbs(`With session
  .findById("wnd[0]").maximize
End With
Set btn = session.findById("wnd[0]/tbar[0]/btn[11]")
With btn
  .press
End With
With session.findById("wnd[0]/usr")
  .findById("txtA").text = "x"
End With`);
    expect(steps.filter((s) => s.kind === 'unsupported')).toEqual([]);
    expect(steps.map((s) => (s.kind === 'call' || s.kind === 'set' ? `${s.id}:${'method' in s ? s.method : s.prop}` : s.kind))).toEqual(['wnd[0]:maximize', 'wnd[0]/tbar[0]/btn[11]:press', 'wnd[0]/usr/txtA:text']);
  }) });
}
}

function register_generator(checks: Check[]): void {
const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as new (...args: string[]) => unknown;
const options = { testName: 'recorded: demo', sourceName: 'demo.vbs', inline: true };
{
checks.push({ title: ('a recorded password is never written to the output'), run: (() => {
    const { code, body, envVars } = convertVbs(
      `session.findById("wnd[0]/usr/pwdRSYST-BCODE").text = "sup3r-secret!"
session.findById("wnd[0]/usr/txtRSYST-BNAME").text = "JDOE"`,
      options,
    );
    expect(code).not.toContain('sup3r-secret!');
    expect(body.join('\n')).toContain("env.get('SAP_PASSWORD')");
    expect(envVars).toContain('SAP_PASSWORD');
  }) });
checks.push({ title: ('a non-secret parameter keeps the recorded value only as a default'), run: (() => {
    const { body } = convertVbs('session.findById("wnd[0]/usr/txtRSYST-BNAME").text = "JDOE"', options);
    expect(body[0]).toContain("env.get('SAP_USER', 'JDOE')");
  }) });
checks.push({ title: ('--param rules take precedence and can mark more fields as secrets or settings'), run: (() => {
    const { body } = convertVbs('session.findById("wnd[0]/usr/ctxtVBAK-VKORG").text = "1000"', {
      ...options,
      params: [{ idPattern: /VKORG/i, envVar: 'SALES_ORG' }],
    });
    expect(body[0]).toContain("env.get('SALES_ORG', '1000')");
  }) });
checks.push({ title: ('strips the recorder session prefix by default and keeps it on request'), run: (() => {
    const src = 'session.findById("/app/con[0]/ses[0]/wnd[0]/usr/txtA").text = "x"';
    expect(convertVbs(src, options).body[0]).toContain("'wnd[0]/usr/txtA'");
    expect(convertVbs(src, { ...options, stripSessionPrefix: false }).body[0]).toContain("'/app/con[0]/ses[0]/wnd[0]/usr/txtA'");
  }) });
checks.push({ title: ('sleeps are dropped with the reason, never turned into a wait'), run: (() => {
    const { code } = convertVbs('WScript.Sleep 2000', options);
    expect(code).toContain('dropped');
    expect(code).not.toMatch(/waitForTimeout|setTimeout|sleep\(/);
  }) });
checks.push({ title: ('unsupported logic is carried as a TODO comment and listed in the header'), run: (() => {
    const { code, warnings } = convertVbs(
      `If x = 1 Then
    session.findById("wnd[0]").sendVKey 3
End If`,
      options,
    );
    expect(code).toContain('TODO(manual');
    expect(warnings.length).toBeGreaterThan(0);
    expect(code).not.toMatch(/await sap\.sendVKey\(3\)/);
  }) });
checks.push({ title: ('strings are escaped so a recorded quote or backslash cannot break the generated code'), run: (() => {
    const { body } = convertVbs(`session.findById("wnd[0]/usr/txtA").text = "C:\\temp\\it's ""x"""`, options);
    expect(body[0]).toContain(`'C:\\\\temp\\\\it\\'s "x"'`);
    expect(() => new AsyncFunction('sap', 'env', body.join('\n'))).not.toThrow();
  }) });
checks.push({ title: ('variables become real variables, declared once'), run: (() => {
    const { body } = convertVbs(
      `orderNo = session.findById("wnd[0]/usr/txtORDER").text
orderNo = session.findById("wnd[0]/usr/txtORDER2").text
session.findById("wnd[0]/usr/txtB").text = orderNo`,
      options,
    );
    expect(body.filter((l) => l.startsWith('let orderNo'))).toHaveLength(1);
    expect(body[2]).toContain('orderNo');
  }) });
checks.push({ title: ('every generated body is syntactically valid JavaScript'), run: (() => {
    const { body } = convertVbs(
      `session.findById("wnd[0]/usr/txtRSYST-BNAME").text = "A"
session.findById("wnd[0]/usr/tblX").columns.elementAt(1).width = 18
session.findById("wnd[0]/tbar[0]/btn[11]").press
session.findById("wnd[0]").sendVKey 0`,
      options,
    );
    expect(() => new AsyncFunction('sap', 'env', body.join('\n'))).not.toThrow();
  }) });
checks.push({ title: ('lineComments: false omits the vbs trace comments'), run: (() => {
    const { body } = convertVbs('session.findById("wnd[0]").sendVKey 0', { ...options, lineComments: false });
    expect(body[0]).not.toContain('vbs:');
  }) });
checks.push({ title: ('--test-import and tag are honoured'), run: (() => {
    const { code } = convertVbs('session.findById("wnd[0]").sendVKey 0', { ...options, testImport: '../base', tag: '@regression' });
    expect(code).toContain("from '../base'");
    expect(code).toContain('@regression');
  }) });
}
{
const recording = `session.findById("wnd[0]/usr/txtRSYST-BNAME").text = "JDOE"
session.findById("wnd[0]/usr/pwdRSYST-BCODE").text = "sup3r-secret!"
session.findById("wnd[0]").sendVKey 0
session.findById("wnd[0]").sendVKey 0
session.StartTransaction "VA01"
session.findById("wnd[0]/usr/ctxtVBAK-AUART").text = "OR"
session.findById("wnd[0]/usr/ctxtVBAK-AUART").text = "OR"
session.findById("wnd[0]/usr/ctxtVBAK-AUART").text = "ZOR"
session.findById("wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]").text = "TG11"
session.findById("wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,1]").text = "TG12"
session.findById("wnd[0]/usr/txtNAME").text = ""
session.findById("wnd[1]/usr/btnOK").press
session.findById("wnd[0]/tbar[0]/btn[11]").press`;
const generated = convertVbs(recording, { testName: 'recorded: demo', sourceName: 'demo.vbs' });
const { code } = generated;
checks.push({ title: ('the file starts with CONSTANTS, then LOCATORS, then the test - and the steps only refer to them'), run: (() => {
    const constants = code.indexOf('const CONSTANTS = {');
    const locators = code.indexOf('const LOCATORS = {');
    const start = code.indexOf("test('recorded: demo");
    expect(constants).toBeGreaterThan(0);
    expect(locators).toBeGreaterThan(constants);
    expect(start).toBeGreaterThan(locators);
    const steps = generated.body.join('\n');
    expect(steps).not.toMatch(/'wnd\[|'JDOE'|'OR'|'VA01'|'TG11'/); // no id and no typed value is left in a step
    expect(steps).toContain('CONSTANTS.inputs.');
    expect(steps).toContain('LOCATORS.');
  }) });
checks.push({ title: ('CONSTANTS.inputs: typed values named after their control; secrets and settings are environment getters, never values'), run: (() => {
    expect(code).toContain("vbakAuart: 'OR',");
    expect(code).toContain("vbakAuart2: 'ZOR',");
    expect(code).toContain("transaction: 'VA01',");
    expect(code).toContain("get logonPassword() {\n      return env.get('SAP_PASSWORD');\n    },");
    expect(code).toContain("get logonUser() {\n      return env.get('SAP_USER', 'JDOE');\n    },");
    expect(code).not.toContain('sup3r-secret!');
    expect(code).toContain("sap.startTransaction(CONSTANTS.inputs.transaction)");
    // the same value typed into the same control twice is one entry; a different value is another
    expect(code.match(/vbakAuart: 'OR'/g)).toHaveLength(1);
    expect(generated.body.filter((l) => l.includes('CONSTANTS.inputs.vbakAuart)'))).toHaveLength(2);
    // an empty string is not a value worth a constant
    expect(code).toContain("sap.setText(LOCATORS.name, '')");
  }) });
checks.push({ title: ('LOCATORS: one key per id, readable keys for the standard controls, cells carry their coordinates'), run: (() => {
    expect(code).toContain("logonUser: 'wnd[0]/usr/txtRSYST-BNAME',");
    expect(code).toContain("toolbarButton11: 'wnd[0]/tbar[0]/btn[11]',");
    expect(code).toContain("rv45aMabnrC1R0: 'wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]',");
    expect(code).toContain("rv45aMabnrC1R1: 'wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,1]',");
    expect(code).toContain("ok: 'wnd[1]/usr/btnOK',");
    expect(code.match(/vbakAuart: 'wnd/g)).toHaveLength(1);
    expect(generated.body.join('\n')).toContain('sap.press(LOCATORS.toolbarButton11)');
  }) });
checks.push({ title: ('the generated objects and steps run exactly as written (what the preamble defines, the body uses)'), run: (async () => {
    const calls: string[] = [];
    const sap = new Proxy({}, { get: (_t, name) => async (...args: unknown[]) => void calls.push(`${String(name)}(${args.map((a) => JSON.stringify(a)).join(',')})`) });
    const env = { get: (key: string, fallback?: string) => ({ SAP_PASSWORD: 'pw' })[key as 'SAP_PASSWORD'] ?? fallback };
    await (new AsyncFunction('sap', 'env', [...generated.preamble, ...generated.body].join('\n')) as (sap: unknown, env: unknown) => Promise<void>)(sap, env);
    expect(calls).toContain('setText("wnd[0]/usr/txtRSYST-BNAME","JDOE")');
    expect(calls).toContain('setText("wnd[0]/usr/pwdRSYST-BCODE","pw")');
    expect(calls).toContain('startTransaction("VA01")');
    expect(calls).toContain('press("wnd[0]/tbar[0]/btn[11]")');
  }) });
checks.push({ title: ('--inline writes neither object and keeps ids and values in the steps'), run: (() => {
    const inline = convertVbs(recording, { testName: 'recorded: demo', inline: true });
    expect(inline.code).not.toMatch(/CONSTANTS|LOCATORS/);
    expect(inline.preamble).toEqual([]);
    expect(inline.body.join('\n')).toContain("sap.setText('wnd[0]/usr/ctxtVBAK-AUART', 'OR')");
  }) });
}
}

function register_memberPath(checks: Check[]): void {
{
checks.push({ title: ('a plain member has no chain'), run: (() => {
    expect(parseMemberPath('text')).toEqual({ via: [], name: 'text' });
  }) });
checks.push({ title: ('walks objects before the final member, keeping literal args'), run: (() => {
    expect(parseMemberPath('columns.elementAt(1).width')).toEqual({
      via: [{ member: 'columns' }, { member: 'elementAt', args: [1] }],
      name: 'width',
    });
  }) });
checks.push({ title: ('string and boolean args, including commas and dots inside strings'), run: (() => {
    expect(parseMemberPath('cell(2,"A.B, C",true).value')).toEqual({
      via: [{ member: 'cell', args: [2, 'A.B, C', true] }],
      name: 'value',
    });
  }) });
checks.push({ title: ('garbage is rejected with the path in the message'), run: (() => {
    expect(() => parseMemberPath('a..b')).toThrow(/member path/);
  }) });
}
{
checks.push({ title: ('is ASCII only (Windows PowerShell 5.1 reads BOM-less scripts in the system code page)'), run: (() => {
    expect([...BRIDGE_SCRIPT].filter((ch) => ch.charCodeAt(0) > 127)).toEqual([]);
  }) });
checks.push({ title: ('handles every transport op the framework can send'), run: (() => {
    for (const op of ['ping', 'attach', 'open', 'busy', 'progress', 'exists', 'get', 'set', 'call', 'children', 'quit']) {
      expect(BRIDGE_SCRIPT).toContain(`'${op}'`);
    }
  }) });
checks.push({ title: ('does not touch the network, the registry or the file system (apart from the screenshot SAP itself writes)'), run: (() => {
    expect(BRIDGE_SCRIPT).not.toMatch(/Invoke-WebRequest|Invoke-RestMethod|Net\.WebClient|Set-ItemProperty|New-Item|Remove-Item|Set-Content|Out-File/i);
  }) });
checks.push({ title: ('the only program it can start is SAP Logon, from the configured path, and only when SAP Logon is not running'), run: (() => {
    const starts = BRIDGE_SCRIPT.match(/Start-Process[^\n]*/gi) ?? [];
    expect(starts).toEqual(['Start-Process -FilePath $logonPath | Out-Null']);
    // ... and only after the attempt to attach to a running one failed and a path was supplied
    const attach = BRIDGE_SCRIPT.indexOf('$engine = Try-GetScriptingEngine');
    expect(attach).toBeGreaterThan(-1);
    expect(BRIDGE_SCRIPT.indexOf('Start-Process')).toBeGreaterThan(attach);
    expect(BRIDGE_SCRIPT).toMatch(/IsNullOrEmpty\(\$logonPath\)[\s\S]*throw/);
  }) });
checks.push({ title: ('classifies errors by what failed (HRESULT / FindById), keeping the English text only as the last fallback'), run: (() => {
    // dead-connection HRESULTs: RPC server unavailable, call failed (x2), disconnected, server died (x2), object not connected
    for (const hresult of ['-2147023174', '-2147023170', '-2147023169', '-2147417848', '-2147418105', '-2147418094', '-2147220995']) expect(BRIDGE_SCRIPT).toContain(hresult);
    expect(BRIDGE_SCRIPT).toContain("$code = 'SESSION_LOST'");
    const classify = BRIDGE_SCRIPT.slice(BRIDGE_SCRIPT.indexOf("$code = 'ERROR'"));
    expect(classify.indexOf('Test-DeadSession')).toBeLessThan(classify.indexOf('$script:notFound'));
    expect(classify.indexOf('$script:notFound')).toBeLessThan(classify.indexOf("'could not be found'"));
    // FindById failing (and the connection being alive) is what marks a control as not found
    expect(BRIDGE_SCRIPT).toMatch(/function Find-Element[\s\S]*Test-DeadSession[\s\S]*\$script:notFound = \$true/);
  }) });
checks.push({ title: ('a dead connection is not swallowed as "no such control" / "no such property"'), run: (() => {
    expect(BRIDGE_SCRIPT).toMatch(/function Read-Prop[\s\S]*Test-DeadSession[\s\S]*throw/);
    expect(BRIDGE_SCRIPT).toMatch(/'exists'[\s\S]*Test-DeadSession[\s\S]*throw/);
  }) });
checks.push({ title: ('braces and quotes are balanced (a cheap guard against an editing slip - not a PowerShell parser)'), run: (() => {
    const stripped = BRIDGE_SCRIPT.replace(/'[^'\n]*'/g, "''").replace(/#.*$/gm, '');
    const count = (ch: string) => stripped.split(ch).length - 1;
    expect(count('{')).toBe(count('}'));
    expect(count('(')).toBe(count(')'));
  }) });
}
}

function register_noAssertion(checks: Check[]): void {
const root = path.resolve(__dirname, '../..');
const cli = path.join(root, 'dist/cli/convertVbs.js');
const recording = path.join(root, 'examples/va01_create_order.vbs');
const vbs = 'session.findById("wnd[0]/usr/txtA").text = "x"\nsession.findById("wnd[0]").sendVKey 0';
const options = { testName: 'recorded: demo', sourceName: 'demo.vbs' };
const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as new (...args: string[]) => (...values: unknown[]) => Promise<void>;
{
checks.push({ title: ('says so in the header and at the end, and ends with a guard that fails'), run: (() => {
    const { code } = convertVbs(vbs, options);
    expect(code).toContain(' *  - NO ASSERTION: this test only performs the recorded actions');
    expect(code).toContain('// TODO(converter): no assertion');
    expect(code).toMatch(/throw new Error\('add an assertion: TODO\(converter\): no assertion/);
    expect(code.indexOf('sendVKey(0)')).toBeLessThan(code.indexOf('throw new Error'));
  }) });
checks.push({ title: ('the guard really fails when the generated lines run (negative control for the converted example passing silently)'), run: (async () => {
    await expect(new AsyncFunction('expect', assertionLines({}).join('\n'))(expect)).rejects.toThrow(/add an assertion/);
  }) });
checks.push({ title: ('page-object mode does the same'), run: (() => {
    const { spec } = convertToPageObjects(vbs, { ...options, baseName: 'demo' });
    expect(spec).toContain(' *  - NO ASSERTION');
    expect(spec).toContain('// TODO(converter): no assertion');
    expect(spec).toContain("throw new Error('add an assertion");
  }) });
checks.push({ title: ('noAssertion: "todo" keeps the TODO and the header note but leaves the guard out'), run: (() => {
    const { code } = convertVbs(vbs, { ...options, noAssertion: 'todo' });
    expect(code).toContain('// TODO(converter): no assertion');
    expect(code).toContain('NO ASSERTION');
    expect(code).not.toContain('throw new Error');
  }) });
checks.push({ title: ('the SAP-aware expect is imported even without an assertion, and kept "used" so the import is never reported as unused'), run: (async () => {
    for (const noAssertion of ['fail', 'todo'] as const) {
      const flat = convertVbs(vbs, { ...options, noAssertion }).code;
      const pages = convertToPageObjects(vbs, { ...options, baseName: 'demo', noAssertion }).spec;
      for (const code of [flat, pages]) {
        expect(code).toContain("import { sapExpect as expect } from '@automation/referenced-automation-sap';");
        expect(code).toContain('void expect;');
      }
    }
    // the placeholder line really references expect: without the import it would be a ReferenceError, with it nothing happens
    await new AsyncFunction('expect', assertionLines({ noAssertion: 'todo' }).join('\n'))(expect);
    await expect(new AsyncFunction(assertionLines({ noAssertion: 'todo' }).join('\n'))()).rejects.toThrow(/expect is not defined/);
  }) });
checks.push({ title: ('expectStatus writes the assertion instead: no TODO, no guard, the matcher imported'), run: (() => {
    const { code } = convertVbs(vbs, { ...options, expectStatus: 'has been saved' });
    expect(code).toContain('await expect(sap).toHaveStatusMessage(/has been saved/i);');
    expect(code).toContain("import { sapExpect as expect } from '@automation/referenced-automation-sap';");
    expect(code).not.toMatch(/TODO\(converter\)|NO ASSERTION|throw new Error|void expect/);
    expect(() => convertVbs(vbs, { ...options, expectStatus: '(' })).toThrow(SyntaxError); // a bad pattern fails at conversion time
  }) });
checks.push({ title: ('the generated body (the statements) is unchanged: only the file gets the assertion lines'), run: (() => {
    expect(convertVbs(vbs, options).body.join('\n')).not.toContain('assertion');
  }) });
}
{
const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts as Record<string, string>;
checks.push({ title: ('convert, convert:pages and convert:data all pass --strict'), run: (() => {
    for (const name of ['convert', 'convert:pages', 'convert:data']) expect(scripts[name], name).toContain('--strict');
  }) });
checks.push({ title: ('--strict is not tripped by the note that a secret was replaced (the converter doing its job), but is by real TODOs'), run: (() => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sapstrict-'));
    const ok = spawnSync('node', [cli, recording, '--out', dir, '--strict'], { encoding: 'utf8' });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('was replaced with env SAP_PASSWORD'); // still reported
    const src = path.join(dir, 'logic.vbs');
    fs.writeFileSync(src, 'If x = 1 Then\n  session.findById("wnd[0]").sendVKey 3\nEnd If\n');
    expect(spawnSync('node', [cli, src, '--strict'], { encoding: 'utf8' }).status).toBe(1);
  }) });
checks.push({ title: ('without --expect-status the output says that the test has no assertion and will fail; --allow-no-assertion and --expect-status change that'), run: (() => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sapassert-'));
    const plain = execFileSync('node', [cli, recording, '--out', dir], { encoding: 'utf8' });
    expect(plain).toContain('no assertion: the test fails until you add one');
    expect(plain).toContain('--expect-text, --expect-title or --expect-status');
    expect(fs.readFileSync(path.join(dir, 'va01_create_order.feature'), 'utf8')).toContain('Then the converted recording has no assertion yet');

    execFileSync('node', [cli, recording, '--out', dir, '--allow-no-assertion']);
    expect(fs.readFileSync(path.join(dir, 'va01_create_order.feature'), 'utf8')).not.toContain('the converted recording has no assertion yet');
    expect(fs.readFileSync(path.join(dir, 'va01_create_order.feature'), 'utf8')).toContain('# TODO(converter): no assertion');

    const asserted = execFileSync('node', [cli, recording, '--out', dir, '--expect-status', 'has been saved'], { encoding: 'utf8' });
    expect(asserted).not.toContain('no assertion');
    expect(fs.readFileSync(path.join(dir, 'va01_create_order.feature'), 'utf8')).toContain('Then the status bar matches "has been saved"');
  }) });
checks.push({ title: ('the committed generated examples carry a real assertion (they run in the suite and must be able to fail)'), run: (() => {
    for (const file of ['features/generated/va01_create_order.feature', 'features/generated/va01_logged_on.feature']) {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      expect(text, file).toContain('Then the status bar matches "has been saved"');
      expect(text, file).not.toContain('TODO(converter)');
      expect(text, file).not.toContain('the converted recording has no assertion yet');
    }
  }) });
}
}

function register_pageobjects(checks: Check[]): void {
const root = path.resolve(__dirname, '../..');
const recording = fs.readFileSync(path.join(root, 'examples/va01_create_order.vbs'), 'utf8');
const cli = path.join(root, 'dist/cli/convertVbs.js');
const options = { testName: 'recorded: demo', baseName: 'demo_flow', sourceName: 'demo.vbs' };
{
checks.push({ title: ('property names come from the field name, without the control-type prefix'), run: (() => {
    expect(propertyName('wnd[0]/usr/ctxtVBAK-AUART')).toBe('vbakAuart');
    expect(propertyName('wnd[0]/usr/txtRSYST-BNAME')).toBe('rsystBname');
    expect(propertyName('wnd[0]/usr/pwdRSYST-BCODE')).toBe('rsystBcode');
    expect(propertyName('wnd[0]/usr/chkINCLUDE_ITEMS')).toBe('includeItems');
    expect(propertyName('wnd[0]/usr/btnBUTTON_SAVE')).toBe('buttonSave');
    expect(propertyName('wnd[0]/usr/tabsTAB_STRIP/tabpDETAIL')).toBe('detail');
    expect(propertyName('wnd[0]/usr/ctxtX[1,0]')).toBe('x'); // positions are not part of the name
  }) });
checks.push({ title: ('reserved words and leading digits are made safe'), run: (() => {
    expect(propertyName('wnd[0]/usr/txtDEFAULT')).toBe('default_');
    expect(propertyName('wnd[0]/usr/txt123')).toBe('_123');
  }) });
}
{
const result = convertToPageObjects(recording, options);
checks.push({ title: ('the recording is cut into screens where SAP changes screen'), run: (() => {
    expect(result.screens.map((s) => s.className)).toEqual(['DemoFlowScreen1Page', 'DemoFlowScreen2Page', 'DemoFlowScreen3Page']);
    expect(result.screens.map((s) => s.marker)).toEqual(['wnd[0]/usr/txtRSYST-MANDT', 'wnd[0]/usr/ctxtVBAK-AUART', 'wnd[0]/usr/ctxtKUAGV-KUNNR']);
    expect(result.screens[0]?.controls).toEqual(['logonClient', 'logonUser', 'logonPassword', 'logonLanguage']);
  }) });
checks.push({ title: ('every technical id lives in the pages file - the spec has none of its own for page controls'), run: (() => {
    for (const id of ['wnd[0]/usr/ctxtVBAK-AUART', 'wnd[0]/usr/txtRSYST-BNAME', 'wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG']) {
      expect(result.pages.code).toContain(id);
      expect(result.spec).not.toContain(id);
    }
  }) });
checks.push({ title: ('the command field, toolbar and status bar are in a shared base class, not repeated per screen'), run: (() => {
    expect(result.pages.code).toContain('abstract class DemoFlowScreen extends SapPage');
    expect(result.pages.code.match(/readonly commandField/g)).toHaveLength(1);
    expect(result.pages.code).toContain('toolbarButton(n: number)');
    expect(result.spec).toContain('.toolbarButton(11).press()'); // btn[11] is the Save button
    expect(result.spec).not.toContain("'wnd[0]/tbar[0]/btn[11]'");
  }) });
checks.push({ title: ('a step on a screen of its own (typing the t-code) uses the frame class, not a raw id'), run: (() => {
    expect(result.pages.code).toContain('export class DemoFlowFrame extends DemoFlowScreen');
    expect(result.spec).toMatch(/const frame\d = await new DemoFlowFrame\(sap\)\.waitUntilDisplayed\(\)/);
    expect(result.spec).toMatch(/frame\d\.commandField\.fill\(/);
  }) });
checks.push({ title: ('a table control becomes a table helper; direct members go through .locator, cells through .cell'), run: (() => {
    expect(result.pages.code).toMatch(/readonly sapmv45atctrlUErfAuftragTable = this\.sap\.table\(LOCATORS\.sapmv45atctrlUErfAuftrag\)/);
    expect(result.pages.code).toContain("sapmv45atctrlUErfAuftrag: 'wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG',");
    expect(result.spec).toContain("Table.locator.set('columns.elementAt(1).width', 18)");
    expect(result.spec).toContain(".cell('ctxtRV45A-MABNR', 1, 0).fill(");
  }) });
checks.push({ title: ('each page is waited for before it is used; variable names match the class numbers'), run: (() => {
    expect(result.spec).toMatch(/const screen1 = await new DemoFlowScreen1Page\(sap\)\.waitUntilDisplayed\(\)/);
    expect(result.spec).toMatch(/const screen2 = await new DemoFlowScreen2Page\(sap\)\.waitUntilDisplayed\(\)/);
    expect(result.spec).toMatch(/const screen3 = await new DemoFlowScreen3Page\(sap\)\.waitUntilDisplayed\(\)/);
  }) });
checks.push({ title: ('the recorded password is in none of the generated files'), run: (() => {
    expect(result.spec).not.toContain('correct-horse');
    expect(result.pages.code).not.toContain('correct-horse');
    expect(result.pages.code).toContain("return env.get('SAP_PASSWORD');"); // CONSTANTS holds the getter; the spec only refers to it
    expect(result.spec).toContain('CONSTANTS.inputs.logonPassword');
  }) });
checks.push({ title: ('sleeps are dropped, and logic the converter cannot translate is carried as a TODO'), run: (() => {
    expect(result.spec).toContain('WScript.Sleep(500) dropped');
    const withLogic = convertToPageObjects(`session.findById("wnd[0]/usr/txtA").text = "1"\nIf x = 1 Then\n  session.findById("wnd[0]").sendVKey 3\nEnd If`, options);
    expect(withLogic.spec).toContain('TODO(manual');
    expect(withLogic.spec).not.toMatch(/await sap\.sendVKey\(3\)/);
  }) });
checks.push({ title: ('a pop-up control is not put on a page (it is not part of the main screen)'), run: (() => {
    const popup = convertToPageObjects(`session.findById("wnd[0]/usr/txtA").text = "1"\nsession.findById("wnd[1]/usr/btnOK").press`, options);
    expect(popup.screens[0]?.controls).toEqual(['a']); // no page class has it
    expect(popup.pages.code).toContain("ok: 'wnd[1]/usr/btnOK',"); // it is only a named id in LOCATORS
    expect(popup.pages.code).not.toMatch(/readonly ok\b/);
    expect(popup.spec).toContain('sap.locator(LOCATORS.ok).press()');
  }) });
checks.push({ title: ('two fields with the same name on one screen get distinct properties'), run: (() => {
    const dup = convertToPageObjects(`session.findById("wnd[0]/usr/txtNAME").text = "a"\nsession.findById("wnd[0]/usr/subX/txtNAME").text = "b"`, options);
    expect(dup.screens[0]?.controls).toEqual(['name', 'name2']);
  }) });
checks.push({ title: ('flat mode is untouched: there is no pages file unless asked for'), run: (() => {
    expect(result.pages.fileName).toBe('DemoFlowPages.ts');
  }) });
}
{
const result = convertToPageObjects(recording, { ...options, dataDriven: true });
checks.push({ title: ('recorded literals become columns; one row holds what was recorded'), run: (() => {
    expect(result.data?.fileName).toBe('demo_flow.data.csv');
    expect(result.data?.rows).toEqual([{ okcd: '/nVA01', vbakAuart: 'OR', vbakVkorg: '1000', vbakVtweg: '10', vbakSpart: '00', kuagvKunnr: '1000', rv45aMabnr_c1r0: 'TG11', rv45aKwmeng_c3r0: '5' }]);
  }) });
checks.push({ title: ('values that come from the environment (user, client, password) are NOT in the data file'), run: (() => {
    const csv = csvUtils.toCsv(result.data?.rows ?? []);
    expect(csv).not.toContain('correct-horse');
    expect(csv).not.toContain('TESTUSER');
    expect(Object.keys(result.data?.rows[0] ?? {})).not.toContain('rsystBname');
  }) });
checks.push({ title: ('the spec makes one test per row and reads each cell through a helper that names a missing column'), run: (() => {
    expect(result.spec).toContain('for (const [index, data] of rows.entries())');
    expect(result.spec).toContain('csvUtils.parseCsvFile');
    expect(result.spec).toContain("field(data, 'vbakAuart')");
    expect(result.spec).toContain('has no column');
    expect(result.spec).not.toContain("'OR'"); // the recorded value is data now, not code
  }) });
checks.push({ title: ('the same field set twice gets two columns'), run: (() => {
    const twice = convertToPageObjects(`session.findById("wnd[0]/usr/txtQTY").text = "1"\nsession.findById("wnd[0]").sendVKey 0\nsession.findById("wnd[0]/usr/txtQTY").text = "2"`, { ...options, dataDriven: true });
    expect(Object.keys(twice.data?.rows[0] ?? {})).toEqual(['qty', 'qty_2']);
  }) });
checks.push({ title: ('without --data nothing is parameterised'), run: (() => {
    expect(convertToPageObjects(recording, options).data).toBeUndefined();
    expect(convertToPageObjects(recording, options).pages.code).toContain("vbakAuart: 'OR',"); // typed values are in CONSTANTS, not in the CSV
  }) });
}
{
checks.push({ title: ('is exactly what the converter produces from the committed recording (so it cannot rot)'), run: (() => {
    const generated = convertToPageObjects(recording, {
      testName: 'recorded: va01_create_order',
      baseName: 'va01_create_order',
      sourceName: 'examples/va01_create_order.vbs',
      testImport: '../sapFakeTest',
      sapImport: '../../../../src',
      tag: '@sapgui-sample',
      dataDriven: true,
      expectStatus: 'has been saved',
      expectImport: '../../../src',
    });
    const dir = path.join(root, 'tests/gui/generated');
    expect(generated.spec).toContain('for (const [index, data] of rows.entries())'); // the spec form still exists in the API; the committed generated output is now the feature + pages + CSV
    expect(fs.readFileSync(path.join(dir, 'pages', generated.pages.fileName), 'utf8')).toBe(generated.pages.code);
    expect(fs.readFileSync(path.join(dir, 'va01_create_order.data.csv'), 'utf8')).toBe(csvUtils.toCsv(generated.data?.rows ?? []));
  }) });
}
{
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sapgen-'));
checks.push({ title: ('--out is a folder unless it ends in .ts, and is created if missing'), run: (() => {
    const out = path.join(tmp(), 'not', 'yet', 'there');
    const run = spawnSync('node', [cli, path.join(root, 'examples/va01_create_order.vbs'), '--out', out, '--page-objects'], { encoding: 'utf8' });
    expect(run.status).toBe(0);
    expect(fs.existsSync(path.join(out, 'va01_create_order.feature'))).toBe(true);
    expect(fs.existsSync(path.join(out, 'pages', 'Va01CreateOrderPages.ts'))).toBe(true);
  }) });
checks.push({ title: ('--data writes the CSV next to the spec and says how many columns'), run: (() => {
    const out = tmp();
    const run = spawnSync('node', [cli, path.join(root, 'examples/va01_create_order.vbs'), '--out', out, '--data'], { encoding: 'utf8' });
    expect(run.stdout).toContain('8 column(s)');
    expect(fs.readFileSync(path.join(out, 'va01_create_order.data.csv'), 'utf8')).toContain('okcd,vbakAuart');
  }) });
checks.push({ title: ('a single .ts path is still honoured for flat output'), run: (() => {
    const file = path.join(tmp(), 'custom.spec.ts');
    spawnSync('node', [cli, path.join(root, 'examples/va01_create_order.vbs'), '--out', file]);
    // a .ts --out name is honoured as the same name with .feature - the output is a feature now, never a spec
    expect(fs.existsSync(file)).toBe(false);
    expect(fs.existsSync(file.replace(/\.ts$/, '.feature'))).toBe(true);
  }) });
}
{
const result = convertToPageObjects(recording, options);
const code = result.pages.code;
checks.push({ title: ('both objects (exported) come first, then the page classes built from them'), run: (() => {
    expect(code.indexOf('export const CONSTANTS = {')).toBeGreaterThan(0);
    expect(code.indexOf('export const LOCATORS = {')).toBeGreaterThan(code.indexOf('export const CONSTANTS'));
    expect(code.indexOf('abstract class DemoFlowScreen')).toBeGreaterThan(code.indexOf('export const LOCATORS'));
    expect(code).toContain("const env = loadEnv();");
    expect(code).toContain("vbakAuart: 'wnd[0]/usr/ctxtVBAK-AUART',");
    expect(code).toContain("readonly vbakAuart = this.sap.locator(LOCATORS.vbakAuart);");
  }) });
checks.push({ title: ('the spec imports what it uses from the pages file and has no env and no ids of its own'), run: (() => {
    expect(result.spec).toMatch(/import \{ CONSTANTS, [^}]*DemoFlowScreen1Page[^}]*\} from '\.\/pages\/DemoFlowPages';/);
    expect(result.spec).not.toMatch(/loadEnv|env\.get/);
    expect(result.spec).toContain('.fill(CONSTANTS.inputs.vbakAuart)');
    expect(result.spec).toContain('.fill(CONSTANTS.inputs.logonUser)');
  }) });
checks.push({ title: ('--data keeps typed values in the CSV; CONSTANTS then holds only what comes from the environment'), run: (() => {
    const data = convertToPageObjects(recording, { ...options, dataDriven: true });
    expect(data.pages.code).toContain('get logonPassword()');
    expect(data.pages.code).not.toContain("vbakAuart: 'OR'");
    expect(data.spec).toContain("field(data, 'vbakAuart')");
  }) });
}
}

function register_parser(checks: Check[]): void {
const kinds = (steps: Step[]) => steps.map((s) => s.kind);
{
checks.push({ title: ('drops the connect-to-SAP preamble (the fixture attaches the session instead)'), run: (() => {
    const { steps } = parseVbs(`If Not IsObject(application) Then
   Set SapGuiAuto  = GetObject("SAPGUI")
   Set application = SapGuiAuto.GetScriptingEngine
End If
If Not IsObject(connection) Then
   Set connection = application.Children(0)
End If
If Not IsObject(session) Then
   Set session    = connection.Children(0)
End If
If IsObject(WScript) Then
   WScript.ConnectObject session,     "on"
   WScript.ConnectObject application, "on"
End If
session.findById("wnd[0]/tbar[0]/btn[0]").press
`);
    expect(steps).toEqual([{ kind: 'call', id: 'wnd[0]/tbar[0]/btn[0]', method: 'press', args: [], into: undefined, line: 15 }]);
  }) });
checks.push({ title: ('set, call, sendVKey with and without parentheses'), run: (() => {
    const { steps } = parseVbs(`session.findById("wnd[0]/usr/txtA").text = "x"
session.findById("wnd[0]").sendVKey 0
session.findById("wnd[0]").sendVKey(11)
session.findById("wnd[0]/usr/chkB").selected = true
session.findById("wnd[0]/usr/txtA").caretPosition = 4`);
    expect(steps.map((s) => (s.kind === 'set' || s.kind === 'call' ? `${s.kind}:${'prop' in s ? s.prop : s.method}` : s.kind))).toEqual([
      'set:text',
      'call:sendVKey',
      'call:sendVKey',
      'set:selected',
      'set:caretPosition',
    ]);
    expect(steps[1]).toMatchObject({ args: [{ kind: 'number', value: 0 }] });
    expect(steps[3]).toMatchObject({ value: { kind: 'boolean', value: true } });
  }) });
checks.push({ title: ('With blocks: relative findById and bare .member resolve against the block target'), run: (() => {
    const { steps } = parseVbs(`With session.findById("wnd[0]/usr/tblX")
    .verticalScrollbar.position = 12
    .findById("ctxtA[1,0]").text = "TG11"
End With
session.findById("wnd[0]/usr/txtAfter").text = "y"`);
    expect(steps).toMatchObject([
      { kind: 'set', id: 'wnd[0]/usr/tblX', prop: 'verticalScrollbar.position' },
      { kind: 'set', id: 'wnd[0]/usr/tblX/ctxtA[1,0]', prop: 'text' },
      { kind: 'set', id: 'wnd[0]/usr/txtAfter' },
    ]);
  }) });
checks.push({ title: ('chained access keeps literal arguments in the path'), run: (() => {
    const { steps } = parseVbs(`session.findById("wnd[0]/usr/tblX").columns.elementAt(1).width = 18
session.findById("wnd[0]/usr/tblX").getAbsoluteRow(3).selected = true
session.findById("wnd[0]/usr/grid").getCellValue(2, "MATNR")`);
    expect(steps).toMatchObject([
      { kind: 'set', prop: 'columns.elementAt(1).width', value: { kind: 'number', value: 18 } },
      { kind: 'set', prop: 'getAbsoluteRow(3).selected' },
      { kind: 'call', method: 'getCellValue', args: [{ kind: 'number', value: 2 }, { kind: 'string', value: 'MATNR' }] },
    ]);
  }) });
checks.push({ title: ('a variable inside a chained path is flagged, not guessed'), run: (() => {
    const { steps } = parseVbs(`session.findById("wnd[0]/usr/tblX").getAbsoluteRow(i).selected = true`);
    expect(steps).toMatchObject([{ kind: 'unsupported', reason: expect.stringContaining('chained member path') }]);
  }) });
checks.push({ title: ('line continuations and doubled quotes inside strings'), run: (() => {
    const { steps } = parseVbs(`session.findById("wnd[0]/usr/txtA").text = _
    "say ""hi"""`);
    expect(steps).toMatchObject([{ kind: 'set', value: { kind: 'string', value: 'say "hi"' }, line: 1 }]);
  }) });
checks.push({ title: ('an apostrophe inside a string is not a comment'), run: (() => {
    const { steps } = parseVbs(`session.findById("wnd[0]/usr/txtA").text = "it's fine" ' trailing comment`);
    expect(steps).toMatchObject([{ kind: 'set', value: { kind: 'string', value: "it's fine" } }]);
  }) });
checks.push({ title: ('element variables: Set btn = findById(...) then btn.press'), run: (() => {
    const { steps } = parseVbs(`Set btn = session.findById("wnd[0]/tbar[0]/btn[11]")
btn.press`);
    expect(steps).toMatchObject([{ kind: 'call', id: 'wnd[0]/tbar[0]/btn[11]', method: 'press' }]);
  }) });
checks.push({ title: ('reading a value into a variable'), run: (() => {
    const { steps } = parseVbs(`orderNo = session.findById("wnd[0]/usr/txtORDER").text`);
    expect(steps).toMatchObject([{ kind: 'get', id: 'wnd[0]/usr/txtORDER', prop: 'text', into: 'orderNo' }]);
  }) });
checks.push({ title: ('WScript.Sleep is recognised (and later dropped by the generator)'), run: (() => {
    expect(parseVbs('WScript.Sleep 500').steps).toEqual([{ kind: 'sleep', ms: 500, line: 1 }]);
  }) });
checks.push({ title: ('If/For logic is passed through as TODO, never executed unconditionally'), run: (() => {
    const { steps } = parseVbs(`session.findById("wnd[0]/usr/txtA").text = "1"
If session.findById("wnd[0]/sbar").text <> "" Then
    session.findById("wnd[0]").sendVKey 3
End If
session.findById("wnd[0]/usr/txtB").text = "2"`);
    expect(kinds(steps)).toEqual(['set', 'unsupported', 'unsupported', 'unsupported', 'set']);
    // the statement INSIDE the If must not have become a plain unconditional step
    expect(steps.filter((s) => s.kind === 'call')).toHaveLength(0);
  }) });
checks.push({ title: ('MsgBox and friends have no meaning in an automated run and are reported'), run: (() => {
    const { steps } = parseVbs('MsgBox "done"');
    expect(steps).toMatchObject([{ kind: 'unsupported', reason: expect.stringContaining('dropped') }]);
  }) });
checks.push({ title: ('tolerates a BOM and CRLF line endings (files saved by the recorder on Windows)'), run: (() => {
    const { steps } = parseVbs('\uFEFFsession.findById("wnd[0]/usr/txtA").text = "x"\r\nsession.findById("wnd[0]").sendVKey 0\r\n');
    expect(kinds(steps)).toEqual(['set', 'call']);
  }) });
checks.push({ title: ('table-control cell ids with [col,row] survive intact'), run: (() => {
    const id = 'wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]';
    expect(parseVbs(`session.findById("${id}").text = "TG11"`).steps).toMatchObject([{ id }]);
  }) });
}
}

function register_recordingEncoding(checks: Check[]): void {
const script = 'session.findById("wnd[0]/usr/txtRSYST-BNAME").text = "JDOE"\r\nsession.findById("wnd[0]").sendVKey 0\r\n';
const utf16le = (text: string, bom = true) => Buffer.concat([bom ? Buffer.from([0xff, 0xfe]) : Buffer.alloc(0), Buffer.from(text, 'utf16le')]);
const utf16be = (text: string) => {
  const body = Buffer.from(text, 'utf16le');
  body.swap16();
  return Buffer.concat([Buffer.from([0xfe, 0xff]), body]);
};
{
checks.push({ title: ('UTF-16 LE with a BOM (SAP GUI\'s default "Unicode"), UTF-16 BE, UTF-16 without a BOM, UTF-8 with and without a BOM and plain text all give the same text'), run: (() => {
    const accented = `${script}rem Größe – “quoted”\r\n`;
    for (const bytes of [utf16le(accented), utf16be(accented), utf16le(accented, false), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(accented, 'utf8')]), Buffer.from(accented, 'utf8')])
      expect(decodeRecording(bytes)).toBe(accented);
  }) });
checks.push({ title: ('a Unicode recording converts to the same test as the same recording saved as UTF-8 (the old reader produced nothing usable)'), run: (() => {
    const fromUtf8 = convertVbs(decodeRecording(Buffer.from(script, 'utf8')), { testName: 't', sourceName: 'x.vbs' });
    const fromUtf16 = convertVbs(decodeRecording(utf16le(script)), { testName: 't', sourceName: 'x.vbs' });
    expect(fromUtf16.code).toBe(fromUtf8.code);
    expect(fromUtf16.code).toContain('wnd[0]/usr/txtRSYST-BNAME');
    // negative control: the UTF-8 reader on UTF-16 bytes does not find the control
    expect(convertVbs(utf16le(script).toString('utf8'), { testName: 't', sourceName: 'x.vbs' }).code).not.toContain('wnd[0]/usr/txtRSYST-BNAME');
  }) });
checks.push({ title: ('the converter command line accepts a UTF-16 recording'), run: (async () => {
    const { spawnSync } = await import('node:child_process');
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vbs-enc-'));
    fs.writeFileSync(path.join(dir, 'rec.vbs'), utf16le(script));
    const result = spawnSync(process.execPath, [path.resolve(__dirname, '../../dist/cli/convertVbs.js'), path.join(dir, 'rec.vbs'), '--out', dir, '--allow-no-assertion'], { encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(0);
    expect(fs.readFileSync(path.join(dir, 'rec.feature'), 'utf8')).toContain('wnd[0]/usr/txtRSYST-BNAME');
    fs.rmSync(dir, { recursive: true, force: true });
  }) });
}
}

function register_endToEnd(checks: Check[]): void {
  const root = path.resolve(__dirname, '../..');
  const recording = path.join(root, 'examples/va01_create_order.vbs');
  const cli = path.join(root, 'dist/cli/convertVbs.js');
  const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as new (
    ...args: string[]
  ) => (sap: SapGuiSession, env: unknown) => Promise<void>;
  const sampleEnv = (values: Record<string, string>) => ({
    get: (key: string, fallback?: string) => values[key] ?? fallback,
  });
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sapvbs-'));

  checks.push({
    title: 'the generated statements execute against the simulated SAP and create the order',
    run: async () => {
      const { body, preamble } = convertVbs(fs.readFileSync(recording, 'utf8'), { testName: 'e2e' });
      const fake = createSampleSapSystem({ transitionDelayMs: 100 });
      const sap = await SapGuiSession.attach(fake, { timeoutMs: 5_000, pollMs: 10 });
      await new AsyncFunction('sap', 'env', [...preamble, ...body].join('\n'))(sap, sampleEnv({ SAP_PASSWORD: 'correct-horse' }));
      expect(fake.currentScreen).toBe('saved');
      expect(await sap.statusBarText()).toBe('Standard Order 4711 has been saved');
      expect(fake.calls).toContainEqual({
        op: 'set',
        id: 'wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]',
        name: 'text',
        args: ['TG11'],
      });
    },
  });

  // The wrong-password case (task §c): the body/preamble execution API of convertVbs is kept, and the generated
  // body lines are executed in-process against the fake with a wrong SAP_PASSWORD - the run stops at the logon
  // screen and the failure names the logon error. (The generated FEATURE's recorded steps replay the same
  // statements through registerRecordedSapSteps; the §5a run proves they pass with the correct password.)
  checks.push({
    title: 'a run with the wrong password stops at the logon screen and says why',
    run: async () => {
      const { body, preamble } = convertVbs(fs.readFileSync(recording, 'utf8'), { testName: 'e2e' });
      const fake = createSampleSapSystem({ transitionDelayMs: 20 });
      const sap = await SapGuiSession.attach(fake, { timeoutMs: 500, pollMs: 10 });
      const failure = await new AsyncFunction('sap', 'env', [...preamble, ...body].join('\n'))(
        sap,
        sampleEnv({ SAP_PASSWORD: 'wrong' }),
      ).catch((e: unknown) => e);
      expect(failure).toBeInstanceOf(Error);
      expect((failure as Error).message).toContain('not found');
      expect((failure as Error).message).toContain('Name or password is incorrect');
    },
  });

  checks.push({
    title: 'the committed feature is exactly what the converter produces from the committed recording (drift guard D3)',
    run: () => {
      const regenerated = convertVbsToFeature(fs.readFileSync(recording, 'utf8'), {
        testName: 'recorded: va01_create_order',
        sourceName: 'examples/va01_create_order.vbs',
        tag: '@sapgui-sample',
        expectStatus: 'has been saved',
      }).feature;
      expect(fs.readFileSync(path.join(root, 'features/generated/va01_create_order.feature'), 'utf8')).toBe(regenerated);
    },
  });

  checks.push({
    title: 'converts a file, writes <name>.feature, and never prints or writes the password',
    run: () => {
      const dir = tmp();
      const out = execFileSync('node', [cli, recording, '--out', dir], { encoding: 'utf8' });
      const written = fs.readFileSync(path.join(dir, 'va01_create_order.feature'), 'utf8');
      expect(out).toContain('va01_create_order.feature');
      expect(written).not.toContain('correct-horse');
      expect(out).not.toContain('correct-horse');
    },
  });

  checks.push({
    title: 'converts a whole folder',
    run: () => {
      const input = tmp();
      const output = tmp();
      fs.copyFileSync(recording, path.join(input, 'a.vbs'));
      fs.copyFileSync(recording, path.join(input, 'b.vbs'));
      execFileSync('node', [cli, input, '--out', output]);
      expect(fs.readdirSync(output).sort()).toEqual(['a.feature', 'b.feature']);
    },
  });

  checks.push({
    title: '--param reads a field from the environment instead of embedding it',
    run: () => {
      const dir = tmp();
      execFileSync('node', [cli, recording, '--out', dir, '--param', 'VKORG=SALES_ORG']);
      const feature = fs.readFileSync(path.join(dir, 'va01_create_order.feature'), 'utf8');
      expect(feature).toContain('{{env:SALES_ORG}}');
      expect(feature).toContain("recorded default for SALES_ORG: '1000'");
    },
  });

  checks.push({
    title: '--strict exits non-zero when something needs manual attention, and still writes the file',
    run: () => {
      const dir = tmp();
      const src = path.join(dir, 'logic.vbs');
      fs.writeFileSync(src, 'If x = 1 Then\n  session.findById("wnd[0]").sendVKey 3\nEnd If\n');
      const result = spawnSync('node', [cli, src, '--strict'], { encoding: 'utf8' });
      expect(result.status).toBe(1);
      expect(fs.existsSync(path.join(dir, 'logic.feature'))).toBe(true);
    },
  });

  checks.push({
    title: 'without --strict the same input succeeds but reports the TODO',
    run: () => {
      const dir = tmp();
      const src = path.join(dir, 'logic.vbs');
      fs.writeFileSync(src, 'If x = 1 Then\n  session.findById("wnd[0]").sendVKey 3\nEnd If\n');
      const result = spawnSync('node', [cli, src], { encoding: 'utf8' });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('was not converted');
    },
  });

  checks.push({
    title: 'usage errors exit 2 with the usage text',
    run: () => {
      const result = spawnSync('node', [cli, '--nope'], { encoding: 'utf8' });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('Usage:');
    },
  });

  checks.push({
    title: 'convertVbsToFeature: the va01 recording converts with no TODOs and a status assertion step',
    run: () => {
      const result = convertVbsToFeature(fs.readFileSync(recording, 'utf8'), {
        testName: 'recorded: va01_create_order',
        sourceName: 'examples/va01_create_order.vbs',
        tag: '@sapgui-sample',
        expectStatus: 'has been saved',
      });
      expect(result.todos).toBe(0);
      expect(result.feature).not.toContain('# TODO(converter)');
      expect(result.feature).toContain('Then the status bar matches "has been saved"');
      expect(result.feature).toContain('{{env:SAP_PASSWORD}}');
      expect(result.feature).not.toContain('correct-horse');
    },
  });

  checks.push({
    title: 'convertVbsToFeature: a recording without an assertion gets the TODO and the failing no-assertion step',
    run: () => {
      const result = convertVbsToFeature('session.findById("wnd[0]/usr/txtA").text = "x"', { testName: 'recorded: demo', sourceName: 'demo.vbs' });
      expect(result.todos).toBe(1);
      expect(result.feature).toContain('# TODO(converter): no assertion');
      expect(result.feature).toContain('Then the converted recording has no assertion yet');
      const todoMode = convertVbsToFeature('session.findById("wnd[0]/usr/txtA").text = "x"', {
        testName: 'recorded: demo',
        sourceName: 'demo.vbs',
        noAssertion: 'todo',
      });
      expect(todoMode.feature).toContain('# TODO(converter): no assertion');
      expect(todoMode.feature).not.toContain('the converted recording has no assertion yet');
    },
  });

  checks.push({
    title: 'convertVbsToFeature: data mode makes a Scenario Outline whose Examples carry the recorded row',
    run: () => {
      const result = convertVbsToFeature(fs.readFileSync(recording, 'utf8'), {
        testName: 'recorded: va01_create_order',
        sourceName: 'examples/va01_create_order.vbs',
        tag: '@sapgui-sample',
        expectStatus: 'has been saved',
        dataDriven: true,
      });
      expect(result.feature).toContain('Scenario Outline: recorded: va01_create_order @sapgui-sample');
      expect(result.feature).toContain('| okcd | vbakAuart | vbakVkorg |');
      expect(result.feature).toContain('| /nVA01 | OR | 1000 |');
      expect(result.data?.rows[0]).toMatchObject({ okcd: '/nVA01', vbakAuart: 'OR', rv45aMabnr_c1r0: 'TG11' });
    },
  });
}

register_converterAssertions(checks);
register_converterSecrets(checks);
register_generator(checks);
register_memberPath(checks);
register_noAssertion(checks);
register_pageobjects(checks);
register_parser(checks);
register_recordingEncoding(checks);
register_endToEnd(checks);

Given('converter check {int} passes', async ({}, index: number) => {
  const check = checks[index];
  if (!check) throw new Error(`no converter check ${index} - the registry has ${checks.length}`);
  await check.run();
});
