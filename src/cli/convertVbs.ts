#!/usr/bin/env node
import * as fs from 'node:fs';
import * as path from 'node:path';
import { csvUtils } from '@automation/referenced-automation-utils';
import { convertToPageObjects, convertVbsToFeature, decodeRecording, hasAssertion, type ParamRule } from '../vbs';

const USAGE = `sap-vbs-to-playwright - turn SAP GUI Scripting recordings (.vbs) into Playwright tests

Usage:
  sap-vbs-to-playwright <file.vbs | folder> [options]

Options:
  --out <file.feature|folder>  Where to write the feature(s): a .feature file name, or a folder (created if needed). Default: next to the input, <name>.feature.
                          (A .ts name is accepted for compatibility and written as the same name with .feature instead.)
  --test-import <module>  Accepted for compatibility with the old spec output; it no longer changes the feature output
                          (a feature has no imports - the step layer provides the session fixture).
  --param <id-regex>=<ENV_VAR>
                          Read the value typed into any field whose id matches from an environment variable
                          instead of embedding it. Repeatable. Passwords, user, client and language are
                          handled by default.
  --tag <tag>             Tag added to the test title. Default: @sapgui.
  --keep-session-prefix   Keep the recorder's /app/con[0]/ses[0]/ id prefix.
  --no-line-comments      Don't add "// vbs:<line>" trace comments.
  --inline                Accepted for compatibility; it no longer changes the feature output (recorded steps always carry
                          ids and values where they are used).
  --page-objects          Also generate page objects (one class per screen, ids in one place) for the step layer,
                          written to <out>/pages/<Name>Pages.ts. The test output is still a .feature in the recorded
                          vocabulary - the page objects are generated for the step layer, not used by the feature text.
  --data                  Make every literal typed in the recording a column of <name>.data.csv (written as before) and turn
                          the feature into a Scenario Outline whose Examples carry the recorded row (implies --page-objects).
  --sap-import <module>   Module the page objects import SapPage from. Default: @automation/referenced-automation-sap.
  --expect-status <regex> An assertion: at the end the status bar must match this (case-insensitive), e.g. "has been saved".
  --expect-text <text>    An assertion: at the end this text must be on the screen (a label, button, tab ...), written as
                          await expect(sap.getByText('<text>').first()).toExist();  Repeatable.
  --expect-title <regex>  An assertion: at the end the main window's title must match this (case-insensitive), e.g. "Standard Order".
                          Use any combination of --expect-status, --expect-text and --expect-title. Without any, a converted test
                          has NO assertion (a recording only performs actions): it ends with a TODO and a guard that FAILS the
                          test until you add one.
  --expect-import <mod>   Accepted for compatibility with the old spec output; it no longer changes the feature output
                          (the recorded assertion steps are part of the step vocabulary).
  --fixture <sap|loggedInSap|auto>
                          The session fixture the test uses. sap: only opens the connection (a recording that starts at the logon
                          screen). loggedInSap: logs on first unless SAP is already logged on (a recording made inside SAP).
                          auto (default): sap when the recording contains logon steps, loggedInSap when it does not.
  --allow-no-assertion    Leave the failing guard out (the TODO comment and the header note stay). For examples and spikes.
  --strict                Exit with an error if anything could not be converted automatically (control flow, unsupported lines).
                          Notes about what the converter did on purpose - a secret replaced by an environment read - do not count.
  -h, --help
`;

function parseArgs(argv: string[]) {
  const opts = {
    input: '',
    out: '',
    testImport: undefined as string | undefined,
    tag: undefined as string | undefined,
    params: [] as ParamRule[],
    keepPrefix: false,
    lineComments: true,
    strict: false,
    pageObjects: false,
    inline: false,
    data: false,
    sapImport: undefined as string | undefined,
    expectStatus: undefined as string | undefined,
    expectText: [] as string[],
    expectTitle: undefined as string | undefined,
    fixture: 'auto' as 'sap' | 'loggedInSap' | 'auto',
    expectImport: undefined as string | undefined,
    allowNoAssertion: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    const value = () => {
      const next = argv[++i];
      if (next === undefined) throw new Error(`${arg} needs a value`);
      return next;
    };
    if (arg === '-h' || arg === '--help') {
      process.stdout.write(USAGE);
      process.exit(0);
    } else if (arg === '--out') opts.out = value();
    else if (arg === '--test-import') opts.testImport = value();
    else if (arg === '--tag') opts.tag = value();
    else if (arg === '--keep-session-prefix') opts.keepPrefix = true;
    else if (arg === '--no-line-comments') opts.lineComments = false;
    else if (arg === '--strict') opts.strict = true;
    else if (arg === '--expect-status') opts.expectStatus = value();
    else if (arg === '--expect-text') opts.expectText.push(value());
    else if (arg === '--expect-title') opts.expectTitle = value();
    else if (arg === '--fixture') {
      const fixture = value();
      if (fixture !== 'sap' && fixture !== 'loggedInSap' && fixture !== 'auto') throw new Error(`--fixture must be sap, loggedInSap or auto (found "${fixture}")`);
      opts.fixture = fixture;
    } else if (arg === '--expect-import') opts.expectImport = value();
    else if (arg === '--allow-no-assertion') opts.allowNoAssertion = true;
    else if (arg === '--inline') opts.inline = true;
    else if (arg === '--page-objects') opts.pageObjects = true;
    else if (arg === '--data') {
      opts.data = true;
      opts.pageObjects = true;
    } else if (arg === '--sap-import') opts.sapImport = value();
    else if (arg === '--param') {
      const [pattern, envVar] = value().split('=');
      if (!pattern || !envVar) throw new Error('--param expects <id-regex>=<ENV_VAR>');
      opts.params.push({ idPattern: new RegExp(pattern, 'i'), envVar });
    } else if (arg.startsWith('-')) throw new Error(`unknown option ${arg}`);
    else opts.input = arg;
  }
  if (!opts.input) throw new Error('missing input file or folder');
  return opts;
}

