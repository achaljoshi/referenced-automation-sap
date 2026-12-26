#!/usr/bin/env node
// `npm run test:sapgui`: runs the scenarios tagged @real-sap against a REAL SAP GUI (SAP_GUI_MODE, SAP_GUI_CONNECTION_NAME,
// SAP_USER ... from .env.<name>). Extra arguments go to Playwright: npm run test:sapgui -- -g "logs on"
// It fails when nothing ran: off Windows every scenario is skipped, and a run without SAP must not look green.
// For the built-in fake SAP use `npm run try:simulator`. A script, because `NAME=value command` does not work in cmd.exe.
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const env = { ...process.env, SAP_GUI_REAL: 'true' };
// Started through node, not a shell, so a title with spaces after -g arrives in one piece.
const node = (args) => spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env }).status ?? 1;
const cli = (pkg, file) => path.join(path.dirname(require.resolve(`${pkg}/package.json`, { paths: [root] })), file);

const generated = node([cli('playwright-bdd', 'dist/cli/index.js')]);
if (generated !== 0) process.exit(generated);

const tests = node([cli('@playwright/test', 'cli.js'), 'test', ...process.argv.slice(2)]);
const executed = node([path.join(__dirname, 'min-executed.js'), '--min', '1']);
process.exit(tests || executed);