function main(): void {
  let opts: ReturnType<typeof parseArgs>;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n\n${USAGE}`);
    process.exit(2);
  }

  const inputs = fs.statSync(opts.input).isDirectory()
    ? fs
        .readdirSync(opts.input)
        .filter((f) => f.toLowerCase().endsWith('.vbs'))
        .map((f) => path.join(opts.input, f))
    : [opts.input];
  if (inputs.length === 0) {
    process.stderr.write(`no .vbs files found in ${opts.input}\n`);
    process.exit(2);
  }

  let totalWarnings = 0;
  for (const file of inputs) {
    const name = path.basename(file, path.extname(file));
    // --out is a file only if it names one (ends in .feature, or .ts for compatibility); otherwise it is a folder, whether or not it exists yet.
    const outPath =
      inputs.length === 1 && opts.out.endsWith('.feature')
        ? opts.out
        : inputs.length === 1 && opts.out.endsWith('.ts')
          ? opts.out.replace(/\.ts$/, '.feature')
          : path.join(opts.out || path.dirname(file), `${name}.feature`);
    const common = {
      testName: `recorded: ${name}`,
      sourceName: path.relative(process.cwd(), file).replace(/\\/g, '/'),
      testImport: opts.testImport,
      tag: opts.tag,
      stripSessionPrefix: !opts.keepPrefix,
      params: opts.params,
      lineComments: opts.lineComments,
      inline: opts.inline,
      expectStatus: opts.expectStatus,
      expectText: opts.expectText,
      expectTitle: opts.expectTitle,
      fixture: opts.fixture,
      noAssertion: opts.allowNoAssertion ? ('todo' as const) : ('fail' as const),
      expectImport: opts.expectImport,
    };
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    let result: { warnings: Array<{ line: number; message: string; severity?: 'todo' | 'info' }>; envVars: string[]; fixture: string };
    if (opts.pageObjects) {
      const generated = convertToPageObjects(decodeRecording(fs.readFileSync(file)), {
        ...common,
        baseName: name,
        sapImport: opts.sapImport,
        dataDriven: opts.data,
      });
      const feature = convertVbsToFeature(decodeRecording(fs.readFileSync(file)), { ...common, dataDriven: opts.data });
      const outDir = path.dirname(outPath);
      fs.mkdirSync(path.join(outDir, 'pages'), { recursive: true });
      const pagesPath = path.join(outDir, 'pages', generated.pages.fileName);
      fs.writeFileSync(outPath, feature.feature);
      fs.writeFileSync(pagesPath, generated.pages.code);
      process.stdout.write(
        `${file}  ->  ${outPath}\n    pages: ${pagesPath} (${generated.screens.length} screen(s))\n`,
      );
      if (generated.data) {
        const dataPath = path.join(outDir, generated.data.fileName);
        fs.writeFileSync(dataPath, csvUtils.toCsv(generated.data.rows));
        process.stdout.write(
          `    data:  ${dataPath} (${Object.keys(generated.data.rows[0] ?? {}).length} column(s); add a row per case)\n`,
        );
      }
      result = generated;
    } else {
      const flat = convertVbsToFeature(decodeRecording(fs.readFileSync(file)), common);
      fs.writeFileSync(outPath, flat.feature);
      process.stdout.write(`${file}  ->  ${outPath}\n`);
      result = flat;
    }
    if (result.envVars.length > 0)
      process.stdout.write(`    reads from the environment: ${result.envVars.join(', ')}\n`);
    for (const warning of result.warnings)
      process.stdout.write(`    line ${warning.line}: ${warning.message}\n`);
    totalWarnings += result.warnings.filter((w) => w.severity !== 'info').length;
    process.stdout.write(`    session fixture: ${result.fixture}\n`);
    if (!hasAssertion(opts))
      process.stdout.write(
        `    no assertion: ${opts.allowNoAssertion ? 'add one (TODO in the file)' : 'the test fails until you add one (use --expect-text, --expect-title or --expect-status to generate it)'}\n`,
      );
  }
  if (opts.strict && totalWarnings > 0) {
    process.stderr.write(`\n${totalWarnings} item(s) need attention (--strict).\n`);
    process.exit(1);
  }
}

main();
